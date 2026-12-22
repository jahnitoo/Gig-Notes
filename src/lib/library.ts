// Bibliothèque de morceaux : modèle, lecture vérifiée, localStorage, export et import JSON.
import { MAX_CHORDS, sanitizeChord, type Bar, type Chord } from "./chords";

export const LIBRARY_KEY = "gignotes.library.v1";
/** Copie de secours d'un contenu illisible : jamais écrasé en silence. */
export const BROKEN_KEY = "gignotes.library.illisible";
export const BACKUP_KEY = "gignotes.backup.v1";
export const FILE_VERSION = 1;
export const REPEAT_MAX = 16;
const LIMITS = { title: 120, name: 40, text: 200_000 };
export const TITLE_MAX = LIMITS.title;
export const NAME_MAX = LIMITS.name;
export const TEXT_MAX = LIMITS.text;

export interface Section {
  id: string;
  name: string;
  bars: Bar[];
  /** Nombre de fois où la section est jouée. */
  repeat: number;
  comment: string;
}

export interface Song {
  id: string;
  title: string;
  artist: string;
  sections: Section[];
  /** Un seul bloc, collé en entier. */
  lyrics: string;
  notes: string;
  /** Dernière modification, ms depuis 1970 : départage deux versions à l'import. */
  updated: number;
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const newSection = (name: string): Section => ({ id: newId(), name, bars: [], repeat: 1, comment: "" });
export const newSong = (now = Date.now()): Song => ({ id: newId(), title: "", artist: "", sections: [], lyrics: "", notes: "", updated: now });

export const isBlank = (s: Song) => ![s.title, s.artist, s.lyrics, s.notes].some((t) => t.trim()) && s.sections.length === 0;
export const songTitle = (s: Song) => s.title.trim() || "Sans titre";

export function duplicateSection(s: Section): Section {
  return { ...s, id: newId() };
}

export function duplicateSong(s: Song, now = Date.now()): Song {
  return { ...s, id: newId(), title: `${songTitle(s)} (copie)`.slice(0, LIMITS.title), sections: s.sections.map(duplicateSection), updated: now };
}

export function move<T>(list: T[], from: number, delta: number): T[] {
  const to = from + delta;
  if (from < 0 || from >= list.length || to < 0 || to >= list.length) return list;
  const out = [...list];
  out.splice(to, 0, out.splice(from, 1)[0]);
  return out;
}

// ---------- Lecture vérifiée ----------

const obj = (raw: unknown) => (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
const text = (raw: unknown, max: number) => (typeof raw === "string" ? raw.slice(0, max) : "");

/** Identifiant lu, ou un nouveau s'il manque ou s'il est déjà pris. */
function idFrom(raw: unknown, seen: Set<string>): string {
  const id = typeof raw === "string" && raw && !seen.has(raw) ? raw : newId();
  seen.add(id);
  return id;
}

function sanitizeSection(raw: unknown, seen: Set<string>): Section {
  const r = obj(raw);
  const repeat = typeof r.repeat === "number" && Number.isFinite(r.repeat) ? Math.round(r.repeat) : 1;
  return {
    id: idFrom(r.id, seen),
    name: text(r.name, LIMITS.name),
    bars: (Array.isArray(r.bars) ? r.bars : [])
      .map((b): Bar => (Array.isArray(b) ? b.map(sanitizeChord).filter((c): c is Chord => c !== null).slice(0, MAX_CHORDS) : []))
      .filter((b) => b.length > 0),
    repeat: Math.max(1, Math.min(REPEAT_MAX, repeat)),
    comment: text(r.comment, LIMITS.text),
  };
}

export function sanitizeSongs(raw: unknown): Song[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  return raw
    .filter((s) => s && typeof s === "object" && !Array.isArray(s))
    .map((s) => {
      const r = obj(s);
      const seenSections = new Set<string>();
      return {
        id: idFrom(r.id, seen),
        title: text(r.title, LIMITS.title),
        artist: text(r.artist, LIMITS.title),
        sections: (Array.isArray(r.sections) ? r.sections : []).map((x) => sanitizeSection(x, seenSections)),
        lyrics: text(r.lyrics, LIMITS.text),
        notes: text(r.notes, LIMITS.text),
        updated: typeof r.updated === "number" && Number.isFinite(r.updated) ? r.updated : 0,
      };
    });
}

// ---------- localStorage ----------

export function loadLibrary(): { songs: Song[]; broken: boolean } {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(LIBRARY_KEY);
    if (raw === null) return { songs: [], broken: false };
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) throw new Error("format");
    return { songs: sanitizeSongs(data), broken: false };
  } catch {
    try {
      if (raw !== null) localStorage.setItem(BROKEN_KEY, raw);
    } catch {
      /* stockage plein ou interdit */
    }
    return { songs: [], broken: raw !== null };
  }
}

