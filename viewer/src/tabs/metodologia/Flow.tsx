import type { ReactNode } from "react";

/** Diagrama de flujo horizontal: cajas unidas por flechas. */
export function Flow({ steps }: { steps: ReactNode[] }) {
  const out: ReactNode[] = [];
  steps.forEach((c, i) => {
    if (i) out.push(<div key={`a${i}`} className="flow-arrow">→</div>);
    out.push(<div key={i} style={{ display: "contents" }}>{c}</div>);
  });
  return <div className="flow">{out}</div>;
}

/** Pasos que se ejecutan en paralelo (apilados). */
export function Parallel({ children }: { children: ReactNode }) {
  return <div className="flow-par">{children}</div>;
}

export function Box({ title, sub, kind }: { title: string; sub?: string; kind?: "st" | "sk" }) {
  return (
    <div className={"flow-box" + (kind ? " " + kind : "")}>
      <b>{title}</b>
      {sub && <span>{sub}</span>}
    </div>
  );
}
