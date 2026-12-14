import { D } from "../data/results";
import { APPROACH, TABS, VARIANTS } from "../lib/constants";
import { fmt, shortSha } from "../lib/format";
import { useViewer } from "../state/ViewerState";
import { ExtLink } from "./ui";

export function Header() {
  const { state, set, project: p, runs } = useViewer();
  const r0 = runs[0] ?? p.runs[0];
  return (
    <header className="app-header">
      <h1>
        Auditoría: {APPROACH.static} vs {APPROACH.skill}
      </h1>
      <select
        className="project-select"
        aria-label="Proyecto"
        value={state.project}
        onChange={(e) => set({ project: e.target.value, run: "", a: "", b: "", file: "" })}
      >
        {D.projects.map((x) => (
          <option key={x.name} value={x.name}>
            {`${x.name}  (${x.runs.length} auditorías)`}
          </option>
        ))}
      </select>
      <VariantSwitch />
      <div className="meta">
        {p.type} · <span className="mono">{shortSha(p.commit)}</span>
        {r0 ? ` · ${fmt(r0.meta.loc)} LOC` : ""} · <ExtLink href={p.repo}>repo</ExtLink>
      </div>
      <div style={{ marginLeft: "auto" }}>
        <ThemeToggle />
      </div>
    </header>
  );
}

/** Radio «Sin sembrado / Con sembrado» con el número de auditorías de cada variante. */
function VariantSwitch() {
  const { state, set, project: p } = useViewer();
  return (
    <div className="seg" role="radiogroup" aria-label="Variante del código">
      {VARIANTS.map(([id, label]) => {
        const n = p.runs.filter((r) => r.meta.variant === id).length;
        const on = state.variant === id;
        return (
          <label key={id} className={(on ? "on" : "") + (n ? "" : " off")} title={n ? `${n} auditorías` : "Aún sin auditorías"}>
            <input
              type="radio"
              name="variant"
              value={id}
              checked={on}
              onChange={() => set({ variant: id, run: "", a: "", b: "" })}
            />
            {`${label} (${n})`}
          </label>
        );
      })}
    </div>
  );
}

function ThemeToggle() {
  const toggle = () => {
    const root = document.documentElement;
    const cur = root.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    root.dataset.theme = cur === "dark" ? "light" : "dark";
  };
  return (
    <button onClick={toggle} title="Cambiar tema" aria-label="Cambiar tema">
      ◐
    </button>
  );
}

export function TabBar() {
  const { state, set } = useViewer();
  return (
    <nav className="app-tabs">
      {TABS.map(([id, label]) => (
        <button key={id} className={state.tab === id ? "active" : ""} onClick={() => set({ tab: id })}>
          {label}
        </button>
      ))}
    </nav>
  );
}
