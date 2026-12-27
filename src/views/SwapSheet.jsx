import { useState } from 'preact/hooks';
import { Sheet } from '../ui.jsx';
import { rankSubstitutes } from '../substitute.js';
import { EQUIPMENT } from '../seed/exercises.js';

/**
 * mode 'session': pick, then choose "this session only" or "keep in program".
 * mode 'customized': this session only.
 * mode 'template': change is permanent.
 */
export function SwapSheet({ currentId, plannedId, exercises, mode, onPick, onClose }) {
  const [equip, setEquip] = useState([]);
  const [chosen, setChosen] = useState(null);
  const current = exercises[currentId];
  const planned = exercises[plannedId];
  const list = rankSubstitutes(current, Object.values(exercises), { equipment: equip }).slice(0, 15);
  const toggle = (e) => setEquip(equip.includes(e) ? equip.filter((x) => x !== e) : [...equip, e]);

  const pick = (id) => (mode === 'session' ? setChosen(id) : (onPick(id, mode === 'template'), onClose()));

  if (chosen) {
    return (
      <Sheet title={`Swap to ${exercises[chosen].name}`} onClose={onClose}>
        <p class="muted">Your log always records the exercise you actually did.</p>
        <button class="btn btn-primary btn-block" onClick={() => { onPick(chosen, false); onClose(); }}>This session only</button>
        <button class="btn btn-block" onClick={() => { onPick(chosen, true); onClose(); }}>Keep in program from now on</button>
        <button class="btn btn-ghost btn-block" onClick={() => setChosen(null)}>Back</button>
      </Sheet>
    );
  }

  return (
    <Sheet title={`Swap ${current.name}`} onClose={onClose}>
      <div class="muted small">Available equipment (none selected = all)</div>
      <div class="chips">
        {EQUIPMENT.map((e) => (
          <button class={'chip' + (equip.includes(e) ? ' chip-on' : '')} onClick={() => toggle(e)}>{e}</button>
        ))}
      </div>
      {plannedId && plannedId !== currentId && (
        <button class="list-item" onClick={() => pick(plannedId)}>
          <div class="li-title">↩ Back to {planned.name}</div>
          <div class="li-sub">The exercise in your program</div>
        </button>
      )}
      {list.length === 0 && <p class="muted">No matches with that equipment.</p>}
      {list.map(({ exercise, why }) => (
        <button class="list-item" onClick={() => pick(exercise.id)}>
          <div class="li-title">{exercise.name}</div>
          <div class="li-sub">{why}</div>
        </button>
      ))}
    </Sheet>
  );
}
