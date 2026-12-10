# Shelfscan

A supermarket world model for testing restock tasks against drone observations. Built for Supabase Builder Day London. See the [hackathon report](HACKATHON.md) for the demo and what is simulated.

## Run the demo, no keys required

```sh
npm ci
npm run dev
```

Open the dashboard at the printed URL (typically http://localhost:5173), or add `/controller` in a second tab. Local mode syncs tabs on the **same origin and browser**, not separate devices. The 3D twin uses the JSON store layout; each scan is a timed JSONL replay with synthetic shelf evidence. The model does not reconstruct geometry from images.

1. Replay **Tonight** and scrub the timeline. Select a bay on the model or using its button.
2. Turn on **Highlight changes**. A3-2 was stocked last night and is now empty.
3. Run **Humanoid → A3-2**, then **Restock cart → A3-2**. The humanoid passes; the cart cannot reach that shelf. Click **Frame A3-2** from any resolved step to see the input. This is a deterministic task check, not a physics or safety assessment.

## Enable phone-to-laptop sync

1. In a disposable Supabase demo project, apply [the migration](supabase/migrations/202612100001_shelfscan.sql) with `supabase db push` or the SQL Editor. Enable **anonymous sign-ins** in Authentication settings.
2. Copy `.env.example` to `.env.local`; set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the public anon/publishable key). To seed, set `SUPABASE_SERVICE_ROLE_KEY` in your **local** shell, then run `npm run seed`. Never set a Vite-prefixed service key or add it to Vercel.
3. Deploy with Vercel's **Vite** preset, build command `npm run build`, and output `dist`. Set the two public Vite variables for the deployment and redeploy. The rewrite in `vercel.json` serves `/controller`. Open that route on Android and the root on a big screen.

Supabase stores the two baseline scans, frame metadata, robot runs and their verdicts. Postgres Realtime delivers commands across screens; it does not send physical flight controls. Authenticated viewers share one demo room, including anonymous users; **do not upload nonpublic images or personal data**. The frame bucket is private by default but demo users can request signed links.

## Real DJI Neo 2 footage (laptop + phone over USB)

Real footage is always labelled **REAL · DJI NEO 2** (blue); seeded shelf data stays **SIMULATED** (amber). Shelfscan only reads the phone screen. It never sends taps or flight commands, and you fly the drone in DJI Fly.

One-time setup: install `adb` and scrcpy 2.x (`brew install scrcpy android-platform-tools` or `sudo apt install scrcpy adb`), enable USB debugging on the phone, plug it in and accept the prompt. `adb devices` should list the phone as `device`.

1. Start the app on the laptop: `npm ci && npm run dev`, open http://localhost:5173. The **Drone footage** panel shows `● USB phone <serial>` when the phone is found.
2. Open DJI Fly's live camera view, then run `bash drone/record.sh`. A view-only mirror opens and records to `captures/neo-<time>.mp4`.
3. Fly one slow loop around the room by hand, or start DJI's own Circle QuickShot yourself. Stop the recording with Ctrl+C.
4. In **Drone footage**, choose the clip from **Recorded on this laptop**. Shelfscan samples 12 frames and hangs them on a ring around the twin in filming order.
5. Optional: click a frame or scrub the video, select a bay, then **Attach frame to <bay>** to show that real frame as the bay's evidence. **Show simulated** switches back. Verdicts and stock states still use the simulated scan.

**Fallbacks:** **Grab live frame (USB)** adds the phone's current screen without recording. **Upload clip or photo** takes any H.264 MP4 or image, such as a clip downloaded from DJI Fly. Upload also works on the hosted preview; recordings and live grabs need `npm run dev` on the laptop. Footage is stored in that browser only (**Clear real footage** removes it). The USB bridge only answers localhost; set `SHELFSCAN_NEO_LAN=1` to allow other devices and `ANDROID_SERIAL` to pick a phone.

## Optional: capture an Android frame on Zak's laptop

Zak pilots normally in DJI Fly on his USB-connected phone. Where authorized, Devin Local Hands can run the **read-only** capture script on the approved laptop. The script does not send taps or flight commands; dry run is the default. Capture and upload are separate so the operator can crop or remove sensitive content first.

```sh
python3 drone/capture.py --bay A3-2
python3 drone/capture.py --bay A3-2 --capture a3-2.png
# After reviewing the image, with SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY set locally:
python3 drone/capture.py --bay A3-2 --upload a3-2-reviewed.png
```

The capture appears as supplemental evidence when the dashboard reloads. It does not relabel stock, replace verdict evidence, or rebuild the world model.

## Checks and attribution

`npm run typecheck` · `npm test` · `npm run build`

The Three.js scene adapts Zak's Sentinel Spatial [integration dashboard](https://github.com/Zakee47/sentinel-spatial/tree/integration/dashboard) (orbit controls, scene and drone primitives, projected labels, recorded replay pattern). [Morpheus](https://github.com/bede-lau/Morpheus) inspired the scan → world model → robot rollout sequence; no Morpheus source or assets were copied.
