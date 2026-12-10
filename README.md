# Shelfscan

A supermarket world model for testing restock tasks against drone observations. Built for Supabase Builder Day London. See the [hackathon report](HACKATHON.md) for the demo and what is simulated.

## Run the demo, no keys required

```sh
npm ci
npm run dev
```

Open the dashboard at the printed URL (typically http://localhost:5173), or open `/controller` in a second tab. Both default to the three-table **Event Hall**. Use `?site=hall` or `?site=store` on either route to choose the site explicitly. Local mode syncs tabs on the **same origin, browser and site**, not separate devices. The 3D twin uses a JSON layout; each scan is a timed JSONL replay with synthetic evidence. The model does not reconstruct geometry from images.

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

## Optional: capture an Android frame on Zak's laptop

Zak pilots normally in DJI Fly on his USB-connected phone. Where authorized, Devin Local Hands can run the **read-only** capture script on the approved laptop. The script does not send taps or flight commands; dry run is the default. Capture and upload are separate so the operator can crop or remove sensitive content first.

```sh
python3 drone/capture.py --bay T-02
python3 drone/capture.py --bay T-02 --capture t-02.png
# After reviewing the image, with SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY set locally:
python3 drone/capture.py --bay T-02 --upload t-02-reviewed.png
```

Use `--site store --bay A3-2` for the original supermarket. The capture appears as supplemental evidence when the dashboard reloads. It does not relabel stock, replace verdict evidence, or rebuild the world model.

## Checks and attribution

`npm run typecheck` · `npm test` · `npm run build`

The Three.js scene adapts Zak's Sentinel Spatial [integration dashboard](https://github.com/Zakee47/sentinel-spatial/tree/integration/dashboard) (orbit controls, scene and drone primitives, projected labels, recorded replay pattern). [Morpheus](https://github.com/bede-lau/Morpheus) inspired the scan → world model → robot rollout sequence; no Morpheus source or assets were copied.
