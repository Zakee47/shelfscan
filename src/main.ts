import { eventSpaceLayout } from './event-space';
import eventHallLiveLayout from './event-hall-live-layout.json';
import { parseHallLayout, type HallLayout } from './layout';
import {
  changedBays, labels, parseReplay, pointOnPath, resolveSite, robotPath, robots, rolloutEngine, states, stepDuration, verdict,
  type Frame, type Job, type Night, type Point, type RealFrame, type Robot, type Step,
} from './model';
import { loadImage, loadReal, sampleClip, saveReal, snapshot } from './footage';
import { connectSession, type Session } from './session';
import './style.css';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const controller = location.pathname.replace(/\/$/, '') === '/controller';
const site = resolveSite(new URLSearchParams(location.search).get('site'));
const { bays, startPoint } = site;
const pagePath = controller ? '/controller' : '/';
const isHall = site.key === 'hall';
const siteLinks = `<nav class="site-links" aria-label="Demo site">
  <a class="outline" href="${pagePath}?site=hall" ${isHall ? 'aria-current="page"' : ''}>Event hall</a>
  <a class="outline" href="${pagePath}?site=store" ${!isHall ? 'aria-current="page"' : ''}>Supermarket</a></nav>`;
document.title = `Shelfscan — ${site.name}`;
const mark = '<span class="brand-icon" aria-hidden="true">▣</span><span>Shelfscan<span class="brand-dot">.</span><small>SPATIAL SYSTEMS</small></span>';
const selectMarkup = `
  <label>Robot<select id="robot"><option value="humanoid">Humanoid</option><option value="cart">Restock cart</option></select></label>
  <label>${site.key === 'hall' ? 'Target table' : 'Target bay'}<select id="task">${bays.map(b => `<option value="${b.id}" ${b.id === site.defaultBay ? 'selected' : ''}>${b.id} · ${b.product}</option>`).join('')}</select></label>`;
const nightMarkup = '<label>Scan baseline<select id="night"><option value="current">Tonight</option><option value="previous">Last night</option></select></label>';
const dashboardHref = `/?site=${site.key}`;
const header = `
  <header class="top"><a class="brand" href="${dashboardHref}" aria-label="Shelfscan dashboard">${mark}</a>
    <div class="top-right"><span id="connection" class="connection">Connecting…</span>
    <a class="outline" href="${controller ? dashboardHref : `/controller?site=${site.key}`}">${controller ? '← Open dashboard' : 'Phone controller ↗'}</a></div>
  </header>`;

