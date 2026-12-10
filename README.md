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
3. Run **Humanoid → A3-2**, then **Restock cart → A3-2**. The humanoid preset places the parcel; the cart cannot reach that shelf. Open **Frame A3-2** to see the scan input and **MuJoCo frame** to see a simulator checkpoint. Try **Restock cart → A2-1** for a chassis collision in the narrower aisle.

## Regenerate the MuJoCo rollouts

```sh
python3 -m venv "$HOME/.shelfscan-mujoco"
"$HOME/.shelfscan-mujoco/bin/pip" install -r scripts/mujoco-requirements.txt
MUJOCO_GL=egl "$HOME/.shelfscan-mujoco/bin/python" scripts/mujoco_rollouts.py
```

The browser replays 48 checked-in MuJoCo trials (two scans × 12 bays × two robot presets), so no Python backend is needed on the deployed site. Refresh the generated verdicts, chassis trajectories, and checkpoint images after changing the store, scan observations, or presets. The simulator uses simplified mobile-lift robots: it checks chassis contact, measured gripper height, occupancy derived from the observation, and whether the released parcel settles on the target deck. It does not infer stock from images or validate a physical robot's safety.

## Enable phone-to-laptop sync

1. In a disposable Supabase demo project, apply both [migrations](supabase/migrations) in order with `supabase db push` or the SQL Editor. Enable **anonymous sign-ins** in Authentication settings.
2. Copy `.env.example` to `.env.local`; set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the public anon/publishable key). To seed, set `SUPABASE_SERVICE_ROLE_KEY` in your **local** shell, then run `npm run seed`. Never set a Vite-prefixed service key or add it to Vercel.
3. Deploy with Vercel's **Vite** preset, build command `npm run build`, and output `dist`. Set the two public Vite variables for the deployment and redeploy. The rewrite in `vercel.json` serves `/controller`. Open that route on Android and the root on a big screen.

Supabase stores the two baseline scans, frame metadata, robot runs and their verdicts. Re-run `npm run seed` after regenerating the MuJoCo rollouts so new cloud runs store the same verdicts the dashboard replays. Postgres Realtime delivers commands across screens; it does not send physical flight controls. Authenticated viewers share one demo room, including anonymous users; **do not upload nonpublic images or personal data**. The frame bucket is private by default but demo users can request signed links.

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
