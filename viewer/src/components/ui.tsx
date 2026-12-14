// Piezas pequeñas reutilizadas por varias pestañas.
import type { CSSProperties, ReactNode } from "react";
import { SEV_ES, SEVS, VERDICT_ES } from "../lib/constants";
import type { Severity } from "../types";

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function Note({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <p className="note" style={style}>
      {children}
    </p>
  );
}

export function Select({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: ReadonlyArray<readonly [string, string]>;
  value: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
}) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={ariaLabel}>
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
}

export function SevLabel({ severity }: { severity: Severity }) {
  return (
    <span className="sev">
      <i style={{ background: `var(--sev-${severity})` }} />
      {SEV_ES[severity] ?? severity}
    </span>
  );
}

export function VerdictLabel({ verdict, chip }: { verdict: string; chip?: boolean }) {
  const ok = verdict === "confirmed";
  return <span className={(chip ? "chip " : "") + (ok ? "ok" : "ko")}>{VERDICT_ES[verdict] ?? verdict}</span>;
}

/** Barra apilada con leyenda (p. ej. hallazgos por severidad). */
export function StackBar<K extends string>({
  counts,
  keys,
  colorOf,
  labelOf,
}: {
  counts: Partial<Record<K, number>>;
  keys: readonly K[];
  colorOf: (k: K) => string;
  labelOf: (k: K) => string;
}) {
  const present = keys.filter((k) => counts[k]);
  const total = present.reduce((s, k) => s + (counts[k] ?? 0), 0) || 1;
  return (
    <>
      <div className="bar">
        {present.map((k) => (
          <span
            key={k}
            style={{ width: `${((counts[k] ?? 0) / total) * 100}%`, background: colorOf(k) }}
            title={`${labelOf(k)}: ${counts[k]}`}
          />
        ))}
      </div>
      <div className="legend">
        {present.map((k) => (
          <span key={k}>
            <i style={{ background: colorOf(k) }} />
            {labelOf(k)} {counts[k]}
          </span>
        ))}
      </div>
    </>
  );
}

export const SeverityBar = ({ counts }: { counts: Partial<Record<Severity, number>> }) => (
  <StackBar counts={counts} keys={SEVS} colorOf={(s) => `var(--sev-${s})`} labelOf={(s) => SEV_ES[s]} />
);

/** Enlace externo que se abre en otra pestaña. */
export function ExtLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}
