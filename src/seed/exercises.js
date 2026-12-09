// Exercise library with movement / muscle / joint tags.
//
// Field guide
//   pattern     movement pattern (used first when ranking substitutes)
//   primary     prime movers
//   secondary   synergists / significant stabilisers
//   joints      main joint actions
//   equipment   barbell | dumbbell | cable | machine | bodyweight | kettlebell | band
//   unilateral  true if one side works at a time
//   load        'weight'      -> you log the load you moved
//               'bodyweight'  -> you log ADDED load (0 = bodyweight only, negative = assisted)
//   weightNote  shown next to the weight field (e.g. total of both dumbbells)
//   repsPer     'leg' | 'arm' | 'side' when reps are counted per side
//   step        default +/- step for the weight stepper (kg)
//
// Muscle names used: chest, front delts, side delts, rear delts, triceps, biceps,
// brachialis, forearms, lats, upper back (traps/rhomboids), lower back (spinal
// erectors), abs, obliques, hip flexors, glutes, quads, hamstrings, adductors, calves.

const DB_TOTAL = 'total of both dumbbells';

export const EXERCISES = [
  // ---------- Horizontal push ----------
  { id: 'db-bench-press', name: 'Dumbbell chest press', pattern: 'horizontal push', primary: ['chest'], secondary: ['front delts', 'triceps'], joints: ['shoulder horizontal adduction', 'elbow extension'], equipment: 'dumbbell', unilateral: false, load: 'weight', weightNote: DB_TOTAL, step: 2 },
  { id: 'bb-bench-press', name: 'Barbell bench press', pattern: 'horizontal push', primary: ['chest'], secondary: ['front delts', 'triceps'], joints: ['shoulder horizontal adduction', 'elbow extension'], equipment: 'barbell', unilateral: false, load: 'weight', step: 2.5 },
  { id: 'incline-db-press', name: 'Incline dumbbell press', pattern: 'horizontal push', primary: ['chest', 'front delts'], secondary: ['triceps'], joints: ['shoulder flexion', 'shoulder horizontal adduction', 'elbow extension'], equipment: 'dumbbell', unilateral: false, load: 'weight', weightNote: DB_TOTAL, step: 2 },
  { id: 'machine-chest-press', name: 'Machine chest press', pattern: 'horizontal push', primary: ['chest'], secondary: ['front delts', 'triceps'], joints: ['shoulder horizontal adduction', 'elbow extension'], equipment: 'machine', unilateral: false, load: 'weight', step: 2.5 },
  { id: 'push-up', name: 'Push-up', pattern: 'horizontal push', primary: ['chest'], secondary: ['front delts', 'triceps', 'abs'], joints: ['shoulder horizontal adduction', 'elbow extension'], equipment: 'bodyweight', unilateral: false, load: 'bodyweight', step: 2.5 },
  { id: 'push-up-elevated', name: 'Push-up, hands elevated', pattern: 'horizontal push', primary: ['chest'], secondary: ['front delts', 'triceps', 'abs'], joints: ['shoulder horizontal adduction', 'elbow extension'], equipment: 'bodyweight', unilateral: false, load: 'bodyweight', step: 2.5 },
  { id: 'cable-fly', name: 'Cable fly', pattern: 'chest fly', primary: ['chest'], secondary: ['front delts'], joints: ['shoulder horizontal adduction'], equipment: 'cable', unilateral: false, load: 'weight', step: 2.5 },
  { id: 'pec-deck', name: 'Pec deck (machine fly)', pattern: 'chest fly', primary: ['chest'], secondary: ['front delts'], joints: ['shoulder horizontal adduction'], equipment: 'machine', unilateral: false, load: 'weight', step: 2.5 },

  // ---------- Vertical pull ----------
  { id: 'lat-pulldown', name: 'Lat pulldown', pattern: 'vertical pull', primary: ['lats'], secondary: ['biceps', 'upper back', 'rear delts'], joints: ['shoulder adduction', 'elbow flexion'], equipment: 'cable', unilateral: false, load: 'weight', step: 2.5 },
  { id: 'neutral-pulldown', name: 'Close-grip neutral pulldown', pattern: 'vertical pull', primary: ['lats'], secondary: ['biceps', 'brachialis', 'upper back'], joints: ['shoulder extension', 'elbow flexion'], equipment: 'cable', unilateral: false, load: 'weight', step: 2.5 },
  { id: 'single-arm-pulldown', name: 'Single-arm cable pulldown', pattern: 'vertical pull', primary: ['lats'], secondary: ['biceps', 'upper back'], joints: ['shoulder adduction', 'elbow flexion'], equipment: 'cable', unilateral: true, load: 'weight', repsPer: 'arm', step: 2.5 },
  { id: 'pull-up', name: 'Pull-up', pattern: 'vertical pull', primary: ['lats'], secondary: ['biceps', 'upper back', 'rear delts'], joints: ['shoulder adduction', 'elbow flexion'], equipment: 'bodyweight', unilateral: false, load: 'bodyweight', step: 2.5 },
  { id: 'chin-up', name: 'Chin-up', pattern: 'vertical pull', primary: ['lats', 'biceps'], secondary: ['upper back', 'brachialis'], joints: ['shoulder extension', 'elbow flexion'], equipment: 'bodyweight', unilateral: false, load: 'bodyweight', step: 2.5 },
  { id: 'assisted-pull-up', name: 'Assisted pull-up (machine)', pattern: 'vertical pull', primary: ['lats'], secondary: ['biceps', 'upper back', 'rear delts'], joints: ['shoulder adduction', 'elbow flexion'], equipment: 'machine', unilateral: false, load: 'bodyweight', weightNote: 'assistance as minus kg', step: 2.5 },
  { id: 'straight-arm-pulldown', name: 'Straight-arm cable pulldown', pattern: 'shoulder extension', primary: ['lats'], secondary: ['rear delts', 'triceps'], joints: ['shoulder extension'], equipment: 'cable', unilateral: false, load: 'weight', step: 2.5 },

  // ---------- Horizontal pull ----------
  { id: 'db-row-single', name: 'Single-arm dumbbell row', pattern: 'horizontal pull', primary: ['lats', 'upper back'], secondary: ['rear delts', 'biceps'], joints: ['shoulder extension', 'scapular retraction', 'elbow flexion'], equipment: 'dumbbell', unilateral: true, load: 'weight', weightNote: 'one dumbbell', repsPer: 'arm', step: 2 },
  { id: 'seated-cable-row', name: 'Seated cable row', pattern: 'horizontal pull', primary: ['lats', 'upper back'], secondary: ['rear delts', 'biceps'], joints: ['shoulder extension', 'scapular retraction', 'elbow flexion'], equipment: 'cable', unilateral: false, load: 'weight', step: 2.5 },
  { id: 'single-arm-cable-row', name: 'Single-arm cable row', pattern: 'horizontal pull', primary: ['lats', 'upper back'], secondary: ['rear delts', 'biceps'], joints: ['shoulder extension', 'scapular retraction', 'elbow flexion'], equipment: 'cable', unilateral: true, load: 'weight', repsPer: 'arm', step: 2.5 },
  { id: 'chest-supported-db-row', name: 'Chest-supported dumbbell row', pattern: 'horizontal pull', primary: ['upper back', 'lats'], secondary: ['rear delts', 'biceps'], joints: ['shoulder extension', 'scapular retraction', 'elbow flexion'], equipment: 'dumbbell', unilateral: false, load: 'weight', weightNote: DB_TOTAL, step: 2 },
  { id: 'machine-row', name: 'Machine row', pattern: 'horizontal pull', primary: ['upper back', 'lats'], secondary: ['rear delts', 'biceps'], joints: ['shoulder extension', 'scapular retraction', 'elbow flexion'], equipment: 'machine', unilateral: false, load: 'weight', step: 2.5 },
  { id: 'bb-row', name: 'Barbell bent-over row', pattern: 'horizontal pull', primary: ['lats', 'upper back'], secondary: ['rear delts', 'biceps', 'lower back', 'hamstrings'], joints: ['shoulder extension', 'scapular retraction', 'elbow flexion'], equipment: 'barbell', unilateral: false, load: 'weight', step: 2.5 },
  { id: 'ring-row', name: 'Ring row', pattern: 'horizontal pull', primary: ['upper back', 'lats'], secondary: ['rear delts', 'biceps', 'abs'], joints: ['shoulder extension', 'scapular retraction', 'elbow flexion'], equipment: 'bodyweight', unilateral: false, load: 'bodyweight', step: 2.5 },
  { id: 'inverted-row', name: 'Inverted row (bar / Smith)', pattern: 'horizontal pull', primary: ['upper back', 'lats'], secondary: ['rear delts', 'biceps', 'abs'], joints: ['shoulder extension', 'scapular retraction', 'elbow flexion'], equipment: 'bodyweight', unilateral: false, load: 'bodyweight', step: 2.5 },
  { id: 'band-row', name: 'Band row', pattern: 'horizontal pull', primary: ['upper back', 'lats'], secondary: ['rear delts', 'biceps'], joints: ['shoulder extension', 'scapular retraction', 'elbow flexion'], equipment: 'band', unilateral: false, load: 'weight', weightNote: 'band level', step: 1 },

  // ---------- Shoulder abduction ----------
  { id: 'db-lateral-raise', name: 'Side lateral raise', pattern: 'shoulder abduction', primary: ['side delts'], secondary: ['upper back', 'front delts'], joints: ['shoulder abduction'], equipment: 'dumbbell', unilateral: false, load: 'weight', weightNote: DB_TOTAL, step: 2 },
  { id: 'cable-lateral-raise', name: 'Cable lateral raise', pattern: 'shoulder abduction', primary: ['side delts'], secondary: ['upper back', 'front delts'], joints: ['shoulder abduction'], equipment: 'cable', unilateral: true, load: 'weight', repsPer: 'arm', step: 1.25 },
  { id: 'machine-lateral-raise', name: 'Machine lateral raise', pattern: 'shoulder abduction', primary: ['side delts'], secondary: ['upper back'], joints: ['shoulder abduction'], equipment: 'machine', unilateral: false, load: 'weight', step: 2.5 },
  { id: 'band-lateral-raise', name: 'Band lateral raise', pattern: 'shoulder abduction', primary: ['side delts'], secondary: ['upper back'], joints: ['shoulder abduction'], equipment: 'band', unilateral: false, load: 'weight', weightNote: 'band level', step: 1 },

  // ---------- Knee extension / squat ----------
  { id: 'leg-extension', name: 'Leg extension', pattern: 'knee extension', primary: ['quads'], secondary: [], joints: ['knee extension'], equipment: 'machine', unilateral: false, load: 'weight', step: 2.5 },
  { id: 'single-leg-extension', name: 'Single-leg extension', pattern: 'knee extension', primary: ['quads'], secondary: [], joints: ['knee extension'], equipment: 'machine', unilateral: true, load: 'weight', repsPer: 'leg', step: 2.5 },
  { id: 'box-squat-db', name: 'Squat to box (dumbbells)', pattern: 'squat', primary: ['quads', 'glutes'], secondary: ['adductors', 'lower back'], joints: ['knee extension', 'hip extension'], equipment: 'dumbbell', unilateral: false, load: 'weight', weightNote: DB_TOTAL, step: 2 },
  { id: 'goblet-squat', name: 'Goblet squat', pattern: 'squat', primary: ['quads', 'glutes'], secondary: ['adductors', 'abs'], joints: ['knee extension', 'hip extension'], equipment: 'dumbbell', unilateral: false, load: 'weight', step: 2 },
  { id: 'kb-goblet-squat', name: 'Kettlebell goblet squat', pattern: 'squat', primary: ['quads', 'glutes'], secondary: ['adductors', 'abs'], joints: ['knee extension', 'hip extension'], equipment: 'kettlebell', unilateral: false, load: 'weight', step: 4 },
  { id: 'bb-back-squat', name: 'Barbell back squat', pattern: 'squat', primary: ['quads', 'glutes'], secondary: ['adductors', 'lower back'], joints: ['knee extension', 'hip extension'], equipment: 'barbell', unilateral: false, load: 'weight', step: 2.5 },
  { id: 'hack-squat', name: 'Hack squat (machine)', pattern: 'squat', primary: ['quads'], secondary: ['glutes', 'adductors'], joints: ['knee extension', 'hip extension'], equipment: 'machine', unilateral: false, load: 'weight', step: 5 },
  { id: 'leg-press', name: 'Leg press', pattern: 'squat', primary: ['quads', 'glutes'], secondary: ['adductors'], joints: ['knee extension', 'hip extension'], equipment: 'machine', unilateral: false, load: 'weight', step: 5 },
  // High foot placement = more hip flexion, less knee travel -> more glute/hamstring, less quad.
  { id: 'leg-press-high', name: 'Leg press, high feet', pattern: 'squat', primary: ['glutes', 'quads'], secondary: ['hamstrings', 'adductors'], joints: ['hip extension', 'knee extension'], equipment: 'machine', unilateral: false, load: 'weight', step: 5 },
  { id: 'smith-squat', name: 'Smith machine squat', pattern: 'squat', primary: ['quads', 'glutes'], secondary: ['adductors'], joints: ['knee extension', 'hip extension'], equipment: 'machine', unilateral: false, load: 'weight', step: 2.5 },

  // ---------- Lunge / single leg ----------
  { id: 'reverse-lunge', name: 'Backward lunge', pattern: 'lunge', primary: ['quads', 'glutes'], secondary: ['adductors', 'hamstrings'], joints: ['knee extension', 'hip extension'], equipment: 'dumbbell', unilateral: true, load: 'weight', weightNote: DB_TOTAL, repsPer: 'leg', step: 2 },
  { id: 'forward-lunge', name: 'Forward lunge', pattern: 'lunge', primary: ['quads', 'glutes'], secondary: ['adductors'], joints: ['knee extension', 'hip extension'], equipment: 'dumbbell', unilateral: true, load: 'weight', weightNote: DB_TOTAL, repsPer: 'leg', step: 2 },
  { id: 'walking-lunge', name: 'Walking lunge', pattern: 'lunge', primary: ['quads', 'glutes'], secondary: ['adductors', 'hamstrings'], joints: ['knee extension', 'hip extension'], equipment: 'dumbbell', unilateral: true, load: 'weight', weightNote: DB_TOTAL, repsPer: 'leg', step: 2 },
  { id: 'split-squat', name: 'Split squat', pattern: 'lunge', primary: ['quads', 'glutes'], secondary: ['adductors'], joints: ['knee extension', 'hip extension'], equipment: 'dumbbell', unilateral: true, load: 'weight', weightNote: DB_TOTAL, repsPer: 'leg', step: 2 },
  { id: 'bulgarian-split-squat', name: 'Bulgarian split squat', pattern: 'lunge', primary: ['quads', 'glutes'], secondary: ['adductors'], joints: ['knee extension', 'hip extension'], equipment: 'dumbbell', unilateral: true, load: 'weight', weightNote: DB_TOTAL, repsPer: 'leg', step: 2 },
  { id: 'step-up', name: 'Dumbbell step-up', pattern: 'lunge', primary: ['quads', 'glutes'], secondary: ['adductors'], joints: ['knee extension', 'hip extension'], equipment: 'dumbbell', unilateral: true, load: 'weight', weightNote: DB_TOTAL, repsPer: 'leg', step: 2 },
  { id: 'smith-reverse-lunge', name: 'Smith machine reverse lunge', pattern: 'lunge', primary: ['quads', 'glutes'], secondary: ['adductors', 'hamstrings'], joints: ['knee extension', 'hip extension'], equipment: 'machine', unilateral: true, load: 'weight', repsPer: 'leg', step: 2.5 },

  // ---------- Hip hinge ----------
  { id: 'db-rdl', name: 'Romanian deadlift, dumbbell', pattern: 'hip hinge', primary: ['hamstrings', 'glutes'], secondary: ['lower back', 'adductors', 'forearms'], joints: ['hip extension'], equipment: 'dumbbell', unilateral: false, load: 'weight', weightNote: DB_TOTAL, step: 2 },
  { id: 'bb-rdl', name: 'Romanian deadlift, barbell', pattern: 'hip hinge', primary: ['hamstrings', 'glutes'], secondary: ['lower back', 'adductors', 'forearms'], joints: ['hip extension'], equipment: 'barbell', unilateral: false, load: 'weight', step: 2.5 },
  { id: 'kb-rdl', name: 'Romanian deadlift, kettlebell', pattern: 'hip hinge', primary: ['hamstrings', 'glutes'], secondary: ['lower back', 'adductors', 'forearms'], joints: ['hip extension'], equipment: 'kettlebell', unilateral: false, load: 'weight', step: 4 },
  { id: 'single-leg-rdl', name: 'Single-leg Romanian deadlift', pattern: 'hip hinge', primary: ['hamstrings', 'glutes'], secondary: ['lower back', 'adductors'], joints: ['hip extension'], equipment: 'dumbbell', unilateral: true, load: 'weight', repsPer: 'leg', step: 2 },
  { id: 'cable-pull-through', name: 'Cable pull-through', pattern: 'hip hinge', primary: ['glutes', 'hamstrings'], secondary: ['lower back'], joints: ['hip extension'], equipment: 'cable', unilateral: false, load: 'weight', step: 2.5 },
  { id: 'back-extension', name: '45° back extension', pattern: 'hip hinge', primary: ['glutes', 'hamstrings'], secondary: ['lower back'], joints: ['hip extension'], equipment: 'bodyweight', unilateral: false, load: 'bodyweight', step: 2.5 },
  { id: 'hip-thrust', name: 'Hip thrust', pattern: 'hip extension (bent knee)', primary: ['glutes'], secondary: ['hamstrings', 'adductors'], joints: ['hip extension'], equipment: 'barbell', unilateral: false, load: 'weight', step: 2.5 },
  { id: 'lying-leg-curl', name: 'Lying leg curl', pattern: 'knee flexion', primary: ['hamstrings'], secondary: ['calves'], joints: ['knee flexion'], equipment: 'machine', unilateral: false, load: 'weight', step: 2.5 },
  { id: 'seated-leg-curl', name: 'Seated leg curl', pattern: 'knee flexion', primary: ['hamstrings'], secondary: ['calves'], joints: ['knee flexion'], equipment: 'machine', unilateral: false, load: 'weight', step: 2.5 },

  // ---------- Elbow extension ----------
  { id: 'triceps-pushdown', name: 'Triceps pushdown (cable)', pattern: 'elbow extension', primary: ['triceps'], secondary: [], joints: ['elbow extension'], equipment: 'cable', unilateral: false, load: 'weight', step: 2.5 },
  { id: 'overhead-cable-ext', name: 'Overhead cable triceps extension', pattern: 'elbow extension', primary: ['triceps'], secondary: [], joints: ['elbow extension'], equipment: 'cable', unilateral: false, load: 'weight', step: 2.5 },
  { id: 'db-skullcrusher', name: 'Dumbbell lying triceps extension', pattern: 'elbow extension', primary: ['triceps'], secondary: [], joints: ['elbow extension'], equipment: 'dumbbell', unilateral: false, load: 'weight', weightNote: DB_TOTAL, step: 2 },
  { id: 'db-overhead-ext', name: 'Dumbbell overhead triceps extension', pattern: 'elbow extension', primary: ['triceps'], secondary: [], joints: ['elbow extension'], equipment: 'dumbbell', unilateral: false, load: 'weight', step: 2 },
  { id: 'band-pushdown', name: 'Band triceps pushdown', pattern: 'elbow extension', primary: ['triceps'], secondary: [], joints: ['elbow extension'], equipment: 'band', unilateral: false, load: 'weight', weightNote: 'band level', step: 1 },
  { id: 'machine-triceps', name: 'Triceps extension machine', pattern: 'elbow extension', primary: ['triceps'], secondary: [], joints: ['elbow extension'], equipment: 'machine', unilateral: false, load: 'weight', step: 2.5 },

  // ---------- Elbow flexion ----------
  { id: 'cable-curl', name: 'Cable biceps curl', pattern: 'elbow flexion', primary: ['biceps'], secondary: ['brachialis', 'forearms'], joints: ['elbow flexion'], equipment: 'cable', unilateral: false, load: 'weight', step: 2.5 },
  { id: 'db-curl', name: 'Standing dumbbell curl', pattern: 'elbow flexion', primary: ['biceps'], secondary: ['brachialis', 'forearms'], joints: ['elbow flexion', 'forearm supination'], equipment: 'dumbbell', unilateral: false, load: 'weight', weightNote: DB_TOTAL, step: 2 },
  { id: 'hammer-curl', name: 'Hammer curl', pattern: 'elbow flexion', primary: ['brachialis', 'forearms'], secondary: ['biceps'], joints: ['elbow flexion'], equipment: 'dumbbell', unilateral: false, load: 'weight', weightNote: DB_TOTAL, step: 2 },
  { id: 'incline-db-curl', name: 'Incline dumbbell curl', pattern: 'elbow flexion', primary: ['biceps'], secondary: ['brachialis', 'forearms'], joints: ['elbow flexion', 'forearm supination'], equipment: 'dumbbell', unilateral: false, load: 'weight', weightNote: DB_TOTAL, step: 2 },
  { id: 'ez-curl', name: 'EZ-bar curl', pattern: 'elbow flexion', primary: ['biceps'], secondary: ['brachialis', 'forearms'], joints: ['elbow flexion'], equipment: 'barbell', unilateral: false, load: 'weight', step: 2.5 },
  { id: 'machine-preacher-curl', name: 'Machine preacher curl', pattern: 'elbow flexion', primary: ['biceps'], secondary: ['brachialis'], joints: ['elbow flexion'], equipment: 'machine', unilateral: false, load: 'weight', step: 2.5 },
  { id: 'band-curl', name: 'Band curl', pattern: 'elbow flexion', primary: ['biceps'], secondary: ['brachialis', 'forearms'], joints: ['elbow flexion'], equipment: 'band', unilateral: false, load: 'weight', weightNote: 'band level', step: 1 },

  // ---------- Core ----------
  // Reverse crunch: posterior pelvic tilt / lumbar flexion, hips flexed throughout.
  { id: 'reverse-crunch', name: 'Reverse crunch (modified)', pattern: 'core flexion', primary: ['abs'], secondary: ['obliques', 'hip flexors'], joints: ['spinal flexion', 'hip flexion'], equipment: 'bodyweight', unilateral: false, load: 'bodyweight', step: 2.5 },
  { id: 'crunch', name: 'Crunch', pattern: 'core flexion', primary: ['abs'], secondary: ['obliques'], joints: ['spinal flexion'], equipment: 'bodyweight', unilateral: false, load: 'bodyweight', step: 2.5 },
  { id: 'cable-crunch', name: 'Kneeling cable crunch', pattern: 'core flexion', primary: ['abs'], secondary: ['obliques'], joints: ['spinal flexion'], equipment: 'cable', unilateral: false, load: 'weight', step: 2.5 },
  { id: 'hanging-knee-raise', name: 'Hanging knee raise', pattern: 'core flexion', primary: ['abs', 'hip flexors'], secondary: ['obliques', 'forearms'], joints: ['hip flexion', 'spinal flexion'], equipment: 'bodyweight', unilateral: false, load: 'bodyweight', step: 2.5 },
  { id: 'captains-chair', name: "Captain's chair knee raise", pattern: 'core flexion', primary: ['abs', 'hip flexors'], secondary: ['obliques'], joints: ['hip flexion', 'spinal flexion'], equipment: 'machine', unilateral: false, load: 'bodyweight', step: 2.5 },
  // Leg lowering: abs resist lumbar extension while hip flexors lower the legs eccentrically.
  { id: 'leg-lowering', name: 'Leg lowering', pattern: 'core anti-extension', primary: ['abs', 'hip flexors'], secondary: ['obliques'], joints: ['hip flexion (eccentric)', 'spinal stabilisation'], equipment: 'bodyweight', unilateral: false, load: 'bodyweight', step: 2.5 },
  { id: 'dead-bug', name: 'Dead bug', pattern: 'core anti-extension', primary: ['abs'], secondary: ['obliques', 'hip flexors'], joints: ['spinal stabilisation', 'hip flexion'], equipment: 'bodyweight', unilateral: true, load: 'bodyweight', repsPer: 'side', step: 2.5 },
  { id: 'ab-wheel', name: 'Ab wheel rollout', pattern: 'core anti-extension', primary: ['abs'], secondary: ['obliques', 'lats'], joints: ['spinal stabilisation', 'shoulder flexion'], equipment: 'bodyweight', unilateral: false, load: 'bodyweight', step: 2.5 },
  { id: 'hanging-leg-raise', name: 'Hanging straight-leg raise', pattern: 'core flexion', primary: ['abs', 'hip flexors'], secondary: ['obliques', 'forearms'], joints: ['hip flexion', 'spinal flexion'], equipment: 'bodyweight', unilateral: false, load: 'bodyweight', step: 2.5 },
];

// Patterns that are close relatives (used as a weaker match than an exact pattern).
export const PATTERN_FAMILY = {
  'horizontal push': 'push', 'chest fly': 'push',
  'vertical pull': 'pull', 'horizontal pull': 'pull', 'shoulder extension': 'pull',
  'squat': 'knee-dominant', 'lunge': 'knee-dominant', 'knee extension': 'knee-dominant',
  'hip hinge': 'hip-dominant', 'hip extension (bent knee)': 'hip-dominant', 'knee flexion': 'hip-dominant',
  'core flexion': 'core', 'core anti-extension': 'core',
  'elbow extension': 'elbow extension', 'elbow flexion': 'elbow flexion',
  'shoulder abduction': 'shoulder abduction',
};

export const EQUIPMENT = ['barbell', 'dumbbell', 'cable', 'machine', 'bodyweight', 'kettlebell', 'band'];
