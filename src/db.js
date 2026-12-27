import Dexie from 'dexie';
import { EXERCISES } from './seed/exercises.js';
import { TEMPLATES, PROGRAM, ACTIVITY_TYPES, migrateTemplatesToV2 } from './seed/program.js';

// ---------------------------------------------------------------------------
// Schema. NEVER edit an existing version block: add a new db.version(n+1)
// with an .upgrade() so data on the phone is migrated, not wiped.
// ---------------------------------------------------------------------------
export const SCHEMA_VERSION = 3;

export function createDb(name = 'gymlog') {
  const db = new Dexie(name);
  db.version(1).stores({
    exercises: 'id, name',
    templates: 'id, order',
    programs: 'id',
    sessions: 'id, date, status, startedAt',
    sets: 'id, sessionId, exerciseId, [exerciseId+loggedAt], loggedAt',
    activityTypes: 'id, order',
    activities: 'id, date',
    meta: 'key',
  });
  // v2: in-season set counts, add-ons, timed sets. No index changes; data upgrade only.
  // Logged sets are not touched: reps on per-side exercises were already per side.
  db.version(2).stores({}).upgrade(async (tx) => {
    const ex = tx.table('exercises');
    const have = new Set(await ex.toCollection().primaryKeys());
    const missing = EXERCISES.filter((e) => !have.has(e.id)).map((e) => ({ ...e, custom: false }));
    if (missing.length) await ex.bulkAdd(missing);
    const templates = tx.table('templates');
    await templates.bulkPut(migrateTemplatesToV2(await templates.toArray()));
    await tx.table('programs').toCollection().modify(migrateProgramToV2);
  });
  // v3: customized workouts. Every workout logged before this was a regular one. Sets are not touched.
  db.version(3).stores({}).upgrade((tx) => tx.table('sessions').toCollection().modify(migrateSessionToV3));
  db.on('populate', (tx) => {
    tx.table('exercises').bulkAdd(EXERCISES.map((e) => ({ ...e, custom: false })));
    tx.table('templates').bulkAdd(structuredClone(TEMPLATES));
    tx.table('programs').add(structuredClone(PROGRAM));
    tx.table('activityTypes').bulkAdd(ACTIVITY_TYPES);
  });
  return db;
}

function migrateProgramToV2(p) {
  if (p.id === 'main' && p.inSeasonPerWeek == null) p.inSeasonPerWeek = 2;
  return p;
}

function migrateSessionToV3(s) {
  if (s.customized === undefined) s.customized = false;
  return s;
}

/** Bring the tables of an older backup up to the current schema before importing. */
export function migrateBackupData(data, fromVersion) {
  const out = { ...data };
  if (fromVersion < 2) {
    if (out.templates) out.templates = migrateTemplatesToV2(out.templates);
    if (out.programs) out.programs = out.programs.map((p) => migrateProgramToV2({ ...p }));
  }
  if (fromVersion < 3 && out.sessions) out.sessions = out.sessions.map((s) => migrateSessionToV3({ ...s }));
  return out;
}

export const db = createDb();

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
export async function getInSeason(d = db) { return (await d.meta.get('inSeason'))?.value === true; }
export async function setInSeason(on, d = db) { await d.meta.put({ key: 'inSeason', value: !!on }); }

/** Set (or clear with null) a template slot's in-season set count. */
export async function setInSeasonSets(templateId, slotId, n, d = db) {
  return d.transaction('rw', d.templates, async () => {
    const t = await d.templates.get(templateId);
    // null = "same as normal" (kept as null, not deleted, so a migration never re-adds a default)
    const items = t.items.map((it) => (it.slotId === slotId ? { ...it, inSeasonSets: n ?? null } : it));
    await d.templates.update(templateId, { items });
  });
}

export const uid = () =>
  (globalThis.crypto?.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

// ---------------------------------------------------------------------------
// Dates (local time, Monday-first weeks)
// ---------------------------------------------------------------------------
export function isoDate(d = new Date()) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
export function parseDate(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
export function weekStart(d = new Date()) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}
export function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
export function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t - y0) / 86400000 + 1) / 7);
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------
export async function getActiveSession(d = db) {
  return d.sessions.where('status').equals('active').first();
}

