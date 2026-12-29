import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, it, expect, beforeEach } from 'vitest';
import {
  createDb, startSession, logSet, editSet, deleteSet, finishSession, lastTimeSets, placeholderFor,
  sanityWarnings, swapExercise, switchSession, lastSlotSwap, addExerciseToSession, addExerciseToTemplate, removeFromTemplate, exportAll, importAll, nextTemplateId, getActiveSession, saveActivity,
  setInSeason, setInSeasonSets, setCustomized, setSkipped, visibleIndex,
} from '../src/db.js';
import { rankSubstitutes } from '../src/substitute.js';
import { EXERCISES } from '../src/seed/exercises.js';
import { TEMPLATES, TEMPLATES_V1, ACTIVITY_TYPES, ADDONS, migrateTemplatesToV2 } from '../src/seed/program.js';

let n = 0;
let d;
beforeEach(async () => { d = createDb('t' + n++); await d.open(); });

describe('seed data', () => {
  it('has every template exercise in the library, with valid tags', async () => {
    const ids = new Set(EXERCISES.map((e) => e.id));
    expect(ids.size).toBe(EXERCISES.length); // no duplicate ids
    for (const t of TEMPLATES) for (const it of t.items) expect(ids.has(it.exerciseId), it.exerciseId).toBe(true);
    for (const e of EXERCISES) {
      expect(e.primary.length).toBeGreaterThan(0);
      expect(e.joints.length).toBeGreaterThan(0);
      expect(['barbell', 'dumbbell', 'cable', 'machine', 'bodyweight', 'kettlebell', 'band']).toContain(e.equipment);
    }
    expect(await d.exercises.count()).toBe(EXERCISES.length);
    expect(await d.templates.count()).toBe(3);
  });
});

