import { useState } from 'preact/hooks';
import { Sheet, Stepper, isTimed } from '../ui.jsx';
import { EQUIPMENT } from '../seed/exercises.js';

const COMPOUND = ['horizontal push', 'vertical pull', 'horizontal pull', 'squat', 'lunge', 'hip hinge', 'hip extension (bent knee)'];

/**
 * Pick an exercise to add, then set sets / rep range.
 * mode 'session': "This session only" or "Add to program too".
 * mode 'customized': this session only.
 * mode 'template': adds to the template.
 */
export function AddExerciseSheet({ exercises, mode, templateName, onAdd, onClose }) {
  const [q, setQ] = useState('');
  const [equip, setEquip] = useState([]);
  const [chosen, setChosen] = useState(null);
  const [sets, setSets] = useState('3');
  const [repMin, setRepMin] = useState('8');
  const [repMax, setRepMax] = useState('12');
  const [secs, setSecs] = useState('30');

  const toggle = (e) => setEquip(equip.includes(e) ? equip.filter((x) => x !== e) : [...equip, e]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = Object.values(exercises)
    .filter((e) => !equip.length || equip.includes(e.equipment))
    .filter((e) => words.every((w) => [e.name, e.pattern, ...e.primary].join(' ').toLowerCase().includes(w)))
    .sort((a, b) => a.pattern.localeCompare(b.pattern) || a.name.localeCompare(b.name));

  if (chosen) {
    const ex = exercises[chosen];
    const n = (v, d) => { const x = parseInt(v, 10); return Number.isFinite(x) && x > 0 ? x : d; };
    const lo = n(repMin, 8), hi = Math.max(n(repMax, 12), lo);
    const timed = isTimed(ex);
    const cfg = timed
      ? { exerciseId: chosen, sets: n(sets, 3), repMin: null, repMax: null, seconds: n(secs, 30), rest: 60 }
      : { exerciseId: chosen, sets: n(sets, 3), repMin: lo, repMax: hi, rest: COMPOUND.includes(ex.pattern) ? 90 : 60 };
    const per = ex.repsPer ? ` per ${ex.repsPer}` : '';
    const digits = (f) => (v) => f(v.replace(/[^0-9]/g, ''));
    return (
      <Sheet title={`Add ${ex.name}`} onClose={onClose}>
        <Stepper value={sets} placeholder={null} onChange={digits(setSets)} step={1} decimals={false} min={1} label="sets" />
        {timed ? (
          <Stepper value={secs} placeholder={null} onChange={digits(setSecs)} step={5} decimals={false} min={1} label={'target seconds' + per} />
        ) : (
          <>
            <Stepper value={repMin} placeholder={null} onChange={digits(setRepMin)} step={1} decimals={false} min={1} label={'reps, low end' + per} />
            <Stepper value={repMax} placeholder={null} onChange={digits(setRepMax)} step={1} decimals={false} min={1} label={'reps, high end' + per} />
          </>
        )}
        <p class="muted small">Rest {cfg.rest}s.</p>
        {mode === 'session' ? (
          <>
            <button class="btn btn-primary btn-block" onClick={() => { onAdd(cfg, false); onClose(); }}>Add to this session only</button>
            <button class="btn btn-block" onClick={() => { onAdd(cfg, true); onClose(); }}>Add to {templateName} for good</button>
          </>
        ) : (
          <button class="btn btn-primary btn-block" onClick={() => { onAdd(cfg, mode === 'template'); onClose(); }}>Add to {templateName}</button>
        )}
        <button class="btn btn-ghost btn-block" onClick={() => setChosen(null)}>Back</button>
      </Sheet>
    );
  }

  return (
    <Sheet title={`Add exercise to ${templateName}`} onClose={onClose}>
      <input class="text-input search" type="search" placeholder="Search (e.g. curl, glutes)" value={q} onInput={(e) => setQ(e.currentTarget.value)} />
      <div class="chips">
        {EQUIPMENT.map((e) => (
          <button class={'chip' + (equip.includes(e) ? ' chip-on' : '')} onClick={() => toggle(e)}>{e}</button>
        ))}
      </div>
      {list.length === 0 && <p class="muted">No matches.</p>}
      {list.map((e) => (
        <button class="list-item" onClick={() => setChosen(e.id)}>
          <div class="li-title">{e.name}</div>
          <div class="li-sub">{e.pattern} · {e.primary.join(', ')} · {e.equipment}</div>
        </button>
      ))}
    </Sheet>
  );
}
