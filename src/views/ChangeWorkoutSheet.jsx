import { useState } from 'preact/hooks';
import { db, switchSession, deleteSession, setCustomized } from '../db.js';
import { useLive, go } from '../hooks.js';
import { Sheet } from '../ui.jsx';

/** Switch a started workout to another one, or cancel it. Warns clearly if sets would be deleted. */
export function ChangeWorkoutSheet({ session, onClose }) {
  const data = useLive(async () => ({
    templates: await db.templates.orderBy('order').toArray(),
    count: await db.sets.where('sessionId').equals(session.id).count(),
  }), [session.id]);
  const [pick, setPick] = useState(null); // template id or 'cancel'
  if (!data) return null;
  const { templates, count } = data;
  const loss = count > 0 ? `The ${count} set${count === 1 ? '' : 's'} you logged in ${session.templateName} will be deleted. This can't be undone.` : 'No sets logged yet, so nothing is lost.';

  const base = templates.find((t) => t.id === session.templateId);
  const toggleCustomized = async () => { await setCustomized(session.id, !session.customized); go('#/s/' + session.id); onClose(); };

  const run = async () => {
    if (pick === 'cancel') { await deleteSession(session.id); localStorage.removeItem('gymlog.rest'); go('#/'); }
    else { const id = await switchSession(session.id, pick); localStorage.removeItem('gymlog.rest'); go('#/s/' + id); }
    onClose();
  };

  if (pick) {
    const name = pick === 'cancel' ? null : templates.find((t) => t.id === pick).name;
    return (
      <Sheet title={pick === 'cancel' ? `Cancel ${session.templateName}?` : `Switch to ${name}?`} onClose={onClose}>
        <p class={count > 0 ? 'warn warn-err' : 'muted'}>{loss}</p>
        <div class="row-btns">
          <button class="btn" onClick={() => setPick(null)}>Back</button>
          <button class={'btn ' + (count > 0 ? 'btn-danger' : 'btn-primary')} onClick={run}>{pick === 'cancel' ? 'Cancel workout' : 'Switch'}</button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title="Change workout" onClose={onClose}>
      <button class="list-item li-current" onClick={toggleCustomized}>
        <div class="li-title">{session.customized ? `Make it a regular ${base.name}` : `Customize this ${base.name}`}</div>
        <div class="li-sub">{session.customized ? 'Brings skipped exercises back' : 'Skip, swap or add exercises just for today'}{count > 0 ? ' · keeps your logged sets' : ''}</div>
      </button>
      <p class="muted small">Started {session.templateName} by mistake? Pick the one you're doing instead.</p>
      {templates.filter((t) => t.id !== session.templateId).map((t) => (
        <button class="list-item" onClick={() => setPick(t.id)}>
          <div class="li-title">Switch to {t.name}</div>
          <div class="li-sub">{t.items.length} exercises · same day</div>
        </button>
      ))}
      <button class="btn btn-ghost btn-block danger-text" onClick={() => setPick('cancel')}>Cancel workout (log nothing today)</button>
    </Sheet>
  );
}
