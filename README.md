# Shelfscan

A supermarket world model for testing restock tasks against drone observations. Built for Supabase Builder Day London. See the [hackathon report](HACKATHON.md) for the demo and what is simulated.

## Run the demo, no keys required

```sh
npm ci
npm run dev
```

Open the dashboard at the printed URL (typically http://localhost:5173), or open `/controller` in a second tab. Both default to the three-table **Event Hall**. Use `?site=hall` or `?site=store` on either route to choose the site explicitly. Local mode syncs tabs on the **same origin, browser and site**, not separate devices. The seeded 3D twin uses a JSON layout; each scan is a timed JSONL replay with synthetic evidence.

1. Replay **Tonight** and scrub the timeline. Select a bay on the model or using its button.
2. Turn on **Highlight changes**. T-02 has a new granola gap; T-03 has a misplaced tea box.
3. Run **Humanoid → T-02**, then **Restock cart → T-02**. The humanoid passes; the cart does not clear the modelled approach. Click **Frame T-02** from any resolved step to see the input. This is a deterministic task check, not a physics or safety assessment.

In the supermarket (`?site=store`), **Highlight changes** shows that A3-2 was stocked last night and is now empty. Run **Humanoid → A3-2**, then **Restock cart → A3-2**. The humanoid preset places the parcel; the cart cannot reach that shelf. Open **Frame A3-2** for the scan input and **MuJoCo frame** for a simulator checkpoint. Try **Restock cart → A2-1** for a chassis collision in the narrower aisle.

## Regenerate the MuJoCo rollouts

```sh
python3 -m venv "$HOME/.shelfscan-mujoco"
"$HOME/.shelfscan-mujoco/bin/pip" install -r scripts/mujoco-requirements.txt
MUJOCO_GL=egl "$HOME/.shelfscan-mujoco/bin/python" scripts/mujoco_rollouts.py
```

The browser replays 48 checked-in MuJoCo trials (two scans × 12 bays × two robot presets), so no Python backend is needed on the deployed site. Refresh the generated verdicts, chassis trajectories, and checkpoint images after changing the store, scan observations, or presets. The simulator uses simplified mobile-lift robots: it checks chassis contact, measured gripper height, occupancy derived from the observation, and whether the released parcel settles on the target deck. It does not infer stock from images or validate a physical robot's safety.

## Enable phone-to-laptop sync

1. In a disposable Supabase demo project, apply all [migrations](supabase/migrations) in order with `supabase db push` or the SQL Editor. Enable **anonymous sign-ins** in Authentication settings.
2. Copy `.env.example` to `.env.local`; set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the public anon/publishable key). To seed, set `SUPABASE_SERVICE_ROLE_KEY` in your **local** shell, then run `npm run seed`. Never set a Vite-prefixed service key or add it to Vercel.
3. Deploy with Vercel's **Vite** preset, build command `npm run build`, and output `dist`. Set the two public Vite variables for the deployment and redeploy. The rewrite in `vercel.json` serves `/controller`. Open that route on Android and the root on a big screen.

Supabase stores both sites, their baseline scans, frame metadata, robot runs and verdicts. Rerun `npm run seed` after regenerating the MuJoCo rollouts so new supermarket runs store the same verdicts the dashboard replays. Postgres Realtime delivers commands across screens on the same site; it does not send physical flight controls. Authenticated viewers can access both demo sites, including anonymous users; **do not upload nonpublic images or personal data**. The frame bucket is private by default but demo users can request signed links.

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

Click **Preview event space** in the Event Hall twin to see an approximate 91 m² layout traced from the supplied [event space plan](public/event-space-plan.jpg). The kitchenette and breakout area are excluded. No API key is needed for this preview.

To estimate a layout from reviewed orbit frames, use a local Node.js 22.18+ shell. Set `DEVIN_API_KEY` to a Devin API key with session access. Use up to six JPG, PNG or WebP frames (2 MiB max each) from different angles; an optional floor plan improves orientation and scale. Only include images you are authorized to send to the selected provider.

```sh
node scripts/generate-layout.mjs --floor-plan public/event-space-plan.jpg --area 91 orbit1.jpg orbit2.jpg > hall-layout.json
```

The script defaults to Devin when `DEVIN_API_KEY` is set. It uses the v3 API and resolves an organization-scoped key's organization automatically. For an enterprise-scoped key, set `DEVIN_ORG_ID` to the target organization ID from **Settings > Devin API**. It prints the session URL to stderr and waits up to 15 minutes for structured output. To use Gemini instead, set `GEMINI_API_KEY` and pass `--backend gemini`; Gemini is also the default if no Devin API key is set.

The floor plan and known area are optional for other venues. You can also pass the plan alone. On the Event Hall dashboard, choose **Import layout JSON** and select the resulting file. The model estimates placement and dimensions; it does not reconstruct a mesh or survey the room. Layouts are previews only: they do not change scan evidence, robot verdicts or the database.

## Checks and attribution

`npm run typecheck` · `npm test` · `npm run build`

The Three.js scene adapts Zak's Sentinel Spatial [integration dashboard](https://github.com/Zakee47/sentinel-spatial/tree/integration/dashboard) (orbit controls, scene and drone primitives, projected labels, recorded replay pattern). [Morpheus](https://github.com/bede-lau/Morpheus) inspired the scan → world model → robot rollout sequence; no Morpheus source or assets were copied.
