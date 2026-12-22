// Lecture : la fiche telle qu'on la lit en répétition ou sur scène. Aucun champ, donc aucun clavier qui surgit.
import { useState } from "react";
import { songTitle, type Song } from "../lib/library";
import { estimateKey, loadShift, saveShift, transposeBars } from "../lib/transpose";
import { BarGrid } from "./BarGrid";
import { ShiftPanel } from "./ShiftPanel";

export function SongView({ song }: { song: Song }) {
  const [lyrics, setLyrics] = useState(false);
  const [shift, setShift] = useState(() => loadShift(song.id));
  const original = estimateKey(song.sections);
  return (
    <>
      <div className="song-head">
        <h1 data-testid="title">{songTitle(song)}</h1>
        {song.artist && <p>{song.artist}</p>}
      </div>
      {original && (
        <ShiftPanel
          original={original}
          shift={shift}
          onShift={(n) => {
            setShift(n);
            saveShift(song.id, n);
          }}
        />
      )}
      {song.sections.length === 0 && <p className="hint">Pas encore de section. Touchez « Modifier la grille » pour saisir les accords.</p>}
      {song.sections.map((s) => (
        <section key={s.id} className="sec" data-testid="section">
          <div className="sec-head">
            <h2>{s.name || "Section"}</h2>
            {s.repeat > 1 && <span className="sec-repeat">×{s.repeat}</span>}
          </div>
          {s.bars.length > 0 && <BarGrid bars={transposeBars(s.bars, shift, original)} />}
          {s.comment.trim() && <p className="comment">{s.comment}</p>}
        </section>
      ))}
      {song.notes.trim() && (
        <section className="sec">
          <div className="sec-head">
            <h2>Notes</h2>
          </div>
          <p className="comment">{song.notes}</p>
        </section>
      )}
      {song.lyrics.trim() && (
        <>
          <button className="pill" onClick={() => setLyrics(!lyrics)} aria-expanded={lyrics} data-testid="lyrics-toggle">
            {lyrics ? "Masquer les paroles" : "Afficher les paroles"}
          </button>
          {lyrics && (
            <div className="well lyrics" data-testid="lyrics">
              {song.lyrics}
            </div>
          )}
        </>
      )}
    </>
  );
}
