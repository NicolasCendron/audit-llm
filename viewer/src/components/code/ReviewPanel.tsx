import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSource } from "../../data/sources";
import { BOTH_COLOR } from "../../lib/constants";
import type { ReviewConfig } from "../../state/Review";
import { FileView } from "./FileView";
import "./review.css";

/** Panel lateral que recorre una lista de hallazgos mostrando sus líneas, como en la revisión de un PR. */
export function ReviewPanel({ cfg, onClose }: { cfg: ReviewConfig; onClose: () => void }) {
  const [i, setI] = useState(cfg.i);
  const [shown, setShown] = useState<Set<number>>(() => new Set());
  const n = cfg.entries.length;
  const entry = cfg.entries[i];

  const move = useCallback(
    (d: number) => {
      setI((x) => (x + d + n) % n);
      setShown(new Set());
    },
    [n],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight" || e.key === "j") move(1);
      else if (e.key === "ArrowLeft" || e.key === "k") move(-1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [move, onClose]);

  // Al cambiar de hallazgo (o cuando llega el código), centrar el comentario destacado.
  const loaded = useSource(cfg.project, cfg.variant, entry.file) !== undefined;
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const target = body.current?.querySelector(".cmt.focus");
    if (target) target.scrollIntoView({ block: "center" });
    else body.current?.scrollTo(0, 0);
  }, [i, loaded]);

  const focus = useMemo(() => new Set(entry.focus), [entry]);
  const expand = (from: number, to: number) =>
    setShown((s) => {
      const next = new Set(s);
      for (let l = from; l <= to; l++) next.add(l);
      return next;
    });

  return (
    <div className="review-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <aside role="dialog" aria-label="Revisión de código">
        <div className="rv-head">
          <span className="path">{cfg.title}</span>
          <div className="nav">
            <span>{`${i + 1} de ${n}`}</span>
            <button onClick={() => move(-1)} title="Anterior (←)">
              ‹
            </button>
            <button onClick={() => move(1)} title="Siguiente (→)">
              ›
            </button>
            <button onClick={onClose} title="Cerrar (Esc)">
              ✕
            </button>
          </div>
          <div className="rv-legend">
            {cfg.sides.map((s) => (
              <span key={s.key}>
                <i style={{ background: s.color }} />
                {s.label}
              </span>
            ))}
            {cfg.sides.length > 1 && (
              <span>
                <i style={{ background: BOTH_COLOR }} />
                líneas señaladas por ambas
              </span>
            )}
            <span>Esc cierra · ← → navegan</span>
          </div>
        </div>
        <div className="rv-body" ref={body}>
          <FileView
            project={cfg.project}
            variant={cfg.variant}
            file={entry.file}
            sides={cfg.sides}
            focus={focus}
            shown={shown}
            full={false}
            onExpand={expand}
          />
        </div>
      </aside>
    </div>
  );
}
