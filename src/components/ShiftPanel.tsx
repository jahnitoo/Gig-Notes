// Bloc de tonalité de Key Shift, plus un bouton « Original » sur la ligne du curseur.
import { keyName, semitones, SHIFT_MAX, SHIFT_MIN, shiftKey, shiftLabel, type Key } from "../lib/transpose";
import { SafeSlider } from "./SafeSlider";

interface Props {
  original: Key;
  shift: number;
  onShift: (n: number) => void;
}

export function ShiftPanel({ original, shift, onShift }: Props) {
  const set = (v: number) => onShift(Math.max(SHIFT_MIN, Math.min(SHIFT_MAX, v)));
  return (
    <section className="shift" aria-label="Tonalité">
      <div className="shift-head">
        <span>
          Tonalité
          <small className="shift-key" data-testid="key">
            {keyName(original)}
            {shift !== 0 && <b> → {keyName(shiftKey(original, shift))}</b>}
          </small>
        </span>
        <span className="shift-val" data-testid="shift">
          {shiftLabel(shift)} <small>{semitones(shift)}</small>
        </span>
      </div>
      <div className="shift-ctl">
        <button className="arrow" onClick={() => set(shift - 1)} disabled={shift <= SHIFT_MIN} aria-label="Un demi-ton plus grave" data-testid="down">
          ◀
        </button>
        <div className="shift-slider">
          <SafeSlider value={shift} min={SHIFT_MIN} max={SHIFT_MAX} step={1} onChange={set} ariaLabel="Transposition en demi-tons" valueText={`${shiftLabel(shift)} ${semitones(shift)}`} />
          <div className="shift-scale" aria-hidden="true">
            <span>−12</span>
            <span>0</span>
            <span>+12</span>
          </div>
        </div>
        <button className="arrow" onClick={() => set(shift + 1)} disabled={shift >= SHIFT_MAX} aria-label="Un demi-ton plus aigu" data-testid="up">
          ▶
        </button>
        <button className="pill shift-reset" onClick={() => set(0)} disabled={shift === 0} aria-label="Revenir à la tonalité originale" data-testid="shift-reset">
          Original
        </button>
      </div>
    </section>
  );
}
