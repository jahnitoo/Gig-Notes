// Sauvegarde : export en fichier, et import qui ajoute sans jamais rien écraser sans le dire.
import { useEffect, useMemo, useRef, useState } from "react";
import { applyImport, exportJson, exportName, isBlank, loadBackup, parseFile, planImport, saveBackup, signature, songTitle, type Backup, type Choice, type Song } from "../lib/library";

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
const songsN = (n: number) => plural(n, "morceau", "morceaux");
const fmt = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

interface Props {
  songs: Song[];
  /** false : pas assez de place, rien n'a changé. */
  onImport: (s: Song[]) => boolean;
}

const CHOICES: [Choice, string][] = [
  ["mine", "La mienne"],
  ["theirs", "Du fichier"],
  ["both", "Les deux"],
];

export function BackupPanel({ songs, onImport }: Props) {
  const [backup, setBackupState] = useState<Backup | null>(loadBackup);
  const [incoming, setIncoming] = useState<Song[] | null>(null);
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const plan = useMemo(() => (incoming ? planImport(songs, incoming) : null), [songs, incoming]);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (incoming) panel.current?.scrollIntoView({ block: "start" });
  }, [incoming]);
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

  const run = (list: Song[], picked: Record<string, Choice>) => {
    const p = planImport(songs, list);
    const choiceOf = (c: (typeof p.conflicts)[number]) => picked[c.theirs.id] ?? c.suggested;
    const next = applyImport(songs, p, picked);
    setIncoming(null);
    if (!onImport(next)) {
      setMessage({ text: "Pas assez de place dans ce navigateur : rien n’a été importé, vos morceaux sont intacts.", bad: true });
      return;
    }
    // Le contenu est exactement celui du fichier (téléphone neuf) : il est donc déjà sauvegardé.
    const nextSig = signature(next);
    if (nextSig === signature(list)) setBackup({ at: Date.now(), sig: nextSig });
    const n = (c: Choice) => p.conflicts.filter((x) => choiceOf(x) === c).length;
    const added = p.fresh.length + n("both");
    const kept = p.identical + n("mine");
    const parts = [added && plural(added, "ajouté", "ajoutés"), n("theirs") && `${n("theirs")} mis à jour`, kept && plural(kept, "inchangé", "inchangés")].filter(Boolean);
    setMessage({ text: `Import terminé : ${parts.join(", ")}.`, bad: false });
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setMessage(null);
    setIncoming(null);
    setChoices({});
    try {
      const r = parseFile(await file.text());
      if (!r.ok) setMessage({ text: r.error, bad: true });
      else if (planImport(songs, r.songs).conflicts.length) setIncoming(r.songs);
      else run(r.songs, {});
    } catch {
      setMessage({ text: "Impossible de lire ce fichier.", bad: true });
    }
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
      {incoming && plan && (
        <div className="import" role="group" aria-label="Import" data-testid="import" ref={panel}>
          <b>
            {plan.conflicts.length > 1 ? `${plan.conflicts.length} morceaux existent déjà chez vous, en version différente.` : "Un morceau existe déjà chez vous, en version différente."}
          </b>
          <p className="hint">
            {plan.fresh.length > 0 && `${songsN(plan.fresh.length)} à ajouter. `}
            {plan.identical > 0 && `${plan.identical} déjà à jour. `}
            « Du fichier » remplace entièrement votre version.
          </p>
          {plan.conflicts.map((c) => {
            const picked = choices[c.theirs.id] ?? c.suggested;
            return (
              <div key={c.theirs.id} className="conflict" data-testid="conflict">
                <span className="lib-name">{songTitle(c.mine)}</span>
                <span className="hint">
                  {c.same ? "Même fiche" : "Même titre, fiche saisie à part"}. Différences : {c.diff.join(", ")}.
                  <br />
                  La mienne : {fmt.format(c.mine.updated)}
                  <br />
                  Du fichier : {fmt.format(c.theirs.updated)}
                </span>
                <div className="seg" role="group" aria-label={`Version de ${songTitle(c.mine)}`}>
                  {CHOICES.map(([v, label]) => (
                    <button key={v} className={`seg-btn${picked === v ? " on" : ""}`} aria-pressed={picked === v} onClick={() => setChoices({ ...choices, [c.theirs.id]: v })} data-testid={`pick-${v}`}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
          <button className="primary" onClick={() => run(incoming, choices)} data-testid="import-go">
            Importer
          </button>
          <button className="pill" onClick={() => setIncoming(null)} data-testid="import-cancel">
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
