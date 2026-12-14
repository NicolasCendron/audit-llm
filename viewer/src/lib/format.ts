import type { CSSProperties } from "react";

type Num = number | null | undefined;

export const fmt = (x: Num, d = 0): string =>
  x === null || x === undefined
    ? "—"
    : Number(x).toLocaleString("es-ES", { maximumFractionDigits: d, minimumFractionDigits: d });

export const pct = (x: Num): string => (x === null || x === undefined ? "—" : fmt(x * 100, 0) + "%");

export const dateES = (d?: string): string =>
  d ? new Date(d + "T00:00:00").toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" }) : "—";

export const shortSha = (sha?: string) => (sha ?? "").slice(0, 7);

export const avg = (xs: number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Estilo con la variable CSS --c (color del enfoque o del lado). */
export const withColor = (c: string, extra?: CSSProperties): CSSProperties => ({ ...extra, ["--c" as string]: c });
