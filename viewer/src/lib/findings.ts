import { TOL } from "../data/results";
import type { Finding, Project, Run, Variant } from "../types";
import { APPROACH, VLABEL } from "./constants";

/** Hallazgos que cuentan: en la Skill solo los confirmados por el validador; en el estático, todos. */
export const effective = (r: Run): Finding[] =>
  r.meta.approach === "skill" ? r.findings.filter((f) => f.verdict === "confirmed") : r.findings;

/** Auditorías del proyecto en una variante (estático primero, luego por repetición). */
export const runsOfVariant = (p: Project, variant: Variant): Run[] =>
  p.runs
    .filter((r) => r.meta.variant === variant)
    .sort(
      (a, b) =>
        (a.meta.approach === "static" ? 0 : 1) - (b.meta.approach === "static" ? 0 : 1) || a.meta.rep - b.meta.rep,
    );

export const runLabel = (r: Run): string =>
  `${APPROACH[r.meta.approach] ?? r.meta.approach} · ${(VLABEL[r.meta.variant] ?? r.meta.variant).toLowerCase()} · r${r.meta.rep}`;

const end = (f: Finding) => f.line_end ?? f.line_start;

/** Mismo fichero y rangos de líneas a ≤ TOL. */
export const near = (a: Finding, b: Finding): boolean =>
  a.file === b.file && a.line_start - TOL <= end(b) && b.line_start - TOL <= end(a);

export interface Comparison {
  both: Array<[Finding, Finding]>;
  onlyA: Finding[];
  onlyB: Finding[];
}

/** Emparejamiento voraz 1 a 1 (igual que scripts/build_results.py). */
export function compare(fa: Finding[], fb: Finding[]): Comparison {
  const used = new Set<number>();
  const both: Array<[Finding, Finding]> = [];
  for (const a of fa) {
    let best = -1;
    let dist = Infinity;
    fb.forEach((b, j) => {
      if (!used.has(j) && near(a, b)) {
        const d = Math.abs(a.line_start - b.line_start);
        if (d < dist) {
          dist = d;
          best = j;
        }
      }
    });
    if (best >= 0) {
      used.add(best);
      both.push([a, fb[best]]);
    }
  }
  const matchedA = new Set(both.map(([a]) => a));
  return { both, onlyA: fa.filter((f) => !matchedA.has(f)), onlyB: fb.filter((_, j) => !used.has(j)) };
}

export const bySeverityThenLocation = (sevs: readonly string[]) => (a: Finding, b: Finding) =>
  sevs.indexOf(a.severity) - sevs.indexOf(b.severity) || a.file.localeCompare(b.file) || a.line_start - b.line_start;
