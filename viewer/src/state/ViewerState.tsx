import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { D } from "../data/results";
import { TAB_IDS, VLABEL, type TabId } from "../lib/constants";
import { runsOfVariant } from "../lib/findings";
import type { Approach, Project, Run, Variant } from "../types";

/** Estado de la interfaz. Se guarda en localStorage y lo principal también en el hash de la URL. */
export interface ViewerState {
  project: string;
  variant: Variant;
  tab: TabId;
  // Hallazgos
  run: string;
  cat: string;
  sev: string;
  src: string;
  q: string;
  onlyEff: boolean;
  // Comparar
  a: string;
  b: string;
  cmpCat: string;
  // Código (PR)
  file: string;
  prHide: Approach[];
  prCat: string;
  prOnly: boolean;
  prFull: boolean;
}

/** Revisión de Comparar pedida en el hash: #<proyecto>/comparar/<variante>/<A|both|B>-<n>. */
export interface PendingReview {
  k: string;
  i: number;
}

const STORAGE_KEY = "viewer-state";

const DEFAULTS: ViewerState = {
  project: "",
  variant: "original",
  tab: "resumen",
  run: "",
  cat: "",
  sev: "",
  src: "",
  q: "",
  onlyEff: true,
  a: "",
  b: "",
  cmpCat: "",
  file: "",
  prHide: [],
  prCat: "",
  prOnly: false,
  prFull: false,
};

function initialState(): { state: ViewerState; pending: PendingReview | null } {
  const s: ViewerState = { ...DEFAULTS };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    for (const k of Object.keys(DEFAULTS) as Array<keyof ViewerState>) if (k in saved) (s as unknown as Record<string, unknown>)[k] = saved[k];
  } catch {
    /* estado guardado corrupto: se ignora */
  }

  // El hash manda sobre lo guardado: #proyecto/pestaña/variante[/fichero | /<A|both|B>-<n>]
  let pending: PendingReview | null = null;
  const [hp, ht, hv, hr] = location.hash.slice(1).split("/").map(decodeURIComponent);
  if (hp) s.project = hp;
  if (ht) s.tab = ht as TabId;
  if (hv) s.variant = hv as Variant;
  if (hr && ht === "codigo") s.file = hr;
  else if (hr) {
    const [k, i] = hr.split("-");
    pending = { k, i: Number(i) || 0 };
  }

  if (!D.projects.some((p) => p.name === s.project)) s.project = D.projects[0]?.name ?? "";
  if (!VLABEL[s.variant]) s.variant = "original";
  if (!TAB_IDS.includes(s.tab)) s.tab = "resumen";
  return { state: s, pending };
}

const hashOf = (s: ViewerState) =>
  `#${s.project}/${s.tab}/${s.variant}` + (s.tab === "codigo" && s.file ? "/" + encodeURIComponent(s.file) : "");

interface ViewerContextValue {
  state: ViewerState;
  set: (patch: Partial<ViewerState>) => void;
  /** Proyecto seleccionado. */
  project: Project;
  /** Auditorías del proyecto en la variante elegida (estático primero). */
  runs: Run[];
  /** Devuelve (una sola vez) la revisión pedida en el hash al cargar. */
  takePendingReview: () => PendingReview | null;
}

const ViewerContext = createContext<ViewerContextValue | null>(null);

export function ViewerProvider({ children }: { children: ReactNode }) {
  const init = useMemo(initialState, []);
  const [state, setState] = useState(init.state);
  const pending = useRef(init.pending);

  const set = useCallback((patch: Partial<ViewerState>) => setState((s) => ({ ...s, ...patch })), []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* sin almacenamiento (modo privado): no pasa nada */
    }
    history.replaceState(null, "", hashOf(state));
  }, [state]);

  const project = D.projects.find((p) => p.name === state.project) ?? D.projects[0];
  const runs = useMemo(() => runsOfVariant(project, state.variant), [project, state.variant]);
  const takePendingReview = useCallback(() => {
    const p = pending.current;
    pending.current = null;
    return p;
  }, []);

  const value = useMemo(
    () => ({ state, set, project, runs, takePendingReview }),
    [state, set, project, runs, takePendingReview],
  );
  return <ViewerContext.Provider value={value}>{children}</ViewerContext.Provider>;
}

export function useViewer(): ViewerContextValue {
  const ctx = useContext(ViewerContext);
  if (!ctx) throw new Error("useViewer debe usarse dentro de <ViewerProvider>");
  return ctx;
}
