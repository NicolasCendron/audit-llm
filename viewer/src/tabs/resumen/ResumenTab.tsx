import { Note } from "../../components/ui";
import { useViewer } from "../../state/ViewerState";
import { ProjectCard } from "./ProjectCard";
import { RunCard } from "./RunCard";
import "./resumen.css";

export function ResumenTab() {
  const { project, runs } = useViewer();
  return (
    <>
      <ProjectCard project={project} run={runs[0] ?? project.runs[0]} />
      <Note>Cada tarjeta es una auditoría (ejecución). En la Skill solo cuentan los hallazgos confirmados por el validador.</Note>
      <div className="cards">
        {runs.map((r) => (
          <RunCard key={r.meta.run_id} run={r} />
        ))}
      </div>
    </>
  );
}