$('app').innerHTML = controller ? `${header}
  <main class="controller">
    <div class="eyebrow"><i></i> FIELD CONSOLE / ${site.code}</div><h1>Phone controller</h1>
    <p class="subtitle">Start a simulated patrol or robot rollout for ${site.name}.</p>${siteLinks}
    <section class="panel command-stack"><div class="panel-heading"><div><div class="eyebrow">01 / SCAN</div><h2>Drone replay</h2></div><span class="tag">SIMULATION ONLY</span></div>
      ${nightMarkup}<button id="scan" class="primary">▶ Start scan replay</button>
    </section>
    <section class="panel command-stack"><div class="panel-heading"><div><div class="eyebrow">02 / ROLLOUT</div><h2>Robot task</h2></div></div>
      ${selectMarkup}<button id="run" class="primary">▶ Run robot task</button>
    </section>
    <p id="status" class="status" role="status"></p><p class="footnote">Offline sync works between tabs in this browser. A live Supabase connection is required for phone-to-laptop sync. No commands steer a physical drone.</p>
  </main>` : `${header}
  <main class="dashboard">
    <section class="walkthrough" aria-label="How Shelfscan works">
      <div class="thesis"><div class="eyebrow"><i></i> THE THESIS</div>
        <h2>Drones build world models of real stores and warehouses, so robots can be tested before they set foot inside.</h2>
        <p class="subtitle">A DJI Neo 2 flies the space, Gemini turns its video into a 3D layout, and robots are trialled in that twin first. Supabase streams every scan and robot verdict live, each linked to the frame that proves it.</p></div>
      <svg class="drone-art" viewBox="0 0 240 150" aria-hidden="true"><defs><linearGradient id="dg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#72e5c5" stop-opacity=".55"/><stop offset="1" stop-color="#72e5c5" stop-opacity="0"/></linearGradient></defs>
<path d="M120 70 L62 148 H178 Z" fill="url(#dg)"/>
<g stroke="#9fb4bf" stroke-width="5" stroke-linecap="round"><line x1="120" y1="58" x2="52" y2="30"/><line x1="120" y1="58" x2="188" y2="30"/><line x1="120" y1="58" x2="52" y2="86"/><line x1="120" y1="58" x2="188" y2="86"/></g>
<g fill="#72e5c5" opacity=".85"><ellipse class="rotor" cx="52" cy="30" rx="30" ry="5"/><ellipse class="rotor" cx="188" cy="30" rx="30" ry="5"/><ellipse class="rotor" cx="52" cy="86" rx="30" ry="5"/><ellipse class="rotor" cx="188" cy="86" rx="30" ry="5"/></g>
<rect x="92" y="42" width="56" height="32" rx="12" fill="#ecf4f5"/><rect x="108" y="70" width="24" height="12" rx="4" fill="#263744"/><circle cx="120" cy="77" r="4" fill="#72e5c5"/><circle cx="120" cy="54" r="3" fill="#ffc570"/></svg>
      <ol class="steps-walk">
        <li><svg viewBox="0 0 64 40" aria-hidden="true"><rect x="22" y="14" width="20" height="10" rx="4" fill="#ecf4f5"/><g stroke="#72e5c5" stroke-width="3"><line x1="8" y1="8" x2="24" y2="16"/><line x1="56" y1="8" x2="40" y2="16"/></g><path d="M32 24 L20 40 H44 Z" fill="#72e5c5" opacity=".35"/></svg><small>01 / FLY</small><b>Drone scans the room</b><span>Neo 2 footage from the phone becomes timestamped scan frames.</span></li>
        <li><svg viewBox="0 0 64 40" aria-hidden="true"><path d="M8 28 L32 16 L56 28 L32 40 Z" fill="#263744" stroke="#72e5c5" stroke-width="2"/><rect x="22" y="20" width="8" height="6" fill="#ffc570"/><rect x="34" y="24" width="8" height="6" fill="#72e5c5"/></svg><small>02 / MODEL</small><b>Gemini builds the twin</b><span>Video and floor plan become a 3D layout; diffs flag gaps and changes.</span></li>
        <li><svg viewBox="0 0 64 40" aria-hidden="true"><rect x="18" y="12" width="28" height="18" rx="4" fill="#ffc570"/><circle cx="24" cy="34" r="4" fill="#9fb4bf"/><circle cx="40" cy="34" r="4" fill="#9fb4bf"/><path d="M48 8 l4 4 l8 -8" stroke="#72e5c5" stroke-width="3" fill="none"/></svg><small>03 / ACT</small><b>Robots get verdicts</b><span>Robots are tested in MuJoCo before entering; verdicts stream over Supabase.</span></li>
      </ol>
    </section>
    <div class="intro"><div><div class="eyebrow"><i></i> ${site.key === 'hall' ? 'SUPERMARKET DEMO' : 'SUPERMARKET WORLD MODEL'} / SITE ${site.code}</div><h1>${site.name}<span>.</span></h1>
      <p class="subtitle">Drone scan replay, stock changes and evidence-linked robot trials.</p>${siteLinks}</div><div class="intro-tags"><span id="real-tag" class="tag real-tag" hidden></span><span class="tag sim-tag">◈ &nbsp; SIMULATED STOCK DATA</span></div></div>
    <div class="stats" aria-label="Scan summary">
      <div><small>01 / COVERAGE</small><strong id="coverage">—</strong><span>${site.key === 'hall' ? 'Tables observed' : 'Bays observed'}</span></div>
      <div><small>02 / STOCK</small><strong id="gaps" class="amber">—</strong><span>Shelf gaps</span></div>
      <div><small>03 / DIFF</small><strong id="changes" class="mint">—</strong><span>Changes since last night</span></div>
    </div>
    <div class="workspace">
      <section class="panel twin">
        <div class="panel-heading"><div><div class="eyebrow">LIVE WORKSPACE</div><h2>Digital twin</h2></div><button id="reset-view" class="outline">↺ Reset view</button></div>
        <div id="model"><div id="viewport-label" class="viewport-label">SITE_${site.code} <span> / </span> MODEL SPACE</div><div id="scene-error" role="status"></div>
          <div id="model-legend" class="legend"><span class="mint">●</span> Stocked <span class="amber">●</span> Gap <span class="rose">●</span> Misplaced</div></div>
        ${isHall ? `<div class="layout-preview">
          <button id="live-hall-layout" class="primary" type="button">Gemini layout</button>
          <button id="event-space-layout" class="outline" type="button">Preview event space</button>
          <label class="outline">Import layout JSON<input id="import-layout" type="file" accept=".json,application/json"></label>
          <button id="clear-layout" class="outline" type="button" hidden>Return to seeded twin</button>
          <a class="outline" href="/event-space-plan.jpg" target="_blank" rel="noopener">View cropped plan ↗</a>
          <p id="layout-status" class="footnote" role="status">Preview the supplied floor plan or import a layout generated from your own frames.</p>
        </div>` : ''}
        <div id="baseline-tools">
          <div class="model-toolbar">${nightMarkup}<label class="check"><input id="diff" type="checkbox"/> Highlight changes</label><button id="scan" class="primary">▶ Replay scan</button></div>
          <div class="timeline"><span id="scan-tag">READY</span><input id="scrub" aria-label="Scrub drone replay" type="range" min="0" value="0"/><span id="scan-time">00.0 s</span></div>
          <div class="bay-strip" id="bay-strip" aria-label="Select a shelf bay"></div>
        </div>
      </section>
      <aside class="panel evidence">
        <div class="panel-heading"><div><div class="eyebrow">OBSERVATION / FRAME</div><h2>Scan evidence</h2></div><span id="bay-state" class="tag"></span></div>
        <div class="evidence-body">
          <div class="frame-wrap"><img id="frame" alt="" width="620" height="350"/><span id="evidence-badge" class="badge"></span></div>
          <div class="evidence-meta"><div><strong id="bay-title"></strong><span id="bay-meta"></span></div><div class="meta-actions"><button id="evidence-toggle" class="outline" hidden></button><a id="frame-link" class="outline" target="_blank" rel="noopener">Open ↗</a></div></div>
          <div class="change-card"><span class="eyebrow">NIGHTLY RESCAN</span><p id="bay-diff"></p><div id="changed-bays"></div></div>
        </div>
      </aside>
    </div>
    <section class="panel footage">
      <div class="panel-heading"><div><div class="eyebrow">REAL CAPTURE / DJI NEO 2</div><h2>Drone footage</h2></div><span id="neo-link" class="tag">Checking USB phone…</span></div>
      <div class="footage-body">
        <div class="player"><video id="clip" controls muted playsinline hidden></video><img id="still" alt="Live frame from the phone" hidden/>
          <span class="badge real">REAL · DJI NEO 2</span><p id="clip-empty">No real footage yet. Press Fly scan, or record a loop of the hall and load the clip here.</p></div>
        <div class="footage-side">
          <div class="auto"><div class="auto-head"><strong>Autonomous scan</strong><span id="auto-state" class="tag">IDLE</span></div>
            <p id="auto-step">Takes off, flies DJI's Circle QuickShot around the hall, lands, then loads the footage and runs the robot task.</p>
            <fieldset id="preflight" class="preflight"><legend>Pre-flight check (all required)</legend>
              <label><input type="checkbox"> Flight area roped off or netted, audience 2 m+ outside the circle</label>
              <label><input type="checkbox"> Catcher standing by the drone, operator on ABORT / Esc</label>
              <label><input type="checkbox"> Neo 2 in the middle, props and guards OK, battery over 50%</label>
              <label><input type="checkbox"> DJI Fly on live view, phone unlocked, USB cable secure</label>
              <label><input type="checkbox"> Test flight done here today; venue OK with indoor flying</label>
            </fieldset>
            <button id="fly" class="primary" disabled>✈ Fly scan (autonomous)</button>
            <button id="abort" class="danger" disabled>■ ABORT · land now (Esc)</button>
            <div class="auto-cal"><label class="height">Height <input id="height" type="number" min="1.2" max="6" step="0.5" value="3"> m</label><button id="calibrate" class="outline" disabled>Calibrate DJI Fly</button><button id="cal-skip" class="outline" hidden>Skip</button><button id="cal-refresh" class="outline" hidden>↻ Screen</button></div>
          </div>
          <label id="clips-label" hidden>Recorded on this laptop<select id="clips"><option value="">Choose a recording…</option></select></label>
          <label class="outline file">⬆ Upload clip or photo<input id="upload" type="file" accept="video/*,image/*"/></label>
          <button id="grab" class="outline" disabled>◉ Grab live frame (USB)</button>
          <button id="attach" class="primary" disabled>Attach frame to bay</button>
          <button id="clear-real" class="outline">Clear real footage</button>
          <p class="footnote">Fly scan taps DJI Fly over USB; obstacle avoidance and the QuickShot are DJI's own. Keep someone ready to catch the drone. Recording a loop by hand (drone/record.sh) is view-only.</p>
        </div>
      </div>
      <div id="filmstrip" class="filmstrip"></div>
    </section>
    <section class="panel rollout">
      <div class="panel-heading"><div><div class="eyebrow">WORLD MODEL / TASK RUNNER</div><h2>Robot rollout</h2></div><div class="rollout-tags"><span class="tag sim-tag" title="${rolloutEngine}">MuJoCo sim</span><span id="run-state" class="tag">READY</span></div></div>
      <div class="rollout-controls">${selectMarkup}<button id="run" class="primary">▶ Run task</button></div>
      <div id="steps" class="steps"><p>Replay a recorded MuJoCo trial. Each verdict links to the scan observation.</p></div>
    </section>
    <p id="status" class="status" role="status"></p>
    <footer><span>SHELFSCAN / ${site.name.toUpperCase()}</span><span>Seeded geometry and synthetic imagery · Drone footage marked REAL · Not a flight or safety assessment</span></footer>
  </main>`;

