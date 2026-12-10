import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import {
  createDb, startSession, logSet, editSet, deleteSet, finishSession, lastTimeSets, placeholderFor,
  sanityWarnings, swapExercise, switchSession, lastSlotSwap, addExerciseToSession, addExerciseToTemplate, removeFromTemplate, exportAll, importAll, nextTemplateId, getActiveSession, saveActivity,
} from '../src/db.js';
import { rankSubstitutes } from '../src/substitute.js';
import { EXERCISES } from '../src/seed/exercises.js';
import { TEMPLATES } from '../src/seed/program.js';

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
    expect(placeholderFor(2, last, [])).toEqual({ weight: 30, reps: 9 });
    expect(placeholderFor(4, last, [{ weight: 31, reps: 7 }])).toEqual({ weight: 31, reps: 7 });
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
    expect((await d.templates.get('fb2')).items.length).toBe(6);
    await addExerciseToSession({ sessionId: sid, exerciseId: 'crunch', sets: 2, repMin: 15, repMax: 20, rest: 60, alsoTemplate: true }, d);
    const t = await d.templates.get('fb2');
    expect(t.items.at(-1).exerciseId).toBe('crunch');
    await removeFromTemplate('fb2', t.items.at(-1).slotId, d);
    await addExerciseToTemplate('fb3', { exerciseId: 'leg-extension', sets: 3, repMin: 10, repMax: 12, rest: 60 }, d);
    expect((await d.templates.get('fb2')).items.length).toBe(6);
    expect((await d.templates.get('fb3')).items.at(-1).exerciseId).toBe('leg-extension');
    expect((await d.sessions.get(sid)).items.length).toBe(8); // session keeps its own copy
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
