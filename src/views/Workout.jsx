import { useEffect, useRef, useState } from 'preact/hooks';
import {
  db, logSet, editSet, deleteSet, finishSession, deleteSession, reopenSession, setCurrentIndex,
  lastTimeSets, bestWeight, placeholderFor, sanityWarnings, swapExercise, parseDate,
  lastSlotSwap, addExerciseToSession, setSkipped, visibleIndex,
} from '../db.js';
import { useLive, useWakeLock, useTick, useSwipe, go } from '../hooks.js';
import { Sheet, Stepper, Confirm, fmt, parseNum, repRange, setLabel, amountUnit, isTimed } from '../ui.jsx';
import { SwapSheet } from './SwapSheet.jsx';
import { ChangeWorkoutSheet } from './ChangeWorkoutSheet.jsx';
import { AddExerciseSheet } from './AddExerciseSheet.jsx';

// ---------- rest timer (persisted so it survives a reload) ----------
const REST_KEY = 'gymlog.rest';
const loadRest = () => { try { return JSON.parse(localStorage.getItem(REST_KEY)); } catch { return null; } };
const saveRest = (r) => (r ? localStorage.setItem(REST_KEY, JSON.stringify(r)) : localStorage.removeItem(REST_KEY));

let audioCtx = null;
function unlockAudio() {
  try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume(); } catch {}
}
function beep() {
  try {
    if (!audioCtx) return;
    [0, 0.3].forEach((t) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(audioCtx.destination);
      g.gain.setValueAtTime(0.3, audioCtx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + t + 0.2);
      o.start(audioCtx.currentTime + t); o.stop(audioCtx.currentTime + t + 0.22);
    });
  } catch {}
  navigator.vibrate?.([200, 100, 200]);
}

