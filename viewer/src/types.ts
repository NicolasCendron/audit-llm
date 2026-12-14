// Tipos de los datos que genera scripts/build_results.py (ver results/SCHEMA.md).

export type Approach = "static" | "skill";
export type Variant = "original" | "seeded";
export type Severity = "critical" | "high" | "medium" | "low" | "info";
export type Category = "security" | "quality";
export type Verdict = "confirmed" | "rejected";

export interface Finding {
  id: string;
  category: Category;
  title: string;
  description: string;
  file: string;
  line_start: number;
  line_end?: number | null;
  severity: Severity;
  cwe?: string | null;
  evidence?: string | null;
  source: string;
  rule?: string | null;
  confidence?: number | null;
  verdict?: Verdict | null;
  verdict_reason?: string | null;
}

export interface RunMeta {
  run_id: string;
  rep: number;
  project: string;
  approach: Approach;
  variant: Variant;
  started_at?: string;
  wall_time_s?: number;
  cost_usd?: number | null;
  tokens_in?: number | null;
  tokens_out?: number | null;
  num_turns?: number | null;
  model?: string | null;
  loc?: number;
  tool_versions?: Record<string, string>;
}

export interface RunMetrics {
  n_effective: number;
  n_total: number;
  by_category: Partial<Record<Category, number>>;
  by_severity: Partial<Record<Severity, number>>;
  by_source: Record<string, number>;
  validator?: { raw: number; after_dedup: number; confirmed: number; rejected: number } | null;
  seeded?: { recall: number | null; detected: Record<string, unknown> } | null;
  labels?: { precision: number | null } | null;
}

export interface Run {
  meta: RunMeta;
  findings: Finding[];
  metrics: RunMetrics;
  cluster_of: Record<string, string | null>;
}

export interface Seed {
  id: string;
  type: string;
  kind: string;
  cwe?: string | null;
  file: string;
  line_start: number;
  expected_static?: boolean;
}

export interface GitHubInfo {
  author?: string;
  author_url?: string;
  description?: string;
  created?: string;
  pushed?: string;
  commit_date?: string;
  commit_msg?: string;
  stars?: number;
  forks?: number;
  open_issues?: number;
  contributors?: number;
  language?: string;
  topics?: string;
}

export interface Project {
  name: string;
  repo: string;
  commit: string;
  type: string;
  license: string;
  summary?: string;
  audited?: string;
  github?: GitHubInfo;
  seeds: Seed[];
  runs: Run[];
}

export interface Results {
  generated_at?: string;
  line_tolerance?: number;
  labels: Record<string, string>;
  projects: Project[];
}

/** {proyecto: {variante: {fichero: carga perezosa del texto}}} (virtual:audit/sources). */
export type SourceIndex = Record<string, Record<string, Record<string, () => Promise<{ default: string | null }>>>>;

/** Una figura PNG de results/figures/ (name = ruta relativa; url = la que sirve Vite o data: incrustada). */
export interface Figure {
  name: string;
  url: string;
}

/** Un lado de una revisión de código: los hallazgos de una auditoría pintados con su color. */
export interface Side {
  key: string;
  badge: string;
  run: Run;
  fs: Finding[];
  color: string;
  label: string;
}
