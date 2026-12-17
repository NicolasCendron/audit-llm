import type { Approach, Severity, Variant } from "../types";

export const TABS = [
  ["resumen", "Resumen"],
  ["hallazgos", "Hallazgos"],
  ["comparar", "Comparar"],
  ["codigo", "Código (PR)"],
  ["sembrado", "Defectos sembrados"],
  ["figuras", "Figuras"],
  ["metodologia", "Metodología"],
  ["presentacion", "Presentación"],
] as const;
export type TabId = (typeof TABS)[number][0];
export const TAB_IDS: readonly string[] = TABS.map(([id]) => id);
/** Pestañas que necesitan auditorías de la variante elegida. */
export const VARIANT_TABS: readonly TabId[] = ["resumen", "hallazgos", "comparar", "codigo"];
/** Pestañas que no dependen del proyecto ni de la variante. */
export const GLOBAL_TABS: readonly TabId[] = ["metodologia", "presentacion"];

export const SEVS: readonly Severity[] = ["critical", "high", "medium", "low", "info"];
export const SEV_ES: Record<Severity, string> = { critical: "crítica", high: "alta", medium: "media", low: "baja", info: "info" };

export const APPROACH: Record<Approach, string> = { static: "Estático (reglas)", skill: "IA (Skill)" };
export const APPROACH_BADGE: Record<Approach, string> = { static: "E", skill: "IA" };

export const VERDICT_ES: Record<string, string> = { confirmed: "confirmado", rejected: "rechazado" };

export const VARIANTS: ReadonlyArray<readonly [Variant, string]> = [
  ["original", "Sin sembrado"],
  ["seeded", "Con sembrado"],
];
export const VLABEL: Record<string, string> = Object.fromEntries(VARIANTS);

export const CATEGORY_OPTIONS: ReadonlyArray<readonly [string, string]> = [
  ["", "todas"],
  ["security", "seguridad"],
  ["quality", "calidad"],
];
export const CATEGORY_ES: Record<string, string> = { security: "seguridad", quality: "calidad" };

export const approachColor = (a: Approach | string) => `var(--${a})`;
export const BOTH_COLOR = "var(--both)";

/** Fecha en que se consultó la API pública de GitHub (projects/projects.yaml). */
export const GITHUB_SNAPSHOT_DATE = "11/12/2026";

// Vista de código
export const CTX = 4; // líneas de contexto alrededor de cada hallazgo
export const LONG = 25; // rangos más largos se recortan a sus primeras líneas
export const LONG_SHOW = 12;
