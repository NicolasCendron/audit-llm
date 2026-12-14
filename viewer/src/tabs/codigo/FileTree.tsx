import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { APPROACH, BOTH_COLOR } from "../../lib/constants";
import { withColor } from "../../lib/format";
import type { Side } from "../../types";

interface Dir {
  dirs: Record<string, Dir>;
  files: string[];
}

function buildTree(files: string[]): Dir {
  const root: Dir = { dirs: {}, files: [] };
  for (const f of files) {
    let node = root;
    for (const d of f.split("/").slice(0, -1)) node = node.dirs[d] ??= { dirs: {}, files: [] };
    node.files.push(f);
  }
  return root;
}

interface Props {
  files: string[];
  total: number;
  withFindings: number;
  /** Hallazgos por fichero, uno por lado (en el orden de `sides`). */
  counts: Map<string, number[]>;
  sides: Side[];
  selected: string;
  onSelect: (file: string) => void;
}

/** Árbol de ficheros a la izquierda de la pestaña Código (PR). */
export function FileTree({ files, total, withFindings, counts, sides, selected, onSelect }: Props) {
  const tree = useMemo(() => buildTree(files), [files]);
  const nComments = [...counts.values()].reduce((n, cs) => n + cs.reduce((a, b) => a + b, 0), 0);

  const dirCounts = (node: Dir): number[] => {
    const acc = sides.map(() => 0);
    const walk = (n: Dir) => {
      n.files.forEach((f) => counts.get(f)?.forEach((c, i) => (acc[i] += c)));
      Object.values(n.dirs).forEach(walk);
    };
    walk(node);
    return acc;
  };

  // Mantener visible el fichero seleccionado (p. ej. al navegar con ‹ ›) desplazando solo el árbol.
  const box = useRef<HTMLElement>(null);
  const sel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const b = box.current;
    const row = sel.current;
    if (!b || !row) return;
    const top = row.getBoundingClientRect().top - b.getBoundingClientRect().top + b.scrollTop;
    if (top < b.scrollTop) b.scrollTop = top - 40;
    else if (top + row.offsetHeight > b.scrollTop + b.clientHeight) b.scrollTop = top - b.clientHeight + row.offsetHeight + 40;
  }, [selected]);

  const renderNode = (node: Dir, depth: number): ReactNode[] => [
    ...Object.keys(node.dirs)
      .sort()
      .map((d) => (
        <details key={"d:" + d} open>
          <summary style={{ paddingLeft: 10 + depth * 14 }}>
            <span>{d}/</span>
            <Counts values={dirCounts(node.dirs[d])} sides={sides} />
          </summary>
          {renderNode(node.dirs[d], depth + 1)}
        </details>
      )),
    ...[...node.files].sort().map((f) => {
      const cs = counts.get(f);
      const isSel = f === selected;
      return (
        <div
          key={f}
          ref={isSel ? sel : undefined}
          className={"tf" + (cs ? " has" : " none") + (isSel ? " sel" : "")}
          style={{ paddingLeft: 10 + depth * 14 }}
          title={f}
          onClick={() => onSelect(f)}
        >
          <span className="mk" style={cs ? undefined : { visibility: "hidden" }}>
            ●
          </span>
          <span className="fn">{f.split("/").pop()}</span>
          {cs && <Counts values={cs} sides={sides} />}
        </div>
      );
    }),
  ];

  return (
    <aside className="pr-tree" ref={box}>
      <div className="pr-tree-h">
        {`${total} ficheros · `}
        <b>{`${withFindings} con hallazgos`}</b>
        {` · ${nComments} comentarios`}
      </div>
      <div className="rv-legend" style={{ padding: "0 10px 8px" }}>
        {sides.map((s) => (
          <span key={s.key}>
            <i style={{ background: s.color }} />
            {APPROACH[s.run.meta.approach]}
          </span>
        ))}
        {sides.length > 1 && (
          <span>
            <i style={{ background: BOTH_COLOR }} />
            ambas
          </span>
        )}
      </div>
      {renderNode(tree, 0)}
    </aside>
  );
}

function Counts({ values, sides }: { values: number[]; sides: Side[] }) {
  return (
    <span className="cnts">
      {values.map((c, i) =>
        c ? (
          <span key={sides[i].key} className="cnt" style={withColor(sides[i].color)} title={`${sides[i].label}: ${c}`}>
            {c}
          </span>
        ) : null,
      )}
    </span>
  );
}
