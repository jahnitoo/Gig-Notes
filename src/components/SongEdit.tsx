// Édition : chaque changement est enregistré aussitôt par le parent.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { chordName, type Cursor } from "../lib/chords";
import { duplicateSection, move, NAME_MAX, newSection, REPEAT_MAX, sectionToReuse, TITLE_MAX, type Section, type Song } from "../lib/library";
import { loadShift, semitones, shiftLabel } from "../lib/transpose";
import { AutoText } from "./AutoText";
import { BarGrid } from "./BarGrid";
import { ChordSheet } from "./ChordSheet";
import { Organizer } from "./Organizer";

const QUICK = ["Intro", "Verse", "Chorus", "Bridge", "Solo", "Outro"];

export interface SheetTarget {
  sectionId: string;
  index: number;
}

interface Props {
  song: Song;
  onChange: (patch: Partial<Song>) => void;
  /** Clavier d'accords ouvert ; c'est une entrée d'historique, le retour Android le ferme. */
  sheet: SheetTarget | null;
  onOpenSheet: (t: SheetTarget) => void;
  onCloseSheet: () => void;
}

export function SongEdit({ song, onChange, sheet, onOpenSheet, onCloseSheet }: Props) {
  const [shift] = useState(() => loadShift(song.id));
  const [organize, setOrganize] = useState(false);
  const [lyrics, setLyrics] = useState(false);
  const [cursor, setCursor] = useState<Cursor>({ index: 0, slot: 0, insert: true });
  const [added, setAdded] = useState<string | null>(null);
  /** Sections dont les accords viennent d'être repris d'une autre, tant que la reprise n'est pas validée. */
  const [reused, setReused] = useState<Record<string, string>>({});
  const forget = (id: string) => setReused(({ [id]: _, ...rest }) => rest);
  const nameAtFocus = useRef("");
  const cards = useRef(new Map<string, HTMLElement>());

  const setSection = (id: string, patch: Partial<Section>) => onChange({ sections: song.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)) });

  const target = sheet ? song.sections.find((s) => s.id === sheet.sectionId) : undefined;
  // Le curseur part de la mesure touchée.
  useLayoutEffect(() => {
    if (sheet && target) setCursor({ index: sheet.index, slot: 0, insert: sheet.index >= target.bars.length });
  }, [sheet]);
  // La mesure en cours reste visible au-dessus du clavier.
  useEffect(() => {
    if (!sheet) return;
    const el = cards.current.get(sheet.sectionId)?.querySelector(".bar.on");
    if (!el) return;
    const top = el.getBoundingClientRect().top;
    const limit = document.querySelector(".sheet")?.getBoundingClientRect().top ?? innerHeight;
    if (top < 56 || top + 60 > limit) window.scrollBy(0, top - 100);
  }, [sheet, cursor]);
  useEffect(() => {
    if (added) cards.current.get(added)?.scrollIntoView({ block: "center" });
  }, [added]);

  const add = (name: string) => {
    const s = newSection(name);
    const from = sectionToReuse(song.sections, name);
    if (from) {
      s.bars = from.bars;
      setReused({ ...reused, [s.id]: from.name });
    }
    onChange({ sections: [...song.sections, s] });
    setAdded(s.id);
  };

  const remove = (id: string) => {
    const s = song.sections.find((x) => x.id === id)!;
    if ((s.bars.length || s.comment.trim()) && !window.confirm(`Supprimer la section « ${s.name || "Section"} » ?`)) return;
    const sections = song.sections.filter((x) => x.id !== id);
    onChange({ sections });
    if (sections.length === 0) setOrganize(false);
    if (sheet?.sectionId === id) onCloseSheet();
  };

  /** Nom tapé à la main (« Autre nom… ») : même reprise, si la section est encore vide. */
  const reuseByName = (s: Section) => {
    if (s.bars.length || s.name === nameAtFocus.current) return;
    const from = sectionToReuse(song.sections, s.name, s.id);
    if (!from) return;
    setSection(s.id, { bars: from.bars });
    setReused({ ...reused, [s.id]: from.name });
  };

  return (
    <>
      <input className="field title" value={song.title} maxLength={TITLE_MAX} onChange={(e) => onChange({ title: e.target.value })} placeholder="Nom de la chanson" aria-label="Nom de la chanson" data-testid="in-title" />
      <input className="field" value={song.artist} maxLength={TITLE_MAX} onChange={(e) => onChange({ artist: e.target.value })} placeholder="Groupe ou artiste" aria-label="Groupe ou artiste" data-testid="in-artist" />

      <div className="set-head">
        <h2>Accords</h2>
        <button className={`pill${organize ? " on" : ""}`} disabled={song.sections.length === 0} aria-pressed={organize} onClick={() => setOrganize(!organize)} data-testid="organize-sections">
          Modifier l’ordre
        </button>
      </div>

      {shift !== 0 && song.sections.length > 0 && (
        <p className="hint" data-testid="shift-note">
          Vous modifiez la grille d’origine. En lecture, elle s’affiche à {shiftLabel(shift)} {semitones(shift)}.
        </p>
      )}

      {organize && song.sections.length > 0 ? (
        <Organizer
          items={song.sections.map((s) => ({ id: s.id, title: s.name || "Section", sub: s.bars.map((b) => b.map(chordName).join(" ")).join(" | ") || "Vide" }))}
          onMove={(i, d) => onChange({ sections: move(song.sections, i, d) })}
          onDuplicate={(id) => {
            const i = song.sections.findIndex((s) => s.id === id);
            const copy = duplicateSection(song.sections[i]);
            onChange({ sections: [...song.sections.slice(0, i + 1), copy, ...song.sections.slice(i + 1)] });
            return copy.id;
          }}
          onDelete={remove}
        />
      ) : (
        <>
          {song.sections.map((s) => (
            <section
              key={s.id}
              className="sec edit"
              data-testid="section"
              ref={(el) => {
                if (el) cards.current.set(s.id, el);
                else cards.current.delete(s.id);
              }}
            >
              <div className="sec-head">
                <input className="field name" value={s.name} maxLength={NAME_MAX} onChange={(e) => setSection(s.id, { name: e.target.value })} onFocus={() => (nameAtFocus.current = s.name)} onBlur={() => reuseByName(s)} placeholder="Nom de la section" aria-label="Nom de la section" data-testid="in-section" />
                <div className="stepper" role="group" aria-label="Répétitions">
                  <button disabled={s.repeat <= 1} onClick={() => setSection(s.id, { repeat: s.repeat - 1 })} aria-label="Une fois de moins">
                    −
                  </button>
                  <span>×{s.repeat}</span>
                  <button disabled={s.repeat >= REPEAT_MAX} onClick={() => setSection(s.id, { repeat: s.repeat + 1 })} aria-label="Une fois de plus" data-testid="repeat-up">
                    +
                  </button>
                </div>
              </div>
              {reused[s.id] !== undefined && s.bars.length > 0 && (
                <div className="reuse" role="status" data-testid="reuse">
                  <span>Accords repris de « {reused[s.id]} ». Touchez une mesure pour la modifier.</span>
                  <div className="two">
                    <button className="pill on" onClick={() => forget(s.id)} data-testid="reuse-ok">
                      Garder
                    </button>
                    <button
                      className="pill"
                      onClick={() => {
                        setSection(s.id, { bars: [] });
                        forget(s.id);
                      }}
                      data-testid="reuse-clear"
                    >
                      Vider
                    </button>
                  </div>
                </div>
              )}
              <BarGrid
                bars={s.bars}
                active={sheet?.sectionId === s.id ? cursor : undefined}
                onBar={(index) => (sheet?.sectionId === s.id ? setCursor({ index, slot: 0, insert: false }) : onOpenSheet({ sectionId: s.id, index }))}
                onAdd={() => (sheet?.sectionId === s.id ? setCursor({ index: s.bars.length, slot: 0, insert: true }) : onOpenSheet({ sectionId: s.id, index: s.bars.length }))}
              />
              <AutoText value={s.comment} onChange={(comment) => setSection(s.id, { comment })} label="Commentaire de la section" placeholder="Commentaire (facultatif)" testid="in-comment" />
              <button className="pill danger del" onClick={() => remove(s.id)} aria-label={`Supprimer la section ${s.name}`} data-testid="del-section">
                Supprimer
              </button>
            </section>
          ))}
        </>
      )}

      <section className="add-sec" data-testid="add-section">
        <h2>+ Ajouter une section</h2>
        <div className="quick">
        {QUICK.map((n) => (
          <button key={n} className="pill on" onClick={() => add(n)} data-testid={`add-${n}`}>
            {n}
          </button>
        ))}
        <button className="pill on wide" onClick={() => add("")}>
          Autre nom…
        </button>
      </div>
      </section>

      <h2>Notes</h2>
      <AutoText value={song.notes} onChange={(notes) => onChange({ notes })} label="Notes" placeholder="Tempo, tonalité, réglages, qui démarre…" testid="in-notes" />

      <button className="pill" onClick={() => setLyrics(!lyrics)} aria-expanded={lyrics} data-testid="lyrics-toggle">
        {lyrics ? "Masquer les paroles" : song.lyrics.trim() ? "Afficher les paroles" : "Ajouter les paroles"}
      </button>
      {lyrics && <AutoText value={song.lyrics} onChange={(v) => onChange({ lyrics: v })} label="Paroles" placeholder="Collez les paroles ici, en entier." testid="in-lyrics" />}

      {sheet && target && (
        <>
          <div className="sheet-space" />
          <ChordSheet title={target.name} bars={target.bars} cursor={cursor} onCursor={setCursor} onBars={(bars) => {
              setSection(target.id, { bars });
              forget(target.id); // modifier vaut validation
            }} onClose={onCloseSheet} />
        </>
      )}
    </>
  );
}
