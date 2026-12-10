import { execFile } from 'node:child_process';
import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import { createMission } from './drone/mission';

const clipDir = resolve('captures');
const clipName = /^[\w.-]+\.(mp4|mkv|webm|mov)$/i;
const loopback = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const adbArgs = (...args: string[]) => [...(process.env.ANDROID_SERIAL ? ['-s', process.env.ANDROID_SERIAL] : []), ...args];

function adb(args: string[], encoding: 'buffer' | 'utf8') {
  return new Promise<Buffer | string>((done, fail) => execFile('adb', adbArgs(...args), {
    encoding, timeout: 15000, maxBuffer: 16 * 1024 * 1024,
  }, (error, stdout) => error ? fail(error) : done(stdout)));
}

function json(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

function body(req: IncomingMessage) {
  return new Promise<unknown>((done, fail) => {
    let data = '';
    req.on('data', chunk => { data += chunk; if (data.length > 65536) req.destroy(); });
    req.on('end', () => { try { done(data ? JSON.parse(data) : {}); } catch (error) { fail(error); } });
  });
}

// Bridge to the USB phone running DJI Fly: screen reads, recordings and the autonomous scan mission.
function neoBridge(): Plugin {
  return {
    name: 'shelfscan-neo-bridge',
    configureServer(server) {
      const mission = createMission(clipDir, adbArgs);
      server.middlewares.use('/captures', (_req: IncomingMessage, res: ServerResponse) => json(res, 404, { error: 'Recordings are served through /api/neo/clips.' }));
      server.middlewares.use('/api/neo', async (req: IncomingMessage, res: ServerResponse) => {
        if (!loopback.has(req.socket.remoteAddress ?? '') && process.env.SHELFSCAN_NEO_LAN !== '1')
          return json(res, 403, { error: 'Neo bridge only answers on this laptop (localhost).' });
        const path = (req.url ?? '/').split('?')[0];
        try {
          if (path.startsWith('/mission')) {
            if (req.method === 'GET') return json(res, 200, mission.status());
            const origin = req.headers.origin;
            if (req.method !== 'POST' || (!loopback.has(req.socket.remoteAddress ?? '') && !(path === '/mission/abort' && ['flying', 'aborting', 'failed'].includes(mission.status().state))) || req.headers['x-shelfscan'] !== '1' || (origin && origin !== `http://${req.headers.host}`))
              return json(res, 403, { error: 'Flight commands only come from the Shelfscan page on this laptop.' });
            if (path === '/mission/start') { mission.start(((await body(req)) as { preflight?: unknown }).preflight); return json(res, 200, mission.status()); }
            if (path === '/mission/abort') { void mission.abort(); return json(res, 200, mission.status()); }
            if (path === '/mission/calibration') { mission.saveCalibration(await body(req) as Parameters<typeof mission.saveCalibration>[0]); return json(res, 200, mission.status()); }
          }
          if (path === '/status') {
            const out = String(await adb(['devices'], 'utf8').catch(() => ''));
            const devices = out.split('\n').slice(1).map(line => line.trim().split(/\s+/)).filter(([id, state]) => id && state === 'device').map(([id]) => id);
            return json(res, 200, { adb: out !== '', devices });
          }
          if (path === '/frame') {
            const png = await adb(['exec-out', 'screencap', '-p'], 'buffer') as Buffer;
            if (!png.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return json(res, 502, { error: 'ADB did not return a PNG. Is the phone unlocked?' });
            res.setHeader('Content-Type', 'image/png');
            res.setHeader('Cache-Control', 'no-store');
            return res.end(png);
          }
          if (path === '/clips') {
            let names: string[] = [];
            try { names = readdirSync(clipDir).filter(name => clipName.test(name)); } catch { /* No recordings yet. */ }
            names.sort((a, b) => statSync(join(clipDir, b)).mtimeMs - statSync(join(clipDir, a)).mtimeMs);
            return json(res, 200, { clips: names });
          }
          const clip = decodeURIComponent(path.replace(/^\/clips\//, ''));
          if (path.startsWith('/clips/') && clipName.test(clip)) {
            const file = join(clipDir, clip);
            if (!existsSync(file)) return json(res, 404, { error: `No clip ${clip} in captures/.` });
            const size = statSync(file).size;
            const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '') ?? [];
            const start = from ? Number(from) : to ? Math.max(0, size - Number(to)) : 0;
            const end = from && to ? Math.min(Number(to), size - 1) : size - 1;
            res.statusCode = req.headers.range ? 206 : 200;
            res.setHeader('Accept-Ranges', 'bytes');
            res.setHeader('Content-Type', clip.endsWith('.webm') ? 'video/webm' : 'video/mp4');
            res.setHeader('Content-Length', String(end - start + 1));
            if (req.headers.range) res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
            const stream = createReadStream(file, { start, end }).on('error', () => res.destroy());
            res.on('close', () => stream.destroy());
            return stream.pipe(res);
          }
          return json(res, 404, { error: 'Unknown Neo bridge route' });
        } catch (error) {
          return json(res, path.startsWith('/mission') ? 409 : 502, { error: error instanceof Error ? error.message : 'ADB failed' });
        }
      });
    },
  };
}

export default defineConfig({ plugins: [neoBridge()] });
