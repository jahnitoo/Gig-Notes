// Clavier d'accords : chaque touche s'applique tout de suite à la mesure, rien à valider.
import { useState } from "react";
import { ACCIDENTALS, chordName, currentChord, LETTERS, NC, nextBar, prevBar, putChord, QUALITIES, removeChord, type Bar, type Chord, type Cursor } from "../lib/chords";

interface Props {
  title: string;
  bars: Bar[];
  cursor: Cursor;
  onCursor: (c: Cursor) => void;
  onBars: (b: Bar[]) => void;
  onClose: () => void;
}

export function ChordSheet({ title, bars, cursor, onCursor, onBars, onClose }: Props) {
  const [bassMode, setBassMode] = useState(false);
  const chord = currentChord(bars, cursor);
  const bar = cursor.insert ? [] : (bars[cursor.index] ?? []);
  const noChord = !chord || chord.root === NC;
  const bass = bassMode && !noChord;
  /** Note que les lettres et altérations modifient : la fondamentale ou la basse. */
  const note = bass ? chord.bass : (chord?.root ?? "");

  const go = (c: Cursor) => {
    setBassMode(false);
    onCursor(c);
  };
  const put = (c: Chord) => {
    const r = putChord(bars, cursor, c);
    onBars(r.bars);
    onCursor(r.cursor);
  };
  const setNote = (n: string) => {
    if (bass) put({ ...chord, bass: n });
    else put({ root: n, quality: noChord ? "" : chord.quality, bass: noChord ? "" : chord.bass });
  };
  const remove = () => {
    const r = removeChord(bars, cursor);
    onBars(r.bars);
    go(r.cursor);
  };

  return (
    <section className="sheet" role="dialog" aria-label="Saisie des accords" data-testid="sheet">
      <div className="sheet-head">
        <span className="sheet-title">
          {title || "Section"} <small>mesure {cursor.index + 1}</small>
        </span>
        <button className="pill" onClick={onClose} data-testid="sheet-close">
          Terminé
        </button>
      </div>

      <div className="slots">
        {([0, 1] as const).map((slot) => {
          const c = bar[slot];
          return (
            <button
              key={slot}
              className={`slot${cursor.slot === slot ? " on" : ""}`}
              disabled={slot === 1 && bar.length === 0}
              onClick={() => go({ ...cursor, slot })}
              data-testid={`slot-${slot}`}
            >
              {c ? chordName(c) : <small>{slot === 0 ? "1er accord" : "+ 2e accord"}</small>}
            </button>
          );
        })}
      </div>

      <div className="keys k4" aria-label={bass ? "Basse" : "Fondamentale"}>
        {LETTERS.map((l) => (
          <button key={l} className={`key${note !== NC && note[0] === l ? " on" : ""}`} onClick={() => setNote(l)} data-testid={`note-${l}`}>
            {l}
          </button>
        ))}
        {bass ? (
          <button className={`key txt${chord.bass === "" ? " on" : ""}`} onClick={() => setNote("")}>
            Sans basse
          </button>
        ) : (
          <button className={`key txt${chord?.root === NC ? " on" : ""}`} onClick={() => put({ root: NC, quality: "", bass: "" })} aria-label="Mesure sans accord">
            {NC}
          </button>
        )}
      </div>
      <div className="keys k4">
        {ACCIDENTALS.map((a) => (
          <button key={a} className={`key${!noChord && note && note.slice(1) === a ? " on" : ""}`} disabled={noChord || !note} onClick={() => setNote(note[0] + a)} aria-label={a === "b" ? "Bémol" : a === "#" ? "Dièse" : "Naturel"} data-testid={`acc-${a || "n"}`}>
            {a === "b" ? "♭" : a === "#" ? "♯" : "♮"}
          </button>
        ))}
        <button className={`key txt${bass ? " on" : ""}`} disabled={noChord} onClick={() => setBassMode(!bassMode)} aria-pressed={bass} data-testid="bass">
          / Basse
        </button>
      </div>
      <div className="keys k5" aria-label="Type d’accord">
        {QUALITIES.map((q) => (
          <button key={q} className={`key small${!noChord && chord.quality === q ? " on" : ""}`} disabled={noChord || bass} onClick={() => chord && put({ ...chord, quality: q })} data-testid={`q-${q || "maj"}`}>
            {q || "maj"}
          </button>
        ))}
      </div>

      <div className="sheet-actions">
        <button className="pill" disabled={cursor.index === 0} onClick={() => go(prevBar(cursor))} aria-label="Mesure précédente">
          ◀
        </button>
        <button className="pill" disabled={!chord} onClick={remove} data-testid="remove-chord">
          Supprimer
        </button>
        <button className="pill" disabled={cursor.insert} onClick={() => go({ index: cursor.index, slot: 0, insert: true })} aria-label="Insérer une mesure avant celle-ci" data-testid="insert-bar">
          Insérer
        </button>
        <button className="primary" disabled={bar.length === 0} onClick={() => go(nextBar(bars, cursor))} data-testid="next-bar">
          Suivante ▶
        </button>
      </div>
    </section>
  );
}