describe('set logging', () => {
  it('saves each set immediately and survives the app being killed (db closed + reopened)', async () => {
    const sid = await startSession('fb1', '2026-12-07', d);
    await logSet({ sessionId: sid, slotId: 'fb1-1', exerciseId: 'box-squat-db', weight: 32, reps: 10 }, d);
    await logSet({ sessionId: sid, slotId: 'fb1-1', exerciseId: 'box-squat-db', weight: 32.5, reps: 9 }, d);
    const name = d.name;
    d.close();                         // "phone dies"
    const d2 = createDb(name); await d2.open();
    const sets = await d2.sets.where('sessionId').equals(sid).sortBy('setNumber');
    expect(sets.map((s) => [s.setNumber, s.weight, s.reps])).toEqual([[1, 32, 10], [2, 32.5, 9]]);
    expect((await getActiveSession(d2)).id).toBe(sid); // resumable
    expect(await d2.exercises.count()).toBe(EXERCISES.length); // not re-seeded / wiped
  });

  it('keeps decimal weights exactly and rejects non-numbers', async () => {
    const sid = await startSession('fb1', '2026-12-07', d);
    const r = await logSet({ sessionId: sid, slotId: 'fb1-2', exerciseId: 'db-bench-press', weight: 21.25, reps: 12 }, d);
    expect((await d.sets.get(r.id)).weight).toBe(21.25);
    await expect(logSet({ sessionId: sid, slotId: 'fb1-2', exerciseId: 'db-bench-press', weight: NaN, reps: 1 }, d)).rejects.toThrow();
  });

  it('only allows one active session', async () => {
    const a = await startSession('fb1', '2026-12-07', d);
    const b = await startSession('fb2', '2026-12-08', d);
    expect(b).toBe(a);
  });

  it('prefills from the previous session, set by set', async () => {
    const s1 = await startSession('fb1', '2026-11-30', d);
    for (const [w, r] of [[30, 10], [30, 9], [30, 8]]) await logSet({ sessionId: s1, slotId: 'fb1-1', exerciseId: 'box-squat-db', weight: w, reps: r }, d);
    await finishSession(s1, d);
    const s2 = await startSession('fb1', '2026-12-07', d);
    const last = await lastTimeSets('box-squat-db', s2, d);
    expect(last.map((x) => x.reps)).toEqual([10, 9, 8]);
    expect(placeholderFor(2, last, [])).toEqual({ weight: 30, reps: 9, seconds: null });
    expect(placeholderFor(4, last, [{ weight: 31, reps: 7 }])).toEqual({ weight: 31, reps: 7, seconds: null });
    expect(placeholderFor(1, [], [])).toBeFalsy();
  });

  it('edit and delete renumber correctly', async () => {
    const sid = await startSession('fb1', '2026-12-07', d);
    const a = await logSet({ sessionId: sid, slotId: 'fb1-3', exerciseId: 'lat-pulldown', weight: 50, reps: 10 }, d);
    const b = await logSet({ sessionId: sid, slotId: 'fb1-3', exerciseId: 'lat-pulldown', weight: 50, reps: 9 }, d);
    await editSet(b.id, { weight: 52.5, reps: 8 }, d);
    await deleteSet(a.id, d);
    const rest = await d.sets.where('sessionId').equals(sid).toArray();
    expect(rest.map((s) => [s.setNumber, s.weight, s.reps])).toEqual([[1, 52.5, 8]]);
    expect(rest[0].editedAt).toBeTruthy();
  });

  it('finishing an empty session discards it; rotation picks the next workout', async () => {
    const a = await startSession('fb1', '2026-12-07', d);
    expect(await finishSession(a, d)).toBe('discarded');
    expect(await nextTemplateId(d)).toBe('fb1');
    const b = await startSession('fb1', '2026-12-07', d);
    await logSet({ sessionId: b, slotId: 'fb1-1', exerciseId: 'box-squat-db', weight: 30, reps: 10 }, d);
    expect(await finishSession(b, d)).toBe('finished');
    expect(await nextTemplateId(d)).toBe('fb2');
  });

  it('switching a started workout keeps the date, starts the new one and removes the old sets', async () => {
    const a = await startSession('fb1', '2026-12-09', d);
    await logSet({ sessionId: a, slotId: 'fb1-1', exerciseId: 'box-squat-db', weight: 30, reps: 10 }, d);
    const b = await switchSession(a, 'fb2', d);
    const s = await d.sessions.get(b);
    expect([s.templateId, s.date, s.status]).toEqual(['fb2', '2026-12-09', 'active']);
    expect(await d.sessions.get(a)).toBeUndefined();
    expect(await d.sets.where('sessionId').equals(a).count()).toBe(0);
    expect(await d.sessions.count()).toBe(1);
  });

  it('sanity warnings', () => {
    expect(sanityWarnings({ weight: 40, reps: 10 }, 40)).toEqual([]);
    expect(sanityWarnings({ weight: 400, reps: 10 }, 40).length).toBe(1);
    expect(sanityWarnings({ weight: 40, reps: 0 }, 40).length).toBe(1);
    expect(sanityWarnings({ weight: 40, reps: 60 }, null).length).toBe(1);
  });
});

describe('substitution', () => {
  it('swap keeps history honest and scope works', async () => {
    const sid = await startSession('fb1', '2026-12-07', d);
    await swapExercise({ sessionId: sid, slotId: 'fb1-2', newExerciseId: 'machine-chest-press', permanent: false }, d);
    const s = await d.sessions.get(sid);
    const it = s.items.find((x) => x.slotId === 'fb1-2');
    expect(it.exerciseId).toBe('machine-chest-press');
    expect(it.plannedExerciseId).toBe('db-bench-press');
    expect((await d.templates.get('fb1')).items[1].exerciseId).toBe('db-bench-press');
    await swapExercise({ sessionId: sid, slotId: 'fb1-2', newExerciseId: 'machine-chest-press', permanent: true }, d);
    expect((await d.templates.get('fb1')).items[1].exerciseId).toBe('machine-chest-press');
  });

  it('ranks same-pattern exercises first and filters by equipment', () => {
    const bench = EXERCISES.find((e) => e.id === 'db-bench-press');
    const r = rankSubstitutes(bench, EXERCISES);
    expect(r.slice(0, 4).every((x) => x.exercise.pattern === 'horizontal push')).toBe(true);
    expect(r[0].why).toMatch(/Same pattern · same prime movers/);
    const noBarbell = rankSubstitutes(bench, EXERCISES, { equipment: ['machine', 'bodyweight'] });
    expect(noBarbell.every((x) => ['machine', 'bodyweight'].includes(x.exercise.equipment))).toBe(true);
    const pulldown = EXERCISES.find((e) => e.id === 'lat-pulldown');
    expect(rankSubstitutes(pulldown, EXERCISES)[0].exercise.pattern).toBe('vertical pull');
  });
});

