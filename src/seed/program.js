// Antsa's current program: 3 full-body workouts, done in order, any days, ~once a week each.
// repMin/repMax null = "as many reps as possible".
// Rest: 90 s for big compound lifts, 60 s for isolation and core.
// Supersets share a `superset` key: do one set of each back to back, then rest.

const s = (slotId, exerciseId, repMin, repMax, rest, extra = {}) => ({
  slotId, exerciseId, sets: 3, repMin, repMax, rest, section: null, superset: null, ...extra,
});

export const TEMPLATES = [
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

export const PROGRAM = {
  id: 'main', name: 'Full Body x3', workoutsPerWeek: 3, templateIds: ['fb1', 'fb2', 'fb3'],
};

// Common activities in Helsinki. Editable in Settings.
export const ACTIVITY_TYPES = [
  'Running', 'Walking', 'Hiking', 'Nordic walking', 'Cycling', 'Swimming', 'Ice swimming',
  'Bouldering', 'Climbing', 'Cross-country skiing', 'Downhill skiing', 'Snowboarding',
  'Ice skating', 'Ice hockey', 'Floorball', 'Football', 'Basketball', 'Volleyball',
  'Padel', 'Tennis', 'Badminton', 'Disc golf', 'Kayaking / SUP', 'Yoga', 'Group class',
].map((name, i) => ({ id: 'act-' + name.toLowerCase().replace(/[^a-z]+/g, '-').replace(/-+$/, ''), name, order: i, hidden: false }));
