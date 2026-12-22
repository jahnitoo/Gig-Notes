// Réorganiser une liste : on touche un élément, puis une barre fixe agit dessus.
// La barre ne bouge pas quand l'élément se déplace : on peut taper ▲ plusieurs fois de suite sans changer de cible.
import { useEffect, useRef, useState } from "react";

export interface OrgItem {
  id: string;
  title: string;
  sub: string;
}

interface Props {
  items: OrgItem[];
  onMove: (index: number, delta: number) => void;
  /** Renvoie l'identifiant de la copie, qui devient l'élément choisi. */
  onDuplicate: (id: string) => string;
  onDelete: (id: string) => void;
}

export function Organizer({ items, onMove, onDuplicate, onDelete }: Props) {
  const [sel, setSel] = useState<string | null>(null);
  const index = items.findIndex((x) => x.id === sel);
  const selRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    selRef.current?.scrollIntoView({ block: "nearest" });
  }, [index]);
  const none = index < 0;

  return (
    <div className="org">
      <p className="hint">{none ? "Touchez un élément, puis choisissez une action en bas." : `« ${items[index].title} » est sélectionné.`}</p>
      {items.map((x) => (
        <button key={x.id} ref={x.id === sel ? selRef : undefined} className={`lib-item${x.id === sel ? " on" : ""}`} aria-pressed={x.id === sel} onClick={() => setSel(x.id === sel ? null : x.id)} data-testid="org-item">
          <span className="lib-name">{x.title}</span>
          <span className="lib-sub">{x.sub}</span>
        </button>
      ))}
      <div className="orgbar" role="toolbar" aria-label="Actions sur l’élément choisi">
        <button className="pill" disabled={none || index === 0} onClick={() => onMove(index, -1)} aria-label="Monter" data-testid="org-up">
          ▲
        </button>
        <button className="pill" disabled={none || index === items.length - 1} onClick={() => onMove(index, 1)} aria-label="Descendre" data-testid="org-down">
          ▼
        </button>
        <button className="pill" disabled={none} onClick={() => setSel(onDuplicate(items[index].id))} data-testid="org-dup">
          Dupliquer
        </button>
        <button className="pill danger" disabled={none} onClick={() => onDelete(items[index].id)} data-testid="org-del">
          Supprimer
        </button>
      </div>
    </div>
  );
}
