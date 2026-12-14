// Antsa's current program: 3 full-body workouts, done in order, any days, ~once a week each.
// repMin/repMax null = "as many reps as possible".
// Rest: 90 s for big compound lifts, 60 s for isolation and core.
// Supersets share a `superset` key: do one set of each back to back, then rest.
// Optional slot fields (added in schema v2):
//   inSeasonSets  sets to do while the In-season switch is on (missing = same as `sets`)
//   seconds       target hold time for timed exercises (e.g. side plank)
//   note          effort target and coaching cue, shown under the exercise name

const s = (slotId, exerciseId, repMin, repMax, rest, extra = {}) => ({
  slotId, exerciseId, sets: 3, repMin, repMax, rest, section: null, superset: null, ...extra,
});

// The program as it was at schema v1. Kept so the v1 -> v2 migration can be tested.
export const TEMPLATES_V1 = [
  {
    id: 'fb1', name: 'Full Body 1', order: 1,
    items: [
      s('fb1-1', 'box-squat-db', 8, 10, 90),
      s('fb1-2', 'db-bench-press', 10, 12, 90),
      s('fb1-3', 'lat-pulldown', 8, 10, 90),
      s('fb1-4', 'db-row-single', 10, 12, 60),
      s('fb1-5', 'db-lateral-raise', 10, 12, 60),
      s('fb1-6', 'leg-extension', 10, 12, 60),
      s('fb1-7', 'reverse-crunch', null, null, 60, { section: 'Core finisher' }),
    ],
  },
  {
    id: 'fb2', name: 'Full Body 2', order: 2,
    items: [
      s('fb2-1', 'db-rdl', 6, 8, 90),
      s('fb2-2', 'push-up-elevated', 10, 12, 60),
      s('fb2-3', 'leg-press-high', 10, 12, 90),
      s('fb2-4', 'ring-row', 12, 15, 60),
      s('fb2-5', 'triceps-pushdown', 12, 15, 60, { section: 'Superset', superset: 'A' }),
      s('fb2-6', 'cable-curl', 12, 15, 60, { section: 'Superset', superset: 'A' }),
    ],
  },
  {
    id: 'fb3', name: 'Full Body 3', order: 3,
    items: [
      s('fb3-1', 'reverse-lunge', 8, 10, 90),
      s('fb3-2', 'lat-pulldown', 8, 10, 90),
      s('fb3-3', 'db-bench-press', 10, 12, 90),
      s('fb3-4', 'seated-cable-row', 10, 12, 60),
      s('fb3-5', 'db-curl', 10, 12, 60),
      s('fb3-6', 'leg-lowering', 12, 15, 60, { section: 'Core finisher' }),
    ],
  },
];

// ---------------------------------------------------------------------------
// v2: in-season set counts + snowboard-season add-ons
// ---------------------------------------------------------------------------

// In-season: "keep the weights, but drop the main lifts to 2 sets". Main lifts = the
// compound lifts (first four of each workout). Leg extensions, arms, core and the
// add-ons keep full volume.
export const IN_SEASON_SETS = {
  'fb1-1': 2, 'fb1-2': 2, 'fb1-3': 2, 'fb1-4': 2,
  'fb2-1': 2, 'fb2-2': 2, 'fb2-3': 2, 'fb2-4': 2,
  'fb3-1': 2, 'fb3-2': 2, 'fb3-3': 2, 'fb3-4': 2,
};

const ADD = 'Add-ons';
const a = (slotId, exerciseId, sets, repMin, repMax, note, extra = {}) => ({
  slotId, exerciseId, sets, repMin, repMax, rest: 60, section: ADD, superset: null, note, ...extra,
});

export const ADDONS = {
  fb1: [
    a('fb1-a1', 'standing-calf-raise', 3, 8, 12, 'RIR 2 · 3 s down, pause at the bottom'),
    a('fb1-a2', 'cable-hip-abduction', 2, 12, 15, 'RIR 2 · slow, no leaning'),
    a('fb1-a3', 'cable-external-rotation', 2, 15, 15, 'RPE 6 · pain 3/10 at most'),
  ],
  fb2: [
    a('fb2-a1', 'box-step-off', 3, 5, 5, 'Easy · knee over toes, quiet landing'),
    a('fb2-a2', 'pogo-hops', 3, 15, 15, 'Easy · stiff ankles, light. Skip if your feet flare'),
    a('fb2-a3', 'pallof-press', 2, 10, 10, "RIR 2 · don't let your trunk rotate"),
    a('fb2-a4', 'band-face-pull', 2, 15, 15, 'RPE 6 · elbows below shoulder height'),
  ],
  fb3: [
    a('fb3-a1', 'seated-calf-raise', 3, 10, 10, 'RIR 1–2 · heavy'),
    a('fb3-a2', 'seated-leg-curl', 2, 10, 12, 'RIR 2 · slow on the way down'),
    a('fb3-a3', 'side-plank', 2, null, null, 'Hips high', { seconds: 30 }),
  ],
};

/**
 * v1 -> v2 for templates. Pure, so the DB upgrade and the import of old backups use
 * the same code. Adds in-season set counts where a slot has none yet, and appends the
 * add-ons unless that slot (or that exercise) is already in the workout. Never removes
 * or reorders anything, and never touches a slot's exercise (permanent swaps survive).
 */
export function migrateTemplatesToV2(templates) {
  return templates.map((t) => {
    let items = t.items.map((it) =>
      it.inSeasonSets === undefined && IN_SEASON_SETS[it.slotId] !== undefined ? { ...it, inSeasonSets: IN_SEASON_SETS[it.slotId] } : it);
    for (const add of ADDONS[t.id] || []) {
      if (!items.some((x) => x.slotId === add.slotId || x.exerciseId === add.exerciseId)) items = [...items, structuredClone(add)];
    }
    return { ...t, items };
  });
}

export const TEMPLATES = migrateTemplatesToV2(TEMPLATES_V1);

export const PROGRAM = {
  id: 'main', name: 'Full Body x3', workoutsPerWeek: 3, inSeasonPerWeek: 2, templateIds: ['fb1', 'fb2', 'fb3'],
};

// Common activities in Helsinki. Editable in Settings.
export const ACTIVITY_TYPES = [
  'Running', 'Walking', 'Hiking', 'Nordic walking', 'Cycling', 'Swimming', 'Ice swimming',
  'Bouldering', 'Climbing', 'Cross-country skiing', 'Downhill skiing', 'Snowboarding',
  'Ice skating', 'Ice hockey', 'Floorball', 'Football', 'Basketball', 'Volleyball',
  'Padel', 'Tennis', 'Badminton', 'Disc golf', 'Kayaking / SUP', 'Yoga', 'Group class',
].map((name, i) => ({ id: 'act-' + name.toLowerCase().replace(/[^a-z]+/g, '-').replace(/-+$/, ''), name, order: i, hidden: false }));