let night: Night = 'current';
let selected = site.defaultBay;
let job: Job | undefined;
let session: Session;
let scene: import('./scene').TwinScene | undefined;
let frameIndex = -1;
let stepIndex = -1;
let timelineId = 0;
let selectedTime = 0;
let running = false;
let frames: Record<Night, Frame[]>;
let steps: Step[] = [];
let route: Point[] = [];
let captured: Map<string, string> = new Map();
let real = loadReal();
let showSimulated = false;
let activeShot = -1;
let pictureFrom: 'clip' | 'still' | undefined;
type MissionStatus = {
  state: 'idle' | 'flying' | 'aborting' | 'done' | 'failed'; step: string; clip: string; error: string; started: number;
  buttons: Record<string, { label: string }>; flySteps: string[]; abortSteps: string[]; calibrateSteps: string[];
  calibration: { points: Record<string, [number, number] | null>; height?: number }; missing: string[];
};
let mission: MissionStatus | undefined;
let calibrating: { ids: string[]; at: number; points: Record<string, [number, number] | null> } | undefined;
let loadedMission = 0;

function showStatus(message: string) { $('status').textContent = message; }
function observeFrame() { return frames[night].find(frame => frame.bay === selected)!; }
function changeSet() { return new Set(changedBays(frames.previous, frames.current).map(frame => frame.bay)); }
function selectBay(id: string) {
  selected = id;
  ($<HTMLSelectElement>('task')).value = id;
  renderEvidence();
}

