/**
 * Plugin de Vite que hace que el visor "abrace" los datos del experimento sin copiarlos:
 * lee directamente viewer/results/ y viewer/projects/ y los expone como módulos virtuales.
 *
 *   virtual:audit/results  → results/index.json (lo genera scripts/build_results.py)
 *   virtual:audit/sources  → índice del código auditado: {proyecto: {variante: {fichero: () => import(...)}}}
 *                            · original = el clon de projects/<p>/ (según el scope de projects.yaml)
 *                            · seeded   = original + mutaciones de projects/seeds/<p>.yaml (si existe)
 *   virtual:audit/src/<n>  → texto de un fichero (se carga al abrirlo)
 *   virtual:audit/figures  → PNG de results/figures/ ({proyecto | "global": [{name, url}]})
 *   virtual:audit/seeds    → {proyecto: {id: {original, mutated}}} de projects/seeds/<p>.yaml (diff en «Defectos sembrados»)
 *   virtual:audit/slides   → presentation/slides/ (PNG + notas, de `npm run deck:slides`) y el .pptx
 *
 * En `npm run dev`, un cambio en results/, presentation/, projects/projects.yaml o projects/seeds/ invalida
 * los módulos y recarga la página. En `npm run build`, vite-plugin-singlefile lo incrusta todo.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative, resolve, sep } from "node:path";
import type { Plugin, ViteDevServer } from "vite";
import { parse as parseYaml } from "yaml";

const PREFIX = "virtual:audit/";
const RESOLVED = "\0" + PREFIX;

/** Mismos criterios que usaban los scripts de Python (common.EXCLUDE_DIRS y el antiguo collect_sources). */
const EXCLUDE_DIRS = new Set([".git", "tests", "test", "docs", "scripts", "__pycache__", ".venv"]);
const TEXT_EXT = new Set([
  ".py", ".pyi", ".js", ".mjs", ".ts", ".html", ".htm", ".css", ".json", ".toml", ".cfg", ".ini",
  ".yml", ".yaml", ".txt", ".sh", ".sql", ".xml", ".svg",
]);
const DOC_PREFIX = ["CHANGELOG", "HISTORY", "SECURITY", "LICENSE"];
const MAX_BYTES = 400_000;

interface ProjectDef {
  name: string;
  scope: string[];
}
interface Edit {
  original: string;
  mutated: string;
}
interface SeedDef extends Edit {
  id: string;
  file: string;
  /** Reemplazos adicionales en el mismo fichero (como en scripts/seed.py). */
  extra_edits?: Edit[];
}

const posix = (p: string) => p.split(sep).join("/");
/** Como `Path.read_text()` de Python (seed.py, build_results.py): saltos de línea universales → LF. */
const readText = (file: string) => readFileSync(file, "utf-8").replace(/\r\n?/g, "\n");
const readJson = <T>(file: string, fallback: T): T =>
  existsSync(file) ? (JSON.parse(readFileSync(file, "utf-8")) as T) : fallback;

function* walk(dir: string): Generator<string> {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (EXCLUDE_DIRS.has(e.name)) continue;
    const full = join(dir, e.name);
    if (e.isDirectory()) yield* walk(full);
    else if (e.isFile()) yield full;
  }
}

