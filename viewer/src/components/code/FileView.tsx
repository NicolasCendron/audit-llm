import { useMemo, type ReactNode } from "react";
import { useSource } from "../../data/sources";
import { BOTH_COLOR, CTX, LONG, LONG_SHOW } from "../../lib/constants";
import { withColor } from "../../lib/format";
import { tokenize } from "../../lib/tokenize";
import type { Finding, Side, Variant } from "../../types";
import { CommentCard } from "./CommentCard";
import "./code.css";

interface Item {
  f: Finding;
  side: Side;
  key: string;
}

export interface FileViewProps {
  project: string;
  variant: Variant;
  file: string;
  sides: Side[];
  /** Claves (side.key + ":" + finding.id) de los comentarios a destacar. */
  focus: ReadonlySet<string>;
  /** Líneas ocultas que el usuario ha desplegado. */
  shown: ReadonlySet<number>;
  /** Mostrar el fichero completo en vez de solo los fragmentos con hallazgos. */
  full: boolean;
  onExpand: (from: number, to: number) => void;
  /** Contenido extra en la cabecera del fichero (p. ej. navegación). */
  head?: ReactNode;
}

/** Un fichero con sus hallazgos como comentarios de revisión, al estilo de un pull request. */
export function FileView({ project, variant, file, sides, focus, shown, full, onExpand, head }: FileViewProps) {
  const text = useSource(project, variant, file);

  const items = useMemo(() => {
    const out: Item[] = [];
    for (const side of sides) for (const f of side.fs) if (f.file === file) out.push({ f, side, key: `${side.key}:${f.id}` });
    return out.sort((a, b) => a.f.line_start - b.f.line_start);
  }, [sides, file]);

  const others = items.length - items.filter((it) => focus.has(it.key)).length;
  const header = (
    <div className="fh">
      <span>{file}</span>
      <span style={{ marginLeft: "auto", color: "var(--text-2)" }}>
        {items.length
          ? `${items.length} hallazgo${items.length === 1 ? "" : "s"} en este fichero` +
            (focus.size && others ? ` (${others} además del seleccionado)` : "")
          : "sin hallazgos"}
      </span>
      {head}
    </div>
  );

  if (text === undefined)
    return (
      <div className="rv-file">
        {header}
        <div className="empty" style={{ border: 0 }}>
          Cargando {file}…
        </div>
      </div>
    );

  if (text === null)
    return (
      <div className="rv-file">
        {header}
        <div className="empty" style={{ border: 0 }}>
          El código de este fichero no está disponible (vuelve a ejecutar build_results.py con la copia auditada presente).
        </div>
        {items.map((it) => (
          <CommentCard key={it.key} finding={it.f} side={it.side} focus={focus.has(it.key)} />
        ))}
      </div>
    );

  return (
    <div className="rv-file">
      {header}
      <div className="code-scroll">
        <table className="code">
          <tbody>
            <CodeRows text={text} file={file} items={items} sides={sides} focus={focus} shown={shown} full={full || !items.length} onExpand={onExpand} />
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CodeRows({
  text,
  file,
  items,
  sides,
  focus,
  shown,
  full,
  onExpand,
}: {
  text: string;
  file: string;
  items: Item[];
  sides: Side[];
  focus: ReadonlySet<string>;
  shown: ReadonlySet<number>;
  full: boolean;
  onExpand: (from: number, to: number) => void;
}) {
  const toks = tokenize(text, file);
  const n = toks.length;
  const clamp = (x: number) => Math.max(1, Math.min(n, x | 0 || 1));

  // Líneas visibles (contexto alrededor de cada hallazgo), líneas teñidas y dónde va cada comentario.
  const visible = new Set(shown);
  const tint = new Map<number, Set<string>>();
  const anchors = new Map<number, Item[]>();
  for (const it of items) {
    const ls = clamp(it.f.line_start);
    const le = clamp(Math.max(it.f.line_end ?? ls, ls));
    const end = le - ls > LONG ? ls + LONG_SHOW : le;
    for (let l = Math.max(1, ls - CTX); l <= Math.min(n, end + CTX); l++) visible.add(l);
    for (let l = ls; l <= end; l++) {
      if (!tint.has(l)) tint.set(l, new Set());
      tint.get(l)!.add(it.side.key);
    }
    if (!anchors.has(end)) anchors.set(end, []);
    anchors.get(end)!.push(it);
  }
  const colorOf = (keys: Set<string>) => (keys.size > 1 ? BOTH_COLOR : sides.find((s) => keys.has(s.key))!.color);

  const gap = (from: number, to: number) => (
    <tr key={`gap-${from}`} className="gap" onClick={() => onExpand(from, to)}>
      <td className="ln">⋯</td>
      <td>{`Mostrar ${to - from + 1} línea${to === from ? "" : "s"} ocultas (${from}–${to})`}</td>
    </tr>
  );

  const rows: ReactNode[] = [];
  let last = 0;
  for (let l = 1; l <= n; l++) {
    if (!full && !visible.has(l)) continue;
    if (l > last + 1) rows.push(gap(last + 1, l - 1));
    const keys = tint.get(l);
    const line = toks[l - 1];
    rows.push(
      <tr key={l} className={keys ? "hl" : undefined} style={keys ? withColor(colorOf(keys)) : undefined}>
        <td className="ln">{l}</td>
        <td className="src">
          {line.length ? line.map(([c, s], j) => (c ? <span key={j} className={"t-" + c}>{s}</span> : s)) : " "}
        </td>
      </tr>,
    );
    for (const it of anchors.get(l) ?? [])
      rows.push(
        <tr key={`cm-${it.key}`} className="cm">
          <td colSpan={2}>
            <CommentCard finding={it.f} side={it.side} focus={focus.has(it.key)} />
          </td>
        </tr>,
      );
    last = l;
  }
  if (last < n) rows.push(gap(last + 1, n));
  return <>{rows}</>;
}
