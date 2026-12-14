import rawResults from "virtual:audit/results";
import rawFigures from "virtual:audit/figures";
import type { Figure, Results } from "../types";

/** Datos agregados: results/index.json, generado por scripts/build_results.py. */
export const D: Results = { labels: {}, projects: [], ...(rawResults as Partial<Results>) };

/** Tolerancia de líneas para emparejar hallazgos (la misma que usa build_results.py). */
export const TOL = D.line_tolerance ?? 5;

/** Figuras PNG de results/figures/ ({proyecto | "global": figuras}), generadas por scripts/make_figures.py. */
export const figures = (): Record<string, Figure[]> => rawFigures as Record<string, Figure[]>;