const globToRegExp = (g: string) =>
  new RegExp("^" + g.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$");

function isViewable(file: string): boolean {
  const ext = extname(file).toLowerCase();
  const name = file.split(sep).pop()!.toUpperCase();
  if (!TEXT_EXT.has(ext)) return false;
  if (ext !== ".py" && DOC_PREFIX.some((p) => name.startsWith(p))) return false;
  return statSync(file).size <= MAX_BYTES;
}

/** Ficheros del scope de un proyecto, con rutas relativas a la raíz del clon (como en los hallazgos). */
function scopeFiles(root: string, scope: string[]): string[] {
  const out = new Set<string>();
  for (const entry of scope) {
    if (entry.endsWith("/")) {
      const dir = join(root, entry.slice(0, -1));
      if (!existsSync(dir)) continue;
      for (const f of walk(dir)) if (isViewable(f)) out.add(posix(relative(root, f)));
    } else {
      const re = globToRegExp(entry);
      for (const e of readdirSync(root, { withFileTypes: true }))
        if (e.isFile() && re.test(e.name) && isViewable(join(root, e.name))) out.add(e.name);
    }
  }
  return [...out].sort();
}

type Catalog = { index: Record<string, Record<string, Record<string, number>>>; texts: string[] };

export function auditData(opts: { results: string; projects: string; presentation: string }): Plugin {
  const results = resolve(opts.results);
  const projects = resolve(opts.projects);
  const presentation = resolve(opts.presentation);
  const seedsDir = join(projects, "seeds");
  let catalog: Catalog | null = null;
  let server: ViteDevServer | undefined;
  const warn = (msg: string) => console.warn(`[audit-data] ${msg}`);

  function buildCatalog(): Catalog {
    const cat: Catalog = { index: {}, texts: [] };
    const doc = parseYaml(readFileSync(join(projects, "projects.yaml"), "utf-8")) as { projects: ProjectDef[] };
    for (const p of doc.projects) {
      const root = join(projects, p.name);
      if (!existsSync(root)) {
        warn(`no existe el clon ${posix(relative(process.cwd(), root))}: sin código para ${p.name}`);
        continue;
      }
      const original: Record<string, string> = {};
      for (const rel of scopeFiles(root, p.scope)) original[rel] = readText(join(root, rel));
      const variants: Record<string, Record<string, string>> = { original };

      const seedFile = join(seedsDir, `${p.name}.yaml`);
      if (existsSync(seedFile)) {
        const seeded = { ...original };
        const seeds = ((parseYaml(readFileSync(seedFile, "utf-8")) as { seeds?: SeedDef[] })?.seeds) ?? [];
        // Mismo orden que scripts/seed.py: cada semilla y luego sus extra_edits.
        for (const s of seeds)
          for (const [i, e] of [s, ...(s.extra_edits ?? [])].entries()) {
            const text = seeded[s.file];
            const n = text === undefined ? 0 : text.split(e.original).length - 1;
            if (n !== 1) {
              warn(`${p.name} ${s.id}${i ? ` (extra_edit ${i})` : ""}: "original" aparece ${n} veces en ${s.file}; no se aplica`);
              continue;
            }
            seeded[s.file] = text.replace(e.original, () => e.mutated);
          }
        variants.seeded = seeded;
      }

      for (const [variant, files] of Object.entries(variants)) {
        const idx: Record<string, number> = {};
        for (const [rel, text] of Object.entries(files)) idx[rel] = cat.texts.push(text) - 1;
        (cat.index[p.name] ??= {})[variant] = idx;
      }
    }
    return cat;
  }
  const getCatalog = () => (catalog ??= buildCatalog());

  function figuresModule(): string {
    const dir = join(results, "figures");
    const order = readJson<Record<string, string[]>>(join(dir, "manifest.json"), {});
    const groups: Record<string, string[]> = {};
    if (existsSync(dir))
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        if (!e.isDirectory()) continue;
        const pngs = readdirSync(join(dir, e.name))
          .filter((f) => f.toLowerCase().endsWith(".png"))
          .map((f) => `${e.name}/${f}`);
        const known = (order[e.name] ?? []).filter((f) => pngs.includes(f));
        groups[e.name] = [...known, ...pngs.filter((f) => !known.includes(f)).sort()];
      }
    const imports: string[] = [];
    const body = Object.entries(groups).map(([g, list]) => {
      const items = list.map((name) => {
        const v = `f${imports.length}`;
        imports.push(`import ${v} from ${JSON.stringify(posix(join(dir, name)))};`);
        return `{ name: ${JSON.stringify(name)}, url: ${v} }`;
      });
      return `${JSON.stringify(g)}: [${items.join(", ")}]`;
    });
    return `${imports.join("\n")}\nexport default { ${body.join(",\n")} };\n`;
  }

  function slidesModule(): string {
    const dir = join(presentation, "slides");
    const list = readJson<{ n: number; file: string; title: string; notes: string }[]>(join(dir, "slides.json"), []);
    const pptx = join(presentation, "audit-llm.pptx");
    const imports: string[] = [];
    const items = list
      .filter((s) => existsSync(join(dir, s.file)))
      .map((s, i) => {
        imports.push(`import s${i} from ${JSON.stringify(posix(join(dir, s.file)))};`);
        return `{ n: ${s.n}, title: ${JSON.stringify(s.title)}, notes: ${JSON.stringify(s.notes)}, url: s${i} }`;
      });
    // ?url: Vite lo trata como asset (en build, vite-plugin-singlefile lo incrusta como data:).
    if (existsSync(pptx)) imports.push(`import pptx from ${JSON.stringify(posix(pptx) + "?url")};`);
    return `${imports.join("\n")}\nexport default { pptx: ${existsSync(pptx) ? "pptx" : "null"}, slides: [${items.join(",\n")}] };\n`;
  }

  function invalidate() {
    catalog = null;
    if (!server) return;
    for (const mod of server.moduleGraph.idToModuleMap.values())
      if (mod.id?.startsWith(RESOLVED)) server.moduleGraph.invalidateModule(mod);
    server.ws.send({ type: "full-reload" });
  }

  return {
    name: "audit-llm:data",
    resolveId(id) {
      return id.startsWith(PREFIX) ? "\0" + id : undefined;
    },
    load(id) {
      if (!id.startsWith(RESOLVED)) return;
      const what = id.slice(RESOLVED.length);
      if (what === "results") {
        const file = join(results, "index.json");
        this.addWatchFile(file);
        const raw = existsSync(file) ? readFileSync(file, "utf-8") : '{"labels": {}, "projects": []}';
        return `export default JSON.parse(${JSON.stringify(raw)});`;
      }
      if (what === "sources") {
        const { index } = getCatalog();
        const lines = Object.entries(index).map(([p, vs]) =>
          `${JSON.stringify(p)}: {` +
          Object.entries(vs).map(([v, files]) =>
            `${JSON.stringify(v)}: {` +
            Object.entries(files).map(([f, n]) => `${JSON.stringify(f)}: () => import("${PREFIX}src/${n}")`).join(",") +
            "}").join(",") +
          "}");
        return `export default {${lines.join(",\n")}};`;
      }
      if (what.startsWith("src/")) {
        const text = getCatalog().texts[Number(what.slice(4))];
        return `export default ${JSON.stringify(text ?? null)};`;
      }
      if (what === "figures") return figuresModule();
      if (what === "slides") return slidesModule();
      if (what === "seeds") {
        const out: Record<string, Record<string, Edit>> = {};
        if (existsSync(seedsDir))
          for (const f of readdirSync(seedsDir).filter((x) => x.endsWith(".yaml"))) {
            const doc = parseYaml(readFileSync(join(seedsDir, f), "utf-8")) as { project?: string; seeds?: SeedDef[] };
            const name = doc?.project ?? f.replace(/\.yaml$/, "");
            for (const s of doc?.seeds ?? []) (out[name] ??= {})[s.id] = { original: s.original, mutated: s.mutated };
          }
        return `export default ${JSON.stringify(out)};`;
      }
    },
    configureServer(dev) {
      server = dev;
      dev.watcher.add([results, presentation, join(projects, "projects.yaml"), seedsDir]);
      const onFs = (file: string) => {
        const f = resolve(file);
        if (
          f.startsWith(results + sep) ||
          f.startsWith(join(presentation, "slides") + sep) ||
          f.startsWith(seedsDir + sep) ||
          f === join(projects, "projects.yaml")
        )
          invalidate();
      };
      dev.watcher.on("change", onFs);
      dev.watcher.on("add", onFs);
      dev.watcher.on("unlink", onFs);
    },
  };
}
