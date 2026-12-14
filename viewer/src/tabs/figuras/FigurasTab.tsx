import { Empty, Note } from "../../components/ui";
import { figures } from "../../data/results";
import { useViewer } from "../../state/ViewerState";
import "./figuras.css";

/**
 * Abre una figura a tamaño completo en otra pestaña. En el visor compilado las imágenes van
 * incrustadas (data:), y los navegadores no abren data: como página: se pasa por un blob.
 */
function openFull(url: string) {
  fetch(url)
    .then((r) => r.blob())
    .then((b) => window.open(URL.createObjectURL(b), "_blank", "noopener"))
    .catch(() => window.open(url, "_blank", "noopener"));
}

/** PNG generados por scripts/make_figures.py (results/figures/). */
export function FigurasTab() {
  const { project: p } = useViewer();
  const all = figures();
  const list = [...(all[p.name] ?? []), ...(all.global ?? [])];
  if (!list.length) return <Empty>No hay figuras. Ejecuta scripts/make_figures.py.</Empty>;
  return (
    <>
      <Note>PNG listos para la presentación (viewer/results/figures/). Clic para abrir a tamaño completo.</Note>
      <div className="figs">
        {list.map((f) => (
          <figure key={f.name}>
            <a
              href={f.url}
              onClick={(e) => {
                e.preventDefault();
                openFull(f.url);
              }}
            >
              <img src={f.url} alt={f.name} loading="lazy" />
            </a>
            <figcaption>{f.name}</figcaption>
          </figure>
        ))}
      </div>
    </>
  );
}
