// Transposition d'affichage : la grille enregistrée n'est jamais modifiée, on repart toujours de l'original.
// Tonalité estimée et orthographe reprises de Key Shift (src/theory/chords.ts), étendues aux accords enrichis.
import { NC, type Bar, type Chord } from "./chords";
import type { Section } from "./library";

export const SHIFT_MIN = -12;
export const SHIFT_MAX = 12;

const SHARP = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLAT = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
/** Tonalités majeures écrites avec des bémols : Db, Eb, F, Ab, Bb. F# s'écrit en dièses. */
const FLAT_KEYS = new Set([1, 3, 5, 8, 10]);
/** Nombre d'altérations de chaque tonalité majeure, de C à B. */
const ARMATURE = [0, 5, 2, 3, 4, 1, 6, 1, 4, 3, 2, 5];

const mod = (n: number) => ((n % 12) + 12) % 12;
const NATURAL: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const pitch = (note: string) => mod(NATURAL[note[0]] + (note[1] === "#" ? 1 : note[1] === "b" ? -1 : 0));

type Triad = "M" | "m" | "d";
const triad = (q: string): Triad => (q === "dim" || q === "m7b5" ? "d" : /^m(?!aj)/.test(q) ? "m" : "M");
/** Degrés d'une tonalité majeure : écart à la tonique et couleur. */
const DEGREES = new Set(["0M", "2m", "4m", "5M", "7M", "9m", "11d"]);

export interface Key {
  /** Tonique majeure (ou relative majeure). */
  major: number;
  /** true si la grille commence sur le vi : annoncée en mineur. */
  minor: boolean;
}

/** Tonalité la plus probable : celle qui contient le plus d'accords, départagée par le premier, le dernier, puis l'armure. */
export function estimateKey(sections: Section[]): Key | null {
  const chords = sections.flatMap((s) => s.bars.flat()).filter((c) => c.root !== NC);
  if (chords.length === 0) return null;
  const list = chords.map((c) => ({ pc: pitch(c.root), t: triad(c.quality) }));
  const degree = (c: { pc: number; t: Triad }, key: number) => `${mod(c.pc - key)}${c.t}`;
  const tonic = (c: { pc: number; t: Triad }, key: number) => ["0M", "9m"].includes(degree(c, key));
  let best = { key: 0, score: -Infinity };
  for (let key = 0; key < 12; key++) {
    const score = list.filter((c) => DEGREES.has(degree(c, key))).length * 10 + (tonic(list[0], key) ? 3 : 0) + (tonic(list[list.length - 1], key) ? 1 : 0) - ARMATURE[key] * 0.01;
    if (score > best.score) best = { key, score };
  }
  return { major: best.key, minor: degree(list[0], best.key) === "9m" };
}

const names = (key: Key) => (FLAT_KEYS.has(key.major) ? FLAT : SHARP);
export const shiftKey = (key: Key, n: number): Key => ({ ...key, major: mod(key.major + n) });
export const keyName = (key: Key) => (key.minor ? `${names(key)[mod(key.major + 9)]}m` : names(key)[key.major]);

/** Mesures transposées, écrites dans l'armure de la tonalité d'arrivée. À 0 ou à l'octave : l'orthographe saisie, telle quelle. */
export function transposeBars(bars: Bar[], shift: number, original: Key | null): Bar[] {
  if (shift % 12 === 0 || !original) return bars;
  const table = names(shiftKey(original, shift));
  const note = (n: string) => table[mod(pitch(n) + shift)];
  return bars.map((bar) => bar.map((c): Chord => (c.root === NC ? c : { ...c, root: note(c.root), bass: c.bass && note(c.bass) })));
}

// ---------- Réglage mémorisé par morceau, sur cet appareil ----------
// À part de la bibliothèque : le format des fiches ne change pas, et transposer n'est pas « modifier » le morceau
// (ni export à refaire, ni conflit à l'import).

export const SHIFTS_KEY = "gignotes.shifts.v1";

function loadShifts(): Record<string, number> {
  try {
    const r: unknown = JSON.parse(localStorage.getItem(SHIFTS_KEY) ?? "{}");
    return r && typeof r === "object" && !Array.isArray(r) ? (r as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function loadShift(id: string): number {
  const v = loadShifts()[id];
  return typeof v === "number" && Number.isFinite(v) ? Math.max(SHIFT_MIN, Math.min(SHIFT_MAX, Math.round(v))) : 0;
}

export function saveShift(id: string, shift: number): void {
  const all = loadShifts();
  if (shift) all[id] = shift;
  else delete all[id];
  try {
    localStorage.setItem(SHIFTS_KEY, JSON.stringify(all));
  } catch {
    /* stockage plein ou interdit : le réglage vaut jusqu'à la fermeture de la fiche */
  }
}

export const shiftLabel = (n: number) => (n === 0 ? "0" : `${n > 0 ? "+" : "−"}${Math.abs(n)}`);
export const semitones = (n: number) => (Math.abs(n) > 1 ? "demi-tons" : "demi-ton");
