// Autonomous Neo 2 scan: drives DJI Fly on the USB phone with adb taps while scrcpy records the feed.
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

type Button = { label: string; hold: number; wait: number; to?: string };
export type Calibration = { points: Record<string, [number, number] | null>; waits?: Record<string, number>; height?: number; climbRate?: number };
const takeoffHeight = 1.2;
export type Mission = { state: 'idle' | 'flying' | 'aborting' | 'done' | 'failed'; step: string; clip: string; error: string; started: number };

export const buttons: Record<string, Button> = {
  takeoff: { label: 'Take-off button', hold: 0, wait: 1.5 },
  'takeoff-confirm': { label: 'Hold-to-take-off button', hold: 1800, wait: 7 },
  climb: { label: 'Left stick, centre (climb to scan height)', hold: 0, wait: 1.5, to: 'climb-to' },
  'climb-to': { label: 'Left stick, pushed fully up', hold: 0, wait: 0 },
  tilt: { label: 'Gimbal tilt: where to start the drag (skip if not needed)', hold: 800, wait: 1.5, to: 'tilt-to' },
  'tilt-to': { label: 'Gimbal tilt: where the drag ends (camera pointing down)', hold: 0, wait: 0 },
  mode: { label: 'Shooting mode / QuickShots button', hold: 0, wait: 1.5 },
  circle: { label: 'Circle QuickShot', hold: 0, wait: 1.5 },
  subject: { label: 'Subject to circle (middle of the hall)', hold: 0, wait: 1.5 },
  go: { label: 'Start / GO button', hold: 0, wait: 40 },
  stop: { label: 'Stop QuickShot (X), used by Abort', hold: 0, wait: 2 },
  land: { label: 'Land button', hold: 0, wait: 1.5 },
  'land-confirm': { label: 'Hold-to-land button', hold: 1800, wait: 10 },
};
export const flySteps = ['takeoff', 'takeoff-confirm', 'climb', 'tilt', 'mode', 'circle', 'subject', 'go', 'land', 'land-confirm'];
export const abortSteps = ['stop', 'land', 'land-confirm'];
export const calibrateSteps = [...new Set([...flySteps, ...abortSteps].flatMap(id => buttons[id].to ? [id, buttons[id].to!] : [id]))];
export const climbSeconds = ({ height = 3, climbRate = 1 }: Calibration) => Math.max(0, (height - takeoffHeight) / climbRate);

