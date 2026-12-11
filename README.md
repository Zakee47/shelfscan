<h1 align="center">Shelfscan</h1>

<p align="center">
  <b>Replay a drone scan. See what changed. Test a restock in simulation.</b><br/>
  <sub>A 3D twin for evidence-linked robot trials · built for Supabase Builder Day London.</sub>
</p>

<p align="center">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&amp;logo=typescript&amp;logoColor=white"/>
  <img alt="Vite" src="https://img.shields.io/badge/Vite-646CFF?style=flat-square&amp;logo=vite&amp;logoColor=white"/>
  <img alt="Three.js" src="https://img.shields.io/badge/Three.js-161F2B?style=flat-square&amp;logo=threedotjs&amp;logoColor=white"/>
  <img alt="MuJoCo" src="https://img.shields.io/badge/Physics-MuJoCo-0B3D31?style=flat-square"/>
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-123F32?style=flat-square&amp;logo=supabase&amp;logoColor=white"/>
</p>

<p align="center">
  <img src="docs/assets/hero.svg" width="960" alt="Illustration of the Shelfscan workflow: drone replay, a granola gap, and humanoid versus cart simulation results"/><br/>
  <sub>Animated illustration of the Event Hall workflow, not drone footage.</sub>
</p>

<p align="center">
  <a href="#pipeline">Pipeline</a> ·
  <a href="#demo">Demo</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#regenerate-the-mujoco-rollouts">Simulation</a> ·
  <a href="#enable-phone-to-laptop-sync">Cloud sync</a> ·
  <a href="HACKATHON.md">Hackathon report</a>
</p>

---

## The problem

A missing item tells you where to restock, not whether a robot can get there or reach it. Shelfscan compares two seeded drone scans in a 3D twin of an event hall or supermarket, then replays recorded MuJoCo trials for a humanoid and a restock cart at the selected target. Each verdict links back to the simulated observation and a simulator checkpoint. Optional DJI footage adds visual evidence; it does not determine stock state or change the simulation verdict.

## Pipeline

```mermaid
flowchart LR
    Scan["Seeded scans<br/>Timed JSONL"] --> Diff["Stock diff<br/>Last night vs. tonight"]
    Diff --> Twin["Three.js twin<br/>Select target + robot"]
    Twin --> Replay["Replay recorded<br/>MuJoCo trial"]
    Trials["Offline MuJoCo<br/>Robot trials"] --> Replay
    Replay --> Evidence["Step verdicts<br/>Scan + simulator frames"]

    classDef source fill:#142a35,stroke:#4d7e87,color:#eef7f7
    classDef stage fill:#e9f5f1,stroke:#4d7e87,color:#142a35
    classDef result fill:#93e6cd,stroke:#2f6d60,color:#142a35
    class Scan,Trials source
    class Diff,Twin,Replay stage
    class Evidence result
```

| Stage | What it does | Where to look |
| --- | --- | --- |
| **Observe** | Load timed observations and synthetic evidence frames for each site. | [Event Hall scan](public/hall-current.jsonl) · [Supermarket scan](public/current.jsonl) |
| **Compare** | Identify changed stock states and highlight targets in the 3D twin. | [Stock model](src/model.ts) · [Three.js scene](src/scene.ts) |
| **Simulate** | Generate robot trajectories, step verdicts, and checkpoint images offline. | [MuJoCo runner](scripts/mujoco_rollouts.py) · [Recorded trials](src/mujoco-rollouts.json) |
| **Explain** | Replay the selected trial and show its observation and checkpoint beside each verdict. | [Dashboard](src/main.ts) |
| **Sync (optional)** | Share replay and robot commands across devices on the same site via Supabase Realtime. | [Session adapter](src/session.ts) · [Database migrations](supabase/migrations) |

## Demo

<p align="center">
  <img src="docs/assets/event-hall.webp" width="960" alt="Event Hall dashboard showing the simulated granola gap at T-02 in the 3D twin and scan evidence panel"/><br/>
  <sub>01 · Event Hall in the local app after replaying Tonight and highlighting changes. The stock observations are synthetic.</sub>
</p>

<p align="center">
  <img src="docs/assets/cart-rollout.webp" width="960" alt="Restock cart rollout at T-02 showing a failed approach and links to scan and MuJoCo evidence"/><br/>
  <sub>02 · The local dashboard replaying a recorded MuJoCo verdict: the cart collides on approach at T-02.</sub>
</p>

## Quick start

Use Node.js 22 (the version used in [CI](.github/workflows/ci.yml)). The local demo needs no API keys, database, drone, or Python backend.

```sh
npm ci
npm run dev
```

