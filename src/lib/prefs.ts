// Préférences dans localStorage, clé versionnée, chaque valeur lue vérifiée.
export const PREFS_KEY = "gignotes.prefs.v1";

export interface Prefs {
  keepAwake: boolean;
}

const DEFAULTS: Prefs = { keepAwake: true };

export function loadPrefs(): Prefs {
  try {
    const r = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "null") as Partial<Prefs> | null;
    return { keepAwake: typeof r?.keepAwake === "boolean" ? r.keepAwake : DEFAULTS.keepAwake };
  } catch {
    return { ...DEFAULTS };
  }
}

export function savePrefs(p: Prefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    /* stockage plein ou interdit */
  }
}
