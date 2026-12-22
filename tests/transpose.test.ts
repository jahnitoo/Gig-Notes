import { describe, expect, it } from "vitest";
import { chordName, NC, QUALITIES, type Bar, type Chord } from "../src/lib/chords";
import { newSection, type Section } from "../src/lib/library";
import { estimateKey, keyName, pitch, shiftKey, transposeBars } from "../src/lib/transpose";

const Q = [...QUALITIES].sort((a, b) => b.length - a.length).join("|");
const parse = (s: string): Chord => {
  if (s === NC) return { root: NC, quality: "", bass: "" };
  const m = s.match(new RegExp(`^([A-G][#b]?)(${Q})?(?:/([A-G][#b]?))?$`))!;
  return { root: m[1], quality: m[2] ?? "", bass: m[3] ?? "" };
};
const song = (s: string): Section[] => [{ ...newSection("Verse"), bars: s.split(" ").map((x): Bar => [parse(x)]) }];
const move = (s: string, n: number) => {
  const sec = song(s);
  return transposeBars(sec[0].bars, n, estimateKey(sec)).map((b) => b.map(chordName).join(" ")).join(" ");
};
const key = (s: string, n = 0) => keyName(shiftKey(estimateKey(song(s))!, n));

describe("transposition", () => {
  it("écrit dans l'armure d'arrivée, basse comprise, sans toucher aux types", () => {
    expect(move("G D Em C", -6)).toBe("Db Ab Bbm Gb");
    expect(move("G D/F# Em7 Cadd9", 2)).toBe("A E/G# F#m7 Dadd9");
    expect(move(`C ${NC} F G7`, 1)).toBe(`Db ${NC} Gb Ab7`);
  });
  it("garde l'orthographe saisie à 0 et à l'octave", () => {
    for (const n of [0, 12, -12]) expect(move("A# D# Cb E#", n)).toBe("A# D# Cb E#");
  });
  it("estime la tonalité, enrichis et diminués compris", () => {
    expect(key("Am7 D7 Gmaj7 Cmaj7 F#m7b5 B7 Em")).toBe("G");
    expect(key("Am F C G")).toBe("Am");
    expect(key("Am F C G", 3)).toBe("Cm");
    expect(key("Bb Eb F")).toBe("Bb");
    expect(estimateKey(song(NC))).toBeNull();
    expect(estimateKey([])).toBeNull();
  });
  it("décale chaque note exactement, pour les 24 décalages et tous les types", () => {
    const s = QUALITIES.map((q, i) => ["C", "F#", "Bb"][i % 3] + q + (i % 2 ? "/E" : "")).join(" ");
    const src = song(s)[0].bars.flat();
    const bad: string[] = [];
    for (let n = -12; n <= 12; n++)
      transposeBars(song(s)[0].bars, n, estimateKey(song(s)))
        .flat()
        .forEach((c, i) => {
          const ok = (a: string, b: string) => (a ? pitch(b) === (pitch(a) + n + 12) % 12 : b === "");
          if (!ok(src[i].root, c.root) || !ok(src[i].bass, c.bass) || c.quality !== src[i].quality) bad.push(`${n} ${chordName(c)}`);
        });
    expect(bad).toEqual([]);
  });
});