/**
 * The workout after the last one started, in program order. A customized workout keeps the
 * templateId of the workout it stands in for, so it takes that workout's turn.
 */
export async function nextTemplateId(d = db, programId = 'main') {
  const program = await d.programs.get(programId);
  const ids = program.templateIds;
  const last = await d.sessions.orderBy('startedAt').reverse().filter((s) => ids.includes(s.templateId)).first();
  if (!last) return ids[0];
  return ids[(ids.indexOf(last.templateId) + 1) % ids.length];
}

/**
 * Start a session from a template. Copies the exercise list so later template edits never
 * change history. The In-season switch is read here, once: the session stores its own set
 * counts, so flipping the switch later never changes a started or finished workout.
 * `customized`: a one-off version of the template. Exercises can be skipped, and nothing
 * done in it changes the template.
 */
export async function startSession(templateId, date = isoDate(), d = db, { customized = false } = {}) {
  return d.transaction('rw', d.sessions, d.templates, d.meta, async () => {
    const existing = await d.sessions.where('status').equals('active').first();
    if (existing) return existing.id;
    const t = await d.templates.get(templateId);
    const inSeason = await getInSeason(d);
    const id = uid();
    await d.sessions.add({
      id, programId: 'main', templateId, templateName: sessionName(t, customized), date, customized,
      startedAt: Date.now(), finishedAt: null, status: 'active', currentIndex: 0, inSeason,
      items: t.items.map((it) => ({
        ...it, plannedExerciseId: it.exerciseId, fullSets: it.sets,
        sets: inSeason && it.inSeasonSets > 0 ? it.inSeasonSets : it.sets,
      })),
    });
    return id;
  });
}

const sessionName = (template, customized) => (customized ? `Customized ${template.name}` : template.name);

/**
 * Turn a started workout into a customized one, or back into the regular one. Logged sets
 * always stay. Going back to regular brings skipped exercises back.
 */
export async function setCustomized(id, customized, d = db) {
  return d.transaction('rw', d.sessions, d.templates, async () => {
    const s = await d.sessions.get(id);
    const t = await d.templates.get(s.templateId);
    const items = customized ? s.items : s.items.map((it) => ({ ...it, skipped: false }));
    await d.sessions.update(id, { customized, templateName: sessionName(t, customized), items });
  });
}

/**
 * Skip an exercise in a customized workout, or bring it back. The slot stays in the session,
 * marked as skipped, so the log shows what was left out. An exercise with logged sets can't
 * be skipped (its sets would be hidden), and neither can the last one left.
 */
export async function setSkipped(sessionId, slotId, skipped, d = db) {
  return d.transaction('rw', d.sessions, d.sets, async () => {
    const s = await d.sessions.get(sessionId);
    if (!s.customized) throw new Error('Only a customized workout can skip exercises');
    if (skipped) {
      const logged = await d.sets.where('sessionId').equals(sessionId).filter((x) => x.slotId === slotId).count();
      if (logged) throw new Error('This exercise has logged sets');
      if (!s.items.some((it) => it.slotId !== slotId && !it.skipped)) throw new Error('Keep at least one exercise');
    }
    const items = s.items.map((it) => (it.slotId === slotId ? { ...it, skipped } : it));
    await d.sessions.update(sessionId, { items, currentIndex: visibleIndex(items, s.currentIndex) });
  });
}

/** Index `i`, or the nearest exercise that isn't skipped (later ones first). */
export function visibleIndex(items, i = 0) {
  const at = Math.max(0, Math.min(i || 0, items.length - 1));
  for (let k = at; k < items.length; k++) if (!items[k].skipped) return k;
  for (let k = at - 1; k >= 0; k--) if (!items[k].skipped) return k;
  return at;
}