export function createMission(clipDir: string, adbArgs: (...args: string[]) => string[]) {
  const calibrationFile = join(clipDir, 'neo-calibration.json');
  let mission: Mission = { state: 'idle', step: '', clip: '', error: '', started: 0 };
  let aborted = false;
  let recorder: ChildProcess | undefined;

  const adb = (args: string[], timeout = 15000) => new Promise<Buffer>((done, fail) =>
    execFile('adb', adbArgs(...args), { encoding: 'buffer', timeout, maxBuffer: 16 * 1024 * 1024 }, (error, out) => error ? fail(error) : done(out)));
  const calibration = (): Calibration => {
    try { return JSON.parse(readFileSync(calibrationFile, 'utf8')); } catch { return { points: {} }; }
  };
  const sleep = async (seconds: number, interruptible = true) => {
    for (let left = seconds * 1000; left > 0 && !(interruptible && aborted); left -= 200) await new Promise(r => setTimeout(r, Math.min(200, left)));
  };
  async function screenSize() {
    const png = await adb(['exec-out', 'screencap', '-p']);
    if (png.length < 24 || png.readUInt32BE(0) !== 0x89504e47) throw new Error('Could not read the phone screen. Is it unlocked with DJI Fly open?');
    return { w: png.readUInt32BE(16), h: png.readUInt32BE(20) };
  }
  async function press(id: string, size: { w: number; h: number }, interruptible: boolean) {
    const cal = calibration();
    const { points, waits = {} } = cal;
    const button = buttons[id];
    const point = points[id];
    const end = button.to ? points[button.to] : point;
    const hold = id === 'climb' ? Math.round(climbSeconds(cal) * 1000) : button.hold;
    mission.step = id === 'climb' ? `Climbing to ${cal.height ?? 3} m` : button.label;
    if (point && end && !(id === 'climb' && !hold)) {
      const xy = (p: [number, number]) => [Math.round(p[0] * size.w), Math.round(p[1] * size.h)].map(String);
      await adb(hold || button.to ? ['shell', 'input', 'swipe', ...xy(point), ...xy(end), String(Math.max(hold, 300))] : ['shell', 'input', 'tap', ...xy(point)], hold + 15000);
    }
    await sleep(waits[id] ?? buttons[id].wait, interruptible);
  }
  function startRecording(file: string) {
    const proc = recorder = spawn('scrcpy', ['--no-control', '--no-audio', '--max-size=1280', '--max-fps=30',
      '--window-title=Shelfscan Neo 2 (autonomous scan)', `--record=${file}`], { stdio: 'ignore' });
    return new Promise<void>((done, fail) => {
      proc.once('error', () => fail(new Error('scrcpy is not installed.')));
      setTimeout(() => proc.exitCode === null && proc.pid ? done() : fail(new Error('scrcpy stopped. Is the phone connected?')), 2500);
    });
  }
  async function stopRecording() {
    const proc = recorder;
    recorder = undefined;
    if (!proc || proc.exitCode !== null) return;
    const exited = new Promise(r => proc.once('exit', r));
    proc.kill('SIGINT');
    await Promise.race([exited, sleep(10, false)]);
    if (proc.exitCode === null) proc.kill('SIGKILL');
  }
  async function land(size: { w: number; h: number }) {
    mission.state = 'aborting';
    let failure: unknown;
    for (const id of abortSteps) await press(id, size, false).catch(error => { failure ??= error; });
    if (failure) throw failure;
  }

  async function fly() {
    let size = { w: 0, h: 0 };
    try {
      size = await screenSize();
      mkdirSync(clipDir, { recursive: true });
      const clip = `neo-auto-${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}.mp4`;
      await startRecording(join(clipDir, clip));
      mission.clip = clip;
      for (const id of flySteps) {
        if (aborted) break;
        await press(id, size, true);
      }
      if (aborted) await land(size);
      await stopRecording();
      Object.assign(mission, aborted
        ? { state: 'failed', step: 'Aborted and landed', error: 'Aborted by operator' }
        : { state: 'done', step: 'Landed. Loading footage into the twin' });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Mission failed';
      const landing = mission.state === 'aborting' ? message : size.w && mission.state === 'flying' ? await land(size).then(() => '', e => e instanceof Error ? e.message : 'landing failed') : '';
      await stopRecording();
      Object.assign(mission, { state: 'failed', step: landing ? 'Landing failed: land with DJI Fly' : 'Stopped', error: landing && landing !== message ? `${message}; ${landing}` : message });
    }
  }

  return {
    status: () => {
      const { points } = calibration();
      const missing = calibrateSteps.filter(id => !(id in points));
      return { ...mission, buttons, flySteps, abortSteps, calibrateSteps, calibration: calibration(), missing };
    },
    saveCalibration(input: Partial<Calibration>) {
      const saved = calibration();
      const height = Number(input.height ?? saved.height ?? 3);
      if (!(height >= takeoffHeight && height <= 6)) throw new Error(`Scan height must be ${takeoffHeight}-6 m.`);
      if (!input.points) return writeFileSync(calibrationFile, JSON.stringify({ ...saved, height }, null, 2));
      const points: Calibration['points'] = {};
      for (const [id, point] of Object.entries(input.points)) {
        if (!(id in buttons)) continue;
        points[id] = Array.isArray(point) && point.length === 2 && point.every(v => typeof v === 'number' && v >= 0 && v <= 1) ? [point[0], point[1]] : null;
      }
      mkdirSync(clipDir, { recursive: true });
      writeFileSync(calibrationFile, JSON.stringify({ ...saved, height, points }, null, 2));
    },
    start(preflight: unknown) {
      if (preflight !== true) throw new Error('Tick every pre-flight check first.');
      if (mission.state === 'flying' || mission.state === 'aborting') throw new Error('A scan is already flying.');
      const { points } = calibration();
      const missing = calibrateSteps.filter(id => !(id in points));
      if (missing.length) throw new Error(`Calibrate DJI Fly first (${missing.length} buttons not set).`);
      if (!['land', 'land-confirm'].some(id => points[id])) throw new Error('Calibrate the Land buttons so Abort can land the drone.');
      aborted = false;
      mission = { state: 'flying', step: 'Starting recording', clip: '', error: '', started: Date.now() };
      void fly();
    },
    async abort() {
      aborted = true;
      if (mission.state === 'flying' || mission.state === 'aborting') return;
      if (mission.state !== 'failed' || !/failed/i.test(mission.step)) return;
      mission = { ...mission, state: 'aborting', step: 'Landing', error: '' };
      try {
        await land(await screenSize());
        Object.assign(mission, { state: 'failed', step: 'Aborted and landed', error: 'Aborted by operator' });
      } catch (error) {
        Object.assign(mission, { state: 'failed', step: 'Abort failed', error: error instanceof Error ? error.message : 'Abort failed' });
      }
    },
  };
}
