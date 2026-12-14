import { SeverityBar } from "../../components/ui";
import { approachColor } from "../../lib/constants";
import { fmt, pct, withColor } from "../../lib/format";
import { runLabel } from "../../lib/findings";
import type { Run } from "../../types";

/** Tarjeta con las cifras de una auditoría (ejecución). */
export function RunCard({ run: r }: { run: Run }) {
  const m = r.metrics;
  const meta = r.meta;
  const kpis: Array<[string, string]> = [
    ["Hallazgos", fmt(m.n_effective)],
    ["Seguridad", fmt(m.by_category.security ?? 0)],
    ["Calidad", fmt(m.by_category.quality ?? 0)],
    ["Tiempo", fmt(meta.wall_time_s, 1) + " s"],
    ["Coste", "$" + fmt(meta.cost_usd, 2)],
    ["Tokens", fmt((meta.tokens_in ?? 0) + (meta.tokens_out ?? 0))],
  ];
  if (m.seeded) kpis.push(["Sembrados detectados", pct(m.seeded.recall)]);
  if (m.labels && m.labels.precision !== null) kpis.push(["Precisión (etiq.)", pct(m.labels.precision)]);

  return (
    <div className="card" style={withColor(approachColor(meta.approach))}>
      <h3>{runLabel(r)}</h3>
      <div className="sub mono">
        {meta.run_id} · {(meta.started_at ?? "").replace("T", " ").slice(0, 16)}
      </div>
      <div className="kpis">
        {kpis.map(([l, v]) => (
          <div key={l} className="kpi">
            <div className="v">{v}</div>
            <div className="l">{l}</div>
          </div>
        ))}
      </div>
      <div className="sub" style={{ margin: "14px 0 0" }}>
        Severidad
      </div>
      <SeverityBar counts={m.by_severity} />
      <div className="sub" style={{ margin: "10px 0 0" }}>
        Fuente
      </div>
      <div className="legend">
        {Object.entries(m.by_source).map(([s, n]) => (
          <span key={s} className="chip">{`${s} ${n}`}</span>
        ))}
      </div>
      {m.validator && (
        <>
          <div className="sub" style={{ margin: "12px 0 0" }}>
            Validador
          </div>
          <div className="legend">
            <span>
              {`${m.validator.raw} brutos → ${m.validator.after_dedup} sin duplicados → `}
              <span className="ok">{`${m.validator.confirmed} confirmados`}</span>
              {" / "}
              <span className="ko">{`${m.validator.rejected} rechazados`}</span>
            </span>
          </div>
        </>
      )}
    </div>
  );
}
