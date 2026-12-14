import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ReviewPanel } from "../components/code/ReviewPanel";
import type { Side, Variant } from "../types";

/** Un paso de la revisión: un fichero y los comentarios (side.key + ":" + finding.id) a destacar. */
export interface ReviewEntry {
  file: string;
  focus: string[];
}

export interface ReviewConfig {
  project: string;
  variant: Variant;
  sides: Side[];
  entries: ReviewEntry[];
  i: number;
  title: string;
}

interface ReviewContextValue {
  openReview: (cfg: ReviewConfig) => void;
}

const ReviewContext = createContext<ReviewContextValue | null>(null);

/** Panel lateral de revisión de código (estilo PR) que pueden abrir Hallazgos y Comparar. */
export function ReviewProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<{ cfg: ReviewConfig; n: number } | null>(null);
  const openReview = useCallback((cfg: ReviewConfig) => setOpen((o) => ({ cfg, n: (o?.n ?? 0) + 1 })), []);
  const close = useCallback(() => setOpen(null), []);

  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const value = useMemo(() => ({ openReview }), [openReview]);
  return (
    <ReviewContext.Provider value={value}>
      {children}
      {open && <ReviewPanel key={open.n} cfg={open.cfg} onClose={close} />}
    </ReviewContext.Provider>
  );
}

export function useReview(): ReviewContextValue {
  const ctx = useContext(ReviewContext);
  if (!ctx) throw new Error("useReview debe usarse dentro de <ReviewProvider>");
  return ctx;
}
