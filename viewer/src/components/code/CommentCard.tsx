import { APPROACH, LONG, LONG_SHOW } from "../../lib/constants";
import { withColor } from "../../lib/format";
import type { Finding, Side } from "../../types";
import { SevLabel, VerdictLabel } from "../ui";

/** Un hallazgo pintado como comentario de revisión de PR. */
export function CommentCard({ finding: f, side, focus }: { finding: Finding; side: Side; focus: boolean }) {
  const span = (f.line_end ?? f.line_start) - f.line_start;
  return (
    <div className={"cmt" + (focus ? " focus" : "")} style={withColor(side.color)} data-key={`${side.key}:${f.id}`}>
      <div className="cmt-h">
        <span className="av" title={side.label}>
          {side.badge}
        </span>
        <b>{APPROACH[side.run.meta.approach] ?? side.run.meta.approach}</b>
        <span className="m">{[f.id, f.source, f.cwe].filter(Boolean).join(" · ")}</span>
        <span className="m">{`L${f.line_start}${span > 0 ? "–" + f.line_end : ""}`}</span>
        <span style={{ marginLeft: "auto" }}>
          <SevLabel severity={f.severity} />
        </span>
        {f.verdict && <VerdictLabel verdict={f.verdict} chip />}
      </div>
      <div className="cmt-b">
        <div className="t">{f.title}</div>
        <div>{f.description}</div>
        {span > LONG && (
          <div className="note" style={{ margin: "6px 0 0" }}>
            {`Rango reportado de ${span + 1} líneas: se resaltan las primeras ${LONG_SHOW + 1}.`}
          </div>
        )}
        {f.verdict_reason && (
          <div className="note" style={{ margin: "6px 0 0" }}>
            Validador: {f.verdict_reason}
          </div>
        )}
      </div>
    </div>
  );
}