function renderEvidence() {
  if (controller) return;
  const frame = observeFrame();
  const bay = bays.find(bay => bay.id === selected)!;
  const comparison = frames.previous.find(f => f.bay === selected)!;
  const latest = frames.current.find(f => f.bay === selected)!;
  const changed = changeSet();
  const realPath = real.bays[selected]?.url ?? captured.get(frame.id);
  const isReal = !!realPath && !showSimulated;
  const path = isReal ? realPath : frame.path;
  $('bay-state').textContent = states[frame.state];
  $('bay-state').className = `tag ${frame.state}`;
  const image = $<HTMLImageElement>('frame');
  if (image.getAttribute('src') !== path) image.src = path;
  image.alt = `${isReal ? 'Real DJI Neo 2 frame' : 'Simulated scan'} · ${bay.id} · ${bay.product}`;
  $('evidence-badge').textContent = isReal ? 'REAL · DJI NEO 2' : 'SIMULATED';
  $('evidence-badge').className = `badge ${isReal ? 'real' : 'sim'}`;
  const toggle = $<HTMLButtonElement>('evidence-toggle');
  toggle.hidden = !realPath;
  toggle.textContent = isReal ? 'Show simulated' : 'Show real';
  $<HTMLAnchorElement>('frame-link').href = path;
  $('bay-title').textContent = `${bay.id} / ${bay.product}`;
  $('bay-meta').textContent = isReal ? `Real frame (${real.bays[selected]?.source ?? 'ADB capture'}) · stock state and verdicts still simulated` : `Simulated · ${labels[night]} · T+${(frame.t / 1000).toFixed(2)}s · target ${bay.height.toFixed(2)} m`;
  $('attach').textContent = `Attach frame to ${selected}`;
  $('bay-diff').textContent = changed.has(selected) ? `${states[comparison.state]} → ${states[latest.state]}` : 'No stock-state change at this bay.';
  $('changed-bays').innerHTML = [...changed].map(id => `<button class="bay ${id === selected ? 'active' : ''}" data-bay="${id}">${id}</button>`).join('');
  $('coverage').textContent = `${frames[night].length} / ${bays.length}`;
  $('gaps').textContent = String(frames[night].filter(f => f.state === 'gap').length).padStart(2, '0');
  $('changes').textContent = String(changed.size).padStart(2, '0');
  $('bay-strip').innerHTML = bays.map(b => {
    const state = frames[night].find(f => f.bay === b.id)!.state;
    const hasReal = !!real.bays[b.id] || captured.has(`${night}-${b.id}`);
    return `<button class="bay ${state} ${selected === b.id ? 'active' : ''} ${hasReal ? 'real' : ''}" data-bay="${b.id}" aria-pressed="${selected === b.id}"${hasReal ? ' title="Has a real frame"' : ''}>${b.id}</button>`;
  }).join('');
  scene?.setShelves(frames[night], selected, $<HTMLInputElement>('diff').checked, changed);
}

function drawSteps(active: number, done: boolean) {
  if (!steps.length || !job || job.kind !== 'robot') return;
  const runNight = job.night;
  const result = steps.some(step => step.result === 'fail') ? 'Failed' : 'Passed';
  $('run-state').textContent = done ? result.toUpperCase() : 'RUNNING';
  $('run-state').className = `tag ${done ? result === 'Passed' ? 'ok' : 'misplaced' : 'gap'}`;
  $('steps').innerHTML = steps.map((step, i) => {
    const completed = i < active || done;
    const frame = frames[runNight].find(f => f.id === step.evidence)!;
    return `<div class="step ${!completed && i === active ? 'checking' : ''}"><div class="step-top"><span>0${i + 1}</span><strong>${step.title}</strong>
      <span class="verdict ${completed ? step.result : ''}">${completed ? step.result : i === active ? 'checking' : 'pending'}</span></div>
      <p>${completed ? step.detail : i === active ? 'Replaying MuJoCo…' : 'Waiting for previous step.'}</p>
      ${completed ? `<div class="step-frames"><a href="${frame.path}" target="_blank" rel="noopener">
        <img src="${frame.path}" alt="" width="384" height="216">↗ Frame ${frame.bay}</a>
        ${step.simFrame ? `<a href="${step.simFrame}" target="_blank" rel="noopener">
          <img src="${step.simFrame}" alt="" width="384" height="216">↗ MuJoCo frame</a>` : ''}
      </div>` : ''}</div>`;
  }).join('');
}

