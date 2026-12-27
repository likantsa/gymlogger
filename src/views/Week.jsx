import { useState } from 'preact/hooks';
import { db, isoDate, parseDate, weekStart, addDays, isoWeek, getActiveSession, nextTemplateId, startSession, saveActivity, getInSeason } from '../db.js';
import { useLive, useSwipe, go } from '../hooks.js';
import { Sheet, Stepper, Confirm } from '../ui.jsx';
import { ChangeWorkoutSheet } from './ChangeWorkoutSheet.jsx';

const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const fmtDur = (m) => (!m ? '' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);

export function Week() {
  const [offset, setOffset] = useState(0);
  const [day, setDay] = useState(null);          // iso date of open day sheet
  const [activity, setActivity] = useState(null); // {date} or existing activity row
  const [change, setChange] = useState(false);

  const start = addDays(weekStart(), offset * 7);
  const end = addDays(start, 6);
  const from = isoDate(start), to = isoDate(end), today = isoDate();

  const data = useLive(async () => {
    const [sessions, activities, types, templates, program, active, nextId, inSeason] = await Promise.all([
      db.sessions.where('date').between(from, to, true, true).toArray(),
      db.activities.where('date').between(from, to, true, true).toArray(),
      db.activityTypes.toArray(),
      db.templates.orderBy('order').toArray(),
      db.programs.get('main'),
      getActiveSession(),
      nextTemplateId(),
      getInSeason(),
    ]);
    const setCounts = {};
    for (const s of sessions) setCounts[s.id] = await db.sets.where('sessionId').equals(s.id).count();
    return { sessions, activities, types: Object.fromEntries(types.map((t) => [t.id, t])), typeList: types, templates, program, active, nextId, setCounts, inSeason };
  }, [from, to]);

  const swipe = useSwipe(() => setOffset(offset + 1), () => setOffset(offset - 1));
  if (!data) return <div class="page"><p class="muted pad">Loading…</p></div>;

  const { sessions, activities, types, templates, program, active, nextId, setCounts, inSeason } = data;
  const perWeek = inSeason ? (program.inSeasonPerWeek || 2) : program.workoutsPerWeek;
  const gymDone = sessions.filter((s) => s.status === 'finished').length;
  const actMin = activities.reduce((a, x) => a + (x.durationMin || 0), 0);
  const nextT = templates.find((t) => t.id === nextId);

  const begin = async (templateId, date, opts) => { const id = await startSession(templateId, date, db, opts); go('#/s/' + id); };

  return (
    <div class="page" {...swipe}>
      <header class="topbar">
        <button class="icon-btn" onClick={() => setOffset(offset - 1)} aria-label="Previous week">‹</button>
        <div class="topbar-title" onClick={() => setOffset(0)}>
          <div>Week {isoWeek(start)}</div>
          <div class="muted small">{start.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} – {end.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}{offset !== 0 ? ' · tap for this week' : ''}</div>
        </div>
        <button class="icon-btn" onClick={() => setOffset(offset + 1)} aria-label="Next week">›</button>
      </header>

      <main class="pad">
        <div class="summary">
          <div><b>{gymDone}</b>/{perWeek} gym</div>
          <div><b>{activities.length}</b> activit{activities.length === 1 ? 'y' : 'ies'}{actMin ? ` · ${fmtDur(actMin)}` : ''}</div>
        </div>

        {active ? (
          <button class="hero" onClick={() => go('#/s/' + active.id)}>
            <div class="hero-kicker">In progress</div>
            <div class="hero-title">Continue {active.templateName}</div>
            <div class="muted small">Started {parseDate(active.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</div>
          </button>
        ) : null}
        {active ? (
          <button class="btn btn-ghost btn-block" style="margin:-8px 0 10px" onClick={() => setChange(true)}>Wrong workout? Change or cancel</button>
        ) : offset === 0 && nextT && (<>
          <button class="hero" onClick={() => begin(nextT.id, today)}>
            <div class="hero-kicker">Next up</div>
            <div class="hero-title">Start {nextT.name}</div>
            <div class="muted small">{nextT.items.length} exercises{inSeason ? ' · in-season' : ''} · today</div>
          </button>
          <button class="btn btn-block" style="margin:-4px 0 14px" onClick={() => begin(nextT.id, today, { customized: true })}>Customize {nextT.name} for today</button>
        </>)}

        <div class="days">
          {DAY.map((name, i) => {
            const d = isoDate(addDays(start, i));
            const ss = sessions.filter((s) => s.date === d);
            const aa = activities.filter((a) => a.date === d);
            return (
              <button class={'day' + (d === today ? ' day-today' : '') + (d > today ? ' day-future' : '')} onClick={() => setDay(d)}>
                <div class="day-name"><span>{name}</span><span class="day-num">{addDays(start, i).getDate()}</span></div>
                <div class="day-items">
                  {ss.map((s) => <span class={'tag ' + (s.status === 'active' ? 'tag-active' : 'tag-gym')}>{s.status === 'active' ? '● ' : '✓ '}{s.templateName}</span>)}
                  {aa.map((a) => <span class="tag tag-act">✓ {types[a.typeId]?.name || 'Activity'}{a.durationMin ? ` · ${fmtDur(a.durationMin)}` : ''}</span>)}
                  {!ss.length && !aa.length && <span class="muted small">{d === today ? 'Tap to log' : ''}</span>}
                </div>
              </button>
            );
          })}
        </div>
        <button class="btn btn-ghost btn-block" onClick={() => go('#/settings')}>⚙ Settings & backup</button>
      </main>

      {day && (
        <Sheet title={parseDate(day).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })} onClose={() => setDay(null)}>
          {sessions.filter((s) => s.date === day).map((s) => (
            <button class="list-item" onClick={() => go('#/s/' + s.id)}>
              <div class="li-title">{s.status === 'active' ? '● ' : '✓ '}{s.templateName}</div>
              <div class="li-sub">{setCounts[s.id]} sets · {s.status === 'active' ? 'in progress' : 'done'} · tap to open</div>
            </button>
          ))}
          {activities.filter((a) => a.date === day).map((a) => (
            <button class="list-item" onClick={() => { setActivity(a); setDay(null); }}>
              <div class="li-title">✓ {types[a.typeId]?.name}</div>
              <div class="li-sub">{a.durationMin ? fmtDur(a.durationMin) : 'no time'} · tap to edit</div>
            </button>
          ))}
          <button class="btn btn-primary btn-block" onClick={() => { setActivity({ date: day }); setDay(null); }}>+ Log activity</button>
          {active
            ? <p class="muted small">Finish {active.templateName} before starting another gym workout.</p>
            : (
              <div>
                <div class="muted small" style="margin-top:12px">Log a gym workout on this day</div>
                <div class="row-btns">
                  {templates.map((t) => (
                    <button class={'btn' + (t.id === nextId ? ' btn-outline-accent' : '')} onClick={() => begin(t.id, day)}>{t.name.replace('Full Body', 'FB')}</button>
                  ))}
                </div>
                {nextT && <button class="btn btn-block" onClick={() => begin(nextT.id, day, { customized: true })}>Customized {nextT.name}</button>}
              </div>
            )}
        </Sheet>
      )}

      {change && active && <ChangeWorkoutSheet session={active} onClose={() => setChange(false)} />}
      {activity && <ActivitySheet initial={activity} types={data.typeList} onClose={() => setActivity(null)} />}
    </div>
  );
}