export function saveLibrary(songs: Song[]): boolean {
  try {
    localStorage.setItem(LIBRARY_KEY, JSON.stringify(songs));
    return true;
  } catch {
    return false;
  }
}

// ---------- Export et import ----------

export function exportJson(songs: Song[], now: Date): string {
  return JSON.stringify({ app: "gig-notes", version: FILE_VERSION, exported: now.toISOString(), songs: songs.filter((s) => !isBlank(s)) }, null, 2);
}

const p2 = (n: number) => String(n).padStart(2, "0");
export const exportName = (d: Date) => `gig-notes-${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}-${p2(d.getHours())}h${p2(d.getMinutes())}.json`;

export type ParsedFile = { ok: true; songs: Song[] } | { ok: false; error: string };

export function parseFile(content: string): ParsedFile {
  let data: unknown;
  try {
    data = JSON.parse(content.replace(/^\uFEFF/, ""));
  } catch {
    return { ok: false, error: "Ce fichier n’est pas un export JSON lisible." };
  }
  const r = obj(data);
  if (r.app !== "gig-notes" || !Array.isArray(r.songs)) return { ok: false, error: "Ce fichier ne vient pas de Gig Notes." };
  if (typeof r.version !== "number" || r.version > FILE_VERSION)
    return { ok: false, error: "Ce fichier vient d’une version plus récente de Gig Notes. Rechargez l’appli, puis réessayez." };
  const songs = sanitizeSongs(r.songs);
  return songs.length ? { ok: true, songs } : { ok: false, error: "Ce fichier ne contient aucun morceau." };
}

export interface MergeResult {
  songs: Song[];
  added: number;
  updated: number;
  kept: number;
}

/** Fusion : l'ordre actuel est gardé, les morceaux inconnus vont à la fin, la version la plus récente gagne. */
export function mergeSongs(current: Song[], incoming: Song[]): MergeResult {
  const byId = new Map(incoming.map((s) => [s.id, s]));
  let updated = 0;
  let kept = 0;
  const songs = current.map((s) => {
    const other = byId.get(s.id);
    if (!other) return s;
    byId.delete(s.id);
    if (other.updated > s.updated) {
      updated++;
      return other;
    }
    kept++;
    return s;
  });
  return { songs: [...songs, ...byId.values()], added: byId.size, updated, kept };
}

// ---------- Suivi de la sauvegarde ----------

export interface Backup {
  at: number;
  sig: string;
}

/** Empreinte du contenu : dit si la bibliothèque a changé depuis le dernier export (FNV-1a, 32 bits). */
export function signature(songs: Song[]): string {
  const s = JSON.stringify(songs.filter((x) => !isBlank(x)));
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return `${s.length}-${(h >>> 0).toString(36)}`;
}

export function loadBackup(): Backup | null {
  try {
    const r = obj(JSON.parse(localStorage.getItem(BACKUP_KEY) ?? "null"));
    return typeof r.at === "number" && typeof r.sig === "string" ? { at: r.at, sig: r.sig } : null;
  } catch {
    return null;
  }
}

export function saveBackup(b: Backup): void {
  try {
    localStorage.setItem(BACKUP_KEY, JSON.stringify(b));
  } catch {
    /* stockage plein ou interdit */
  }
}