describe('one-off swaps and added exercises', () => {
  it('next session uses the template exercise and hints the last swap with its sets', async () => {
    const s1 = await startSession('fb1', '2026-12-01', d);
    await swapExercise({ sessionId: s1, slotId: 'fb1-1', newExerciseId: 'hack-squat', permanent: false }, d);
    await logSet({ sessionId: s1, slotId: 'fb1-1', exerciseId: 'hack-squat', weight: 80, reps: 10 }, d);
    await finishSession(s1, d);
    const s2 = await startSession('fb1', '2026-12-08', d);
    const sess = await d.sessions.get(s2);
    expect(sess.items[0].exerciseId).toBe('box-squat-db');
    const hint = await lastSlotSwap(sess, 'fb1-1', d);
    expect(hint.exerciseId).toBe('hack-squat');
    expect(hint.sets.map((x) => x.weight)).toEqual([80]);
    expect(await lastSlotSwap(sess, 'fb1-2', d)).toBeNull();
    // histories stay separate
    expect(await lastTimeSets('box-squat-db', s2, d)).toEqual([]);
  });

  it('adds exercises to a session (optionally the template) and to/from templates', async () => {
    const sid = await startSession('fb2', '2026-12-08', d);
    const i = await addExerciseToSession({ sessionId: sid, exerciseId: 'hammer-curl', sets: 3, repMin: 10, repMax: 12, rest: 60, alsoTemplate: false }, d);
    expect((await d.sessions.get(sid)).items[i].exerciseId).toBe('hammer-curl');
    const fb2Len = TEMPLATES.find((t) => t.id === 'fb2').items.length;
    expect((await d.templates.get('fb2')).items.length).toBe(fb2Len);
    await addExerciseToSession({ sessionId: sid, exerciseId: 'crunch', sets: 2, repMin: 15, repMax: 20, rest: 60, alsoTemplate: true }, d);
    const t = await d.templates.get('fb2');
    expect(t.items.at(-1).exerciseId).toBe('crunch');
    await removeFromTemplate('fb2', t.items.at(-1).slotId, d);
    await addExerciseToTemplate('fb3', { exerciseId: 'leg-extension', sets: 3, repMin: 10, repMax: 12, rest: 60 }, d);
    expect((await d.templates.get('fb2')).items.length).toBe(fb2Len);
    expect((await d.templates.get('fb3')).items.at(-1).exerciseId).toBe('leg-extension');
    expect((await d.sessions.get(sid)).items.length).toBe(fb2Len + 2); // session keeps its own copy
  });
});

