// Accords saisis : fondamentale, qualité, basse. Notation américaine, comme Key Shift.
// L'orthographe est celle que l'utilisateur choisit (Bb ou A#), jamais recalculée.

export interface Chord {
  /** "C", "F#", "Bb", ou NC (mesure sans accord). */
  root: string;
  /** Une des QUALITIES. "" = majeur. */
  quality: string;
  /** Basse d'un accord renversé (C/G), "" sinon. */
  bass: string;
}

/** Une mesure : un accord, ou deux qui se la partagent. */
export type Bar = Chord[];
export const MAX_CHORDS = 2;

export const NC = "N.C.";
export const LETTERS = ["C", "D", "E", "F", "G", "A", "B"] as const;
export const ACCIDENTALS = ["b", "", "#"] as const;
export const QUALITIES = ["", "m", "7", "m7", "maj7", "5", "sus2", "sus4", "6", "add9", "9", "m9", "dim", "m7b5", "aug"] as const;

const NOTE = /^[A-G][#b]?$/;

export function chordName(c: Chord): string {
  if (c.root === NC) return NC;
  return c.root + c.quality + (c.bass ? `/${c.bass}` : "");
}

export function sanitizeChord(raw: unknown): Chord | null {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (r.root === NC) return { root: NC, quality: "", bass: "" };
  if (typeof r.root !== "string" || !NOTE.test(r.root)) return null;
  return {
    root: r.root,
    quality: (QUALITIES as readonly unknown[]).includes(r.quality) ? (r.quality as string) : "",
    bass: typeof r.bass === "string" && NOTE.test(r.bass) ? r.bass : "",
  };
}

// ---------- Saisie : un curseur sur une mesure et sur l'un de ses deux accords ----------

export interface Cursor {
  index: number;
  slot: 0 | 1;
  /** true : une nouvelle mesure sera insérée à `index` dès le premier accord choisi. */
  insert: boolean;
}

export function currentChord(bars: Bar[], c: Cursor): Chord | null {
  return c.insert ? null : (bars[c.index]?.[c.slot] ?? null);
}

/** Pose un accord sous le curseur. La mesure (ou son 2e accord) est créée à ce moment-là, jamais vide avant. */
export function putChord(bars: Bar[], c: Cursor, chord: Chord): { bars: Bar[]; cursor: Cursor } {
  if (c.insert || c.index >= bars.length) {
    const index = Math.min(c.index, bars.length);
    return { bars: [...bars.slice(0, index), [chord], ...bars.slice(index)], cursor: { index, slot: 0, insert: false } };
  }
  const bar = [...bars[c.index]];
  const slot = Math.min(c.slot, bar.length, MAX_CHORDS - 1) as 0 | 1;
  bar[slot] = chord;
  return { bars: bars.map((b, i) => (i === c.index ? bar : b)), cursor: { ...c, slot } };
}

/** Retire l'accord sous le curseur ; la mesure entière si c'était le seul. */
export function removeChord(bars: Bar[], c: Cursor): { bars: Bar[]; cursor: Cursor } {
  if (!currentChord(bars, c)) return { bars, cursor: c };
  const bar = bars[c.index].filter((_, i) => i !== c.slot);
  if (bar.length) return { bars: bars.map((b, i) => (i === c.index ? bar : b)), cursor: { ...c, slot: 0 } };
  const next = bars.filter((_, i) => i !== c.index);
  return { bars: next, cursor: { index: c.index, slot: 0, insert: c.index >= next.length } };
}

/** Mesure suivante, ou une nouvelle mesure à la fin. */
export function nextBar(bars: Bar[], c: Cursor): Cursor {
  const index = c.insert ? c.index : c.index + 1;
  return { index, slot: 0, insert: index >= bars.length };
}

export function prevBar(c: Cursor): Cursor {
  return { index: Math.max(0, c.index - 1), slot: 0, insert: false };
}
