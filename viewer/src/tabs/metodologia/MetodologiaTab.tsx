import type { ReactNode } from "react";
import { D } from "../../data/results";
import { APPROACH } from "../../lib/constants";
import { avg, fmt, shortSha, withColor } from "../../lib/format";
import type { Approach, Variant } from "../../types";
import { Box, Flow, Parallel } from "./Flow";
import "./metodologia.css";

const TOC: Array<[string, string]> = [
  ["objetivo", "Objetivo"],
  ["preguntas", "Preguntas"],
  ["contaminacion", "Contaminación"],
  ["proyectos", "Proyectos"],
  ["diseno", "Diseño"],
  ["enfoques", "Enfoques"],
  ["verdad", "Verdad de referencia"],
  ["metricas", "Métricas"],
  ["aislamiento", "Aislamiento"],
  ["amenazas", "Amenazas"],
  ["estado", "Estado"],
];

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className="doc-sec" id={"m-" + id}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <table>
      <thead>
        <tr>
          {head.map((t, i) => (
            <th key={i}>{t}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((c, j) => (
              <td key={j}>{c}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const Done = ({ ok }: { ok: boolean }) => <span className={ok ? "ok" : "ko"}>{ok ? "✓" : "pendiente"}</span>;

/** Metodología del experimento. No depende del proyecto seleccionado; las cifras salen de los datos. */
export function MetodologiaTab() {
  const all = D.projects.flatMap((p) => p.runs);
  const stat = all.find((r) => r.meta.approach === "static");
  const skill = all.filter((r) => r.meta.approach === "skill");
  const tv = stat?.meta.tool_versions ?? {};
  const models = [...new Set(skill.map((r) => r.meta.model).filter(Boolean))];
  const nProjects = D.projects.length;
  const nRuns = (a: Approach, v: Variant) =>
    D.projects.filter((p) => p.runs.some((r) => r.meta.approach === a && r.meta.variant === v)).length;
  const nSeeds = D.projects.reduce((n, p) => n + p.seeds.length, 0);
  const nLabels = Object.keys(D.labels).length;
  const ver = (k: string) => (tv[k] ? "v" + tv[k] : undefined);

  const goTo = (id: string) => document.getElementById("m-" + id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div className="doc">
      <nav className="doc-toc">
        <div className="note" style={{ margin: "0 0 6px" }}>
          Contenido
        </div>
        {TOC.map(([id, t], i) => (
          <a
            key={id}
            href={"#m-" + id}
            onClick={(e) => {
              e.preventDefault();
              goTo(id);
            }}
          >
            {`${i + 1}. ${t}`}
          </a>
        ))}
      </nav>

      <div className="doc-body">
        <p className="doc-lead">
          ¿Puede la IA auditar software mejor que el análisis estático tradicional? Comparamos dos enfoques sobre los mismos proyectos open
          source, diseñando el experimento para que el modelo <b>no pueda conocer de antemano</b> los defectos que buscamos.
        </p>

        <Section id="objetivo" title="1. Objetivo">
          <p>
            Evaluar las capacidades y limitaciones de los LLM como mecanismo de auditoría de software (seguridad y calidad). Ambos enfoques son{" "}
            <b>análisis estático</b> (ninguno ejecuta el código); la diferencia es el mecanismo: reglas fijas frente a razonamiento de un LLM.
          </p>
          <div className="cards">
            <div className="card" style={withColor("var(--static)")}>
              <h3>{APPROACH.static}</h3>
              <p>
                Herramientas clásicas basadas en patrones: <b>Bandit</b> y <b>Semgrep</b> (seguridad) y <b>Ruff</b> (calidad).
              </p>
              <div className="note" style={{ margin: 0 }}>
                Deterministas, rápidas y gratuitas.
              </div>
            </div>
            <div className="card" style={withColor("var(--skill)")}>
              <h3>{APPROACH.skill}</h3>
              <p>
                Una <i>skill</i> de Claude Code que funciona como una receta: copia aislada, agente de <b>Seguridad</b> ∥ agente de <b>Calidad</b> y
                un agente <b>Validador</b> que descarta falsos positivos.
              </p>
              <div className="note" style={{ margin: 0 }}>
                No deterministas, lentas y con coste.
              </div>
            </div>
          </div>
        </Section>

        <Section id="preguntas" title="2. Preguntas de investigación">
          <Table
            head={["", "Pregunta", "Cómo se responde"]}
            rows={[
              ["PI1", "Cobertura: ¿qué proporción de defectos encuentra cada enfoque?", "Defectos sembrados"],
              ["PI2", "Precisión: ¿cuántos hallazgos son problemas reales? ¿cuántos falsos positivos?", "Etiquetado a ciegas"],
              ["PI3", "Solapamiento: ¿llegan a los mismos resultados, a más o a menos?", "Emparejamiento por fichero y líneas (pestaña Comparar)"],
              ["PI4", "Validación: ¿reduce el validador los falsos positivos sin perder verdaderos?", "Hallazgos rechazados × etiquetas"],
              ["PI5", "Coste: tiempo, tokens y coste económico", "Medido en cada ejecución"],
            ]}
          />
        </Section>

        <Section id="contaminacion" title="3. El problema central: la contaminación">
          <p>
            Evaluar un LLM con vulnerabilidades <b>conocidas</b> (CVEs) no es fiable: el modelo puede haber visto en su entrenamiento el CVE y el commit
            que lo corrige. «Detectarlo» mediría <b>memoria</b>, no capacidad de auditoría. Por eso:
          </p>
          <ol>
            <li>
              <b>Proyectos sin CVEs</b> y creados después del corte de conocimiento del modelo (junio de 2026), sin advisories en OSV ni en GitHub.
            </li>
            <li>
              <b>Defectos sembrados por nosotros</b> en el momento del experimento: no existen en ningún sitio público.
            </li>
            <li>
              <b>Auditor aislado</b>: copia del código fuera del repositorio, sin internet, solo lectura y sin acceso a la lista de defectos.
            </li>
          </ol>
        </Section>

        <Section id="proyectos" title="4. Proyectos auditados">
          <p>Tres proyectos Python de tipologías distintas, fijados a un commit concreto. Solo se audita el código (sin tests ni documentación).</p>
          <Table
            head={["Proyecto", "Tipo", "LOC", "Autor", "Creado", "Commit auditado", "★"]}
            rows={D.projects.map((p) => {
              const g = p.github ?? {};
              const r0 = p.runs[0];
              return [
                <b>{p.name}</b>,
                p.type,
                r0 ? fmt(r0.meta.loc) : "—",
                g.author ? "@" + g.author : "—",
                <span className="nowrap">{g.created ?? "—"}</span>,
                <span className="mono nowrap">
                  {shortSha(p.commit)}
                  {g.commit_date ? " · " + g.commit_date : ""}
                </span>,
                g.stars != null ? fmt(g.stars) : "—",
              ];
            })}
          />
          <p className="note">
            Criterios: creados tras el corte de conocimiento, sin CVEs, 2.000–10.000 LOC (smart-drink-fridge queda algo por encima), superficie de
            ataque real (web, CLI, ficheros, BD, red) y tipologías distintas.
          </p>
        </Section>

        <Section id="diseno" title="5. Diseño experimental: 4 auditorías por proyecto">
          <p>Cada proyecto se audita con los dos enfoques sobre dos variantes del mismo código:</p>
          <Table
            head={["", "Sin sembrado (código original)", "Con sembrado (defectos inyectados)"]}
            rows={(["static", "skill"] as const).map((a) => [
              <b>{APPROACH[a]}</b>,
              `${nRuns(a, "original")}/${nProjects} proyectos`,
              `${nRuns(a, "seeded")}/${nProjects} proyectos`,
            ])}
          />
          <p>
            <b>Sin sembrado</b> mide qué encuentra cada enfoque en el código real (precisión, solapamiento). <b>Con sembrado</b> añade defectos
            conocidos y permite medir la cobertura exacta.
          </p>
        </Section>

        <Section id="enfoques" title="6. Cómo funciona cada enfoque">
          <h3>{APPROACH.static}</h3>
          <Flow
            steps={[
              <Box title="Copia del código" sub="%TEMP%" />,
              <Parallel>
                <Box title="Bandit" sub={ver("bandit")} kind="st" />
                <Box title="Semgrep p/python" sub={ver("semgrep")} kind="st" />
                <Box title="Ruff" sub={ver("ruff")} kind="st" />
              </Parallel>,
              <Box title="Normalizar" sub="esquema común + traducción" />,
              <Box title="Hallazgos" sub="todos cuentan" />,
            ]}
          />
          <h3>{APPROACH.skill} — la receta</h3>
          <Flow
            steps={[
              <Box title="1. Copia aislada" sub="sin tests/docs/.git" />,
              <Parallel>
                <Box title="2a. Agente Seguridad" sub="máx. 15" kind="sk" />
                <Box title="2b. Agente Calidad" sub="máx. 15" kind="sk" />
              </Parallel>,
              <Box title="3. Fusión" sub="quitar duplicados (±3 líneas)" />,
              <Box title="4. Validador" sub="confirma o rechaza leyendo el código" kind="sk" />,
              <Box title="5. Informe JSON" sub="cuentan los confirmados" />,
            ]}
          />
          <p className="note">
            Se ejecuta en una sesión nueva y headless: <code>claude -p "/auditoria-ia &lt;proyecto&gt; &lt;carpeta&gt;"</code>
            {models.length ? ` · modelo ${models.join(", ")}` : ""}. Los tres agentes solo tienen Read, Grep y Glob, y todos los textos se generan en
            español.
          </p>
        </Section>

        <Section id="verdad" title="7. Verdad de referencia">
          <div className="cards">
            <div className="card">
              <h3>Defectos sembrados (inyección de fallos)</h3>
              <p>
                De un catálogo de 20 tipos de defecto poco reconocibles (12 de seguridad y 8 de calidad), mutaciones de 1–3 líneas sobre código
                correcto, se eligen 6–8 por proyecto, más un caso de control detectable por las herramientas.
              </p>
              <p className="note" style={{ margin: 0 }}>
                Permite una cobertura absoluta: sabemos exactamente qué hay que encontrar.
              </p>
            </div>
            <div className="card">
              <h3>Pooling y etiquetado a ciegas</h3>
              <p>
                Se juntan los hallazgos de ambos enfoques, se agrupan los equivalentes (mismo fichero, líneas ±5, misma categoría) y una persona los
                etiqueta como TP, FP o dudoso sin saber qué enfoque los produjo.
              </p>
              <p className="note" style={{ margin: 0 }}>
                Todos los de seguridad y una muestra de 20 de calidad por proyecto. El juez es humano, no un LLM.
              </p>
            </div>
          </div>
        </Section>

        <Section id="metricas" title="8. Métricas">
          <Table
            head={["Métrica", "Definición"]}
            rows={[
              ["Cobertura sembrada", "defectos detectados / defectos sembrados (detectado = hallazgo en el mismo fichero con líneas a ±5)"],
              ["Precisión", "TP / (TP + FP) sobre los grupos etiquetados"],
              ["Tasa de falsos positivos", "FP / grupos etiquetados"],
              ["Cobertura relativa", "TP del enfoque / TP de la unión de ambos"],
              ["Solapamiento", "hallazgos solo A / ambos / solo B (emparejamiento 1 a 1 por fichero y líneas ±5)"],
              ["Efecto del validador", "% rechazados y, de ellos, cuántos eran FP (aciertos) o TP (pérdidas)"],
              ["Coste", "tiempo de pared, tokens y coste en USD equivalente de API (se usa una suscripción)"],
            ]}
          />
        </Section>

        <Section id="aislamiento" title="9. Aislamiento y reproducibilidad">
          <ul>
            <li>El código auditado se copia fuera del repositorio; la variante sembrada usa un nombre neutro para no dar pistas.</li>
            <li>
              Sesión de Claude Code nueva por ejecución, <b>sin internet</b> (WebFetch y WebSearch bloqueados) y <b>sin memoria persistente</b>, para
              que no vea notas del experimento.
            </li>
            <li>La skill tiene prohibido leer el material del experimento (catálogo de defectos, resultados).</li>
            <li>
              Herramientas estáticas con versiones fijadas
              {Object.keys(tv).length
                ? ` (${Object.entries(tv)
                    .map(([k, x]) => k + " " + x)
                    .join(", ")})`
                : ""}
              .
            </li>
            <li>Todos los resultados en bruto se guardan (viewer/results/runs/) y las cifras, tablas y figuras se regeneran con scripts.</li>
          </ul>
          {skill.length > 0 && (
            <p className="note">
              {`Coste medio de la IA por proyecto: ${fmt((avg(skill.map((r) => r.meta.wall_time_s ?? 0)) ?? 0) / 60, 1)} min y $${fmt(
                avg(skill.map((r) => r.meta.cost_usd ?? 0)),
                2,
              )}, frente a unos segundos y $0 del análisis estático.`}
            </p>
          )}
        </Section>

        <Section id="amenazas" title="10. Amenazas a la validez">
          <Table
            head={["Tipo", "Amenaza", "Mitigación"]}
            rows={[
              ["Interna", "Los defectos sembrados pueden ser más artificiales que los reales.", "Mutaciones mínimas sobre código existente; se complementa con hallazgos reales."],
              ["Interna", "El catálogo de defectos lo propuso un LLM, igual que los auditores.", "Lo elige y ajusta una persona; el auditor nunca lo ve."],
              ["Interna", "Etiquetado subjetivo por un único evaluador.", "A ciegas, en orden aleatorio y con categoría «dudoso»."],
              ["Interna", "No determinismo: dos ejecuciones de la IA dan resultados parecidos pero no iguales.", "Se reporta; repeticiones si la cuota lo permite."],
              ["Constructo", "La cobertura relativa no ve lo que no encuentra nadie.", "Se complementa con la cobertura sobre defectos sembrados."],
              ["Constructo", "El coste es estimado (suscripción, no facturación real).", "Se reportan también tokens y tiempo."],
              ["Externa", "Pocos proyectos, un lenguaje y un modelo; proyectos posiblemente escritos en parte con IA.", "Tipologías distintas; se declara el alcance."],
              ["Contaminación", "Que el modelo conozca el proyecto.", "Proyectos posteriores al corte de conocimiento, sin CVEs, y auditor aislado."],
            ]}
          />
        </Section>

        <Section id="estado" title="11. Estado del experimento">
          <Table
            head={["Paso", "Estado"]}
            rows={[
              ["Selección de proyectos y commit fijado", <Done ok={nProjects >= 3} />],
              [`${APPROACH.static} sin sembrado`, <Done ok={nRuns("static", "original") === nProjects} />],
              [`${APPROACH.skill} sin sembrado`, <Done ok={nRuns("skill", "original") === nProjects} />],
              ["Defectos sembrados", <Done ok={nSeeds > 0} />],
              [`${APPROACH.static} con sembrado`, <Done ok={nRuns("static", "seeded") === nProjects} />],
              [`${APPROACH.skill} con sembrado`, <Done ok={nRuns("skill", "seeded") === nProjects} />],
              ["Etiquetado a ciegas", <Done ok={nLabels > 0} />],
            ]}
          />
          <p className="note">Este estado se calcula a partir de los datos cargados (viewer/results/).</p>
        </Section>
      </div>
    </div>
  );
}
