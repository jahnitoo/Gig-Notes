import { describe, expect, it } from "vitest";
import { chordName, currentChord, NC, nextBar, prevBar, putChord, removeChord, sanitizeChord, type Bar, type Chord, type Cursor } from "../src/lib/chords";

const ch = (root: string, quality = "", bass = ""): Chord => ({ root, quality, bass });
const names = (bars: Bar[]) => bars.map((b) => b.map(chordName).join(" "));

describe("accords", () => {
  it("nomme", () => {
    expect([ch("C"), ch("F#", "m7"), ch("C", "", "G"), ch(NC, "m", "G")].map(chordName)).toEqual(["C", "F#m7", "C/G", "N.C."]);
  });
  it("vérifie ce qui est lu", () => {
    expect(sanitizeChord({ root: "Bb", quality: "zzz", bass: "H" })).toEqual(ch("Bb"));
    for (const bad of [null, 3, {}, { root: "H" }, { root: "C##" }]) expect(sanitizeChord(bad)).toBeNull();
  });
});

describe("saisie par mesure", () => {
  const start: Cursor = { index: 0, slot: 0, insert: true };
  it("enchaîne des mesures, dont une à deux accords", () => {
    let r = putChord([], start, ch("A"));
    r = putChord(r.bars, r.cursor, ch("A", "m7")); // la qualité modifie l'accord posé, sans nouvelle mesure
    r = putChord(r.bars, nextBar(r.bars, r.cursor), ch("F"));
    r = putChord(r.bars, { ...r.cursor, slot: 1 }, ch("G"));
    r = putChord(r.bars, nextBar(r.bars, r.cursor), ch("C"));
    expect(names(r.bars)).toEqual(["Am7", "F G", "C"]);
  });
  it("jamais plus de deux accords, jamais de mesure vide", () => {
    let r = putChord([[ch("F"), ch("G")]], { index: 0, slot: 1, insert: false }, ch("E"));
    expect(names(r.bars)).toEqual(["F E"]);
    r = removeChord(r.bars, { index: 0, slot: 0, insert: false });
    expect(names(r.bars)).toEqual(["E"]);
    r = removeChord(r.bars, r.cursor);
    expect(r).toEqual({ bars: [], cursor: { index: 0, slot: 0, insert: true } });
    expect(removeChord(r.bars, r.cursor).bars).toEqual([]);
  });
  it("insère au milieu, puis passe à la mesure d'après", () => {
    const bars = [[ch("C")], [ch("G")]];
    const c: Cursor = { index: 1, slot: 0, insert: true };
    expect(currentChord(bars, c)).toBeNull();
    const r = putChord(bars, c, ch("D"));
    expect(names(r.bars)).toEqual(["C", "D", "G"]);
    expect(nextBar(r.bars, r.cursor)).toEqual({ index: 2, slot: 0, insert: false });
    expect(nextBar(r.bars, { index: 2, slot: 0, insert: false })).toEqual({ index: 3, slot: 0, insert: true });
    expect(prevBar({ index: 3, slot: 0, insert: true })).toEqual({ index: 2, slot: 0, insert: false });
  });
});