function renderFootage() {
  if (controller) return;
  const tag = $('real-tag');
  tag.hidden = !real.orbit.length && !Object.keys(real.bays).length;
  tag.textContent = `● REAL FOOTAGE · ${real.orbit.length} FRAMES · ${Object.keys(real.bays).length} BAYS`;
  $('filmstrip').innerHTML = real.orbit.map((shot, i) => `<button class="shot ${i === activeShot ? 'active' : ''}" data-shot="${i}">
    <img src="${shot.url}" alt="Real frame ${i + 1}"/><span>REAL · ${shot.t.toFixed(1)} s</span></button>`).join('');
  $('clip-empty').hidden = !!pictureFrom || !!real.orbit.length;
  $<HTMLButtonElement>('attach').disabled = !pictureFrom && !real.orbit.length;
  scene?.setFootage(real.orbit, activeShot);
}

function keepReal(message: string) {
  renderFootage();
  renderEvidence();
  showStatus(saveReal(real) ? message : `${message} (kept in this tab only; browser storage is full)`);
}

function showPicture(kind: 'clip' | 'still') {
  pictureFrom = kind;
  $('clip').hidden = kind !== 'clip';
  $('still').hidden = kind !== 'still';
}

async function useClip(src: string, name: string) {
  const video = $<HTMLVideoElement>('clip');
  video.src = src;
  showPicture('clip');
  showStatus(`Sampling ${name}…`);
  try {
    real.orbit = await sampleClip(video);
    real.source = name;
    activeShot = -1;
    keepReal(`Loaded ${real.orbit.length} real frames from ${name} around the twin`);
  } catch (error) { showStatus(error instanceof Error ? error.message : 'Could not read the clip'); }
}

async function useStill(url: string, name: string) {
  const image = await loadImage(url);
  $<HTMLImageElement>('still').src = url;
  showPicture('still');
  const shot: RealFrame = { t: real.orbit.length ? real.orbit.at(-1)!.t + 1 : 0, url: snapshot(image, 480) };
  real.orbit = [...real.orbit, shot].slice(-24);
  real.source ||= name;
  activeShot = real.orbit.length - 1;
  keepReal(`Added a real frame from ${name}`);
}

async function missionCall(path: string, payload?: unknown) {
  const response = await fetch(`/api/neo/mission${path}`, path ? {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Shelfscan': '1' }, body: JSON.stringify(payload ?? {}),
  } : { cache: 'no-store' });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? 'Mission request failed');
  return data as MissionStatus;
}

function renderMission(phone: boolean) {
  const flying = mission?.state === 'flying' || mission?.state === 'aborting';
  const checks = [...document.querySelectorAll<HTMLInputElement>('#preflight input')];
  $<HTMLButtonElement>('fly').disabled = !phone || !mission || flying || !!calibrating || !checks.every(c => c.checked);
  checks.forEach(c => c.disabled = flying);
  $<HTMLButtonElement>('abort').disabled = !phone || !mission;
  $<HTMLButtonElement>('calibrate').disabled = !phone || !mission || flying;
  const height = $<HTMLInputElement>('height');
  if (mission && document.activeElement !== height) height.value = String(mission.calibration.height ?? 3);
  height.disabled = !mission || flying;
  $('auto-state').textContent = calibrating ? 'CALIBRATING' : mission ? mission.state.toUpperCase() : 'OFF';
  $('auto-state').className = `tag ${flying ? 'live' : ''}`;
  $('cal-skip').hidden = $('cal-refresh').hidden = !calibrating;
  if (calibrating) {
    const id = calibrating.ids[calibrating.at];
    $('auto-step').textContent = `${calibrating.at + 1}/${calibrating.ids.length}: open DJI Fly to show "${mission!.buttons[id].label}", press ↻ Screen, then click it in the picture. Nothing is tapped on the phone.`;
  } else if (mission) {
    $('auto-step').textContent = mission.error ? `${mission.step}: ${mission.error}`
      : mission.state === 'idle' ? (mission.missing.length ? `Calibrate DJI Fly first (${mission.missing.length} buttons to set).` : 'Ready: put the Neo 2 in the middle of the hall, then Fly scan.')
      : mission.step;
  }
}

async function pollMission(phone: boolean) {
  try { mission = await missionCall(''); } catch { mission = undefined; }
  renderMission(phone);
  if (mission?.state === 'done' && mission.clip && mission.started !== loadedMission) {
    loadedMission = mission.started;
    await useClip(`/api/neo/clips/${encodeURIComponent(mission.clip)}`, mission.clip);
    $('run').click();
  }
}

async function calibrationScreen() {
  const response = await fetch('/api/neo/frame', { cache: 'no-store' });
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error ?? 'Could not read the phone screen');
  $<HTMLImageElement>('still').src = URL.createObjectURL(await response.blob());
  showPicture('still');
}

async function nextCalibration(point?: [number, number] | null) {
  if (!calibrating) return;
  if (point !== undefined) { calibrating.points[calibrating.ids[calibrating.at]] = point; calibrating.at++; }
  if (calibrating.at >= calibrating.ids.length) {
    const points = calibrating.points;
    calibrating = undefined;
    mission = await missionCall('/calibration', { points });
    showStatus('Saved DJI Fly calibration');
  }
  renderMission(true);
}