export async function finishSession(id, d = db) {
  return d.transaction('rw', d.sessions, d.sets, async () => {
    const n = await d.sets.where('sessionId').equals(id).count();
    if (n === 0) { await d.sessions.delete(id); return 'discarded'; }
    await d.sessions.update(id, { status: 'finished', finishedAt: Date.now() });
    return 'finished';
  });
}

export async function reopenSession(id, d = db) {
  return d.transaction('rw', d.sessions, async () => {
    const active = await d.sessions.where('status').equals('active').first();
    if (active && active.id !== id) throw new Error('Another workout is in progress.');
    await d.sessions.update(id, { status: 'active', finishedAt: null });
  });
}

export async function deleteSession(id, d = db) {
  return d.transaction('rw', d.sessions, d.sets, async () => {
    await d.sets.where('sessionId').equals(id).delete();
    await d.sessions.delete(id);
  });
}

/** Replace a started workout with another template on the same day. Deletes its logged sets. */
export async function switchSession(id, templateId, d = db) {
  return d.transaction('rw', d.sessions, d.sets, d.templates, d.meta, async () => {
    const old = await d.sessions.get(id);
    await d.sets.where('sessionId').equals(id).delete();
    await d.sessions.delete(id);
    return startSession(templateId, old.date, d);
  });
}

export async function setCurrentIndex(id, i, d = db) { await d.sessions.update(id, { currentIndex: i }); }

// ---------------------------------------------------------------------------
// Sets: saved one by one, the moment they're confirmed.
// ---------------------------------------------------------------------------
export function sessionSets(sessionId, d = db) {
  return d.sets.where('sessionId').equals(sessionId).sortBy('loggedAt');
}

/**
 * A set measures either reps or seconds (timed exercises), never both.
 * Returns { reps, seconds } with the unused one set to null, or throws.
 */
function amount({ weight, reps, seconds }) {
  if (!Number.isFinite(weight)) throw new Error('Weight must be a number');
  const timed = seconds !== undefined && seconds !== null;
  if (timed) {
    if (!Number.isInteger(seconds) || seconds < 0) throw new Error('Seconds must be a whole number');
    if (reps !== undefined && reps !== null) throw new Error('A set has reps or seconds, not both');
    return { reps: null, seconds };
  }
  if (!Number.isInteger(reps) || reps < 0) throw new Error('Reps must be a whole number');
  return { reps, seconds: null };
}

/** Save one confirmed set. Returns the saved row. */
export async function logSet({ sessionId, slotId, exerciseId, weight, reps, seconds, type = 'working', note = '' }, d = db) {
  const amt = amount({ weight, reps, seconds });
  return d.transaction('rw', d.sets, d.sessions, async () => {
    const session = await d.sessions.get(sessionId);
    if (!session) throw new Error('Session not found');
    const existing = await d.sets.where('sessionId').equals(sessionId)
      .filter((x) => x.slotId === slotId && x.exerciseId === exerciseId).count();
    const row = {
      id: uid(), sessionId, slotId, exerciseId, setNumber: existing + 1,
      weight, unit: 'kg', reps: amt.reps, seconds: amt.seconds, type, rir: null, note,
      loggedAt: Date.now(), editedAt: null,
    };
    await d.sets.add(row);
    return row;
  });
}

export async function editSet(id, { weight, reps, seconds }, d = db) {
  const amt = amount({ weight, reps, seconds });
  await d.sets.update(id, { weight, ...amt, editedAt: Date.now() });
}

/** Delete a set and renumber the remaining sets of the same exercise in that session. */
export async function deleteSet(id, d = db) {
  return d.transaction('rw', d.sets, async () => {
    const row = await d.sets.get(id);
    if (!row) return;
    await d.sets.delete(id);
    const rest = (await d.sets.where('sessionId').equals(row.sessionId)
      .filter((x) => x.slotId === row.slotId && x.exerciseId === row.exerciseId).toArray())
      .sort((a, b) => a.setNumber - b.setNumber);
    for (let i = 0; i < rest.length; i++) {
      if (rest[i].setNumber !== i + 1) await d.sets.update(rest[i].id, { setNumber: i + 1 });
    }
  });
}

