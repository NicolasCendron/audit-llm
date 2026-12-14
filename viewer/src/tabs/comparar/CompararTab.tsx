import { useEffect, useMemo } from "react";
import { Note, Select, SevLabel } from "../../components/ui";
import { TOL } from "../../data/results";
import { approachColor, BOTH_COLOR, CATEGORY_OPTIONS } from "../../lib/constants";
import { withColor } from "../../lib/format";
import { compare, effective, runLabel } from "../../lib/findings";
import { useReview, type ReviewEntry } from "../../state/Review";
import { useViewer } from "../../state/ViewerState";
import type { Finding, Run, Side } from "../../types";
import "./comparar.css";

type ListKey = "A" | "both" | "B";
const TITLES: Record<ListKey, string> = { A: "Solo A", both: "Encontrados por ambas", B: "Solo B" };

/** Compara dos auditorías: qué encuentra solo cada una y qué encuentran ambas. */
export function CompararTab() {
  const { state, set, project: p, runs, takePendingReview } = useViewer();
  const { openReview } = useReview();

  const A: Run = runs.find((r) => r.meta.run_id === state.a) ?? runs.find((r) => r.meta.approach === "static") ?? runs[0];
  const B: Run = runs.find((r) => r.meta.run_id === state.b) ?? runs.find((r) => r.meta.approach === "skill") ?? runs[runs.length - 1];
  const options = runs.map((x) => [x.meta.run_id, runLabel(x)] as const);

  const { sides, c, lists } = useMemo(() => {
    const fil = (fs: Finding[]) => fs.filter((f) => !state.cmpCat || f.category === state.cmpCat);
    const fa = fil(effective(A));
    const fb = fil(effective(B));
    const ca = approachColor(A.meta.approach);
    const cb = A.meta.approach === B.meta.approach ? "var(--text-3)" : approachColor(B.meta.approach);
    const sides: Side[] = [
      { key: "A", badge: "A", run: A, fs: fa, color: ca, label: `A · ${runLabel(A)}` },
      { key: "B", badge: "B", run: B, fs: fb, color: cb, label: `B · ${runLabel(B)}` },
    ];
    const c = compare(fa, fb);
    const lists: Record<ListKey, ReviewEntry[]> = {
      A: c.onlyA.map((f) => ({ file: f.file, focus: ["A:" + f.id] })),
      both: c.both.map(([a, b]) => ({ file: a.file, focus: ["A:" + a.id, "B:" + b.id] })),
      B: c.onlyB.map((f) => ({ file: f.file, focus: ["B:" + f.id] })),
    };
    return { sides, c, lists };
  }, [A, B, state.cmpCat]);

  const open = (k: ListKey, i: number) =>
    openReview({ project: p.name, variant: A.meta.variant, sides, entries: lists[k], i, title: `${TITLES[k]}: ${lists[k][i].file}` });

  // #<proyecto>/comparar/<variante>/<A|both|B>-<n> abre esa revisión al cargar.
  useEffect(() => {
    const q = takePendingReview();
    if (q && q.k in lists && lists[q.k as ListKey][q.i]) open(q.k as ListKey, q.i);
  }, []);

  const [ca, cb] = [sides[0].color, sides[1].color];
  const total = c.both.length + c.onlyA.length + c.onlyB.length || 1;
  const w = (n: number) => `${(n / total) * 100}%`;

  return (
    <>
      <div className="cmp-head">
        <div>
          <div className="note" style={{ margin: "0 0 4px" }}>
            Auditoría A
          </div>
          <Select options={options} value={A.meta.run_id} onChange={(a) => set({ a })} />
        </div>
        <button onClick={() => set({ a: B.meta.run_id, b: A.meta.run_id })} title="Intercambiar">
          ⇄
        </button>
        <div>
          <div className="note" style={{ margin: "0 0 4px" }}>
            Auditoría B
          </div>
          <Select options={options} value={B.meta.run_id} onChange={(b) => set({ b })} />
        </div>
      </div>
      <div className="toolbar">
        <label>Categoría</label>
        <Select options={CATEGORY_OPTIONS} value={state.cmpCat} onChange={(cmpCat) => set({ cmpCat })} />
      </div>
      {A === B && <Note>Has elegido la misma auditoría en A y B.</Note>}

      <div className="cmp-stats">
        <Stat n={c.onlyA.length} label="solo A" color={ca} />
        <Stat n={c.both.length} label="encontrados por ambas" color={BOTH_COLOR} />
        <Stat n={c.onlyB.length} label="solo B" color={cb} />
      </div>
      <div className="bar" style={{ height: 14 }}>
        <span style={{ width: w(c.onlyA.length), background: ca }} title={`solo A: ${c.onlyA.length}`} />
        <span style={{ width: w(c.both.length), background: BOTH_COLOR }} title={`ambas: ${c.both.length}`} />
        <span style={{ width: w(c.onlyB.length), background: cb }} title={`solo B: ${c.onlyB.length}`} />
      </div>
      <Note>{`Dos hallazgos se consideran el mismo si están en el mismo fichero y sus líneas distan ≤ ${TOL}. A: ${runLabel(A)} · B: ${runLabel(B)}.`}</Note>

      <Note style={{ marginTop: 16 }}>Haz clic en un hallazgo para ver sus líneas en el código, como en la revisión de un pull request.</Note>
      <div className="cmp-cols">
        <div>
          <ColumnTitle color={ca}>{`Solo A (${c.onlyA.length})`}</ColumnTitle>
          {c.onlyA.map((f, i) => (
            <MiniFinding key={f.id} f={f} onClick={() => open("A", i)} />
          ))}
        </div>
        <div>
          <ColumnTitle color={BOTH_COLOR}>{`Ambas (${c.both.length})`}</ColumnTitle>
          {c.both.map(([a, b], i) => (
            <div key={a.id + b.id} className="mini click" onClick={() => open("both", i)} title="Ver las líneas en el código">
              <span className="go">ver código ›</span>
              <div className="t">{a.title}</div>
              <div className="loc">{`A ${a.id} ${a.file}:${a.line_start}`}</div>
              <div className="t" style={{ marginTop: 4 }}>
                {b.title}
              </div>
              <div className="loc">{`B ${b.id} ${b.file}:${b.line_start}`}</div>
            </div>
          ))}
        </div>
        <div>
          <ColumnTitle color={cb}>{`Solo B (${c.onlyB.length})`}</ColumnTitle>
          {c.onlyB.map((f, i) => (
            <MiniFinding key={f.id} f={f} onClick={() => open("B", i)} />
          ))}
        </div>
      </div>
    </>
  );
}

function Stat({ n, label, color }: { n: number; label: string; color: string }) {
  return (
    <div className="card" style={withColor(color)}>
      <div className="kpi">
        <div className="v">{n}</div>
        <div className="l">{label}</div>
      </div>
    </div>
  );
}

function ColumnTitle({ color, children }: { color: string; children: string }) {
  return (
    <h4>
      <span className="dot" style={{ background: color }} />
      {children}
    </h4>
  );
}

function MiniFinding({ f, onClick }: { f: Finding; onClick: () => void }) {
  return (
    <div className="mini click" onClick={onClick} title="Ver las líneas en el código">
      <span className="go">ver código ›</span>
      <div className="t">
        <SevLabel severity={f.severity} /> {f.title}
      </div>
      <div className="loc">{`${f.id} · ${f.file}:${f.line_start}`}</div>
    </div>
  );
}