async function checkNeo() {
  const link = $('neo-link');
  try {
    const response = await fetch('/api/neo/status');
    if (!response.ok || !response.headers.get('content-type')?.includes('json')) throw new Error();
    const status = await response.json() as { adb: boolean; devices: string[] };
    link.textContent = !status.adb ? 'adb not installed' : status.devices.length ? `● USB phone ${status.devices[0]}` : 'No phone on USB';
    link.className = `tag ${status.devices.length ? 'real-tag' : ''}`;
    $<HTMLButtonElement>('grab').disabled = !status.devices.length;
    await pollMission(!!status.devices.length);
    const { clips } = await (await fetch('/api/neo/clips')).json() as { clips: string[] };
    $('clips-label').hidden = false;
    const select = $<HTMLSelectElement>('clips');
    const chosen = select.value;
    select.innerHTML = `<option value="">${clips.length ? 'Choose a recording…' : 'None yet (run drone/record.sh)'}</option>${clips.map(c => `<option>${c}</option>`).join('')}`;
    select.value = clips.includes(chosen) ? chosen : '';
  } catch {
    link.textContent = 'USB bridge off · upload a clip';
    link.className = 'tag';
  }
}

function setupFootage() {
  if (real.orbit.length) {
    $<HTMLImageElement>('still').src = real.orbit[0].url;
    showPicture('still');
  }
  renderFootage();
  void checkNeo();
  setInterval(() => void checkNeo(), 5000);
  setInterval(() => { if (mission?.state === 'flying' || mission?.state === 'aborting') void pollMission(true); }, 1000);
  const abort = async () => {
    showStatus('ABORT: stopping the shot and landing');
    try { mission = await missionCall('/abort'); renderMission(true); } catch (error) { showStatus(error instanceof Error ? error.message : 'Abort failed'); }
  };
  $('abort').onclick = () => void abort();
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && mission) void abort(); });
  $('fly').onclick = async () => {
    const checks = [...document.querySelectorAll<HTMLInputElement>('#preflight input')];
    if (!checks.every(c => c.checked)) return showStatus('Tick every pre-flight check first');
    try {
      mission = await missionCall('/start', { preflight: true });
      checks.forEach(c => c.checked = false);
      renderMission(true); showStatus('Autonomous scan started');
    }
    catch (error) { showStatus(error instanceof Error ? error.message : 'Could not start the scan'); }
  };
  $('calibrate').onclick = async () => {
    if (!mission) return;
    calibrating = { ids: mission.calibrateSteps, at: 0, points: { ...mission.calibration.points } };
    renderMission(true);
    await calibrationScreen().catch(error => showStatus(error.message));
  };
  $('preflight').onchange = () => renderMission(true);
  $('height').onchange = async () => {
    try { mission = await missionCall('/calibration', { height: +$<HTMLInputElement>('height').value }); showStatus(`Scan height ${mission.calibration.height} m`); }
    catch (error) { showStatus(error instanceof Error ? error.message : 'Could not save height'); }
    renderMission(true);
  };
  $('cal-skip').onclick = () => void nextCalibration(null);
  $('cal-refresh').onclick = () => void calibrationScreen().catch(error => showStatus(error.message));
  $('still').onclick = e => {
    if (!calibrating) return;
    const img = e.target as HTMLImageElement;
    const box = img.getBoundingClientRect();
    const scale = Math.min(box.width / img.naturalWidth, box.height / img.naturalHeight);
    const [w, h] = [img.naturalWidth * scale, img.naturalHeight * scale];
    const [x, y] = [(e.clientX - box.left - (box.width - w) / 2) / w, (e.clientY - box.top - (box.height - h) / 2) / h];
    if (x < 0 || x > 1 || y < 0 || y > 1) return showStatus('Click on the phone screen picture');
    void nextCalibration([+x.toFixed(4), +y.toFixed(4)]);
  };
  $('evidence-toggle').onclick = () => { showSimulated = !showSimulated; renderEvidence(); };
  $<HTMLSelectElement>('clips').onchange = e => {
    const name = (e.target as HTMLSelectElement).value;
    if (name) void useClip(`/api/neo/clips/${encodeURIComponent(name)}`, name);
  };
  $<HTMLInputElement>('upload').onchange = e => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    void (file.type.startsWith('image/') ? useStill(url, file.name) : useClip(url, file.name))
      .catch(() => showStatus('Could not read that file'));
  };
  $('grab').onclick = async () => {
    showStatus('Grabbing the phone screen over USB…');
    try {
      const response = await fetch('/api/neo/frame', { cache: 'no-store' });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error ?? 'Capture failed');
      await useStill(URL.createObjectURL(await response.blob()), 'live USB frame');
    } catch (error) { showStatus(error instanceof Error ? error.message : 'Capture failed'); }
  };
  $('attach').onclick = async () => {
    try {
      const url = pictureFrom === 'clip' ? snapshot($<HTMLVideoElement>('clip'))
        : pictureFrom === 'still' ? snapshot($<HTMLImageElement>('still'))
        : real.orbit[Math.max(0, activeShot)].url;
      real.bays[selected] = { url, source: real.source || 'DJI Neo 2', at: Date.now() };
      showSimulated = false;
      keepReal(`Attached a real frame to ${selected}`);
    } catch (error) { showStatus(error instanceof Error ? error.message : 'Nothing to attach'); }
  };
  $('clear-real').onclick = () => {
    real = { source: '', orbit: [], bays: {} };
    activeShot = -1;
    pictureFrom = undefined;
    const video = $<HTMLVideoElement>('clip');
    video.removeAttribute('src');
    video.load();
    $<HTMLImageElement>('still').removeAttribute('src');
    $('clip').hidden = $('still').hidden = true;
    keepReal('Cleared real footage');
  };
  $('filmstrip').onclick = e => {
    const shot = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-shot]');
    if (!shot) return;
    activeShot = Number(shot.dataset.shot);
    const video = $<HTMLVideoElement>('clip');
    if (pictureFrom === 'clip' && video.src) video.currentTime = real.orbit[activeShot].t;
    else { $<HTMLImageElement>('still').src = real.orbit[activeShot].url; showPicture('still'); }
    renderFootage();
  };
}