1. Open the URL printed by Vite (typically `http://localhost:5173`). Choose **Enter the app** and **Return to seeded twin** to leave the Event Hall layout preview.
2. Replay **Tonight**, turn on **Highlight changes**, and select **T-02** to see the granola gap. Select **T-03** to see the misplaced tea box.
3. Under **Robot rollout**, run **Humanoid → T-02**, then **Restock cart → T-02**. In the recorded trials, the humanoid places the parcel and the cart collides on approach. Open **Frame T-02** for the observation and **MuJoCo frame** for the simulator checkpoint.

Use `?site=store` for the supermarket. Compare both robots at **A3-2** (now empty), or try the cart at **A2-1** for a chassis collision in a narrower aisle. Open `/controller?site=hall` or `/controller?site=store` in a second tab; without Supabase, sync works only on the same origin, browser, and site.

```sh
npm run typecheck
npm test
npm run build
```

---

## Regenerate the MuJoCo rollouts

```sh
python3 -m venv "$HOME/.shelfscan-mujoco"
"$HOME/.shelfscan-mujoco/bin/pip" install -r scripts/mujoco-requirements.txt
MUJOCO_GL=egl "$HOME/.shelfscan-mujoco/bin/python" scripts/mujoco_rollouts.py
```

The browser replays 60 checked-in MuJoCo trials (two scans × 15 targets across both sites × two robot presets), so no Python backend is needed on the deployed site. Refresh the generated verdicts, chassis trajectories, and checkpoint images after changing the layout, scan observations, or presets. The simulator uses simplified mobile-lift robots: it checks chassis contact, measured gripper height, occupancy derived from the observation, and whether the released parcel settles on the target table or shelf. It does not infer stock from images or validate a physical robot's safety.

## Enable phone-to-laptop sync

1. In a disposable Supabase demo project, apply all [migrations](supabase/migrations) in order with `supabase db push` or the SQL Editor. Enable **anonymous sign-ins** in Authentication settings.
2. Copy `.env.example` to `.env.local`; set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the public anon/publishable key). To seed, set `SUPABASE_SERVICE_ROLE_KEY` in your **local** shell, then run `npm run seed`. Never set a Vite-prefixed service key or add it to Vercel.
3. Deploy with Vercel's **Vite** preset, build command `npm run build`, and output `dist`. Set the two public Vite variables for the deployment and redeploy. The rewrite in `vercel.json` serves `/controller`. Open that route on Android and the root on a big screen.

Supabase stores both sites, their baseline scans, frame metadata, robot runs and verdicts. For an existing Event Hall deployment with seeded scans, [the hall MuJoCo migration](supabase/migrations/202612100005_event_hall_mujoco.sql) imports the initial hall verdicts. Rerun the seed after regenerating rollouts so future cloud runs store the verdicts the dashboard replays. Postgres Realtime delivers commands across screens on the same site; it does not send physical flight controls. Authenticated viewers can access both demo sites, including anonymous users; **do not upload nonpublic images or personal data**. The frame bucket is private by default but demo users can request signed links.

## Real DJI Neo 2 footage (laptop + phone over USB)

Real footage is always labelled **REAL · DJI NEO 2** (blue); seeded shelf data stays **SIMULATED** (amber). Real frames are visual evidence only; stock states and robot verdicts still come from the simulated scan.

One-time setup: install `adb` and scrcpy 2.x (`brew install scrcpy android-platform-tools` or `sudo apt install scrcpy adb`), enable USB debugging on the phone, plug it in and accept the prompt. `adb devices` should list the phone as `device`. Start the app with `npm ci && npm run dev` and open http://localhost:5173. The **Drone footage** panel shows `● USB phone <serial>`.

### Autonomous scan (Fly scan)

DJI has no SDK for the Neo 2, so Shelfscan taps DJI Fly over adb. It takes off, starts DJI's **Circle** QuickShot around a subject in the middle of the hall, lands, and records the whole flight with scrcpy. It then hangs 12 frames around the twin and runs the robot task.

1. **Calibrate once, with the drone on the ground.** Click **Calibrate DJI Fly**. For each button listed (take off, hold-to-take-off, left stick centre and fully up, gimbal tilt drag start and end, QuickShots, Circle, subject, GO, stop, land, hold-to-land), open DJI Fly by hand so that button is visible, then press **↻ Screen** and click the button in the picture. Use **Skip** for any step your DJI Fly version doesn't need. Calibration only reads the screen and is saved to `captures/neo-calibration.json`. Waits can be tuned there under `"waits"` in seconds; `go` is how long the Circle shot takes (default 40). **Height** (default 3 m, which keeps the whole table layout in frame) sets how long the left stick is held up after take-off, at `"climbRate"` m/s (default 1; check it on the test flight). Tilt the gimbal down so the layout fills the frame, and use the smallest Circle radius.
2. Put the Neo 2 in the middle of the cleared area with DJI Fly on the live view. Tick all five **Pre-flight check** boxes (Fly scan stays disabled until you do, and they reset after each flight), then press **✈ Fly scan**.
3. **ABORT** (or the Esc key on the dashboard) stops the QuickShot and lands. If a tap fails, Shelfscan also lands.

