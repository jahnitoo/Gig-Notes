// Sauvegarde : export en fichier et import (fusion ou remplacement).
import { useMemo, useRef, useState } from "react";
import { exportJson, exportName, isBlank, loadBackup, mergeSongs, parseFile, saveBackup, signature, type Backup, type Song } from "../lib/library";

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
const songsN = (n: number) => plural(n, "morceau", "morceaux");
const fmt = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

interface Props {
  songs: Song[];
  onSongs: (s: Song[]) => void;
}

export function BackupPanel({ songs, onSongs }: Props) {
  const [backup, setBackupState] = useState<Backup | null>(loadBackup);
  const [incoming, setIncoming] = useState<Song[] | null>(null);
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const sig = useMemo(() => signature(songs), [songs]);
  const count = songs.filter((s) => !isBlank(s)).length;
  const dirty = count > 0 && backup?.sig !== sig;

  const setBackup = (b: Backup) => {
    saveBackup(b);
    setBackupState(b);
  };

  const doExport = () => {
    const now = new Date();
    const url = URL.createObjectURL(new Blob([exportJson(songs, now)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = exportName(now);
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setBackup({ at: now.getTime(), sig });
    setMessage({ text: `${songsN(count)} dans ${a.download}, à retrouver dans vos téléchargements.`, bad: false });
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setMessage(null);
    setIncoming(null);
    try {
      const r = parseFile(await file.text());
      if (r.ok) setIncoming(r.songs);
      else setMessage({ text: r.error, bad: true });
    } catch {
      setMessage({ text: "Impossible de lire ce fichier.", bad: true });
    }
  };

  const merge = (list: Song[]) => {
    const r = mergeSongs(songs, list);
    onSongs(r.songs);
    setIncoming(null);
    setMessage({ text: `Fusion faite : ${plural(r.added, "ajouté", "ajoutés")}, ${plural(r.updated, "mis à jour", "mis à jour")}, ${plural(r.kept, "gardé tel quel", "gardés tels quels")}.`, bad: false });
  };

  const replace = (list: Song[]) => {
    if (count > 0 && !window.confirm(`Remplacer ${count > 1 ? `vos ${count} morceaux` : "votre morceau"} par le contenu du fichier ? Ce qui n’est pas dans le fichier sera perdu.`)) return;
    onSongs(list);
    // Le contenu est exactement celui du fichier : il est donc déjà sauvegardé.
    setBackup({ at: Date.now(), sig: signature(list) });
    setIncoming(null);
    setMessage({ text: `Bibliothèque remplacée : ${songsN(list.length)}.`, bad: false });
  };

  const status = !backup ? (count ? "jamais exportée" : "rien à exporter") : dirty ? "modifiée depuis" : "à jour";

  return (
    <section className="panel" aria-label="Sauvegarde">
      <div className="set-head">
        <h2>Sauvegarde</h2>
        <span className={`set-val${dirty ? " warn" : ""}`} data-testid="backup-status">
          {status}
        </span>
      </div>
      <p className="hint">
        {backup ? `Dernière copie : ${fmt.format(backup.at)}.` : "Vos morceaux ne sont que dans ce navigateur."} Exportez un fichier de temps en temps : effacer les données du site les effacerait aussi.
      </p>
      <div className="two">
        <button className={`pill${dirty ? " on" : ""}`} onClick={doExport} disabled={count === 0} data-testid="export">
          Exporter
        </button>
        <button className="pill" onClick={() => input.current?.click()}>
          Importer…
        </button>
      </div>
      {/* Pas d'attribut accept : Android grise parfois les .json dont il ne connaît pas le type. Le contenu est vérifié. */}
      <input
        ref={input}
        type="file"
        hidden
        data-testid="file"
        onChange={(e) => {
          void onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {incoming && (
        <div className="import" role="group" aria-label="Import" data-testid="import">
          <b>{songsN(incoming.length)} dans ce fichier.</b>
          <p className="hint">Fusionner ajoute les morceaux absents et garde la version la plus récente des autres. Remplacer efface d’abord la bibliothèque actuelle.</p>
          <div className="two">
            <button className="primary" onClick={() => merge(incoming)} data-testid="merge">
              Fusionner
            </button>
            <button className="pill danger" onClick={() => replace(incoming)} data-testid="replace">
              Remplacer
            </button>
          </div>
          <button className="pill" onClick={() => setIncoming(null)}>
            Annuler
          </button>
        </div>
      )}
      {message && (
        <p className={message.bad ? "help" : "done"} role="status" data-testid="backup-msg">
          {message.text}
        </p>
      )}
    </section>
  );
}
