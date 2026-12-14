import { useState, useEffect } from 'preact/hooks';
import { db, exportAll, importAll, validateBackup, swapExercise, uid, addExerciseToTemplate, removeFromTemplate, getInSeason, setInSeason, setInSeasonSets } from '../db.js';
import { useLive, go } from '../hooks.js';
import { Sheet, Confirm, Stepper, repRange } from '../ui.jsx';
import { AddExerciseSheet } from './AddExerciseSheet.jsx';
import { SwapSheet } from './SwapSheet.jsx';

export function Settings() {
  const data = useLive(async () => ({
    templates: await db.templates.orderBy('order').toArray(),
    exercises: Object.fromEntries((await db.exercises.toArray()).map((e) => [e.id, e])),
    types: await db.activityTypes.orderBy('order').toArray(),
    lastExport: (await db.meta.get('lastExport'))?.value,
    inSeason: await getInSeason(),
  }), []);
  const [inSeasonEdit, setInSeasonEdit] = useState(null); // {template, item}
  const [swap, setSwap] = useState(null);
  const [add, setAdd] = useState(null);       // template
  const [remove, setRemove] = useState(null); // {template, item}
  const [pending, setPending] = useState(null); // parsed backup awaiting confirmation
  const [msg, setMsg] = useState('');
  const [persisted, setPersisted] = useState(null);
  const [newType, setNewType] = useState('');

  useEffect(() => { navigator.storage?.persisted?.().then(setPersisted); }, []);
  if (!data) return null;

  async function doExport() {
    const backup = await exportAll();
    const name = `gymlog-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const file = new File([JSON.stringify(backup, null, 1)], name, { type: 'application/json' });
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: name });
      else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(file); a.download = name; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      }
      await db.meta.put({ key: 'lastExport', value: Date.now() });
      setMsg(`Exported ${backup.data.sets.length} sets, ${backup.data.sessions.length} workouts, ${backup.data.activities.length} activities.`);
    } catch (e) {
      if (e.name !== 'AbortError') setMsg('Export failed: ' + e.message);
    }
  }

  async function pickFile(e) {
    const f = e.currentTarget.files[0];
    e.currentTarget.value = '';
    if (!f) return;
    try {
      const obj = JSON.parse(await f.text());
      const counts = validateBackup(obj);
      setPending({ obj, counts });
    } catch (err) { setMsg('Import failed: ' + err.message); }
  }

  const daysSince = data.lastExport ? Math.floor((Date.now() - data.lastExport) / 86400000) : null;

  return (
    <div class="page">
      <header class="topbar">
        <button class="icon-btn" onClick={() => go('#/')} aria-label="Back">‹</button>
        <div class="topbar-title"><div>Settings</div></div>
        <span style="width:44px" />
      </header>
      <main class="pad">
        <h3>Training</h3>
        <button class="switch-row" role="switch" aria-checked={data.inSeason} onClick={() => setInSeason(!data.inSeason)}>
          <div>
            <div>In-season?</div>
            <div class="muted small">{data.inSeason
              ? 'On: main lifts drop to their in-season sets (2), same weights. Leg extensions and add-ons stay full.'
              : 'Off: normal sets. Turn on in snowboard season.'}</div>
          </div>
          <span class={'switch' + (data.inSeason ? ' switch-on' : '')} />
        </button>
        <p class="muted small">Applies to workouts you start from now on. Workouts already started or done keep their sets.</p>

        <h3>Backup</h3>
        <p class="muted small">
          Your data lives only on this phone. {daysSince === null ? 'Never exported yet.' : `Last export ${daysSince === 0 ? 'today' : daysSince + ' days ago'}.`}
          {' '}Save the file to iCloud Drive / Files.
        </p>
        <div class="row-btns">
          <button class="btn btn-primary" onClick={doExport}>Export JSON</button>
          <label class="btn">Import JSON<input type="file" accept="application/json,.json" onChange={pickFile} hidden /></label>
        </div>
        {msg && <p class="small">{msg}</p>}
        {persisted === false && <p class="muted small">Tip: open the app from the home screen icon so iOS keeps its storage.</p>}

        <h3>Workouts</h3>
        <p class="muted small">Changes here apply from your next workout. Past workouts keep what you actually did.</p>
        {data.templates.map((t) => (
          <div class="card">
            <div class="card-title">{t.name}</div>
            {t.items.map((it) => (
              <div class="slot-row">
                <button class="list-item" onClick={() => setSwap({ templateId: t.id, item: it })}>
                  <div class="li-title">{data.exercises[it.exerciseId]?.name}</div>
                  <div class="li-sub">{it.section ? it.section + ' · ' : ''}{it.sets} × {repRange(it, data.exercises[it.exerciseId])} · rest {it.rest}s · tap to swap</div>
                </button>
                <button class={'is-btn' + (it.inSeasonSets > 0 ? ' is-btn-set' : '')} aria-label="In-season sets" onClick={() => setInSeasonEdit({ template: t, item: it })}>
                  In-season<br />{it.inSeasonSets > 0 ? `${it.inSeasonSets} sets` : 'same'}
                </button>
                <button class="icon-btn remove-btn" aria-label="Remove" onClick={() => setRemove({ template: t, item: it })}>✕</button>
              </div>
            ))}
            <button class="btn btn-block" onClick={() => setAdd(t)}>+ Add exercise</button>
          </div>
        ))}

        <h3>Activity types</h3>
        {data.types.map((t) => (
          <div class="type-row">
            <input class="text-input" value={t.name} onChange={(e) => e.currentTarget.value.trim() && db.activityTypes.update(t.id, { name: e.currentTarget.value.trim() })} />
            <button class="btn btn-small" onClick={() => db.activityTypes.update(t.id, { hidden: !t.hidden })}>{t.hidden ? 'Show' : 'Hide'}</button>
          </div>
        ))}
        <div class="type-row">
          <input class="text-input" placeholder="New activity" value={newType} onInput={(e) => setNewType(e.currentTarget.value)} />
          <button class="btn btn-small btn-primary" disabled={!newType.trim()} onClick={async () => {
            await db.activityTypes.add({ id: 'act-' + uid(), name: newType.trim(), order: data.types.length, hidden: false });
            setNewType('');
          }}>Add</button>
        </div>
        <p class="muted small" style="margin-top:24px">Gym logger · prototype v0.1</p>
      </main>

      {swap && (
        <SwapSheet
          currentId={swap.item.exerciseId} plannedId={null} exercises={data.exercises} mode="template"
          onPick={(id) => swapExercise({ templateId: swap.templateId, slotId: swap.item.slotId, newExerciseId: id, permanent: true })}
          onClose={() => setSwap(null)}
        />
      )}

      {add && (
        <AddExerciseSheet
          exercises={data.exercises} mode="template" templateName={add.name}
          onAdd={(cfg) => addExerciseToTemplate(add.id, cfg)}
          onClose={() => setAdd(null)}
        />
      )}

      {inSeasonEdit && <InSeasonSheet {...inSeasonEdit} ex={data.exercises[inSeasonEdit.item.exerciseId]} onClose={() => setInSeasonEdit(null)} />}

      {remove && (
        <Confirm title={`Remove ${data.exercises[remove.item.exerciseId]?.name}?`}
          text={`It's removed from ${remove.template.name} from now on. Past workouts and their logged sets stay as they are.`}
          yes="Remove" danger onYes={() => removeFromTemplate(remove.template.id, remove.item.slotId)} onClose={() => setRemove(null)} />
      )}

      {pending && (
        <Sheet title="Import backup?" onClose={() => setPending(null)}>
          <p>The file has {pending.counts.sets} sets, {pending.counts.sessions} workouts and {pending.counts.activities} activities.</p>
          <p class="muted small">It's merged into what's on this phone. Nothing is deleted, and entries that already exist are updated, not duplicated.</p>
          <div class="row-btns">
            <button class="btn" onClick={() => setPending(null)}>Cancel</button>
            <button class="btn btn-primary" onClick={async () => {
              try { await importAll(pending.obj); setMsg('Import done.'); } catch (e) { setMsg('Import failed: ' + e.message); }
              setPending(null);
            }}>Import</button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

function InSeasonSheet({ template, item, ex, onClose }) {
  const [n, setN] = useState(String(item.inSeasonSets > 0 ? item.inSeasonSets : item.sets));
  const v = parseInt(n, 10);
  const ok = Number.isInteger(v) && v >= 1;
  const save = async (val) => { await setInSeasonSets(template.id, item.slotId, val); onClose(); };
  return (
    <Sheet title={`${ex?.name} · in-season`} onClose={onClose}>
      <p class="muted small">Normally {item.sets} sets. How many sets while In-season is on?</p>
      <Stepper value={n} placeholder={null} onChange={(x) => setN(x.replace(/[^0-9]/g, ''))} step={1} decimals={false} min={1} label="in-season sets" />
      <button class="btn btn-primary btn-block" disabled={!ok} onClick={() => save(v === item.sets ? null : v)}>Save</button>
      <button class="btn btn-block" onClick={() => save(null)}>Same as normal ({item.sets} sets)</button>
    </Sheet>
  );
}
