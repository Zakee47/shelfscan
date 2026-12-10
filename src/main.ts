import { eventSpaceLayout } from './event-space';
import { parseHallLayout, type HallLayout } from './layout';
import {
  changedBays, labels, parseReplay, pointOnPath, resolveSite, robotPath, robots, rolloutEngine, states, stepDuration, verdict,
  type Frame, type Job, type Night, type Point, type Robot, type Step,
} from './model';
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
    <div class="intro"><div><div class="eyebrow"><i></i> ${site.key === 'hall' ? 'SUPERMARKET DEMO' : 'SUPERMARKET WORLD MODEL'} / SITE ${site.code}</div><h1>${site.name}<span>.</span></h1>
      <p class="subtitle">Drone scan replay, stock changes and evidence-linked robot trials.</p>${siteLinks}</div><span class="tag sim-tag">◈ &nbsp; SIMULATION DATA</span></div>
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
          <button id="event-space-layout" class="primary" type="button">Preview event space</button>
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
          <img id="frame" alt="" width="620" height="350"/>
          <div class="evidence-meta"><div><strong id="bay-title"></strong><span id="bay-meta"></span></div><a id="frame-link" class="outline" target="_blank" rel="noopener">Open ↗</a></div>
          <div class="change-card"><span class="eyebrow">NIGHTLY RESCAN</span><p id="bay-diff"></p><div id="changed-bays"></div></div>
        </div>
      </aside>
    </div>
    <section class="panel rollout">
      <div class="panel-heading"><div><div class="eyebrow">WORLD MODEL / TASK RUNNER</div><h2>Robot rollout</h2></div><div class="rollout-tags"><span class="tag sim-tag" ${isHall ? '' : `title="${rolloutEngine}"`}>${isHall ? 'Rule-based' : 'MuJoCo sim'}</span><span id="run-state" class="tag">READY</span></div></div>
      <div class="rollout-controls">${selectMarkup}<button id="run" class="primary">▶ Run task</button></div>
      <div id="steps" class="steps"><p>${isHall ? 'Compare two robots on the same restock task.' : 'Replay a recorded MuJoCo trial.'} Each verdict links to the scan observation.</p></div>
    </section>
    <p id="status" class="status" role="status"></p>
    <footer><span>SHELFSCAN / ${site.name.toUpperCase()}</span><span>Seeded geometry and synthetic imagery · Not a flight or safety assessment</span></footer>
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
  const path = captured.get(frame.id) ?? frame.path;
  $('bay-state').textContent = states[frame.state];
  $('bay-state').className = `tag ${frame.state}`;
  const image = $<HTMLImageElement>('frame');
  if (image.getAttribute('src') !== path) image.src = path;
  image.alt = `${captured.has(frame.id) ? 'Supplemental capture' : 'Synthetic scan'} · ${bay.id} · ${bay.product}`;
  $<HTMLAnchorElement>('frame-link').href = path;
  $('bay-title').textContent = `${bay.id} / ${bay.product}`;
  $('bay-meta').textContent = captured.has(frame.id) ? 'Supplemental capture · verdicts use seeded observations' : `${labels[night]} · T+${(frame.t / 1000).toFixed(2)}s · target ${bay.height.toFixed(2)} m`;
  $('bay-diff').textContent = changed.has(selected) ? `${states[comparison.state]} → ${states[latest.state]}` : 'No stock-state change at this bay.';
  $('changed-bays').innerHTML = [...changed].map(id => `<button class="bay ${id === selected ? 'active' : ''}" data-bay="${id}">${id}</button>`).join('');
  $('coverage').textContent = `${frames[night].length} / ${bays.length}`;
  $('gaps').textContent = String(frames[night].filter(f => f.state === 'gap').length).padStart(2, '0');
  $('changes').textContent = String(changed.size).padStart(2, '0');
  $('bay-strip').innerHTML = bays.map(b => {
    const state = frames[night].find(f => f.bay === b.id)!.state;
    return `<button class="bay ${state} ${selected === b.id ? 'active' : ''}" data-bay="${b.id}" aria-pressed="${selected === b.id}">${b.id}</button>`;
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
      <p>${completed ? step.detail : i === active ? isHall ? 'Checking the hall model…' : 'Replaying MuJoCo…' : 'Waiting for previous step.'}</p>
      ${completed ? `<div class="step-frames"><a href="${frame.path}" target="_blank" rel="noopener">
        <img src="${frame.path}" alt="" width="384" height="216">↗ Frame ${frame.bay}</a>
        ${step.simFrame ? `<a href="${step.simFrame}" target="_blank" rel="noopener">
          <img src="${step.simFrame}" alt="" width="384" height="216">↗ MuJoCo frame</a>` : ''}
      </div>` : ''}</div>`;
  }).join('');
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
    if ($('baseline-tools').hidden) showLayoutPreview();
    selectBay(next.bay);
    $<HTMLSelectElement>('robot').value = next.robot;
    const bay = bays.find(b => b.id === next.bay)!;
    const frame = observeFrame();
    steps = verdict(bay, frame, next.robot, site);
    route = robotPath(frame, next.robot, site);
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