function scanAt(time: number) {
  const sequence = frames[night];
  const max = sequence.at(-1)!.t;
  selectedTime = Math.max(0, Math.min(time, max));
  $<HTMLInputElement>('scrub').value = String(selectedTime);
  $('scan-time').textContent = `${(selectedTime / 1000).toFixed(1).padStart(4, '0')} s`;
  $('scan-tag').textContent = selectedTime >= max ? 'COMPLETE' : running ? 'REPLAYING' : 'PAUSED';
  let index = sequence.length - 1;
  while (index >= 0 && sequence[index].t > selectedTime) index--;
  const from = index < 0 ? startPoint : sequence[index];
  const to = sequence[Math.min(index + 1, sequence.length - 1)];
  const interval = to.t - (index < 0 ? 0 : sequence[index].t);
  scene?.setDrone(pointOnPath([from, to], interval ? (selectedTime - (index < 0 ? 0 : sequence[index].t)) / interval : 1));
  if (index < 0) index = 0;
  if (index !== frameIndex) { frameIndex = index; selectBay(sequence[index].bay); }
  return selectedTime < max;
}

function tick() {
  if (!running || !job) return;
  const elapsed = Math.max(0, Date.now() - job.started);
  if (job.kind === 'scan') running = scanAt(elapsed);
  else {
    const index = Math.min(steps.length, Math.floor(elapsed / stepDuration));
    const runBay = job.bay;
    const bay = bays.find(b => b.id === runBay)!;
    scene?.setRobot(job.robot, pointOnPath(route, elapsed / stepDuration));
    running = index < steps.length;
    if (!running) $<HTMLInputElement>('scrub').disabled = false;
    if (index !== stepIndex) {
      stepIndex = index;
      drawSteps(index, !running);
      if (!running && steps.every(step => step.result === 'pass')) scene?.setPlacement(bay);
    }
  }
  if (running) timelineId = requestAnimationFrame(tick);
}

function receive(next: Job) {
  if (job && (job.id === next.id || job.started > next.started)) return;
  job = next;
  const kind = next.kind === 'scan' ? 'Scan replay' : `${robots[next.robot].name} rollout at ${next.bay}`;
  showStatus(`${kind} · ${labels[next.night]}`);
  if (controller) return;
  cancelAnimationFrame(timelineId);
  night = next.night;
  $<HTMLSelectElement>('night').value = night;
  frameIndex = stepIndex = -1;
  running = true;
  $<HTMLInputElement>('scrub').disabled = next.kind === 'robot';
  scene?.setPlacement();
  if (next.kind === 'scan') {
    scene?.setRobot();
    scene?.setRoute([startPoint, ...frames[night]]);
    if ($('steps').innerHTML) {
      $('run-state').textContent = 'READY';
      $('run-state').className = 'tag';
      $('steps').innerHTML = '<p>Run a robot to see its evidence-linked verdict.</p>';
    }
  } else {
    if ($('baseline-tools').hidden && Date.now() - next.started < 60_000) showLayoutPreview();
    selectBay(next.bay);
    $<HTMLSelectElement>('robot').value = next.robot;
    const bay = bays.find(b => b.id === next.bay)!;
    const frame = observeFrame();
    steps = verdict(bay, frame, next.robot);
    route = robotPath(frame, next.robot);
    scene?.setDrone();
    scene?.setRobot();
    if (!steps.length || !route.length) {
      running = false;
      $<HTMLInputElement>('scrub').disabled = false;
      scene?.setRoute([]);
      $('run-state').textContent = 'UNAVAILABLE';
      $('run-state').className = 'tag';
      $('steps').innerHTML = '<p>No rollout is available for this scan frame and robot.</p>';
      return;
    }
    scene?.setRoute(route, true);
  }
  tick();
}

async function start(kind: Job['kind']) {
  const started = Date.now();
  const id = crypto.randomUUID?.() ?? 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, digit => {
    const nibble = crypto.getRandomValues(new Uint8Array(1))[0] & 15;
    return (digit === 'x' ? nibble : (nibble & 3) | 8).toString(16);
  });
  const payload = { id, started, night, kind } as const;
  const target = $<HTMLSelectElement>('task').value;
  const robot = $<HTMLSelectElement>('robot').value as Robot;
  const next: Job = kind === 'robot' ? { ...payload, kind, bay: target, robot } : { ...payload, kind };
  try { receive(await session.send(next)); }
  catch (error) { showStatus(`Could not start: ${error instanceof Error ? error.message : 'connection error'}`); }
}