Safety, with an audience: rope off the circle plus about 2 m, or fly in a net cage. Keep one person next to the drone and one on Esc. Use the smallest Circle radius at low height, and do a full test flight before people arrive. If the USB cable comes out, Shelfscan can't land the drone; use DJI Fly on the phone.

### By hand, or from a recorded clip

- `bash drone/record.sh` opens a view-only mirror (`--no-control`) and records to `captures/neo-<time>.mp4` while you fly. Pick the clip from **Recorded on this laptop** when you are done.
- **Grab live frame (USB)** adds the phone's current screen. **Upload clip or photo** takes any H.264 MP4 or image, such as a clip downloaded from DJI Fly. Upload also works on the hosted preview.
- Click a frame, select a bay, then **Attach frame to <bay>** to make it that bay's evidence. **Show simulated** switches back.

Footage is stored in that browser only (**Clear real footage** removes it). The USB bridge only answers localhost, and flight commands only come from the Shelfscan page. `SHELFSCAN_NEO_LAN=1` allows other devices; `ANDROID_SERIAL` picks a phone.

## Optional: capture an Android frame on Zak's laptop

Zak pilots normally in DJI Fly on his USB-connected phone. Where authorized, Devin Local Hands can run the **read-only** capture script on the approved laptop. The script does not send taps or flight commands; dry run is the default. Capture and upload are separate so the operator can crop or remove sensitive content first.

```sh
python3 drone/capture.py --bay T-02
python3 drone/capture.py --bay T-02 --capture t-02.png
# After reviewing the image, with SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY set locally:
python3 drone/capture.py --bay T-02 --upload t-02-reviewed.png
```

Use `--site store --bay A3-2` for the original supermarket. The capture appears as supplemental evidence when the dashboard reloads. Upload does not relabel stock, replace verdict evidence, or rebuild the world model.

## Preview or generate an event layout

The Event Hall twin opens on the Gemini layout estimated from 48 phone video frames and the floor plan. Click **Preview event space** to compare it with the 91 m² layout traced from the supplied [event space plan](public/event-space-plan.jpg), or **Return to seeded twin** for simulated scans and stock evidence. The kitchenette and breakout area are excluded. No API key is needed for these previews.

To estimate a layout from reviewed orbit frames, use a local Node.js 22.18+ shell and set `SHELFSCAN_GEMINI_API_KEY` or `GEMINI_API_KEY`. Use up to six JPG, PNG or WebP frames (2 MiB max each) from different angles; an optional floor plan improves orientation and scale. Only include images you are authorized to send to the selected provider.

```sh
node scripts/generate-layout.mjs --floor-plan public/event-space-plan.jpg --area 91 orbit1.jpg orbit2.jpg > hall-layout.json
```

The script tries `gemini-flash-latest` first when a Gemini key is set, preferring `SHELFSCAN_GEMINI_API_KEY` over `GEMINI_API_KEY`. If it fails or has no key, the script uses Devin when `DEVIN_API_KEY` is configured with session access. Use `--backend gemini` or `--backend devin` to force one provider without fallback. Devin uses its v3 API and resolves an organization-scoped key's organization automatically. For an enterprise-scoped Devin key, set `DEVIN_ORG_ID` to the target organization ID from **Settings > Devin API**. The Devin backend prints the session URL to stderr and waits up to 15 minutes for structured output.

The floor plan and known area are optional for other venues. You can also pass the plan alone. On the Event Hall dashboard, choose **Import layout JSON** and select the resulting file. The model estimates placement and dimensions; it does not reconstruct a mesh or survey the room. Layouts are previews only: they do not change scan evidence, robot verdicts or the database.

## Attribution

The Three.js scene adapts Zak's Sentinel Spatial [integration dashboard](https://github.com/Zakee47/sentinel-spatial/tree/integration/dashboard) (orbit controls, scene and drone primitives, projected labels, recorded replay pattern). [Morpheus](https://github.com/bede-lau/Morpheus) inspired the scan → world model → robot rollout sequence; no Morpheus source or assets were copied.
