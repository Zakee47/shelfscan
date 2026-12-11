<h1 align="center">Shelfscan</h1>

<p align="center">
  <b>Replay the aisle. Find the gap. See which robot can reach it.</b><br>
  <sub>Drone observations → digital twin → evidence-linked MuJoCo trials · Supabase Builder Day London</sub>
</p>

<p align="center"><a href="https://shelfscan-orpin.vercel.app/"><b>Open the live demo</b></a> · <a href="HACKATHON.md">Hackathon report</a></p>

![Shelfscan's supermarket digital twin, scan evidence, and nightly comparison](docs/readme/overview.jpg)

## ▍The problem

A camera can show that a shelf is empty. It doesn't tell you whether a cart can navigate the aisle or a humanoid can reach the shelf. Shelfscan puts the scan evidence, stock change, and robot verdict in the same workspace so you can inspect the reason, not just the result.

```mermaid
flowchart LR
    A["Timed scan replay"] --> B["Select a bay in the digital twin"]
    B --> C["Evidence and nightly stock diff"]
    B --> D["Choose humanoid or restock cart"]
    D --> E["Replay a recorded MuJoCo trial"]
    E --> F["Verdict and simulator frame"]
```

## ▍The demo

![A scan replays around the supermarket model in the actual Shelfscan dashboard](docs/readme/demo.gif)

The capture uses the seeded supermarket: its stock observations are simulated and its robot trials are prerecorded. It's not flying a drone or commanding a robot.

## ▍Run it, no keys required

```sh
npm ci
npm run dev
```

Open the dashboard at the printed URL (typically http://localhost:5173), or open `/controller` in a second tab. Both default to the three-table **Event Hall**. Use `?site=hall` or `?site=store` on either route to choose the site explicitly. Local mode syncs tabs on the **same origin, browser and site**, not separate devices. The seeded 3D twin uses a JSON layout; each scan is a timed JSONL replay with synthetic evidence.

1. Replay **Tonight** and scrub the timeline. Select a bay on the model or using its button.
2. Turn on **Highlight changes**. T-02 has a new granola gap; T-03 has a misplaced tea box.
3. Run **Humanoid → T-02**, then **Restock cart → T-02**. In MuJoCo, the humanoid places the parcel; the cart hits the edge of the modelled approach. Open **Frame T-02** for the scan input and **MuJoCo frame** for a simulator checkpoint.

In the supermarket (`?site=store`), **Highlight changes** shows that A3-2 was stocked last night and is now empty. Run **Humanoid → A3-2**, then **Restock cart → A3-2**. The humanoid preset places the parcel; the cart cannot reach that shelf. Open **Frame A3-2** for the scan input and **MuJoCo frame** for a simulator checkpoint. Try **Restock cart → A2-1** for a chassis collision in the narrower aisle.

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

## Checks and attribution

`npm run typecheck` · `npm test` · `npm run build`

The Three.js scene adapts Zak's Sentinel Spatial [integration dashboard](https://github.com/Zakee47/sentinel-spatial/tree/integration/dashboard) (orbit controls, scene and drone primitives, projected labels, recorded replay pattern). [Morpheus](https://github.com/bede-lau/Morpheus) inspired the scan → world model → robot rollout sequence; no Morpheus source or assets were copied.
