import { beforeEach, describe, expect, it } from "vitest";
import * as L from "../src/lib/library";

const store = new Map<string, string>();
let full = false;
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => {
    if (full) throw new Error("QuotaExceededError");
    store.set(k, v);
  },
};
beforeEach(() => {
  store.clear();
  full = false;
});

const song = (title: string, updated = 1): L.Song => ({
  ...L.newSong(updated),
  title,
  artist: "Groupe",
  lyrics: "Été, cœur\nligne 2",
  sections: [{ ...L.newSection("Verse"), repeat: 4, comment: "doux", bars: [[{ root: "A", quality: "m7", bass: "G" }], [{ root: "F", quality: "", bass: "" }, { root: "G", quality: "", bass: "" }]] }],
});

describe("stockage", () => {
  it("relit exactement ce qui est écrit", () => {
    const songs = [song("Un"), song("Deux")];
    expect(L.saveLibrary(songs)).toBe(true);
    expect(L.loadLibrary()).toEqual({ songs, broken: false });
  });
  it("met de côté un contenu illisible au lieu de l'écraser", () => {
    store.set(L.LIBRARY_KEY, '[{"title":"cou');
    expect(L.loadLibrary()).toEqual({ songs: [], broken: true });
    expect(store.get(L.BROKEN_KEY)).toBe('[{"title":"cou');
  });
  it("signale un stockage plein", () => {
    full = true;
    expect(L.saveLibrary([song("Un")])).toBe(false);
  });
  it("borne et répare les entrées", () => {
    const [s, t] = L.sanitizeSongs([{ id: "x", title: 3, sections: [{ repeat: 99, bars: [[], "z", [{ root: "C" }, { root: "D" }, { root: "E" }]] }] }, { id: "x" }, null, 4]);
    expect(s.title).toBe("");
    expect(s.sections[0].repeat).toBe(L.REPEAT_MAX);
    expect(s.sections[0].bars.map((b) => b.length)).toEqual([2]);
    expect(t.id).not.toBe("x");
  });
});

describe("export et import", () => {
  it("aller-retour sans perte, morceaux vides exclus", () => {
    const songs = [song("Un"), song("Deux")];
    expect(L.parseFile(L.exportJson([...songs, L.newSong()], new Date()))).toEqual({ ok: true, songs });
  });
  it("refuse avec une raison", () => {
    for (const bad of ["", "{", "[]", '{"app":"autre","songs":[]}', '{"app":"gig-notes","version":2,"songs":[{}]}', '{"app":"gig-notes","version":1,"songs":[]}']) {
      const r = L.parseFile(bad);
      expect(r.ok, bad).toBe(false);
    }
  });
  it("sait si la bibliothèque a changé depuis l'export", () => {
    const songs = [song("A"), song("B")];
    const sig = L.signature(songs);
    expect(L.signature([...songs, L.newSong()])).toBe(sig);
    expect(L.signature(L.move(songs, 0, 1))).not.toBe(sig);
    expect(L.signature([{ ...songs[0], notes: "x" }, songs[1]])).not.toBe(sig);
  });
});

describe("morceaux", () => {
  it("duplique avec de nouveaux identifiants", () => {
    const a = song("A");
    const d = L.duplicateSong(a);
    expect(d.title).toBe("A (copie)");
    expect(d.id).not.toBe(a.id);
    expect(d.sections[0].id).not.toBe(a.sections[0].id);
    expect(d.sections[0].bars).toEqual(a.sections[0].bars);
  });
  it("déplace sans sortir des bornes", () => {
    expect(L.move([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    expect(L.move([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
    expect(L.move([1, 2, 3], 2, 1)).toEqual([1, 2, 3]);
  });
});

describe("import dans une bibliothèque existante", () => {
  const u2 = (updated: number, over: Partial<L.Song> = {}) => ({ ...song("Sunday Bloody Sunday", updated), artist: "U2", ...over });
  const run = (cur: L.Song[], inc: L.Song[], choices: Record<string, L.Choice> = {}) => L.applyImport(cur, L.planImport(cur, inc), choices);

  it("même fiche : propose la plus récente, respecte le choix", () => {
    const mine = u2(10);
    const theirs = { ...mine, notes: "capo 2", updated: 20 };
    const plan = L.planImport([mine], [theirs]);
    expect(plan.conflicts).toEqual([{ mine, theirs, same: true, suggested: "theirs", diff: ["notes"] }]);
    expect(L.planImport([theirs], [mine]).conflicts[0].suggested).toBe("mine");
    expect(run([mine], [theirs])).toEqual([theirs]);
    expect(run([mine], [theirs], { [mine.id]: "mine" })).toEqual([mine]);
    const both = run([mine, song("Z")], [theirs], { [mine.id]: "both" });
    expect(both.map((s) => s.title)).toEqual(["Sunday Bloody Sunday", "Sunday Bloody Sunday (importé)", "Z"]);
    expect(new Set(both.map((s) => s.id)).size).toBe(3);
  });

  it("homonyme saisi à part : reconnu malgré casse, accents et artiste absent ; garde les deux par défaut", () => {
    const mine = u2(10);
    for (const over of [{ title: "SUNDAY, bloody  súnday" }, { artist: "" }]) {
      const theirs = u2(5, over);
      const plan = L.planImport([mine], [theirs]);
      expect(plan.conflicts.map((c) => [c.same, c.suggested])).toEqual([[false, "both"]]);
      expect(run([mine], [theirs])).toHaveLength(2);
      expect(run([mine], [theirs], { [theirs.id]: "theirs" })).toEqual([theirs]);
    }
    expect(L.planImport([mine], [u2(5, { artist: "Autre" })]).fresh).toHaveLength(1);
    expect(L.planImport([song("")], [song("")]).fresh).toHaveLength(1);
  });

  it("contenu identique : rien à demander, et réimporter ne redemande pas", () => {
    const mine = u2(10);
    expect(L.planImport([mine], [u2(99)])).toEqual({ fresh: [], identical: 1, conflicts: [] });
    const theirs = u2(5, { notes: "x" });
    const once = run([mine], [theirs]);
    expect(L.planImport(once, [theirs])).toEqual({ fresh: [], identical: 1, conflicts: [] });
  });

  it("ne perd aucun morceau quand le fichier contient deux homonymes", () => {
    const mine = u2(10);
    const a = u2(1, { notes: "a" });
    const b = u2(2, { notes: "b" });
    expect(run([mine], [a, b], { [a.id]: "theirs", [b.id]: "theirs" }).map((s) => s.notes)).toEqual(["a", "b"]);
  });
});

describe("reprise des accords d'une section", () => {
  const sec = (name: string, n: number) => ({ ...L.newSection(name), bars: Array.from({ length: n }, () => [{ root: "C", quality: "", bass: "" }]) });
  it("prend la dernière section du même nom qui a des accords", () => {
    const list = [sec("Verse", 1), sec("verse 2", 2), sec("Chorus", 3), sec("Verse", 0)];
    expect(L.sectionToReuse(list, "Verse")).toBe(list[1]);
    expect(L.sectionToReuse(list, "Verse 3", list[1].id)).toBe(list[0]);
    expect(L.sectionToReuse(list, "Bridge")).toBeUndefined();
    expect(L.sectionToReuse(list, "")).toBeUndefined();
  });
});
