import { Fragment, useMemo, useState } from "react";
import { Empty, Select, SevLabel, VerdictLabel } from "../../components/ui";
import { D } from "../../data/results";
import { APPROACH_BADGE, approachColor, CATEGORY_ES, CATEGORY_OPTIONS, SEV_ES, SEVS } from "../../lib/constants";
import { bySeverityThenLocation, effective, runLabel } from "../../lib/findings";
import { useReview } from "../../state/Review";
import { useViewer } from "../../state/ViewerState";
import type { Side } from "../../types";

const COLUMNS = ["ID", "Severidad", "Categoría", "Título", "Ubicación", "Fuente", "Veredicto / etiqueta"];

/** Tabla de hallazgos de una auditoría, con filtros y detalle desplegable. */
export function HallazgosTab() {
  const { state, set, project: p, runs } = useViewer();
  const { openReview } = useReview();
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());

  const r = runs.find((x) => x.meta.run_id === state.run) ?? runs[0];
  const isSkill = r.meta.approach === "skill";
  const sources = useMemo(() => [...new Set(r.findings.map((f) => f.source))], [r]);

  const fs = useMemo(() => {
    const q = state.q.toLowerCase();
    return (isSkill && state.onlyEff ? effective(r) : r.findings)
      .filter(
        (f) =>
          (!state.cat || f.category === state.cat) &&
          (!state.sev || f.severity === state.sev) &&
          (!state.src || f.source === state.src) &&
          (!q || [f.title, f.description, f.file, f.rule, f.cwe].join(" ").toLowerCase().includes(q)),
      )
      .sort(bySeverityThenLocation(SEVS));
  }, [r, isSkill, state.onlyEff, state.cat, state.sev, state.src, state.q]);

  const side: Side = {
    key: "R",
    badge: APPROACH_BADGE[r.meta.approach],
    run: r,
    fs,
    color: approachColor(r.meta.approach),
    label: runLabel(r),
  };
  const showInCode = (idx: number) =>
    openReview({
      project: p.name,
      variant: r.meta.variant,
      sides: [side],
      entries: fs.map((x) => ({ file: x.file, focus: ["R:" + x.id] })),
      i: idx,
      title: runLabel(r),
    });
  const toggle = (id: string) =>
    setExpanded((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <>
      <div className="toolbar">
        <label>Auditoría</label>
        <Select options={runs.map((x) => [x.meta.run_id, runLabel(x)] as const)} value={r.meta.run_id} onChange={(run) => set({ run })} />
        <label>Categoría</label>
        <Select options={CATEGORY_OPTIONS} value={state.cat} onChange={(cat) => set({ cat })} />
        <label>Severidad</label>
        <Select options={[["", "todas"], ...SEVS.map((s) => [s, SEV_ES[s]] as const)]} value={state.sev} onChange={(sev) => set({ sev })} />
        <label>Fuente</label>
        <Select options={[["", "todas"], ...sources.map((s) => [s, s] as const)]} value={state.src} onChange={(src) => set({ src })} />
        {isSkill && (
          <label>
            <input type="checkbox" checked={state.onlyEff} onChange={(e) => set({ onlyEff: e.target.checked })} /> solo confirmados
          </label>
        )}
        <input type="search" placeholder="buscar…" value={state.q} onChange={(e) => set({ q: e.target.value })} />
      </div>

      <p className="note">{fs.length} hallazgos · clic en una fila para ver el detalle</p>
      {!fs.length ? (
        <Empty>Sin hallazgos con estos filtros.</Empty>
      ) : (
        <table>
          <thead>
            <tr>
              {COLUMNS.map((t, i) => (
                <th key={t} className={i > 4 ? "hide-sm" : undefined}>
                  {t}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {fs.map((f, idx) => {
              const cluster = r.cluster_of[f.id];
              const label = cluster ? D.labels[cluster] : undefined;
              return (
                <Fragment key={f.id}>
                  <tr className="f" onClick={() => toggle(f.id)}>
                    <td className="mono">{f.id}</td>
                    <td>
                      <SevLabel severity={f.severity} />
                    </td>
                    <td>
                      <span className="chip">{CATEGORY_ES[f.category]}</span>
                    </td>
                    <td>{f.title}</td>
                    <td className="mono">{`${f.file}:${f.line_start}`}</td>
                    <td className="hide-sm">{f.source}</td>
                    <td className="hide-sm">{f.verdict ? <VerdictLabel verdict={f.verdict} /> : (label ?? "")}</td>
                  </tr>
                  {expanded.has(f.id) && (
                    <tr className="detail">
                      <td colSpan={7}>
                        <div>{f.description}</div>
                        {f.cwe && (
                          <div className="note" style={{ margin: "4px 0" }}>
                            {f.cwe}
                            {f.rule ? ` · regla ${f.rule}` : ""}
                          </div>
                        )}
                        {f.evidence && <pre>{f.evidence}</pre>}
                        {f.verdict_reason && <div className="note">Validador: {f.verdict_reason}</div>}
                        <div className="note">
                          Cluster: {cluster ?? "—"}
                          {label ? ` · etiqueta ${label}` : ""}
                        </div>
                        <button onClick={() => showInCode(idx)}>Ver en el código ›</button>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}
