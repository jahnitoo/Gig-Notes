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

/** « Verse 2 » et « verse » sont le même type de section. */
const sectionKind = (name: string) => normalize(name).replace(/ ?\d+$/, "");

/** Dernière section du même nom qui contient des accords : la source d'une reprise. */
export function sectionToReuse(sections: Section[], name: string, exceptId = ""): Section | undefined {
  const kind = sectionKind(name);
  return kind ? sections.filter((s) => s.id !== exceptId && s.bars.length > 0 && sectionKind(s.name) === kind).pop() : undefined;
}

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

/** Texte comparable : sans casse, accents, ponctuation ni espaces en trop. */
export const normalize = (t: string) =>
  t
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Ce qui diffère entre deux versions, en mots. Les identifiants et les dates ne comptent pas. */
export function differences(a: Song, b: Song): string[] {
  const bare = (s: Song) => JSON.stringify(s.sections.map((x) => [x.name, x.repeat, x.bars, x.comment]));
  const out: string[] = [];
  if (a.title !== b.title) out.push("titre");
  if (a.artist !== b.artist) out.push("artiste");
  if (bare(a) !== bare(b)) out.push("accords et sections");
  if (a.notes !== b.notes) out.push("notes");
  if (a.lyrics !== b.lyrics) out.push("paroles");
  return out;
}

/** Même titre, et même artiste ou artiste non renseigné d'un côté. */
function namesake(a: Song, b: Song): boolean {
  const title = normalize(a.title);
  if (!title || title !== normalize(b.title)) return false;
  const [x, y] = [normalize(a.artist), normalize(b.artist)];
  return !x || !y || x === y;
}

export type Choice = "mine" | "theirs" | "both";

export interface Conflict {
  mine: Song;
  theirs: Song;
  /** true : même fiche (même identifiant) ; false : fiche saisie à part, même titre et même artiste. */
  same: boolean;
  /** Choix proposé : le plus récent pour une même fiche, les deux pour un homonyme (rien ne se perd). */
  suggested: Choice;
  diff: string[];
}

export interface ImportPlan {
  fresh: Song[];
  identical: number;
  conflicts: Conflict[];
}

export function planImport(current: Song[], incoming: Song[]): ImportPlan {
  const plan: ImportPlan = { fresh: [], identical: 0, conflicts: [] };
  const byId = new Map(current.map((s) => [s.id, s]));
  // Un morceau de l'utilisateur n'est jamais l'enjeu de deux choix à la fois.
  const taken = new Set(incoming.map((s) => s.id).filter((id) => byId.has(id)));
  for (const theirs of incoming) {
    const own = byId.get(theirs.id);
    if (own) {
      const diff = differences(own, theirs);
      if (own.updated === theirs.updated || diff.length === 0) plan.identical++;
      else plan.conflicts.push({ mine: own, theirs, same: true, suggested: theirs.updated > own.updated ? "theirs" : "mine", diff });
      continue;
    }
    const alike = current.filter((s) => namesake(s, theirs));
    if (alike.some((s) => differences(s, theirs).length === 0)) {
      plan.identical++;
      continue;
    }
    const mine = alike.find((s) => !taken.has(s.id));
    if (mine) {
      taken.add(mine.id);
      plan.conflicts.push({ mine, theirs, same: false, suggested: "both", diff: differences(mine, theirs) });
    } else plan.fresh.push(theirs);
  }
  return plan;
}

const IMPORTED = " (importé)";

/** Ordre actuel gardé ; « les deux » place la version du fichier juste sous la sienne ; les nouveaux vont à la fin. */
export function applyImport(current: Song[], plan: ImportPlan, choices: Record<string, Choice>): Song[] {
  const byMine = new Map(plan.conflicts.map((c) => [c.mine.id, c]));
  const songs = current.flatMap((s) => {
    const c = byMine.get(s.id);
    const choice = c && (choices[c.theirs.id] ?? c.suggested);
    if (!c || choice === "mine") return [s];
    if (choice === "theirs") return [c.theirs];
    const title = songTitle(c.theirs).slice(0, LIMITS.title - IMPORTED.length) + IMPORTED;
    return [s, { ...c.theirs, id: c.same ? newId() : c.theirs.id, title }];
  });
  return [...songs, ...plan.fresh];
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
