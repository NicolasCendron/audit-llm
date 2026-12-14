import type { ReactNode } from "react";
import { ExtLink } from "../../components/ui";
import { GITHUB_SNAPSHOT_DATE } from "../../lib/constants";
import { dateES, fmt, shortSha } from "../../lib/format";
import type { Project, Run } from "../../types";

const SURFACE = "Superficie relevante para la auditoría:";

/** Descripción del proyecto seleccionado con sus datos de GitHub. */
export function ProjectCard({ project: p, run }: { project: Project; run?: Run }) {
  if (!p.summary) return null;
  const txt = p.summary.replace(/\s*\n\s*/g, " ").trim();
  const k = txt.indexOf(SURFACE);
  const desc = k >= 0 ? txt.slice(0, k).trim() : txt;
  const surface = k >= 0 ? txt.slice(k + SURFACE.length).trim() : "";
  const g = p.github ?? {};

  const facts: Array<[string, ReactNode]> = [
    ["Repositorio", <ExtLink href={p.repo}>{p.repo.replace("https://github.com/", "")}</ExtLink>],
    ["Autor", g.author ? <ExtLink href={g.author_url ?? `https://github.com/${g.author}`}>@{g.author}</ExtLink> : "—"],
    ["Contribuidores", g.contributors != null ? fmt(g.contributors) : "—"],
    ["Creado", dateES(g.created)],
    [
      "Commit auditado",
      <span>
        <ExtLink href={`${p.repo}/commit/${p.commit}`}>
          <span className="mono">{shortSha(p.commit)}</span>
        </ExtLink>
        {g.commit_date ? ` · ${dateES(g.commit_date)}` : ""}
        {g.commit_msg && (
          <div className="note" style={{ margin: "2px 0 0" }}>
            {g.commit_msg}
          </div>
        )}
      </span>,
    ],
    ["Popularidad", g.stars != null ? `★ ${fmt(g.stars)} · ${fmt(g.forks)} forks · ${fmt(g.open_issues)} issues abiertos` : "—"],
    ["Tipo", p.type],
    ["Tamaño auditado", run ? `${fmt(run.meta.loc)} LOC` : "—"],
    ["Licencia", p.license],
  ];

  return (
    <section className="proj">
      <div>
        <h2>{p.name}</h2>
        <p>{desc}</p>
        {surface && (
          <p>
            <b>{SURFACE} </b>
            {surface}
          </p>
        )}
        {p.audited && (
          <p className="note" style={{ margin: "0 0 10px" }}>
            <b>Qué se audita: </b>
            {p.audited}
          </p>
        )}
        {g.description && (
          <blockquote className="gh-desc">
            <span className="note" style={{ margin: 0 }}>
              Descripción en GitHub:{" "}
            </span>
            «{g.description}»
          </blockquote>
        )}
        {g.topics && (
          <div className="legend" style={{ marginTop: 8 }}>
            {g.topics.split(",").map((t) => (
              <span key={t} className="chip">
                {t.trim()}
              </span>
            ))}
          </div>
        )}
        <div className="note" style={{ margin: "10px 0 0", fontSize: 11.5 }}>
          Datos de GitHub consultados el {GITHUB_SNAPSHOT_DATE} (API pública).
        </div>
      </div>
      <dl className="proj-facts">
        {facts.map(([dt, dd]) => (
          <div key={dt} className="fact">
            <dt>{dt}</dt>
            <dd>{dd || "—"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
