const scenes = [
  { label: '01 / FLY', title: 'A drone scans the real store', caption: 'A scan recording (Neo 2 flight or phone walk) is sampled into timestamped frames, one per table.' },
  { label: '02 / MODEL', title: 'Gemini builds the world model', caption: 'Frames and floor plan become a 3D twin; gaps are flagged.' },
  { label: '03 / TEST', title: 'Robots are tested in the twin', caption: 'MuJoCo rollouts try the task before a robot sets foot inside.' },
  { label: '04 / LIVE', title: 'Verdicts stream live via Supabase', caption: 'Every pass or fail links back to the frame that proves it.' },
];
const SCENE_MS = 4500;

const shelves = (cls: string) => [0, 1, 2, 3].map(i =>
  `<rect class="${cls}" style="--i:${i}" x="${150 + i * 140}" y="70" width="70" height="170" rx="6"/>`).join('');

const droneSvg = `<g class="reel-drone"><path class="reel-cone" d="M0 18 L-46 120 H46 Z"/>
  <g stroke="#9fb4bf" stroke-width="4" stroke-linecap="round"><line x1="0" y1="6" x2="-34" y2="-12"/><line x1="0" y1="6" x2="34" y2="-12"/><line x1="0" y1="6" x2="-34" y2="22"/><line x1="0" y1="6" x2="34" y2="22"/></g>
  <g class="reel-rotors" fill="#72e5c5"><ellipse cx="-34" cy="-12" rx="18" ry="3"/><ellipse cx="34" cy="-12" rx="18" ry="3"/><ellipse cx="-34" cy="22" rx="18" ry="3"/><ellipse cx="34" cy="22" rx="18" ry="3"/></g>
  <rect x="-20" y="-6" width="40" height="22" rx="8" fill="#ecf4f5"/><circle cx="0" cy="18" r="4" fill="#72e5c5"/></g>`;

const sceneSvg = [
  `<svg viewBox="0 0 800 300"><rect class="rec-window" x="30" y="20" width="360" height="200" rx="10"/>
    ${[0, 1, 2].map(i => `<rect class="reel-shelf" x="${80 + i * 105}" y="70" width="55" height="120" rx="4"/>`).join('')}
    <rect class="rec-sweep" x="30" y="20" width="60" height="200"/>
    <circle class="rec-dot" cx="52" cy="40" r="6"/><text class="rec-text" x="64" y="45">REC · SCAN RECORDING → FRAMES</text>
    <text class="rec-text rec-time" x="372" y="210">00:00 → 00:04</text>
    <rect class="rec-track" x="30" y="240" width="360" height="8" rx="4"/><rect class="rec-progress" x="30" y="240" width="360" height="8" rx="4"/>
    ${[0, 1, 2].map(i => `<g class="rec-tick" style="--i:${i}"><line x1="${120 + i * 90}" y1="232" x2="${120 + i * 90}" y2="256"/><text x="${120 + i * 90}" y="274">0:0${i + 1}.${[1, 5, 3][i]}</text></g>`).join('')}
    ${[0, 1, 2].map(i => `<g class="rec-shot" style="--i:${i};--dx:${-310 + i * 0}px"><rect x="430" y="${20 + i * 88}" width="112" height="76" rx="6"/><image href="/evidence/hall-current-T-0${i + 1}.svg" x="434" y="${24 + i * 88}" width="104" height="68" preserveAspectRatio="xMidYMid slice"/><text x="556" y="${52 + i * 88}">FRAME @ 0:0${i + 1}.${[1, 5, 3][i]}</text><text class="sub" x="556" y="${70 + i * 88}">TABLE T-0${i + 1} · extracted</text></g>`).join('')}
    </svg>`,
  `<svg viewBox="0 0 800 300"><path class="reel-floor" d="M100 250 L400 290 L700 250 L400 210 Z"/>
    ${[0, 1, 2, 3].map(i => `<g class="reel-build" style="--i:${i}"><rect x="${170 + i * 130}" y="110" width="60" height="120" rx="4"/>${i === 2 ? `<rect class="reel-gap" x="${178 + i * 130}" y="150" width="44" height="26" rx="3"/>` : ''}</g>`).join('')}
    ${Array.from({ length: 18 }, (_, i) => `<circle class="reel-point" style="--i:${i};--x:${(i * 53) % 600 - 300}px;--y:${(i * 37) % 180 - 120}px" cx="400" cy="170" r="4"/>`).join('')}
    <text class="reel-tag" x="400" y="60">GEMINI LAYOUT · 1 GAP FOUND</text></svg>`,
  `<svg viewBox="0 0 800 300">${shelves('reel-shelf dim')}
    <path class="reel-path" d="M80 270 H520 V140"/>
    <g class="reel-robot"><rect x="-26" y="-18" width="52" height="30" rx="6" fill="#ffc570"/><circle cx="-14" cy="16" r="7" fill="#9fb4bf"/><circle cx="14" cy="16" r="7" fill="#9fb4bf"/></g>
    <g class="reel-check"><circle cx="600" cy="110" r="34"/><path d="M584 110 l11 11 l22 -22"/></g>
    <text class="reel-tag" x="400" y="40">MUJOCO ROLLOUT · HUMANOID · T-02</text></svg>`,
  `<svg viewBox="0 0 800 300"><rect class="reel-device" x="60" y="70" width="90" height="160" rx="14"/><rect class="reel-device" x="560" y="60" width="200" height="140" rx="10"/>
    <text class="reel-small" x="105" y="250">PHONE</text><text class="reel-small" x="660" y="225">DASHBOARD</text>
    <g class="reel-hub"><circle cx="355" cy="150" r="46"/><text x="355" y="156">SUPABASE</text></g>
    <path class="reel-wire" d="M150 150 H309"/><path class="reel-wire" d="M401 150 H560"/>
    ${[0, 1, 2].map(i => `<circle class="reel-packet" style="--i:${i}" cx="0" cy="150" r="7"/>`).join('')}
    ${['PASS · humanoid · T-02', 'FAIL · cart · T-02', 'GAP · granola · T-02'].map((t, i) => `<g class="reel-card" style="--i:${i}"><rect x="575" y="${72 + i * 40}" width="170" height="30" rx="6"/><text x="585" y="${92 + i * 40}">${t}</text></g>`).join('')}</svg>`,
];

