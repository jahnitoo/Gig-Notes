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
  it("fusionne : ordre gardé, plus récent gagnant, inconnus à la fin", () => {
    const a = song("A", 10);
    const b = song("B", 10);
    const c = song("C", 10);
    const r = L.mergeSongs([a, b], [c, { ...b, title: "B2", updated: 20 }, { ...a, title: "vieux", updated: 5 }]);
    expect(r.songs.map((s) => s.title)).toEqual(["A", "B2", "C"]);
    expect([r.added, r.updated, r.kept]).toEqual([1, 1, 1]);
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
