// Zone de texte qui grandit avec son contenu : pas de défilement dans le défilement.
import { useLayoutEffect, useRef } from "react";
import { TEXT_MAX } from "../lib/library";

interface Props {
  value: string;
  onChange: (v: string) => void;
  label: string;
  placeholder: string;
  testid?: string;
}

export function AutoText({ value, onChange, label, placeholder, testid }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // La hauteur repasse par « auto » : on garde la position de la page, sinon elle saute à chaque frappe.
    const y = window.scrollY;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
    if (window.scrollY !== y) window.scrollTo(0, y);
  }, [value]);
  return <textarea ref={ref} className="field area" rows={2} value={value} maxLength={TEXT_MAX} aria-label={label} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} data-testid={testid} />;
}
