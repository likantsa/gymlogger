import { useEffect } from 'preact/hooks';

export const fmt = (n) => (n === null || n === undefined || Number.isNaN(n) ? '' : String(Math.round(n * 100) / 100));
export const parseNum = (s) => (s === '' || s === null || s === undefined ? NaN : Number(String(s).replace(',', '.')));

export function weightLabel(ex, w) {
  if (w === null || w === undefined) return '';
  if (ex?.load === 'bodyweight') return w === 0 ? 'BW' : `BW ${w > 0 ? '+' : '−'}${fmt(Math.abs(w))}`;
  return `${fmt(w)} kg`;
}

export const isTimed = (ex) => ex?.measure === 'time';
const perSide = (ex) => (ex?.repsPer ? ` per ${ex.repsPer}` : '');

/** Target for a slot, e.g. "8–10 reps", "12–15 reps per side", "30 s per side". */
export function repRange(item, ex) {
  if (isTimed(ex)) return (item.seconds ? `${item.seconds} s` : 'max time') + perSide(ex);
  if (item.repMin == null) return 'max reps' + perSide(ex);
  return (item.repMin === item.repMax ? `${item.repMin} reps` : `${item.repMin}–${item.repMax} reps`) + perSide(ex);
}

/** "12", "12/leg", "30 s", "30 s/side" for a logged (or placeholder) set. */
export function amountLabel(ex, s) {
  const per = ex?.repsPer ? `/${ex.repsPer}` : '';
  if (s.seconds !== null && s.seconds !== undefined) return `${s.seconds} s${per}`;
  return `${s.reps}${per}`;
}

/** "40 kg × 10", "BW × 30 s/side". */
export const setLabel = (ex, s) => `${weightLabel(ex, s.weight)} × ${amountLabel(ex, s)}`;

/** Label under the reps / seconds field. */
export const amountUnit = (ex) => (isTimed(ex) ? 'seconds' : 'reps') + perSide(ex);

export function Sheet({ title, onClose, children }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, []);
  return (
    <div class="sheet-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet" role="dialog" aria-label={title}>
        <div class="sheet-head">
          <h2>{title}</h2>
          <button class="icon-btn" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div class="sheet-body">{children}</div>
      </div>
    </div>
  );
}

/**
 * Number field with big − / + buttons. Empty value shows `placeholder` greyed out
 * (the value from last time). Pressing − / + starts from the placeholder.
 */
export function Stepper({ value, placeholder, onChange, step = 1, decimals = true, min = 0, label, sub }) {
  const base = () => {
    const v = parseNum(value);
    if (Number.isFinite(v)) return v;
    return Number.isFinite(placeholder) ? placeholder : 0;
  };
  const bump = (d) => {
    let n = Math.round((base() + d) * 100) / 100;
    if (min !== null && n < min) n = min;
    onChange(String(n));
  };
  return (
    <div class="stepper">
      <button class="step-btn" onClick={() => bump(-step)} aria-label={`minus ${step}`}>−</button>
      <div class="step-mid">
        <input
          class="step-input"
          type="text"
          inputMode={decimals ? 'decimal' : 'numeric'}
          value={value}
          placeholder={Number.isFinite(placeholder) ? fmt(placeholder) : '–'}
          onInput={(e) => onChange(e.currentTarget.value.replace(/[^0-9.,-]/g, ''))}
          onFocus={(e) => e.currentTarget.select()}
          aria-label={label}
        />
        <div class="step-label">{label}{sub ? <span class="step-sub"> · {sub}</span> : null}</div>
      </div>
      <button class="step-btn" onClick={() => bump(step)} aria-label={`plus ${step}`}>+</button>
    </div>
  );
}

export function Confirm({ title, text, yes, danger, onYes, onClose }) {
  return (
    <Sheet title={title} onClose={onClose}>
      {text && <p class="muted">{text}</p>}
      <div class="row-btns">
        <button class="btn" onClick={onClose}>Cancel</button>
        <button class={'btn ' + (danger ? 'btn-danger' : 'btn-primary')} onClick={() => { onYes(); onClose(); }}>{yes}</button>
      </div>
    </Sheet>
  );
}
