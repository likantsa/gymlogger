# Gym log

A personal workout logger that runs as a web app on your iPhone. It works offline, keeps all data on the phone (IndexedDB) and needs no account or server.

## What it does
- **Week view** (home): this week's gym workouts and activities, today highlighted. Swipe or use ‹ › to change weeks.
- **Your program**: Full Body 1, 2 and 3, done in order on any days (no fixed weekdays). "Next up" always shows the next one in the rotation, so none gets skipped.
- **Customized workout**: "Customize Full Body 3 for today" under Next up starts a one-off version of the suggested workout. Skip, swap or add exercises as you go. It takes that workout's turn (the next one is suggested after it), its sets count in each exercise's history, and your regular workouts never change. Already started the regular one? Exercise list → Change or cancel workout → Customize; logged sets stay.
- **In-season switch** (Settings → Training): new workouts use each exercise's in-season set count (main lifts 2 sets), same weights. Leg extensions, arms, core and add-ons stay at full volume. Change any exercise's in-season sets with its "In-season" button. Workouts already started or done never change. The weekly target shows 2 instead of 3.
- **Add-ons** (snowboard season) at the end of each workout, with the effort target and cue under the name.
- **Timed sets** (side plank): a timer replaces the rep count. Tap Start, 3 s to get in position, it beeps at the target; Stop fills in the seconds, then ✓ Log set.
- **Set logging**: each exercise shows its set and rep range. Last session's weight and reps appear as grey numbers. Tap **✓ Log set** to save them as they are, or change them with − / + first. Every set is saved the moment you tap ✓.
- **Rest timer** starts after each set (90 s for big lifts, 60 s for the rest). Supersets go straight to the partner exercise, then rest.
- **Swap** any exercise for one with the same movement and muscles, filtered by the equipment you have. Choose "this session only" or "keep in program".
- **Activities** (running, bouldering, skiing…): type + day + optional time.
- **Backup**: Settings → Export JSON / Import JSON.

## Weight conventions
- Dumbbell exercises with two dumbbells: log the **total of both dumbbells**.
- Single-arm row: the one dumbbell.
- Lunges / single-arm / per-side work: reps (or seconds) are **per leg / per arm / per side**. One number = one side. It shows as e.g. `12/side` in the log.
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