const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function Workout({ sessionId }) {
  const session = useLive(() => db.sessions.get(sessionId), [sessionId]);
  const sets = useLive(() => db.sets.where('sessionId').equals(sessionId).sortBy('loggedAt'), [sessionId]);
  const exercises = useLive(async () => Object.fromEntries((await db.exercises.toArray()).map((e) => [e.id, e])), []);

  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('');   // reps, or seconds for timed exercises
  const [warn, setWarn] = useState(null);
  const [toast, setToast] = useState(null);
  const [rest, setRest] = useState(loadRest);
  const [sheet, setSheet] = useState(null); // 'list' | 'swap' | 'finish' | 'delete' | {edit: set}
  const [extra, setExtra] = useState(false);
  const [last, setLast] = useState({ sets: [], best: null, key: '' });
  const [slotSwap, setSlotSwap] = useState(null);
  const saving = useRef(false);

  const active = session?.status === 'active';
  useWakeLock(active);
  useTick(!!rest);

  const idx = session ? visibleIndex(session.items, session.currentIndex) : 0;
  const item = session?.items[idx];
  const ex = item && exercises?.[item.exerciseId];

  // Reset inputs when moving to another exercise.
  useEffect(() => { setWeight(''); setReps(''); setWarn(null); setExtra(false); }, [idx, item?.exerciseId]);

  // Load "last time" for the current exercise.
  useEffect(() => {
    if (!item) return;
    let off = false;
    const key = item.exerciseId;
    Promise.all([lastTimeSets(key, sessionId), bestWeight(key, sessionId)]).then(([s, b]) => {
      if (!off) setLast({ sets: s, best: b, key });
    });
    return () => { off = true; };
  }, [item?.exerciseId, sessionId]);

  // Was a different exercise used in this slot last time? (shown greyed, as a hint)
  useEffect(() => {
    if (!session || !item) return;
    let off = false;
    lastSlotSwap(session, item.slotId).then((r) => { if (!off) setSlotSwap(r ? { ...r, slotId: item.slotId, forEx: item.exerciseId } : null); });
    return () => { off = true; };
  }, [session?.id, item?.slotId, item?.exerciseId]);

  // A customized workout opens on its exercise list, so you can pick what to skip first.
  const ready = !!session && !!sets;
  useEffect(() => { if (ready && active && session.customized && !sets.length) setSheet('list'); }, [ready, session?.customized]);

  // Rest timer finished?
  const restLeft = rest ? Math.ceil((rest.endsAt - Date.now()) / 1000) : 0;
  useEffect(() => {
    if (rest && restLeft <= 0 && !rest.done) {
      beep();
      const r = { ...rest, done: true };
      setRest(r); saveRest(r);
      setTimeout(() => { setRest((cur) => (cur && cur.endsAt === r.endsAt ? null : cur)); saveRest(null); }, 4000);
    }
  }, [restLeft]);

  const swipe = useSwipe(() => move(1), () => move(-1));

  if (!session || !sets || !exercises) return <div class="page"><p class="muted pad">Loading…</p></div>;
  if (!item) return <div class="page"><p class="pad">This workout has no exercises.</p></div>;

  // Skipped exercises stay in the session but are left out of the flow.
  const order = session.items.map((_, i) => i).filter((i) => !session.items[i].skipped);
  const pos = order.indexOf(idx);
  const isLast = pos === order.length - 1;
  const addMode = session.customized ? 'customized' : 'session';

  const lastSets = last.key === item.exerciseId ? last.sets : [];
  const slotSets = sets.filter((x) => x.slotId === item.slotId);
  const exSets = slotSets.filter((x) => x.exerciseId === item.exerciseId);
  const nextNo = exSets.length + 1;
  const ph = placeholderFor(nextNo, lastSets, exSets);
  const isBW = ex.load === 'bodyweight';
  const timed = isTimed(ex);
  const phWeight = ph ? ph.weight : (isBW ? 0 : null);
  // Placeholder for the reps/seconds field. Only use last time's value if it measured the same thing.
  const phReps = timed ? (ph?.seconds ?? item.seconds ?? null) : (ph?.reps ?? null);
  const done = slotSets.length >= item.sets;
  const showEntry = !done || extra;
  const repsUnit = amountUnit(ex);

  function move(d) {
    const n = order[pos + d];
    if (n !== undefined) setCurrentIndex(sessionId, n);
  }

  function startRest(seconds) {
    if (!seconds) return;
    const r = { endsAt: Date.now() + seconds * 1000, total: seconds };
    setRest(r); saveRest(r);
  }

  async function confirm() {
    if (saving.current) return; // no double-saves from a double tap
    unlockAudio();
    const w = weight !== '' ? parseNum(weight) : phWeight;
    const r = reps !== '' ? parseNum(reps) : phReps;
    if (!Number.isFinite(w) || !Number.isFinite(r) || !Number.isInteger(r) || r < 0) {
      setWarn([timed ? 'Enter weight and seconds first (or use the timer)' : 'Enter weight and reps first']);
      return;
    }
    const amt = timed ? { seconds: r } : { reps: r };
    const w8 = sanityWarnings({ weight: w, ...amt }, last.best);
    if (w8.length && !warn?.confirm) { setWarn(Object.assign(w8, { confirm: true })); return; }
    saving.current = true;
    try {
      const row = await logSet({ sessionId, slotId: item.slotId, exerciseId: item.exerciseId, weight: w, ...amt });
      navigator.vibrate?.(30);
      setWeight(''); setReps(''); setWarn(null); setExtra(false);
      setToast({ text: `Set ${slotSets.length + 1} saved: ${setLabel(ex, row)}`, id: row.id, at: Date.now() });
      setTimeout(() => setToast((t) => (t && t.id === row.id ? null : t)), 5000);

      // Supersets: go straight to the partner exercise, rest after the last one.
      if (item.superset) {
        const group = order.filter((i) => session.items[i].superset === item.superset);
        const gpos = group.indexOf(idx);
        if (gpos < group.length - 1) { await setCurrentIndex(sessionId, group[gpos + 1]); return; }
        startRest(item.rest);
        const first = session.items[group[0]];
        const firstDone = sets.filter((x) => x.slotId === first.slotId).length;
        if (firstDone < first.sets) await setCurrentIndex(sessionId, group[0]);
        return;
      }
      startRest(item.rest);
    } catch (e) {
      setWarn(['Could not save: ' + e.message]);
    } finally {
      saving.current = false;
    }
  }

  async function undo() {
    if (!toast) return;
    await deleteSet(toast.id);
    setToast(null); setRest(null); saveRest(null);
  }

  const lastFor = (n) => lastSets.find((x) => x.setNumber === n);
  const rows = Math.max(item.sets, slotSets.length);
  const dateStr = parseDate(session.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

  return (
    <div class="page workout">
      <header class="topbar">
        <button class="icon-btn" onClick={() => go('#/')} aria-label="Back to week">‹</button>
        <div class="topbar-title">
          <div>{session.templateName}</div>
          <div class="muted small">{active ? 'In progress' : 'Done'}{session.inSeason ? ' · in-season' : ''} · {dateStr}</div>
        </div>
        {active
          ? <button class="btn btn-small btn-primary" onClick={() => setSheet('finish')}>Finish</button>
          : <span class="done-badge">✓</span>}
      </header>

      <main class="ex-area" {...swipe}>
        {item.section && <div class="section-label">{item.section}{item.superset ? ` ${item.superset}${session.items.filter((x) => x.superset === item.superset).indexOf(item) + 1}` : ''}</div>}
        {slotSwap && slotSwap.slotId === item.slotId && slotSwap.forEx === item.exerciseId && exercises[slotSwap.exerciseId] && (
          <button class="swap-hint" onClick={() => swapExercise({ sessionId, slotId: item.slotId, newExerciseId: slotSwap.exerciseId, permanent: false })}>
            <div class="swap-hint-name">Last time: {exercises[slotSwap.exerciseId].name}</div>
            <div class="small">{slotSwap.sets.map((x) => setLabel(exercises[slotSwap.exerciseId], x)).join(' · ')} · tap to do it again</div>
          </button>
        )}
        <div class="ex-head">
          <h1 class="ex-name">{ex.name}</h1>
          <button class="btn btn-small" onClick={() => setSheet('swap')}>⇄ Swap</button>
        </div>
        <div class="muted ex-meta">
          {item.sets} sets · {repRange(item, ex)} · rest {item.rest}s
          {item.fullSets && item.fullSets !== item.sets && <div class="small">In-season: {item.sets} instead of {item.fullSets} sets, same weights</div>}
          {item.note && <div class="ex-note">{item.note}</div>}
          {item.exerciseId !== item.plannedExerciseId && <div class="small">Replaces {exercises[item.plannedExerciseId]?.name} today</div>}
          {item.added && <div class="small">Added to this workout</div>}
        </div>

        <div class="set-table">
          <div class="set-row set-head"><span>Set</span><span>Today</span><span>Last time</span></div>
          {Array.from({ length: rows }, (_, i) => {
            const s = slotSets[i];
            const sx = s ? exercises[s.exerciseId] : ex;
            const l = lastFor(i + 1);
            const isNext = !s && i === slotSets.length && showEntry;
            return (
              <button
                class={'set-row' + (s ? ' set-done' : '') + (isNext ? ' set-next' : '')}
                disabled={!s}
                onClick={() => s && setSheet({ edit: s })}
              >
                <span class="set-no">{i + 1}</span>
                <span>{s ? <>{setLabel(sx, s)}{s.exerciseId !== item.exerciseId && <span class="small muted"> ({sx.name})</span>}</> : <span class="muted">–</span>}</span>
                <span class="muted">{l ? setLabel(ex, l) : ''}</span>
              </button>
            );
          })}
        </div>

        {showEntry ? (
          <div class="entry">
            <div class="entry-title">Set {slotSets.length + 1}{slotSets.length >= item.sets ? ' (extra)' : ` of ${item.sets}`}</div>
            <Stepper
              value={weight} placeholder={phWeight} onChange={(v) => { setWeight(v); setWarn(null); }}
              step={ex.step || 2.5} min={isBW ? null : 0}
              label={isBW ? 'kg added' : 'kg'} sub={ex.weightNote}
            />
            {timed && <HoldTimer target={Number.isFinite(phReps) && phReps > 0 ? phReps : null} perSide={ex.repsPer}
              onStop={(sec) => { setReps(String(sec)); setWarn(null); }} />}
            <Stepper
              value={reps} placeholder={phReps} onChange={(v) => { setReps(v.replace(/[^0-9]/g, '')); setWarn(null); }}
              step={timed ? 5 : 1} decimals={false} label={repsUnit}
            />
            {warn && <div class={'warn' + (warn.confirm ? '' : ' warn-err')}>{warn.join(', ')}{warn.confirm ? ' — tap again to save anyway' : ''}</div>}
            <button class="btn btn-primary btn-log" onClick={confirm}>
              ✓ {warn?.confirm ? 'Save anyway' : 'Log set'}
            </button>
          </div>
        ) : (
          <div class="entry entry-done">
            <div class="entry-title">All {item.sets} sets done 💪</div>
            {!isLast
              ? <button class="btn btn-primary btn-log" onClick={() => move(1)}>Next: {exercises[session.items[order[pos + 1]].exerciseId]?.name} ›</button>
              : active && <button class="btn btn-primary btn-log" onClick={() => setSheet('finish')}>Finish workout</button>}
            <div class="row-btns">
              <button class="btn btn-ghost" onClick={() => setExtra(true)}>+ Extra set</button>
              {isLast && <button class="btn btn-ghost" onClick={() => setSheet('add')}>+ Add exercise</button>}
            </div>
          </div>
        )}
      </main>

      {toast && (
        <div class="toast">
          <span>{toast.text}</span>
          <button class="btn btn-small" onClick={undo}>Undo</button>
        </div>
      )}

      {rest && (
        <div class={'rest' + (rest.done ? ' rest-done' : '')}>
          <span class="rest-time">{rest.done ? 'Rest over' : `Rest ${mmss(Math.max(0, restLeft))}`}</span>
          {!rest.done && <button class="btn btn-small" onClick={() => { const r = { ...rest, endsAt: rest.endsAt + 30000 }; setRest(r); saveRest(r); }}>+30s</button>}
          <button class="btn btn-small" onClick={() => { setRest(null); saveRest(null); }}>{rest.done ? 'OK' : 'Skip'}</button>
        </div>
      )}

      <nav class="ex-nav">
        <button class="btn" disabled={pos === 0} onClick={() => move(-1)}>‹ Prev</button>
        <button class="btn" onClick={() => setSheet('list')}>{pos + 1} / {order.length}</button>
        <button class="btn" disabled={isLast} onClick={() => move(1)}>Next ›</button>
      </nav>

      {sheet === 'list' && (
        <Sheet title={session.templateName} onClose={() => setSheet(null)}>
          {active && session.customized && <p class="muted small">Skip what you don't want today, and swap or add as you go. Your regular workouts stay the same.</p>}
          {session.items.map((it, i) => {
            const n = sets.filter((x) => x.slotId === it.slotId).length;
            const canSkip = active && session.customized && (it.skipped || (n === 0 && order.length > 1));
            return (
              <div class="slot-row">
                <button class={'list-item' + (i === idx ? ' li-current' : '') + (it.skipped ? ' li-skipped' : '')} disabled={it.skipped} onClick={() => { setCurrentIndex(sessionId, i); setSheet(null); }}>
                  <div class="li-title">{n >= it.sets ? '✓ ' : ''}{exercises[it.exerciseId]?.name}</div>
                  <div class="li-sub">{it.skipped ? 'Skipped' : <>{it.section ? it.section + ' · ' : ''}{n}/{it.sets} sets · {repRange(it, exercises[it.exerciseId])}</>}</div>
                </button>
                {canSkip && <button class="btn btn-small skip-btn" onClick={() => setSkipped(sessionId, it.slotId, !it.skipped)}>{it.skipped ? 'Undo' : 'Skip'}</button>}
              </div>
            );
          })}
          <button class="btn btn-block" onClick={() => setSheet('add')}>+ Add exercise</button>
          {!active && <button class="btn btn-block" onClick={async () => { try { await reopenSession(sessionId); setSheet(null); } catch (e) { alert(e.message); } }}>Reopen workout</button>}
          {active && <button class="btn btn-block" onClick={() => setSheet('change')}>Change or cancel workout…</button>}
          {!active && <button class="btn btn-ghost btn-block danger-text" onClick={() => setSheet('delete')}>Delete this workout…</button>}
        </Sheet>
      )}

      {sheet === 'swap' && (
        <SwapSheet
          currentId={item.exerciseId} plannedId={item.plannedExerciseId} exercises={exercises} mode={addMode}
          onPick={(id, permanent) => swapExercise({ sessionId, slotId: item.slotId, newExerciseId: id, permanent })}
          onClose={() => setSheet(null)}
        />
      )}

      {sheet === 'finish' && (
        sets.length === 0
          ? <Confirm title="Discard workout?" text="No sets logged, so nothing will be saved." yes="Discard" danger
              onYes={async () => { await finishSession(sessionId); setRest(null); saveRest(null); go('#/'); }} onClose={() => setSheet(null)} />
          : <Confirm title="Finish workout?" text={`${sets.length} sets logged. ${session.items.filter((it) => !it.skipped && sets.filter((x) => x.slotId === it.slotId).length < it.sets).length} exercises not complete.`} yes="Finish"
              onYes={async () => { await finishSession(sessionId); setRest(null); saveRest(null); go('#/'); }} onClose={() => setSheet(null)} />
      )}

      {sheet === 'add' && (
        <AddExerciseSheet
          exercises={exercises} mode={addMode} templateName={session.templateName}
          onAdd={async (cfg, alsoTemplate) => { const i = await addExerciseToSession({ sessionId, alsoTemplate, ...cfg }); await setCurrentIndex(sessionId, i); }}
          onClose={() => setSheet(null)}
        />
      )}

      {sheet === 'change' && <ChangeWorkoutSheet session={session} onClose={() => setSheet(null)} />}

      {sheet === 'delete' && (
        <Confirm title="Delete this workout?" text={`All ${sets.length} logged sets will be deleted. This can't be undone.`} yes="Delete" danger
          onYes={async () => { await deleteSession(sessionId); setRest(null); saveRest(null); go('#/'); }} onClose={() => setSheet(null)} />
      )}

      {sheet?.edit && <EditSetSheet set={sheet.edit} ex={exercises[sheet.edit.exerciseId]} onClose={() => setSheet(null)} />}
    </div>
  );
}

function EditSetSheet({ set, ex, onClose }) {
  // A set keeps what it measured when logged (reps or seconds), even if the exercise changes later.
  const timedSet = set.seconds !== null && set.seconds !== undefined;
  const [w, setW] = useState(fmt(set.weight));
  const [r, setR] = useState(String(timedSet ? set.seconds : set.reps));
  const [askDelete, setAskDelete] = useState(false);
  const [err, setErr] = useState('');
  const save = async () => {
    const wn = parseNum(w), rn = parseNum(r);
    if (!Number.isFinite(wn) || !Number.isInteger(rn) || rn < 0) { setErr(`Enter a valid weight and ${timedSet ? 'seconds' : 'reps'}`); return; }
    await editSet(set.id, timedSet ? { weight: wn, seconds: rn } : { weight: wn, reps: rn });
    onClose();
  };
  return (
    <Sheet title={`Edit set ${set.setNumber} · ${ex.name}`} onClose={onClose}>
      <Stepper value={w} placeholder={null} onChange={setW} step={ex.step || 2.5} min={ex.load === 'bodyweight' ? null : 0} label={ex.load === 'bodyweight' ? 'kg added' : 'kg'} sub={ex.weightNote} />
      <Stepper value={r} placeholder={null} onChange={(v) => setR(v.replace(/[^0-9]/g, ''))} step={timedSet ? 5 : 1} decimals={false} label={(timedSet ? 'seconds' : 'reps') + (ex.repsPer ? ` per ${ex.repsPer}` : '')} />
      {err && <div class="warn warn-err">{err}</div>}
      {!askDelete ? (
        <div class="row-btns">
          <button class="btn btn-danger-outline" onClick={() => setAskDelete(true)}>Delete</button>
          <button class="btn btn-primary" onClick={save}>Save changes</button>
        </div>
      ) : (
        <div>
          <p>Delete this set? This can't be undone.</p>
          <div class="row-btns">
            <button class="btn" onClick={() => setAskDelete(false)}>Keep</button>
            <button class="btn btn-danger" onClick={async () => { await deleteSet(set.id); onClose(); }}>Delete set</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

/**
 * Stopwatch for timed holds. Tap Start: 3 s to get into position, then it counts up and
 * beeps at the target. Tap Stop: the held seconds go into the field below. Nothing is
 * saved until you tap Log set, like any other set.
 */
function HoldTimer({ target, perSide, onStop }) {
  const [run, setRun] = useState(null); // { goAt, beeped }
  useTick(!!run, 200);
  const now = Date.now();
  const lead = run ? Math.ceil((run.goAt - now) / 1000) : 0;
  const held = run && lead <= 0 ? Math.floor((now - run.goAt) / 1000) : 0;
  useEffect(() => {
    if (!run) return;
    if (lead <= 0 && !run.started) { navigator.vibrate?.(60); setRun({ ...run, started: true }); }
    if (target && held >= target && !run.beeped) { beep(); setRun({ ...run, started: true, beeped: true }); }
  }, [lead, held]);
  const start = () => { unlockAudio(); setRun({ goAt: Date.now() + 3000, beeped: false, started: false }); };
  const stop = () => { if (lead <= 0) onStop(held); setRun(null); };
  return (
    <button class={'btn btn-block hold-timer' + (run ? ' hold-running' : '')} onClick={run ? stop : start}>
      {!run && <>▶ Start timer{target ? ` · ${target} s` : ''}{perSide ? ` per ${perSide}` : ''}</>}
      {run && lead > 0 && <>Get ready… {lead}</>}
      {run && lead <= 0 && <><span class="hold-time">{mmss(held)}</span>{target ? <span class="small"> / {mmss(target)}</span> : null} · tap to stop</>}
    </button>
  );
}
