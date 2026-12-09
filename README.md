# Gym log

A personal workout logger that runs as a web app on your iPhone. It works offline, keeps all data on the phone (IndexedDB) and needs no account or server.

## What it does
- **Week view** (home): this week's gym workouts and activities, today highlighted. Swipe or use ‹ › to change weeks.
- **Your program**: Full Body 1, 2 and 3, done in order on any days. "Next up" always shows the next one.
- **Set logging**: each exercise shows its set and rep range. Last session's weight and reps appear as grey numbers. Tap **✓ Log set** to save them as they are, or change them with − / + first. Every set is saved the moment you tap ✓.
- **Rest timer** starts after each set (90 s for big lifts, 60 s for the rest). Supersets go straight to the partner exercise, then rest.
- **Swap** any exercise for one with the same movement and muscles, filtered by the equipment you have. Choose "this session only" or "keep in program".
- **Activities** (running, bouldering, skiing…): type + day + optional time.
- **Backup**: Settings → Export JSON / Import JSON.

## Weight conventions
- Dumbbell exercises with two dumbbells: log the **total of both dumbbells**.
- Single-arm row: the one dumbbell.
- Lunges / single-arm work: reps are **per leg / per arm** (shown under the reps field).
- Bodyweight exercises: log **added** kg (0 = bodyweight; minus = assisted).

## Run locally
```
npm install
npm run dev      # dev server
npm test         # data-safety tests
npm run build    # production build in dist/
```

## Deploy (free)
Pushing to `main` runs `.github/workflows/deploy.yml`, which tests, builds and publishes to GitHub Pages.
One-time setup: repo **Settings → Pages → Source: GitHub Actions**. GitHub Pages is free for public repos (private repos need a paid plan). The code contains no personal data: your logs stay on your phone.

## Install on iPhone
1. Open the Pages URL in **Safari**.
2. Share → **Add to Home Screen**.
3. Always open it from the home screen icon. That's what keeps its storage safe on iOS.
4. Export a backup now and then (Settings → Export JSON → Save to Files / iCloud Drive).

## Data safety notes
- Schema changes must add a new `db.version(n)` with an upgrade in `src/db.js`. Never edit an existing version.
- Import merges by id, so importing the same file twice never duplicates.