describe('backup', () => {
  it('export -> import into an empty db restores everything; importing twice does not duplicate', async () => {
    const sid = await startSession('fb2', '2026-12-07', d);
    await logSet({ sessionId: sid, slotId: 'fb2-1', exerciseId: 'db-rdl', weight: 40, reps: 8 }, d);
    await saveActivity({ typeId: 'act-running', date: '2026-12-08', durationMin: 45 }, d);
    const backup = JSON.parse(JSON.stringify(await exportAll(d)));
    const d2 = createDb('restore' + n++); await d2.open();
    await importAll(backup, d2);
    await importAll(backup, d2);
    expect(await d2.sets.count()).toBe(1);
    expect(await d2.activities.count()).toBe(1);
    expect((await d2.sets.toArray())[0].weight).toBe(40);
    await expect(importAll({ app: 'other' }, d2)).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// v2: in-season, add-ons, timed sets, migration
// ---------------------------------------------------------------------------
const NEW_IN_V2 = ['pallof-press', 'band-pallof-press', 'side-plank', 'plank', 'standing-calf-raise', 'single-leg-calf-raise',
  'seated-calf-raise', 'cable-hip-abduction', 'band-hip-abduction', 'cable-external-rotation', 'band-external-rotation',
  'band-face-pull', 'cable-face-pull', 'band-y-raise', 'box-step-off', 'pogo-hops'];

/** The database exactly as the v1 app created it. */
function createV1Db(name) {
  const v1 = new Dexie(name);
  v1.version(1).stores({
    exercises: 'id, name', templates: 'id, order', programs: 'id',
    sessions: 'id, date, status, startedAt', sets: 'id, sessionId, exerciseId, [exerciseId+loggedAt], loggedAt',
    activityTypes: 'id, order', activities: 'id, date', meta: 'key',
  });
  v1.on('populate', (tx) => {
    tx.table('exercises').bulkAdd(EXERCISES.filter((e) => !NEW_IN_V2.includes(e.id)).map((e) => ({ ...e, custom: false })));
    tx.table('templates').bulkAdd(structuredClone(TEMPLATES_V1));
    tx.table('programs').add({ id: 'main', name: 'Full Body x3', workoutsPerWeek: 3, templateIds: ['fb1', 'fb2', 'fb3'] });
    tx.table('activityTypes').bulkAdd(ACTIVITY_TYPES);
  });
  return v1;
}

describe('seed v2', () => {
  it('new exercises have valid tags; every add-on exists in the library', () => {
    const byId = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));
    for (const id of NEW_IN_V2) expect(byId[id], id).toBeTruthy();
    for (const e of EXERCISES) {
      if (e.measure !== undefined) expect(['reps', 'time']).toContain(e.measure);
      if (e.repsPer !== undefined) expect(['leg', 'arm', 'side']).toContain(e.repsPer);
      if (e.repsPer) expect(e.unilateral, e.id).toBe(true);
    }
    for (const list of Object.values(ADDONS)) for (const a of list) expect(byId[a.exerciseId], a.exerciseId).toBeTruthy();
    // per-side add-ons are labelled per side; side plank is timed
    for (const id of ['cable-hip-abduction', 'box-step-off', 'pallof-press', 'side-plank']) expect(byId[id].repsPer).toBeTruthy();
    expect(byId['side-plank'].measure).toBe('time');
  });

  it('fresh install has the add-ons at the end and in-season counts on main lifts only', async () => {
    const fb1 = await d.templates.get('fb1');
    expect(fb1.items.slice(-3).map((x) => x.exerciseId)).toEqual(['standing-calf-raise', 'cable-hip-abduction', 'cable-external-rotation']);
    expect(fb1.items.find((x) => x.slotId === 'fb1-1').inSeasonSets).toBe(2);
    expect(fb1.items.find((x) => x.exerciseId === 'leg-extension').inSeasonSets).toBeUndefined();
    expect(fb1.items.filter((x) => x.section === 'Add-ons').every((x) => x.inSeasonSets === undefined)).toBe(true);
    expect((await d.templates.get('fb3')).items.at(-1)).toMatchObject({ exerciseId: 'side-plank', seconds: 30 });
  });
});

describe('migration v1 -> v2', () => {
  it('keeps every logged set, the active workout and permanent swaps; adds add-ons and new exercises', async () => {
    const name = 'mig' + n++;
    const v1 = createV1Db(name); await v1.open();
    // v1 usage: a finished workout with per-leg lunges, a permanent swap, and an unfinished workout
    const s1 = 's1', s2 = 's2';
    await v1.sessions.add({ id: s1, programId: 'main', templateId: 'fb3', templateName: 'Full Body 3', date: '2026-12-08', startedAt: 1, finishedAt: 2, status: 'finished', currentIndex: 0,
      items: TEMPLATES_V1[2].items.map((it) => ({ ...it, plannedExerciseId: it.exerciseId })) });
    const v1Sets = [
      { id: 'a', sessionId: s1, slotId: 'fb3-1', exerciseId: 'reverse-lunge', setNumber: 1, weight: 24, unit: 'kg', reps: 10, type: 'working', rir: null, note: '', loggedAt: 10, editedAt: null },
      { id: 'b', sessionId: s1, slotId: 'fb3-1', exerciseId: 'reverse-lunge', setNumber: 2, weight: 24, unit: 'kg', reps: 9, type: 'working', rir: null, note: '', loggedAt: 11, editedAt: null },
      { id: 'c', sessionId: s2, slotId: 'fb1-1', exerciseId: 'box-squat-db', setNumber: 1, weight: 32.5, unit: 'kg', reps: 8, type: 'working', rir: null, note: '', loggedAt: 20, editedAt: null },
    ];
    await v1.sets.bulkAdd(v1Sets);
    const fb1 = await v1.templates.get('fb1');
    await v1.templates.update('fb1', { items: fb1.items.map((it) => (it.slotId === 'fb1-2' ? { ...it, exerciseId: 'machine-chest-press' } : it)) });
    await v1.sessions.add({ id: s2, programId: 'main', templateId: 'fb1', templateName: 'Full Body 1', date: '2026-12-14', startedAt: 3, finishedAt: null, status: 'active', currentIndex: 0,
      items: TEMPLATES_V1[0].items.map((it) => ({ ...it, plannedExerciseId: it.exerciseId })) });
    const sessionsBefore = await v1.sessions.toArray();
    v1.close();

    const v2 = createDb(name); await v2.open();
    expect(v2.verno).toBe(3);
    // logged data: byte-for-byte the same (reps on per-leg exercises were already per leg)
    expect((await v2.sets.toArray()).sort((x, y) => x.loggedAt - y.loggedAt)).toEqual(v1Sets);
    expect(await v2.sessions.toArray()).toEqual(sessionsBefore.map((s) => ({ ...s, customized: false })));
    expect((await getActiveSession(v2)).id).toBe(s2);
    // library and templates
    expect(await v2.exercises.count()).toBe(EXERCISES.length);
    const t1 = await v2.templates.get('fb1');
    expect(t1.items.find((x) => x.slotId === 'fb1-2').exerciseId).toBe('machine-chest-press'); // swap survives
    expect(t1.items.find((x) => x.slotId === 'fb1-2').inSeasonSets).toBe(2);
    expect(t1.items.length).toBe(TEMPLATES_V1[0].items.length + 3);
    expect((await v2.programs.get('main')).inSeasonPerWeek).toBe(2);
    // the unfinished workout can still be finished, and new sets still work
    await logSet({ sessionId: s2, slotId: 'fb1-1', exerciseId: 'box-squat-db', weight: 32.5, reps: 8 }, v2);
    expect(await finishSession(s2, v2)).toBe('finished');
    expect(await v2.sets.count()).toBe(4);
  });

  it('template migration is idempotent and never duplicates an exercise already added by hand', () => {
    const once = migrateTemplatesToV2(TEMPLATES_V1);
    expect(migrateTemplatesToV2(once)).toEqual(once);
    const byHand = structuredClone(TEMPLATES_V1);
    byHand[1].items.push({ slotId: 'x-1', exerciseId: 'pogo-hops', sets: 2, repMin: 10, repMax: 10, rest: 60 });
    const m = migrateTemplatesToV2(byHand);
    expect(m[1].items.filter((x) => x.exerciseId === 'pogo-hops').length).toBe(1);
  });

  it('importing an old (v1) backup brings its templates up to v2 and keeps its sets', async () => {
    const backup = {
      app: 'gymlog', schemaVersion: 1, exportedAt: '2026-12-10T00:00:00Z',
      data: {
        templates: structuredClone(TEMPLATES_V1), programs: [{ id: 'main', name: 'Full Body x3', workoutsPerWeek: 3, templateIds: ['fb1', 'fb2', 'fb3'] }],
        sessions: [{ id: 'old', programId: 'main', templateId: 'fb2', templateName: 'Full Body 2', date: '2026-12-01', startedAt: 1, finishedAt: 2, status: 'finished', currentIndex: 0, items: [] }],
        sets: [{ id: 'o1', sessionId: 'old', slotId: 'fb2-1', exerciseId: 'db-rdl', setNumber: 1, weight: 40, unit: 'kg', reps: 8, type: 'working', rir: null, note: '', loggedAt: 5, editedAt: null }],
      },
    };
    await importAll(backup, d);
    expect((await d.sets.get('o1')).reps).toBe(8);
    const fb2 = await d.templates.get('fb2');
    expect(fb2.items.filter((x) => x.section === 'Add-ons').length).toBe(4);
    expect((await d.programs.get('main')).inSeasonPerWeek).toBe(2);
  });
});

describe('in-season', () => {
  it('applies in-season sets to new sessions only; history never changes', async () => {
    const normal = await startSession('fb1', '2026-12-07', d);
    await logSet({ sessionId: normal, slotId: 'fb1-1', exerciseId: 'box-squat-db', weight: 30, reps: 10 }, d);
    await setInSeason(true, d);
    expect((await d.sessions.get(normal)).items[0].sets).toBe(3); // started before: unchanged
    await finishSession(normal, d);

    const s = await d.sessions.get(await startSession('fb1', '2026-12-14', d));
    expect(s.inSeason).toBe(true);
    const by = Object.fromEntries(s.items.map((x) => [x.exerciseId, x]));
    expect([by['box-squat-db'].sets, by['box-squat-db'].fullSets]).toEqual([2, 3]);
    expect(by['leg-extension'].sets).toBe(3);
    expect(by['standing-calf-raise'].sets).toBe(3);
    expect(by['cable-hip-abduction'].sets).toBe(2);
    // prefill still comes from last time: same weights
    expect((await lastTimeSets('box-squat-db', s.id, d))[0].weight).toBe(30);

    await setInSeason(false, d);
    expect((await d.sessions.get(s.id)).items[0].sets).toBe(2); // switching off doesn't rewrite it either
    await finishSession(s.id, d); // no sets -> discarded
    const after = await d.sessions.get(await startSession('fb1', '2026-12-15', d));
    expect(after.items[0].sets).toBe(3);
  });

  it('per-slot in-season sets can be changed or cleared', async () => {
    await setInSeasonSets('fb1', 'fb1-6', 2, d);   // leg extension down to 2
    await setInSeasonSets('fb1', 'fb1-1', null, d); // squat back to normal
    await setInSeason(true, d);
    const s = await d.sessions.get(await startSession('fb1', '2026-12-14', d));
    expect(s.items.find((x) => x.slotId === 'fb1-6').sets).toBe(2);
    expect(s.items.find((x) => x.slotId === 'fb1-1').sets).toBe(3);
    // a cleared slot stays cleared even if the migration logic runs again
    expect(migrateTemplatesToV2([await d.templates.get('fb1')])[0].items.find((x) => x.slotId === 'fb1-1').inSeasonSets).toBeNull();
  });
});

describe('timed sets', () => {
  it('logs seconds instead of reps, survives a restart, prefills and edits', async () => {
    const sid = await startSession('fb3', '2026-12-07', d);
    const r = await logSet({ sessionId: sid, slotId: 'fb3-a3', exerciseId: 'side-plank', weight: 0, seconds: 30 }, d);
    expect([r.reps, r.seconds]).toEqual([null, 30]);
    await expect(logSet({ sessionId: sid, slotId: 'fb3-a3', exerciseId: 'side-plank', weight: 0, seconds: 30, reps: 5 }, d)).rejects.toThrow();
    await expect(logSet({ sessionId: sid, slotId: 'fb3-a3', exerciseId: 'side-plank', weight: 0, seconds: 2.5 }, d)).rejects.toThrow();
    await expect(logSet({ sessionId: sid, slotId: 'fb3-a3', exerciseId: 'side-plank', weight: 0 }, d)).rejects.toThrow();
    await finishSession(sid, d);
    const name = d.name; d.close();
    const d2 = createDb(name); await d2.open();
    const s2 = await startSession('fb3', '2026-12-14', d2);
    const last = await lastTimeSets('side-plank', s2, d2);
    expect(placeholderFor(1, last, [])).toEqual({ weight: 0, reps: null, seconds: 30 });
    await editSet(r.id, { weight: 0, seconds: 35 }, d2);
    expect(await d2.sets.get(r.id)).toMatchObject({ reps: null, seconds: 35 });
  });

  it('sanity warnings for seconds', () => {
    expect(sanityWarnings({ weight: 0, seconds: 30 }, null)).toEqual([]);
    expect(sanityWarnings({ weight: 0, seconds: 0 }, null)).toEqual(['0 seconds']);
    expect(sanityWarnings({ weight: 0, seconds: 900 }, null).length).toBe(1);
  });

  it('rejects fractional reps (they were never valid in the app)', async () => {
    const sid = await startSession('fb1', '2026-12-07', d);
    await expect(logSet({ sessionId: sid, slotId: 'fb1-1', exerciseId: 'box-squat-db', weight: 30, reps: 8.5 }, d)).rejects.toThrow();
  });
});

describe('customized workout', () => {
  const custom = (id = 'fb3', date = '2026-12-27') => startSession(id, date, d, { customized: true });
  const bench = (sessionId, weight = 40) => logSet({ sessionId, slotId: 'fb3-3', exerciseId: 'db-bench-press', weight, reps: 10 }, d);

  it("takes the suggested workout's turn, counts in history and leaves the template alone", async () => {
    const before = await d.templates.toArray();
    const two = await startSession('fb2', '2026-12-25', d);
    await logSet({ sessionId: two, slotId: 'fb2-1', exerciseId: 'db-rdl', weight: 40, reps: 8 }, d);
    await finishSession(two, d);
    await d.sessions.update(two, { startedAt: 1 });
    expect(await nextTemplateId(d)).toBe('fb3');

    const sid = await custom();
    await setSkipped(sid, 'fb3-1', true, d);
    await bench(sid);
    // Even if asked to, a customized workout must not change the program.
    await swapExercise({ sessionId: sid, slotId: 'fb3-5', newExerciseId: 'cable-curl', permanent: true }, d);
    await addExerciseToSession({ sessionId: sid, alsoTemplate: true, exerciseId: 'leg-extension', sets: 2, repMin: 10, repMax: 12, rest: 60 }, d);
    await finishSession(sid, d);

    const s = await d.sessions.get(sid);
    expect([s.templateName, s.customized, s.templateId]).toEqual(['Customized Full Body 3', true, 'fb3']);
    expect(s.items.filter((x) => x.skipped).map((x) => x.slotId)).toEqual(['fb3-1']);
    expect(await nextTemplateId(d)).toBe('fb1');
    expect(await d.templates.toArray()).toEqual(before);
    const one = await startSession('fb1', '2026-12-29', d);
    expect((await lastTimeSets('db-bench-press', one, d)).map((x) => x.weight)).toEqual([40]);
  });

  it('never hides logged sets, and keeps at least one exercise', async () => {
    const sid = await custom();
    await bench(sid);
    await expect(setSkipped(sid, 'fb3-3', true, d)).rejects.toThrow('logged sets');
    const s = await d.sessions.get(sid);
    for (const it of s.items) if (it.slotId !== 'fb3-3') await setSkipped(sid, it.slotId, true, d);
    expect((await d.sessions.get(sid)).currentIndex).toBe(2);
    await d.sets.clear();
    await expect(setSkipped(sid, 'fb3-3', true, d)).rejects.toThrow('at least one');
  });

  it('a regular workout can be customized and turned back without losing sets', async () => {
    const sid = await startSession('fb3', '2026-12-27', d);
    await bench(sid);
    await expect(setSkipped(sid, 'fb3-1', true, d)).rejects.toThrow();
    await setCustomized(sid, true, d);
    await setSkipped(sid, 'fb3-1', true, d);
    await setCustomized(sid, false, d);
    const s = await d.sessions.get(sid);
    expect([s.templateName, s.customized, s.items.some((x) => x.skipped)]).toEqual(['Full Body 3', false, false]);
    expect(await d.sets.count()).toBe(1);
  });

  it('weights from a one-off swap are shown the next time the regular workout is done', async () => {
    const sid = await custom();
    await swapExercise({ sessionId: sid, slotId: 'fb3-3', newExerciseId: 'machine-chest-press' }, d);
    await logSet({ sessionId: sid, slotId: 'fb3-3', exerciseId: 'machine-chest-press', weight: 50, reps: 10 }, d);
    await finishSession(sid, d);
    await d.sessions.update(sid, { startedAt: 1 });
    const next = await d.sessions.get(await startSession('fb3', '2027-01-03', d));
    expect(next.items.find((x) => x.slotId === 'fb3-3').exerciseId).toBe('db-bench-press');
    const hint = await lastSlotSwap(next, 'fb3-3', d);
    expect([hint.exerciseId, hint.sets.map((x) => x.weight)]).toEqual(['machine-chest-press', [50]]);
  });

  it.each([['fb1', 'fb2'], ['fb2', 'fb3'], ['fb3', 'fb1']])('customized %s is followed by %s; its weights show in the next regular and customized one', async (id, next) => {
    const { slotId, exerciseId } = (await d.templates.get(id)).items[1];
    const a = await custom(id);
    await logSet({ sessionId: a, slotId, exerciseId, weight: 33, reps: 9 }, d);
    await finishSession(a, d);
    expect(await nextTemplateId(d)).toBe(next);
    for (const customized of [false, true]) {
      const b = await startSession(id, '2027-01-03', d, { customized });
      expect((await lastTimeSets(exerciseId, b, d)).map((x) => [x.weight, x.reps])).toEqual([[33, 9]]);
      await finishSession(b, d); // empty, so discarded
    }
  });

  it('visibleIndex steps past skipped exercises', () => {
    const items = [{ skipped: true }, {}, { skipped: true }];
    expect([0, 1, 2, undefined].map((i) => visibleIndex(items, i))).toEqual([1, 1, 1, 1]);
  });

  it('survives export and import', async () => {
    const sid = await custom();
    await setSkipped(sid, 'fb3-1', true, d);
    await bench(sid);
    const d2 = createDb('t' + n++); await d2.open();
    await importAll(structuredClone(await exportAll(d)), d2);
    expect(await d2.sessions.get(sid)).toEqual(await d.sessions.get(sid));
  });

  it('v2 -> v3 keeps a workout in progress and its sets exactly as they were', async () => {
    const name = 't' + n++;
    const v2 = new Dexie(name);
    v2.version(2).stores({
      exercises: 'id, name', templates: 'id, order', programs: 'id',
      sessions: 'id, date, status, startedAt', sets: 'id, sessionId, exerciseId, [exerciseId+loggedAt], loggedAt',
      activityTypes: 'id, order', activities: 'id, date', meta: 'key',
    });
    await v2.open();
    const session = { id: 'a', templateId: 'fb3', templateName: 'Full Body 3', date: '2026-12-27', startedAt: 5, status: 'active', currentIndex: 1, items: structuredClone(TEMPLATES[2].items) };
    const set = { id: 'x', sessionId: 'a', slotId: 'fb3-3', exerciseId: 'db-bench-press', setNumber: 1, weight: 41.25, reps: 9, loggedAt: 6 };
    await v2.table('sessions').add(session);
    await v2.table('sets').add(set);
    v2.close();
    const d3 = createDb(name); await d3.open();
    expect(await d3.sessions.toArray()).toEqual([{ ...session, customized: false }]);
    expect(await d3.sets.toArray()).toEqual([set]);
  });
});