export const demoReelMarkup = `<div class="reel" id="reel">
  <div class="reel-stage">${sceneSvg.map((svg, i) => `<div class="reel-scene" data-scene="${i}">${svg}</div>`).join('')}
    <div class="reel-caption"><small id="reel-label"></small><b id="reel-title"></b><span id="reel-text"></span></div></div>
  <div class="reel-controls"><button id="reel-play" class="outline" type="button" aria-label="Pause demo">❚❚</button>
    ${scenes.map((s, i) => `<button class="reel-chip" type="button" data-jump="${i}"><i></i>${s.label}</button>`).join('')}</div>
</div>`;

export function startDemoReel() {
  const root = document.getElementById('reel');
  if (!root) return;
  let index = -1, startedAt = performance.now(), paused = false, pausedAt = 0;
  const chips = [...root.querySelectorAll<HTMLButtonElement>('.reel-chip')];
  const views = [...root.querySelectorAll<HTMLElement>('.reel-scene')];
  const show = (next: number) => {
    index = next;
    views.forEach((v, i) => v.classList.toggle('on', i === next));
    chips.forEach((c, i) => c.classList.toggle('done', i < next));
    const s = scenes[next];
    root.querySelector('#reel-label')!.textContent = s.label;
    root.querySelector('#reel-title')!.textContent = s.title;
    root.querySelector('#reel-text')!.textContent = s.caption;
  };
  const tick = (now: number) => {
    const intro = document.getElementById('intro');
    if (intro?.classList.contains('intro')) {
      const range = intro.scrollHeight - intro.clientHeight;
      const reelTop = (intro.querySelector<HTMLElement>('.scroll-hint')?.offsetTop ?? 0);
      if (range > reelTop + 10) {
        const progress = Math.min(Math.max((intro.scrollTop - reelTop) / (range - reelTop), 0), 0.999);
        startedAt = now - progress * SCENE_MS * scenes.length;
        paused = false;
      }
    }
    const elapsed = (paused ? pausedAt : now) - startedAt;
    const total = SCENE_MS * scenes.length;
    const t = ((elapsed % total) + total) % total;
    const next = Math.floor(t / SCENE_MS);
    if (next !== index) show(next);
    chips.forEach((c, i) => c.style.setProperty('--p', i < next ? '1' : i === next ? String((t % SCENE_MS) / SCENE_MS) : '0'));
    requestAnimationFrame(tick);
  };
  chips.forEach((c, i) => c.onclick = () => { const now = performance.now(); startedAt = (paused ? pausedAt : now) - i * SCENE_MS; index = -1; });
  const play = root.querySelector<HTMLButtonElement>('#reel-play')!;
  play.onclick = () => {
    const now = performance.now();
    if (paused) startedAt += now - pausedAt; else pausedAt = now;
    paused = !paused;
    root.classList.toggle('paused', paused);
    play.textContent = paused ? '▶' : '❚❚';
    play.setAttribute('aria-label', paused ? 'Play demo' : 'Pause demo');
  };
  requestAnimationFrame(tick);
  const intro = document.getElementById('intro');
  const enter = document.getElementById('enter-app');
  if (intro && enter) enter.onclick = () => {
    intro.classList.add('leaving');
    setTimeout(() => { intro.classList.remove('intro', 'leaving'); window.scrollTo(0, 0); }, 600);
  };
}
