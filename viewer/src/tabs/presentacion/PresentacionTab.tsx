import { useCallback, useEffect, useRef, useState } from "react";
import { Empty, Note } from "../../components/ui";
import { deck } from "../../data/results";
import "./presentacion.css";

/**
 * Visor de presentation/audit-llm.pptx. Las diapositivas son PNG exportados por PowerPoint
 * (npm run deck:slides), así se ven exactamente como en PowerPoint, gráficos nativos incluidos.
 * Teclado: ← / → (o RePág / AvPág / espacio), Inicio / Fin, F = pantalla completa, N = notas.
 */
export function PresentacionTab() {
  const { slides, pptx } = deck();
  const [i, setI] = useState(0);
  const [notes, setNotes] = useState(true);
  const [full, setFull] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const thumbs = useRef<HTMLDivElement>(null);
  const last = slides.length - 1;
  const go = useCallback((n: number) => setI(Math.max(0, Math.min(last, n))), [last]);

  const toggleFull = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void stage.current?.requestFullscreen?.();
  }, []);

  useEffect(() => {
    const onFs = () => setFull(document.fullscreenElement === stage.current);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || e.altKey || t?.closest("input, textarea, select, [contenteditable]")) return;
      const k = e.key;
      if (k === "ArrowRight" || k === "PageDown" || k === " ") go(i + 1);
      else if (k === "ArrowLeft" || k === "PageUp") go(i - 1);
      else if (k === "Home") go(0);
      else if (k === "End") go(last);
      else if (k === "f" || k === "F") toggleFull();
      else if (k === "n" || k === "N") setNotes((v) => !v);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [i, last, go, toggleFull]);

  // La miniatura activa siempre a la vista.
  useEffect(() => {
    thumbs.current?.querySelector<HTMLElement>(`[data-n="${i}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [i]);

  if (!slides.length)
    return (
      <Empty>
        No hay diapositivas exportadas. En viewer/: npm run deck (genera el .pptx) y npm run deck:slides (PNG + notas,
        requiere PowerPoint).
      </Empty>
    );

  const s = slides[i];
  return (
    <div className="deck">
      <div className="deck-bar">
        <strong className="deck-title">{s.title}</strong>
        <span className="deck-count">
          {i + 1} / {slides.length}
        </span>
        <button onClick={() => go(i - 1)} disabled={i === 0} title="Anterior (←)">
          ‹ Anterior
        </button>
        <button onClick={() => go(i + 1)} disabled={i === last} title="Siguiente (→)">
          Siguiente ›
        </button>
        <button onClick={() => setNotes((v) => !v)} className={notes ? "active" : ""} title="Notas del orador (N)">
          Notas
        </button>
        <button onClick={toggleFull} title="Pantalla completa (F)">
          Pantalla completa
        </button>
        {pptx && (
          <a className="deck-download" href={pptx} download="audit-llm.pptx">
            Descargar .pptx
          </a>
        )}
      </div>

      <div className={`deck-body${notes ? "" : " no-notes"}`}>
        <div className="deck-thumbs" ref={thumbs}>
          {slides.map((t, n) => (
            <button
              key={t.n}
              data-n={n}
              className={n === i ? "active" : ""}
              onClick={() => go(n)}
              title={`${t.n}. ${t.title}`}
            >
              <span>{t.n}</span>
              <img src={t.url} alt="" loading="lazy" />
            </button>
          ))}
        </div>

        <div className="deck-main">
          <div
            ref={stage}
            className={`deck-stage${full ? " full" : ""}`}
            onClick={(e) => {
              // Clic en la mitad izquierda = anterior; derecha = siguiente.
              const r = e.currentTarget.getBoundingClientRect();
              go(e.clientX - r.left < r.width / 2 ? i - 1 : i + 1);
            }}
          >
            <img src={s.url} alt={`Diapositiva ${s.n}: ${s.title}`} />
            {full && (
              <span className="deck-full-count">
                {i + 1} / {slides.length}
              </span>
            )}
          </div>
          {notes && (
            <div className="deck-notes">
              <div className="deck-notes-head">Notas del orador</div>
              {s.notes ? s.notes.split(/\n+/).map((p, k) => <p key={k}>{p}</p>) : <p className="muted">Sin notas.</p>}
            </div>
          )}
        </div>
      </div>

      <Note>
        Imágenes exportadas por PowerPoint desde viewer/presentation/audit-llm.pptx. Teclado: ← → para avanzar, Inicio/Fin, F
        pantalla completa, N notas. Clic en la mitad derecha de la diapositiva = siguiente.
      </Note>
    </div>
  );
}
