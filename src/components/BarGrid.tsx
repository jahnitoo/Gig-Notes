// Grille de mesures, quatre par ligne. Deux accords dans une mesure : case coupée en diagonale, comme sur une grille de jazz.
import { chordName, type Bar } from "../lib/chords";

/** La taille baisse avec la longueur du nom : une case ne déborde jamais. */
function size(name: string, split: boolean): string {
  if (split) return name.length <= 5 ? "m" : "s";
  return name.length <= 5 ? "l" : name.length <= 8 ? "m" : "s";
}

function BarCell({ bar }: { bar: Bar }) {
  const split = bar.length > 1;
  return (
    <>
      {bar.map((c, i) => {
        const n = chordName(c);
        return (
          <span key={i} className={`bar-chord ${size(n, split)}`}>
            {n}
          </span>
        );
      })}
    </>
  );
}

interface Props {
  bars: Bar[];
  /** Édition : touche une mesure. Absent = lecture. */
  onBar?: (index: number) => void;
  onAdd?: () => void;
  /** Mesure en cours de saisie ; `insert` = emplacement d'une mesure à venir. */
  active?: { index: number; insert: boolean };
}

export function BarGrid({ bars, onBar, onAdd, active }: Props) {
  const cells = bars.map((bar, i) => {
    const cls = `bar${bar.length > 1 ? " split" : ""}${active && !active.insert && active.index === i ? " on" : ""}`;
    return onBar ? (
      <button key={i} className={cls} onClick={() => onBar(i)} aria-label={`Mesure ${i + 1} : ${bar.map(chordName).join(", ")}`} data-testid="bar">
        <BarCell bar={bar} />
      </button>
    ) : (
      <div key={i} className={cls} data-testid="bar">
        <BarCell bar={bar} />
      </div>
    );
  });
  if (active?.insert)
    cells.splice(
      active.index,
      0,
      <div key="new" className="bar on ghost">
        …
      </div>,
    );
  else if (onAdd)
    cells.push(
      <button key="add" className="bar add" onClick={onAdd} aria-label="Ajouter une mesure" data-testid="add-bar">
        +
      </button>,
    );
  return <div className="bars">{cells}</div>;
}