function ActivitySheet({ initial, types, onClose }) {
  const [typeId, setTypeId] = useState(initial.typeId || null);
  const [dur, setDur] = useState(initial.durationMin ? String(initial.durationMin) : '');
  const [ask, setAsk] = useState(false);
  const visible = types.filter((t) => !t.hidden || t.id === initial.typeId).sort((a, b) => a.order - b.order);
  const save = async () => {
    const n = parseInt(dur, 10);
    await saveActivity({ id: initial.id, typeId, date: initial.date, durationMin: Number.isFinite(n) && n > 0 ? n : null });
    onClose();
  };
  return (
    <Sheet title={(initial.id ? 'Edit' : 'Log') + ' activity · ' + parseDate(initial.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} onClose={onClose}>
      <div class="chips">
        {visible.map((t) => <button class={'chip' + (t.id === typeId ? ' chip-on' : '')} onClick={() => setTypeId(t.id)}>{t.name}</button>)}
      </div>
      <div class="muted small" style="margin-top:12px">Time (optional)</div>
      <div class="chips">
        {[['', 'None'], ['30', '30 min'], ['45', '45 min'], ['60', '1 h'], ['90', '1 h 30'], ['120', '2 h']].map(([v, l]) => (
          <button class={'chip' + (dur === v ? ' chip-on' : '')} onClick={() => setDur(v)}>{l}</button>
        ))}
      </div>
      <Stepper value={dur} placeholder={null} onChange={(v) => setDur(v.replace(/[^0-9]/g, ''))} step={5} decimals={false} label="minutes" />
      <button class="btn btn-primary btn-block" disabled={!typeId} onClick={save}>{typeId ? 'Save' : 'Pick an activity'}</button>
      {initial.id && <button class="btn btn-ghost btn-block danger-text" onClick={() => setAsk(true)}>Delete</button>}
      {ask && <Confirm title="Delete activity?" yes="Delete" danger onYes={async () => { await db.activities.delete(initial.id); onClose(); }} onClose={() => setAsk(false)} />}
    </Sheet>
  );
}