function showLayoutPreview(layout?: HallLayout, label?: string) {
  if (!scene) throw new Error('3D preview needs WebGL.');
  scene.showLayout(layout);
  $('baseline-tools').hidden = $('model-legend').hidden = !!layout;
  $('clear-layout').hidden = !layout;
  $('viewport-label').textContent = label ?? `SITE_${site.code} / MODEL SPACE`;
  const metres = layout && [layout.hall.width, layout.hall.depth, layout.hall.height].map(n => n.toFixed(1)).join(' × ');
  $('layout-status').textContent = layout
    ? `${metres} m (estimated) · ${layout.objects.length} assets. Scan evidence and robot rollouts still use the seeded twin.`
    : 'Preview the supplied floor plan or import a layout generated from your own frames.';
}

function setupLayoutPreview() {
  const input = $<HTMLInputElement>('import-layout');
  const message = $('layout-status');
  const showLiveLayout = () => {
    try { showLayoutPreview(parseHallLayout(eventHallLiveLayout), 'GEMINI LAYOUT / PHONE VIDEO + FLOOR PLAN'); }
    catch (error) { message.textContent = error instanceof Error ? error.message : 'Could not preview the Gemini layout.'; }
  };
  $('live-hall-layout').onclick = showLiveLayout;
  $<HTMLButtonElement>('event-space-layout').onclick = () => {
    try { showLayoutPreview(eventSpaceLayout, 'EVENT SPACE / 91 m² FLOOR PLAN'); }
    catch (error) { message.textContent = error instanceof Error ? error.message : 'Could not preview the floor plan.'; }
  };
  $('clear-layout').onclick = () => showLayoutPreview();
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    input.value = '';
    try {
      if (file.size > 1024 * 1024) throw new Error('Import a layout JSON file up to 1 MiB.');
      showLayoutPreview(parseHallLayout(JSON.parse(await file.text())), 'IMPORTED LAYOUT / ESTIMATED FIT');
    } catch (error) {
      message.textContent = `Could not import layout: ${error instanceof Error ? error.message : 'Invalid file.'}`;
    }
  };
  showLiveLayout();
}

async function main() {
  const [previous, current] = await Promise.all((['previous', 'current'] as const).map(async id => {
    const response = await fetch(`/${site.scanPrefix}${id}.jsonl`);
    if (!response.ok) throw new Error(`Scan fixture unavailable (${response.status})`);
    return parseReplay(await response.text());
  }));
  frames = { previous, current };
  if (!controller) {
    try {
      const { TwinScene } = await import('./scene');
      scene = new TwinScene($('model'), site, selectBay);
      scene.setRoute([startPoint, ...current]);
    } catch {
      $('scene-error').textContent = '3D needs WebGL. Select a bay below to inspect the evidence.';
    }
    renderEvidence();
    if (isHall) setupLayoutPreview();
    setupFootage();
    $<HTMLInputElement>('scrub').max = String(current.at(-1)!.t);
    $('reset-view').onclick = () => scene?.reset();
    $('diff').onchange = renderEvidence;
    for (const id of ['bay-strip', 'changed-bays']) $(id).onclick = e => {
      const target = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-bay]');
      if (target?.dataset.bay) selectBay(target.dataset.bay);
    };
    $('scrub').oninput = e => {
      if (running && job?.kind === 'robot') return;
      running = false;
      cancelAnimationFrame(timelineId);
      scene?.setRobot();
      scene?.setPlacement();
      scene?.setRoute([startPoint, ...frames[night]]);
      frameIndex = -1;
      scanAt(Number((e.target as HTMLInputElement).value));
    };
  }
  $('night').onchange = e => {
    night = (e.target as HTMLSelectElement).value as Night;
    if (controller) return;
    running = false;
    cancelAnimationFrame(timelineId);
    scene?.setRobot();
    scene?.setPlacement();
    scene?.setDrone();
    scene?.setRoute([startPoint, ...frames[night]]);
    const scrub = $<HTMLInputElement>('scrub');
    scrub.value = '0';
    scrub.disabled = false;
    $('scan-time').textContent = '00.0 s';
    $('scan-tag').textContent = 'READY';
    $('run-state').textContent = 'READY';
    $('run-state').className = 'tag';
    $('steps').innerHTML = '<p>Run a robot to see its evidence-linked verdict.</p>';
    renderEvidence();
  };
  $<HTMLButtonElement>('scan').disabled = $<HTMLButtonElement>('run').disabled = true;
  session = await connectSession(site, [...previous, ...current].map(frame => frame.id), receive, state => { $('connection').textContent = state; });
  $('scan').onclick = () => void start('scan');
  $('run').onclick = () => void start('robot');
  $<HTMLButtonElement>('scan').disabled = $<HTMLButtonElement>('run').disabled = false;
  if (!controller) {
    captured = await session.captures();
    renderEvidence();
  }
}

void main().catch((error: unknown) => showStatus(error instanceof Error ? error.message : 'Could not load Shelfscan'));
