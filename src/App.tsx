import { useCallback, useEffect, useRef, useState } from "react";
import { BackupPanel } from "./components/BackupPanel";
import { Organizer } from "./components/Organizer";
import { SongEdit, type SheetTarget } from "./components/SongEdit";
import { SongView } from "./components/SongView";
import { duplicateSong, isBlank, LIBRARY_KEY, loadLibrary, move, newSong, saveLibrary, songTitle, type Song } from "./lib/library";
import { loadPrefs, savePrefs } from "./lib/prefs";
import { useWakeLock } from "./lib/wakeLock";

/** Écran courant, porté par l'historique : le retour Android ferme le clavier d'accords, puis l'édition, puis la fiche. */
type Nav = { screen: "home" } | { screen: "song"; id: string } | { screen: "edit"; id: string; sheet?: SheetTarget };
const HOME: Nav = { screen: "home" };
const HASH = { home: "", song: "#morceau", edit: "#modifier" };

/** history.state survit à un rechargement (Android décharge souvent l'onglet) : on retrouve sa fiche. */
function readNav(state: unknown): Nav {
  const n = (state as { nav?: Nav } | null)?.nav;
  return n && (n.screen === "song" || n.screen === "edit") && typeof n.id === "string" ? n : HOME;
}

const loaded = loadLibrary();