/** Sets from the most recent OTHER session in which this exercise was done. */
export async function lastTimeSets(exerciseId, currentSessionId, d = db) {
  const recent = await d.sets.where('[exerciseId+loggedAt]')
    .between([exerciseId, Dexie.minKey], [exerciseId, Dexie.maxKey]).reverse()
    .filter((x) => x.sessionId !== currentSessionId).first();
  if (!recent) return [];
  return (await d.sets.where('sessionId').equals(recent.sessionId)
    .filter((x) => x.exerciseId === exerciseId).toArray())
    .sort((a, b) => a.setNumber - b.setNumber);
}

/** Heaviest weight ever logged for an exercise (excluding a session). */
export async function bestWeight(exerciseId, excludeSessionId, d = db) {
  let best = null;
  await d.sets.where('[exerciseId+loggedAt]').between([exerciseId, Dexie.minKey], [exerciseId, Dexie.maxKey])
    .each((x) => { if (x.sessionId !== excludeSessionId && (best === null || x.weight > best)) best = x.weight; });
  return best;
}

/** Placeholder values for set n: last session's set n -> this session's previous set -> last session's last set. */
export function placeholderFor(n, lastSets, thisSets) {
  const pick = (x) => (x ? { weight: x.weight, reps: x.reps ?? null, seconds: x.seconds ?? null } : null);
  return pick(lastSets.find((x) => x.setNumber === n))
    || pick(thisSets[thisSets.length - 1])
    || pick(lastSets[lastSets.length - 1]);
}

/** Warnings for likely typos. Empty array = looks fine. */
export function sanityWarnings({ weight, reps, seconds }, best) {
  const w = [];
  if (seconds !== undefined && seconds !== null) {
    if (seconds === 0) w.push('0 seconds');
    if (seconds > 600) w.push('over 10 minutes');
  } else {
    if (reps === 0) w.push('0 reps');
    if (reps > 50) w.push('over 50 reps');
  }
  if (best > 0 && weight > best * 1.5) w.push(`over 50% above your best (${best} kg)`);
  return w;
}

// ---------------------------------------------------------------------------
// Substitution
// ---------------------------------------------------------------------------
export async function swapExercise({ sessionId, slotId, templateId, newExerciseId, permanent }, d = db) {
  return d.transaction('rw', d.sessions, d.templates, async () => {
    if (sessionId) {
      const s = await d.sessions.get(sessionId);
      const items = s.items.map((it) => (it.slotId === slotId ? { ...it, exerciseId: newExerciseId } : it));
      await d.sessions.update(sessionId, { items });
      templateId = templateId || s.templateId;
      if (s.customized) permanent = false; // a customized workout never changes the program
    }
    if (permanent && templateId) {
      const t = await d.templates.get(templateId);
      const items = t.items.map((it) => (it.slotId === slotId ? { ...it, exerciseId: newExerciseId } : it));
      await d.templates.update(templateId, { items });
    }
  });
}

/**
 * What this slot looked like the last time this workout was done, if a DIFFERENT exercise
 * was used there than the one in the slot now (e.g. a one-off swap). Returns
 * { exerciseId, sets } or null. Histories stay separate: this is only a hint.
 * Customized workouts count too, so weights from a one-off swap stay visible next time.
 */
export async function lastSlotSwap(session, slotId, d = db) {
  const item = session.items.find((x) => x.slotId === slotId);
  if (!item) return null;
  const prev = await d.sessions.orderBy('startedAt').reverse()
    .filter((s) => s.id !== session.id && s.templateId === session.templateId && s.startedAt < session.startedAt)
    .first();
  if (!prev) return null;
  const pItem = prev.items.find((x) => x.slotId === slotId);
  if (!pItem || pItem.exerciseId === item.exerciseId) return null;
  const sets = (await d.sets.where('sessionId').equals(prev.id)
    .filter((x) => x.slotId === slotId && x.exerciseId === pItem.exerciseId).toArray())
    .sort((a, b) => a.setNumber - b.setNumber);
  if (!sets.length) return null;
  return { exerciseId: pItem.exerciseId, sets, date: prev.date };
}

