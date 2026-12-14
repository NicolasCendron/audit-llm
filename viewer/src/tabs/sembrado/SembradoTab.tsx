import { Empty, Note } from "../../components/ui";
import { pct } from "../../lib/format";
import { runLabel } from "../../lib/findings";
import { useViewer } from "../../state/ViewerState";

/** Defectos sembrados del proyecto y qué auditoría con sembrado detecta cada uno. */
export function SembradoTab() {
  const { project: p } = useViewer();
  const seeded = p.runs.filter((r) => r.meta.variant === "seeded");

  if (!p.seeds.length)
    return <Empty>Aún no hay defectos sembrados para este proyecto (viewer/projects/seeds/{p.name}.applied.json).</Empty>;

  return (
    <>
      {!seeded.length && <Note>Hay defectos sembrados pero todavía ninguna auditoría sobre la variante sembrada.</Note>}
      <table>
        <thead>
          <tr>
            {["ID", "Tipo", "Categoría", "CWE", "Ubicación", "¿Estático esperado?"].map((t) => (
              <th key={t}>{t}</th>
            ))}
            {seeded.map((r) => (
              <th key={r.meta.run_id}>
                <span className={`chip ${r.meta.approach}`}>{runLabel(r)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {p.seeds.map((s) => (
            <tr key={s.id}>
              <td className="mono">{s.id}</td>
              <td>{s.type}</td>
              <td>{s.kind}</td>
              <td>{s.cwe || "—"}</td>
              <td className="mono">{`${s.file}:${s.line_start}`}</td>
              <td>{s.expected_static ? "sí" : "no"}</td>
              {seeded.map((r) => (
                <td key={r.meta.run_id}>
                  {r.metrics.seeded?.detected[s.id] ? <span className="ok">✓ detectado</span> : <span className="ko">✗</span>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={6}>
              <b>Cobertura</b>
            </td>
            {seeded.map((r) => (
              <td key={r.meta.run_id}>
                <b>{pct(r.metrics.seeded?.recall)}</b>
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </>
  );
}
