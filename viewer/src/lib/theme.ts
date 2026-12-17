/** Tema claro/oscuro. Oscuro por defecto; la elección se guarda en localStorage. */
export type Theme = "light" | "dark";

const THEME_KEY = "viewer-theme";

function saved(): Theme {
  try {
    return localStorage.getItem(THEME_KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark"; // localStorage no disponible (p. ej. bloqueado en file://)
  }
}

/** Aplica el tema guardado (o el oscuro) antes del primer render. */
export function initTheme() {
  document.documentElement.dataset.theme = saved();
}

export function toggleTheme() {
  const next: Theme = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    /* sin persistencia: el cambio vale para esta sesión */
  }
}
