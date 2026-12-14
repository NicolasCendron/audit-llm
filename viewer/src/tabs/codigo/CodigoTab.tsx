import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FileView } from "../../components/code/FileView";
import { Empty, Note, Select } from "../../components/ui";
import { listFiles } from "../../data/sources";
import { APPROACH, APPROACH_BADGE, approachColor, CATEGORY_OPTIONS } from "../../lib/constants";
import { effective, runLabel } from "../../lib/findings";
import { useViewer } from "../../state/ViewerState";
import type { Approach, Side, Variant } from "../../types";
import { FileTree } from "./FileTree";
import "./codigo.css";

const NO_FOCUS: ReadonlySet<string> = new Set();

/** Todos los ficheros auditados con sus hallazgos como comentarios, como «Files changed» de un PR. */
export function CodigoTab() {
  const { state, set, project: p, runs } = useViewer();

  const files = useMemo(() => {
    const all = new Set(listFiles(p.name, state.variant));
    for (const r of runs) for (const f of effective(r)) if (f.file) all.add(f.file);
    return [...all].sort((a, b) => a.localeCompare(b));
  }, [p, state.variant, runs]);

  const sides = useMemo<Side[]>(() => {
    const repeated = new Set(runs.map((r) => r.meta.approach)).size < runs.length;
    return runs
      .filter((r) => !state.prHide.includes(r.meta.approach))
      .map((r, i) => ({
        key: "R" + i,
        badge: APPROACH_BADGE[r.meta.approach] + (repeated ? r.meta.rep : ""),
        run: r,
        fs: effective(r).filter((f) => !state.prCat || f.category === state.prCat),
        color: approachColor(r.meta.approach),
        label: runLabel(r),
      }));
  }, [runs, state.prHide, state.prCat]);

  /** Hallazgos por fichero y lado. */
  const counts = useMemo(() => {
    const m = new Map<string, number[]>();
    sides.forEach((s, i) =>
      s.fs.forEach((f) => {
        if (!m.has(f.file)) m.set(f.file, sides.map(() => 0));
        m.get(f.file)![i]++;
      }),
    );
    return m;
  }, [sides]);
  const withFindings = files.filter((f) => counts.has(f));

  const file = files.includes(state.file) ? state.file : (withFindings[0] ?? files[0]);
  useEffect(() => {
    if (file && file !== state.file) set({ file });
  }, [file, state.file, set]);

  // Al cambiar de fichero, llevar la vista al principio del fichero.
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else main.current?.scrollIntoView({ block: "start" });
  }, [file]);

  if (!files.length) return <Empty>No hay código: falta el clon en viewer/projects/ (ver projects.yaml).</Empty>;

  const pos = files.indexOf(file);
  const prev = [...withFindings].reverse().find((f) => files.indexOf(f) < pos);
  const next = withFindings.find((f) => files.indexOf(f) > pos);
  const select = (f?: string) => f && set({ file: f });
  const approaches = [...new Set(runs.map((r) => r.meta.approach))];
  const toggleApproach = (a: Approach, visible: boolean) =>
    set({ prHide: visible ? state.prHide.filter((x) => x !== a) : [...state.prHide, a] });

  return (
    <>
      <div className="toolbar">
        <label>Comentarios de</label>
        {approaches.map((a) => (
          <label key={a} className={"chip " + a} style={{ cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={!state.prHide.includes(a)}
              onChange={(e) => toggleApproach(a, e.target.checked)}
              style={{ margin: "0 5px 0 0", verticalAlign: -2 }}
            />
            {APPROACH[a]}
          </label>
        ))}
        <label>Categoría</label>
        <Select options={CATEGORY_OPTIONS} value={state.prCat} onChange={(prCat) => set({ prCat })} />
        <label>
          <input type="checkbox" checked={state.prOnly} onChange={(e) => set({ prOnly: e.target.checked })} /> solo ficheros con hallazgos
        </label>
        <label>
          <input type="checkbox" checked={state.prFull} onChange={(e) => set({ prFull: e.target.checked })} /> fichero completo
        </label>
      </div>
      <Note>
        Todos los ficheros auditados, como en la vista «Files changed» de un pull request. El punto ● marca los ficheros con hallazgos;
        los números son los comentarios de cada enfoque.
      </Note>
      <div className="pr-layout">
        <FileTree
          files={state.prOnly ? withFindings : files}
          total={files.length}
          withFindings={withFindings.length}
          counts={counts}
          sides={sides}
          selected={file}
          onSelect={select}
        />
        <section className="pr-main" ref={main}>
          <PrFile
            key={file}
            project={p.name}
            variant={state.variant}
            file={file}
            sides={sides}
            full={state.prFull}
            head={
              <span className="fnav">
                <button onClick={() => select(prev)} disabled={!prev} title="Fichero anterior con hallazgos">
                  ‹
                </button>
                <button onClick={() => select(next)} disabled={!next} title="Siguiente fichero con hallazgos">
                  ›
                </button>
              </span>
            }
          />
        </section>
      </div>
    </>
  );
}

/** Un fichero; guarda qué líneas ocultas ha desplegado el usuario (se reinicia al cambiar de fichero). */
function PrFile(props: { project: string; variant: Variant; file: string; sides: Side[]; full: boolean; head: ReactNode }) {
  const [shown, setShown] = useState<Set<number>>(() => new Set());
  const expand = (from: number, to: number) =>
    setShown((s) => {
      const next = new Set(s);
      for (let l = from; l <= to; l++) next.add(l);
      return next;
    });
  return <FileView {...props} focus={NO_FOCUS} shown={shown} onExpand={expand} />;
}