// ---------------------------------------------------------------------------
// Adding / removing exercises
// ---------------------------------------------------------------------------
const newSlot = ({ exerciseId, sets, repMin, repMax, seconds = null, rest }) => ({
  slotId: 'x-' + uid(), exerciseId, sets, repMin, repMax, seconds, rest, section: null, superset: null,
});

/** Add an exercise to the end of a running workout; optionally to its template too. Returns the new index. */
export async function addExerciseToSession({ sessionId, alsoTemplate, ...cfg }, d = db) {
  return d.transaction('rw', d.sessions, d.templates, async () => {
    const s = await d.sessions.get(sessionId);
    const slot = newSlot(cfg);
    const items = [...s.items, { ...slot, plannedExerciseId: slot.exerciseId, fullSets: slot.sets, added: true }];
    await d.sessions.update(sessionId, { items });
    if (alsoTemplate && s.templateId && !s.customized) {
      const t = await d.templates.get(s.templateId);
      if (t) await d.templates.update(t.id, { items: [...t.items, slot] });
    }
    return items.length - 1;
  });
}

export async function addExerciseToTemplate(templateId, cfg, d = db) {
  return d.transaction('rw', d.templates, async () => {
    const t = await d.templates.get(templateId);
    await d.templates.update(templateId, { items: [...t.items, newSlot(cfg)] });
  });
}

/** Remove an exercise from a template. Past workouts keep their own copy, so history is untouched. */
export async function removeFromTemplate(templateId, slotId, d = db) {
  return d.transaction('rw', d.templates, async () => {
    const t = await d.templates.get(templateId);
    await d.templates.update(templateId, { items: t.items.filter((x) => x.slotId !== slotId) });
  });
}

// ---------------------------------------------------------------------------
// Activities
// ---------------------------------------------------------------------------
export async function saveActivity({ id, typeId, date, durationMin }, d = db) {
  const row = { id: id || uid(), typeId, date, durationMin: durationMin || null, createdAt: Date.now() };
  await d.activities.put(row);
  return row;
}

// ---------------------------------------------------------------------------
// Backup
// ---------------------------------------------------------------------------
const TABLES = ['exercises', 'templates', 'programs', 'sessions', 'sets', 'activityTypes', 'activities', 'meta'];

export async function exportAll(d = db) {
  const data = {};
  for (const t of TABLES) data[t] = await d.table(t).toArray();
  return { app: 'gymlog', schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), data };
}

export function validateBackup(obj) {
  if (!obj || obj.app !== 'gymlog' || typeof obj.data !== 'object') throw new Error('This is not a gym logger backup file.');
  if (obj.schemaVersion > SCHEMA_VERSION) throw new Error('Backup is from a newer app version. Update the app first.');
  const counts = {};
  for (const t of TABLES) {
    if (obj.data[t] && !Array.isArray(obj.data[t])) throw new Error(`Backup table "${t}" is damaged.`);
    counts[t] = obj.data[t]?.length || 0;
  }
  return counts;
}

/** Merge a backup into the database. Rows are matched by id, so importing twice never duplicates. */
export async function importAll(obj, d = db) {
  validateBackup(obj);
  const data = migrateBackupData(obj.data, obj.schemaVersion || 1);
  await d.transaction('rw', TABLES.map((t) => d.table(t)), async () => {
    for (const t of TABLES) if (data[t]?.length) await d.table(t).bulkPut(data[t]);
    // Only one workout may be in progress: keep the newest, mark older ones finished.
    const active = (await d.sessions.where('status').equals('active').toArray()).sort((a, b) => b.startedAt - a.startedAt);
    for (const s of active.slice(1)) await d.sessions.update(s.id, { status: 'finished', finishedAt: s.finishedAt || Date.now() });
  });
}