export function App() {
  // ---------- Bibliothèque : tout changement est écrit aussitôt ----------
  const [songs, setSongs] = useState<Song[]>(loaded.songs);
  const songsRef = useRef(songs);
  const [saveError, setSaveError] = useState(false);
  const commit = useCallback((next: Song[]) => {
    songsRef.current = next;
    setSongs(next);
    setSaveError(!saveLibrary(next));
  }, []);
  /** Import : tout ou rien. Si le stockage refuse, la bibliothèque reste celle d'avant, à l'écran aussi. */
  const commitImport = (next: Song[]): boolean => {
    if (!saveLibrary(next)) return false;
    commit(next);
    return true;
  };
  const update = (id: string, patch: Partial<Song>) => commit(songsRef.current.map((s) => (s.id === id ? { ...s, ...patch, updated: Date.now() } : s)));

  // Deux fenêtres ouvertes (appli installée + onglet) : reprendre ce que l'autre vient d'écrire, sinon on l'écraserait.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== LIBRARY_KEY && e.key !== null) return;
      songsRef.current = loadLibrary().songs;
      setSongs(songsRef.current);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const [prefs, setPrefs] = useState(loadPrefs);

  // ---------- Navigation ----------
  const [nav, setNav] = useState<Nav>(() => readNav(history.state));
  useEffect(() => {
    const onPop = (e: PopStateEvent) => setNav(readNav(e.state));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const push = (n: Nav) => {
    history.pushState({ nav: n }, "", HASH[n.screen] || location.pathname + location.search);
    setNav(n);
  };
  const replace = (n: Nav) => {
    history.replaceState({ nav: n }, "");
    setNav(n);
  };
  const back = () => history.back();

  const song = nav.screen === "home" ? undefined : songs.find((s) => s.id === nav.id);
  const screen = song ? nav.screen : "home";
  // Accolades voulues : scrollTo renvoie une promesse dans les Chrome récents, que React appellerait comme un nettoyage.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen]);
  // Morceau disparu (supprimé dans une autre fenêtre) : l'adresse revient au menu.
  useEffect(() => {
    if (nav.screen !== "home" && !song) {
      history.replaceState(null, "", location.pathname + location.search);
      setNav(HOME);
    }
  }, [nav, song]);
  // Un nouveau morceau quitté sans rien saisir ne laisse pas de fiche vide.
  useEffect(() => {
    if (screen === "home" && songsRef.current.some(isBlank)) commit(songsRef.current.filter((s) => !isBlank(s)));
  }, [screen, commit]);

  const wake = useWakeLock(prefs.keepAwake && screen === "song");
  const [organize, setOrganize] = useState(false);

  const create = () => {
    const s = newSong();
    commit([s, ...songsRef.current]);
    // Demande à Chrome de ne pas vider ce stockage quand le téléphone manque de place.
    void navigator.storage?.persist?.().catch(() => {});
    push({ screen: "song", id: s.id });
    push({ screen: "edit", id: s.id });
  };

  const header = (
    <header className="hdr">
      <div className="brand">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="3" fill="none" stroke="var(--muted)" strokeWidth="2" />
          <path d="M12 3v18M3 12h18" stroke="var(--muted)" strokeWidth="2" />
          <path d="M14.5 19 19 14.5" stroke="var(--accent)" strokeWidth="2.4" strokeLinecap="round" />
          <rect x="5.5" y="5.5" width="4" height="4" rx="1" fill="var(--accent)" />
        </svg>
        <span>Gig Notes</span>
      </div>
      <span className="hdr-version" data-testid="version">
        v{__APP_VERSION__}
        <br />
        {__BUILD_DATE__} · {__COMMIT__}
      </span>
    </header>
  );

  const alerts = (
    <>
      {saveError && (
        <section className="help" role="alert">
          <b>Enregistrement impossible.</b> Le stockage du navigateur est plein ou interdit (navigation privée). Exportez votre bibliothèque avant de fermer.
        </section>
      )}
      {loaded.broken && screen === "home" && (
        <section className="help" role="alert">
          <b>Bibliothèque illisible.</b> Son contenu a été mis de côté dans ce navigateur. Importez votre dernier export pour retrouver vos morceaux.
        </section>
      )}
    </>
  );

  if (song && nav.screen !== "home") {
    const editing = nav.screen === "edit";
    return (
      <div className="app">
        {header}
        <div className="subbar">
          <button className="pill nav" onClick={back} data-testid="back">
            {editing ? (
              "◀ Retour"
            ) : (
              <>
                <svg viewBox="0 0 18 14" width="18" height="14" aria-hidden="true">
                  <path d="M1 1.5h16M1 7h16M1 12.5h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
                Menu
              </>
            )}
          </button>
          {editing ? (
            <>
              <span className={`saved${saveError ? " bad" : ""}`} data-testid="saved">
                {saveError ? "Non enregistré" : "Enregistré"}
              </span>
              <button className="pill on" disabled={!!nav.sheet} onClick={() => document.getElementById("ajout-section")?.scrollIntoView({ block: "center" })} data-testid="go-add">
                + Section
              </button>
            </>
          ) : (
            <button className="pill" onClick={() => push({ screen: "edit", id: song.id })} data-testid="edit">
              Modifier la grille
            </button>
          )}
        </div>
        {alerts}
        {editing ? (
          <SongEdit key={song.id} song={song} onChange={(p) => update(song.id, p)} sheet={nav.sheet ?? null} onOpenSheet={(sheet) => (nav.sheet ? replace({ ...nav, sheet }) : push({ screen: "edit", id: song.id, sheet }))} onCloseSheet={back} />
        ) : (
          <SongView key={song.id} song={song} />
        )}
      </div>
    );
  }

  const sub = (s: Song) => s.artist.trim() || "Artiste non renseigné";
  return (
    <div className="app">
      {header}
      {alerts}
      <button className="primary big" onClick={create} data-testid="new">
        Nouveau morceau
      </button>
      <div className="set-head">
        <h2>Mes morceaux{songs.length > 0 && <small className="count"> {songs.length}</small>}</h2>
        <button className={`pill${organize ? " on" : ""}`} disabled={songs.length === 0} aria-pressed={organize} onClick={() => setOrganize(!organize)} data-testid="organize">
          Modifier l’ordre
        </button>
      </div>
      {songs.length === 0 && <p className="hint">Aucun morceau pour l’instant. Créez-en un, ou importez un fichier exporté depuis Gig Notes.</p>}
      {organize && songs.length > 0 ? (
        <Organizer
          items={songs.map((s) => ({ id: s.id, title: songTitle(s), sub: sub(s) }))}
          onMove={(i, d) => commit(move(songsRef.current, i, d))}
          onDuplicate={(id) => {
            const list = songsRef.current;
            const i = list.findIndex((s) => s.id === id);
            const copy = duplicateSong(list[i]);
            commit([...list.slice(0, i + 1), copy, ...list.slice(i + 1)]);
            return copy.id;
          }}
          onDelete={(id) => {
            const s = songsRef.current.find((x) => x.id === id)!;
            if (!window.confirm(`Supprimer « ${songTitle(s)} » ?`)) return;
            const next = songsRef.current.filter((x) => x.id !== id);
            commit(next);
            if (next.length === 0) setOrganize(false);
          }}
        />
      ) : (
        <>
          {songs.map((s) => (
            <button key={s.id} className="lib-item" onClick={() => push({ screen: "song", id: s.id })} data-testid="song">
              <span className="lib-name">{songTitle(s)}</span>
              <span className="lib-sub">{sub(s)}</span>
            </button>
          ))}
          <BackupPanel songs={songs} onImport={commitImport} />
          <section className="panel">
            <h2>Réglages</h2>
            <label className="set-check">
              <input
                type="checkbox"
                checked={prefs.keepAwake}
                onChange={(e) => {
                  const p = { keepAwake: e.target.checked };
                  setPrefs(p);
                  savePrefs(p);
                }}
              />
              <span>Garder l’écran allumé quand une fiche est ouverte</span>
              {wake === "unsupported" && <span className="set-val">non pris en charge</span>}
            </label>
          </section>
        </>
      )}
    </div>
  );
}
