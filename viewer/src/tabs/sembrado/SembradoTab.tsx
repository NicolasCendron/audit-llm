import { Fragment, useState, type ReactNode } from "react";
import { CommentCard } from "../../components/code/CommentCard";
import { Empty, Note } from "../../components/ui";
import { seedEdit, useSource } from "../../data/sources";
import { APPROACH, APPROACH_BADGE, approachColor, CATEGORY_ES } from "../../lib/constants";
import { pct } from "../../lib/format";
import { runLabel } from "../../lib/findings";
import { tokenize, type Token } from "../../lib/tokenize";
import { useViewer } from "../../state/ViewerState";
import type { Run, Seed, Side } from "../../types";
import "../../components/code/code.css";
import "./sembrado.css";

const CTX = 4; // líneas de contexto alrededor del cambio

/** Defectos sembrados del proyecto y qué auditoría con sembrado detecta cada uno. Clic en una fila = ver el código. */
export function SembradoTab() {
  const { project: p } = useViewer();
  const seeded = p.runs.filter((r) => r.meta.variant === "seeded");
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = (id: string) =>
    setOpen((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  if (!p.seeds.length)
    return <Empty>Aún no hay defectos sembrados para este proyecto (viewer/projects/seeds/{p.name}.applied.json).</Empty>;

  const cols = 6 + seeded.length;
  return (
    <>
      {!seeded.length && <Note>Hay defectos sembrados pero todavía ninguna auditoría sobre la variante sembrada.</Note>}
      <Note>
        Clic en un defecto para ver el cambio sembrado (original → sembrado) y los hallazgos que lo detectan.{" "}
        <button className="linkish" onClick={() => setOpen(open.size ? new Set() : new Set(p.seeds.map((s) => s.id)))}>
          {open.size ? "Plegar todos" : "Desplegar todos"}
        </button>
      </Note>
      <table className="seeds">
        <thead>
          <tr>
            {["ID", "Defecto", "Categoría", "CWE", "Ubicación", "¿Estático esperado?"].map((t) => (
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
          {p.seeds.map((s) => {
            const isOpen = open.has(s.id);
            return (
              <Fragment key={s.id}>
                <tr className={"seed-row" + (isOpen ? " open" : "")} onClick={() => toggle(s.id)} aria-expanded={isOpen}>
                  <td className="mono">
                    <span className="caret">{isOpen ? "▾" : "▸"}</span>
                    {s.id}
                  </td>
                  <td>
                    {s.title ?? s.type}
                    {s.control && <span className="chip" style={{ marginLeft: 6 }}>control</span>}
                  </td>
                  <td>{CATEGORY_ES[s.kind] ?? s.kind}</td>
                  <td>{s.cwe || "—"}</td>
                  <td className="mono">{`${s.file}:${s.line_start}`}</td>
                  <td>{s.expected_static ? "sí" : "no"}</td>
                  {seeded.map((r) => (
                    <td key={r.meta.run_id}>
                      {r.metrics.seeded?.detected[s.id] ? <span className="ok">✓ detectado</span> : <span className="ko">✗</span>}
                    </td>
                  ))}
                </tr>
                {isOpen && (
                  <tr className="seed-detail">
                    <td colSpan={cols}>
                      <SeedDetail project={p.name} seed={s} runs={seeded} />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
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

/** Nº de líneas que ocupa un fragmento (sin contar un salto de línea final). */
const span = (frag: string) => frag.replace(/\n$/, "").split("\n").length;

/** Diff del defecto en su contexto + hallazgos que lo detectan + enlace a la pestaña Código. */
function SeedDetail({ project, seed: s, runs }: { project: string; seed: Seed; runs: Run[] }) {
  const { set } = useViewer();
  const orig = useSource(project, "original", s.file);
  const mut = useSource(project, "seeded", s.file);
  const edit = seedEdit(project, s.id);

  let code: ReactNode;
  if (orig === undefined || mut === undefined) code = <div className="note">Cargando {s.file}…</div>;
  else if (!orig || !mut) code = <div className="note">El código de {s.file} no está disponible (falta el clon en viewer/projects/).</div>;
  else code = <SeedDiff seed={s} edit={edit} orig={orig} mut={mut} />;

  return (
    <div className="seed-box">
      <div className="seed-head">
        <span className="mono">{s.file}</span>
        <span className="note" style={{ margin: 0 }}>
          {[s.type, s.cwe].filter(Boolean).join(" · ")}
        </span>
        <button
          style={{ marginLeft: "auto" }}
          onClick={() => set({ tab: "codigo", variant: "seeded", file: s.file, run: "", a: "", b: "" })}
        >
          Ver en Código (PR) →
        </button>
      </div>
      {code}
      <div className="seed-finds">
        {runs.map((r) => {
          const ids = r.metrics.seeded?.detected_by?.[s.id] ?? [];
          const side: Side = {
            key: r.meta.run_id,
            badge: APPROACH_BADGE[r.meta.approach],
            run: r,
            fs: [],
            color: approachColor(r.meta.approach),
            label: runLabel(r),
          };
          const fs = r.findings.filter((f) => ids.includes(f.id));
          if (!fs.length)
            return (
              <div key={r.meta.run_id} className="seed-miss" style={{ borderColor: side.color }}>
                <b>{APPROACH[r.meta.approach]}</b>: no lo detecta.
                {r.metrics.seeded?.lost_after_agents?.includes(s.id) &&
                  " Los agentes sí lo encontraron, pero se perdió en la fusión o en el validador."}
              </div>
            );
          return fs.map((f) => <CommentCard key={r.meta.run_id + f.id} finding={f} side={side} focus={false} />);
        })}
      </div>
    </div>
  );
}

/** Diff unificado: contexto del fichero sembrado, líneas originales (−) y sembradas (+). */
function SeedDiff({ seed: s, edit, orig, mut }: { seed: Seed; edit: ReturnType<typeof seedEdit>; orig: string; mut: string }) {
  const file = s.file;
  const ot = tokenize(orig, file);
  const mt = tokenize(mut, file);
  const ls = s.line_start;
  const le = s.line_end ?? (edit ? ls + span(edit.mutated) - 1 : ls);
  const ol = s.orig_line ?? ls;
  const oe = ol + (edit ? span(edit.original) : le - ls + 1) - 1;

  type Row = { kind: " " | "-" | "+"; o?: number; n?: number; toks: Token[] };
  const rows: Row[] = [];
  for (let l = Math.max(1, ls - CTX); l < ls; l++) rows.push({ kind: " ", o: l - ls + ol, n: l, toks: mt[l - 1] ?? [] });
  for (let l = ol; l <= oe; l++) rows.push({ kind: "-", o: l, toks: ot[l - 1] ?? [] });
  for (let l = ls; l <= le; l++) rows.push({ kind: "+", n: l, toks: mt[l - 1] ?? [] });
  for (let l = le + 1; l <= Math.min(mt.length, le + CTX); l++) rows.push({ kind: " ", o: l - le + oe, n: l, toks: mt[l - 1] ?? [] });

  return (
    <div className="code-scroll seed-diff">
      <table className="code">
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className={r.kind === "-" ? "del" : r.kind === "+" ? "add" : undefined}>
              <td className="ln">{r.o ?? ""}</td>
              <td className="ln">{r.n ?? ""}</td>
              <td className="sg">{r.kind}</td>
              <td className="src">
                {r.toks.length ? r.toks.map(([c, t], j) => (c ? <span key={j} className={"t-" + c}>{t}</span> : t)) : " "}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
