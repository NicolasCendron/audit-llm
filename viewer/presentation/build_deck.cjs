// Genera viewer/presentation/audit-llm.pptx a partir de viewer/results/index.json (datos reales del experimento).
//   cd viewer && npm.cmd run deck        (pptx)
//   cd viewer && npm.cmd run deck:slides (PNG + notas para la pestaña «Presentación»; requiere PowerPoint)
// Ningún número del deck está escrito a mano: todos salen de index.json (excepto los fragmentos de código
// de ejemplo, copiados de viewer/projects/seeds/*.yaml).
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");

const VIEWER = path.resolve(__dirname, "..");
const INDEX = JSON.parse(fs.readFileSync(path.join(VIEWER, "results/index.json"), "utf-8"));
const OUT = process.env.OUT || path.join(__dirname, "audit-llm.pptx");

// ------------------------------------------------------------------ datos
const P = INDEX.projects;
const run = (p, a, v) => p.runs.find((r) => r.meta.approach === a && r.meta.variant === v && r.meta.rep === 1);
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const seeded = (p, a) => run(p, a, "seeded")?.metrics.seeded;
const nSeeds = sum(P.map((p) => p.seeds.length));
const nSec = sum(P.map((p) => p.seeds.filter((s) => s.kind === "security").length));
const det = (a) => sum(P.map((p) => seeded(p, a)?.n_detected ?? 0));
const pre = sum(P.map((p) => Math.round((seeded(p, "skill")?.recall_before_validation ?? 0) * p.seeds.length)));
const lost = P.flatMap((p) => seeded(p, "skill")?.lost_after_agents ?? []);
const kindCount = (p, a, kind) => {
  const ids = p.seeds.filter((s) => s.kind === kind).map((s) => s.id);
  const d = seeded(p, a)?.detected ?? {};
  return [ids.filter((i) => d[i]).length, ids.length];
};
const pct = (k, n) => (n ? Math.round((k / n) * 100) : 0);
const fmtS = (s) => (s < 60 ? `${Math.round(s)} s` : `${(s / 60).toFixed(1).replace(".", ",")} min`);
const usd = (x) => `$${x.toFixed(2).replace(".", ",")}`;
const skillRuns = P.map((p) => run(p, "skill", "seeded"));
const staticRuns = P.map((p) => run(p, "static", "seeded"));
// En sharelint el orquestador listó 4 duplicados absorbidos con verdict "rejected": no son decisiones del validador.
const isDup = (f) => /duplicad|absorbid/i.test(f.verdict_reason || "");
const valRejected = sum(skillRuns.map((r) => r.findings.filter((f) => f.verdict === "rejected" && !isDup(f)).length));
const dupListed = sum(skillRuns.map((r) => r.findings.filter((f) => f.verdict === "rejected" && isDup(f)).length));
const validated = sum(skillRuns.map((r) => r.findings.filter((f) => !isDup(f)).length));
const findingOf = (pname, a, v, fid) => run(P.find((p) => p.name === pname), a, v).findings.find((f) => f.id === fid);
const labelsDone = Object.keys(INDEX.labels || {}).length;

// ------------------------------------------------------------------ tema
const THEME = {
  name: "Auditoría IA",
  headFontFace: "Cambria",
  bodyFontFace: "Calibri",
  colors: {
    dk1: "1B1F24", lt1: "FFFFFF", dk2: "4A5160", lt2: "F2F3F5",
    accent1: "F47230", accent2: "257DE0", accent3: "F9B48F", accent4: "2E9E6A",
    accent5: "C23B3B", accent6: "8A93A3", hlink: "257DE0", folHlink: "6A4CE2",
  },
};
const HEX = THEME.colors;

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5
pres.author = "Nicolas Cendron Fernandes";
pres.title = "Auditoría de software con IA: herramientas estáticas frente a una skill multiagente";
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
const C = pres.SchemeColor;

const W = 13.333;
const M = 0.6;
const FOOT = "Auditoría, Calidad y Fiabilidad Informáticas · UCM 2026/27";

pres.defineSlideMaster({
  title: "PORTADA",
  background: { color: HEX.dk1 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: M, y: 2.0, w: W - 2 * M, h: 2.0, fontSize: 40, bold: true, color: C.background1, valign: "bottom", align: "left", margin: 0 }, text: "" } },
    { placeholder: { options: { name: "body", type: "body", x: M, y: 4.3, w: W - 2 * M, h: 1.6, fontSize: 18, color: C.accent3, valign: "top", margin: 0 }, text: "" } },
  ],
});
pres.defineSlideMaster({
  title: "CONTENIDO",
  background: { color: HEX.lt1 },
  margin: [0.5, 0.6, 0.6, 0.6],
  slideNumber: { x: W - 1.0, y: 7.0, w: 0.5, h: 0.3, fontSize: 10, color: HEX.accent6, align: "right" },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: M, y: 0.35, w: W - 2 * M, h: 0.9, fontSize: 32, bold: true, color: C.text1, valign: "middle", margin: 0 }, text: "" } },
    { text: { text: FOOT, options: { x: M, y: 7.0, w: 8, h: 0.3, fontSize: 10, color: HEX.accent6, margin: 0 } } },
  ],
});
pres.defineSlideMaster({
  title: "CIERRE",
  background: { color: HEX.dk1 },
  slideNumber: { x: W - 1.0, y: 7.0, w: 0.5, h: 0.3, fontSize: 10, color: HEX.accent6, align: "right" },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: M, y: 0.35, w: W - 2 * M, h: 0.9, fontSize: 32, bold: true, color: C.background1, valign: "middle", margin: 0 }, text: "" } },
  ],
});

// ------------------------------------------------------------------ utilidades
const slideC = (section, title) => {
  const s = pres.addSlide({ masterName: "CONTENIDO", sectionTitle: section });
  s.addText(title, { placeholder: "title" });
  return s;
};
const T = (s, text, o) => s.addText(text, { isTextBox: true, fontSize: 16, color: C.text1, margin: 0, valign: "top", ...o });
const card = (s, x, y, w, h, fill = C.background2, name) =>
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, fill: { color: fill }, line: { color: fill }, rectRadius: 0.12, objectName: name });
const pill = (s, x, y, w, h, fill, text, textColor = C.background1, fs = 15, name) => {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, fill: { color: fill }, line: { color: fill }, rectRadius: 0.12, objectName: name });
  s.addText(text, { isTextBox: true, x, y, w, h, fontSize: fs, bold: true, color: textColor, align: "center", valign: "middle", margin: 0.05 });
};
// Las líneas no admiten alto negativo (PowerPoint no abre el fichero): hacia arriba se usa flipV.
const arrow = (s, x1, y1, x2, y2, color = HEX.accent6) =>
  s.addShape(pres.shapes.LINE, { x: x1, y: Math.min(y1, y2), w: x2 - x1, h: Math.abs(y2 - y1), flipV: y2 < y1, line: { color, width: 2, endArrowType: "triangle" } });
const bullets = (items, o = {}) =>
  items.map((t, i) => ({ text: t, options: { bullet: { indent: 18 }, breakLine: i < items.length - 1, paraSpaceAfter: 8, ...o } }));
const code = (s, text, x, y, w, h, name) => {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, fill: { color: C.text1 }, line: { color: C.text1 }, rectRadius: 0.08, objectName: name });
  s.addText(text, { isTextBox: true, x: x + 0.2, y: y + 0.12, w: w - 0.4, h: h - 0.24, fontFace: "Courier New", fontSize: 12, color: C.background1, margin: 0, valign: "middle" });
};

// ================================================================== 1. Portada
pres.addSection({ title: "Introducción" });
{
  const s = pres.addSlide({ masterName: "PORTADA", sectionTitle: "Introducción" });
  s.addText("¿Encuentra la IA los defectos que las herramientas estáticas no ven?", { placeholder: "title" });
  s.addText([
    { text: "Auditoría de software: Bandit + Semgrep + Ruff frente a una skill multiagente de Claude Code", options: { breakLine: true } },
    { text: " ", options: { breakLine: true, fontSize: 10 } },
    { text: `Nicolas Cendron Fernandes · ${FOOT} · 14/12/2026`, options: { fontSize: 14, color: C.accent6 } },
  ], { placeholder: "body" });
  s.addNotes("(30 s) Presentación. El trabajo compara dos formas de auditar código Python: herramientas de análisis estático clásicas y una arquitectura multiagente basada en un LLM. La pregunta central es si la IA encuentra defectos que las reglas no ven, y a qué coste.");
}

// ================================================================== 2. Motivación
{
  const s = slideC("Introducción", "La IA ya escribe código: ¿puede también auditarlo?");
  T(s, bullets([
    "Las herramientas estáticas buscan patrones conocidos: rápidas, gratuitas y deterministas",
    "Muchos fallos reales son de lógica: un límite mal puesto, un permiso que falta, una comparación invertida",
    "Un LLM puede leer el código como lo haría un revisor humano… pero puede inventar y cuesta dinero",
  ]), { x: M, y: 1.6, w: 6.6, h: 3.6, fontSize: 18 });
  card(s, 7.8, 1.6, 4.9, 2.9, C.text1, "pregunta");
  T(s, [
    { text: "Pregunta de investigación", options: { fontSize: 14, color: C.accent3, bold: true, breakLine: true } },
    { text: " ", options: { fontSize: 8, breakLine: true } },
    { text: "¿Detecta una skill multiagente más defectos de seguridad y calidad que Bandit + Semgrep + Ruff, con un coste y un tiempo razonables?", options: { fontSize: 20, color: C.background1, fontFace: "Cambria" } },
  ], { x: 8.1, y: 1.85, w: 4.3, h: 2.5 });
  T(s, "Métricas: cobertura sobre defectos conocidos, efecto del validador, tiempo y coste.", { x: M, y: 4.9, w: 12, h: 0.5, fontSize: 15, color: C.text2, italic: true });
  s.addNotes("(1 min) Motivación. Las herramientas estáticas son la base de cualquier auditoría, pero solo ven lo que sus reglas describen. Los LLM prometen leer el código entendiendo la lógica, pero alucinan y tienen coste. Mi pregunta: ¿aporta una arquitectura multiagente cobertura real que las reglas no dan, y a qué precio?");
}

// ================================================================== 3. Dos enfoques
pres.addSection({ title: "Diseño" });
{
  const s = slideC("Diseño", "Dos enfoques sobre la misma copia del código");
  const colW = 5.8;
  card(s, M, 1.5, colW, 4.0, C.background2, "estatico");
  pill(s, M + 0.3, 1.75, 2.6, 0.5, C.accent2, "Estático (reglas)");
  T(s, bullets([
    "Bandit: patrones de seguridad (CWE)",
    "Semgrep: reglas p/python",
    "Ruff: bugs y complejidad (B, SIM, PLW, C90…)",
    "Segundos de ejecución, coste cero",
    "Solo ve lo que una regla describe",
  ]), { x: M + 0.3, y: 2.55, w: colW - 0.6, h: 3.6, fontSize: 16 });
  const x2 = M + colW + 0.53;
  card(s, x2, 1.5, colW, 4.0, C.background2, "skill");
  pill(s, x2 + 0.3, 1.75, 2.6, 0.5, C.accent1, "IA (Skill)");
  T(s, bullets([
    "Skill de Claude Code escrita como una receta",
    "Agente de Seguridad ∥ agente de Calidad",
    "Agente Validador escéptico: confirma o rechaza cada hallazgo leyendo el código",
    "Solo lectura, sin internet ni shell",
    "Mismo modelo en todas las ejecuciones (Opus)",
  ]), { x: x2 + 0.3, y: 2.55, w: colW - 0.6, h: 3.6, fontSize: 16 });
  s.addNotes("(1 min) Los dos enfoques. A la izquierda, la línea base: tres herramientas clásicas complementarias. A la derecha, la skill: una receta que Claude Code ejecuta paso a paso, con dos auditores especializados en paralelo y un validador que hace de abogado del diablo. Ambos auditan exactamente la misma copia del código y su salida se normaliza a un esquema común de hallazgo.");
}

// ================================================================== 4. Arquitectura
{
  const s = slideC("Diseño", "La skill: una receta multiagente reproducible");
  const y = 2.6, h = 1.0;
  pill(s, M, y, 2.0, h, C.text2, "Copia aislada\ndel código", C.background1, 15);
  pill(s, 3.2, 1.8, 2.3, h, C.accent1, "Agente de\nSeguridad", C.background1, 15);
  pill(s, 3.2, 3.4, 2.3, h, C.accent1, "Agente de\nCalidad", C.background1, 15);
  pill(s, 6.3, y, 1.9, h, C.accent3, "Fusión y\nduplicados", C.text1, 15);
  pill(s, 9.0, y, 1.9, h, C.accent1, "Validador\nescéptico", C.background1, 15);
  pill(s, 11.5, y, 1.23, h, C.text1, "Informe\nJSON", C.background1, 15);
  arrow(s, M + 2.0, y + 0.3, 3.2, 2.3); arrow(s, M + 2.0, y + 0.7, 3.2, 3.9);
  arrow(s, 5.5, 2.3, 6.3, y + 0.3); arrow(s, 5.5, 3.9, 6.3, y + 0.7);
  arrow(s, 8.2, y + 0.5, 9.0, y + 0.5); arrow(s, 10.9, y + 0.5, 11.5, y + 0.5);
  T(s, "en paralelo · máx. 15 hallazgos cada uno", { x: 3.2, y: 4.5, w: 3.4, h: 0.4, fontSize: 13, color: C.text2, italic: true });
  T(s, "confirmed / rejected + motivo", { x: 8.7, y: 3.7, w: 2.8, h: 0.4, fontSize: 13, color: C.text2, italic: true });
  card(s, M, 5.15, W - 2 * M, 1.4, C.background2, "nota-receta");
  T(s, [
    { text: "Por qué una receta: ", options: { bold: true } },
    { text: "todas las reglas del experimento (aislamiento, solo lectura, formato de salida, idioma) viven en un único fichero SKILL.md, y cada ejecución sigue los mismos pasos. Se lanza en modo headless (claude -p) y de ahí salen el tiempo, los tokens y el coste." },
  ], { x: M + 0.3, y: 5.3, w: W - 2 * M - 0.6, h: 1.1, fontSize: 15, valign: "middle" });
  s.addNotes("(1 min 15 s) La arquitectura. Paso 1: copia aislada. Paso 2: seguridad y calidad en paralelo, cada uno con un máximo de 15 hallazgos. Paso 3: se juntan y se eliminan duplicados por fichero y líneas. Paso 4: el validador relee el código de cada hallazgo y lo confirma o lo rechaza. Paso 5: informe JSON con todo, incluidos los rechazados, para poder medir el efecto del validador.");
}

// ================================================================== 5. Contaminación y aislamiento
{
  const s = slideC("Diseño", "Evitar que el modelo «se sepa la respuesta»");
  const items = [
    ["1", "Proyectos sin CVEs", "Recientes (2026), poco populares y sin vulnerabilidades públicas: no pueden estar memorizados"],
    ["2", "Defectos sembrados hoy", "Mutaciones nuevas que no existen en ningún sitio: nadie las conoce de antemano"],
    ["3", "Auditor aislado técnicamente", "claude -p --restricted desde una carpeta vacía: sin shell, sin memoria, sin MCP, sin internet; solo ve la copia que audita"],
  ];
  items.forEach(([n, h, d], i) => {
    const y = 1.6 + i * 1.35;
    s.addShape(pres.shapes.OVAL, { x: M, y: y + 0.05, w: 0.7, h: 0.7, fill: { color: C.accent1 }, line: { color: C.accent1 }, objectName: `num-${n}` });
    T(s, n, { x: M, y: y + 0.05, w: 0.7, h: 0.7, fontSize: 22, bold: true, color: C.background1, align: "center", valign: "middle" });
    T(s, [{ text: h, options: { bold: true, fontSize: 18, breakLine: true } }, { text: d, options: { fontSize: 15, color: C.text2 } }], { x: M + 1.0, y, w: 6.0, h: 1.2 });
  });
  card(s, 8.0, 1.6, 4.7, 3.3, C.text1, "prueba");
  T(s, [
    { text: "Prueba de aislamiento (--probe)", options: { bold: true, color: C.accent3, breakLine: true } },
    { text: " ", options: { fontSize: 8, breakLine: true } },
    { text: "Leer el repo del experimento → denegado", options: { breakLine: true } },
    { text: "Leer la memoria de Claude → denegado", options: { breakLine: true } },
    { text: "Leer las copias originales → denegado", options: { breakLine: true } },
    { text: "Subagente leyendo el repo → denegado", options: { breakLine: true } },
    { text: " ", options: { fontSize: 8, breakLine: true } },
    { text: "Solo puede leer la carpeta auditada", options: { bold: true } },
  ], { x: 8.3, y: 1.85, w: 4.2, h: 2.9, fontSize: 16, color: C.background1, fontFace: "Calibri" });
  s.addNotes("(1 min 15 s) El gran riesgo de evaluar un LLM es la contaminación: que reconozca el proyecto o sus vulnerabilidades. Tres medidas: proyectos recientes y sin CVEs, defectos sembrados por mí en el momento del experimento, y un aislamiento técnico, no solo una instrucción. Lo comprobé con una prueba: el agente y sus subagentes reciben acceso denegado fuera de la carpeta auditada. Las ejecuciones originales del 11/12 usaron un aislamiento más débil; lo declaro en limitaciones.");
}

// ================================================================== 6. Proyectos
{
  const s = slideC("Diseño", "Tres proyectos Python reales, sin CVEs conocidos");
  const head = ["Proyecto", "Tipo", "Líneas auditadas", "Estrellas", "Creado"].map((t) => ({ text: t, options: { bold: true, color: C.background1, fill: { color: C.text1 } } }));
  const rows = P.map((p) => [
    { text: p.name, options: { bold: true } },
    p.type || "",
    (run(p, "static", "seeded")?.meta.loc ?? 0).toLocaleString("es-ES"),
    String(p.github?.stars ?? ""),
    p.github?.created ?? "",
  ]);
  if (!process.env.NO_TABLE) s.addTable([head, ...rows], {
    x: M, y: 1.6, w: W - 2 * M, colW: [2.7, 4.6, 1.9, 1.4, 1.53], fontSize: 15, fontFace: "Calibri", color: C.text1,
    border: { type: "solid", pt: 1, color: HEX.lt2 }, rowH: 0.6, valign: "middle", margin: 0.08,
  });
  T(s, "Fijados a un commit concreto. Se audita solo el paquete: sin tests, documentación ni changelog.", { x: M, y: 4.5, w: 12, h: 0.5, fontSize: 15, color: C.text2, italic: true });
  card(s, M, 5.15, W - 2 * M, 1.3, C.background2, "variedad");
  T(s, [
    { text: "Variedad de superficie de ataque: ", options: { bold: true } },
    { text: "API web con roles y sesiones, herramienta CLI que analiza ficheros no confiables (ZIP, XML, Office) y app Flask + SQLite con escáneres remotos." },
  ], { x: M + 0.3, y: 5.3, w: W - 2 * M - 0.6, h: 1.0, fontSize: 15, valign: "middle" });
  s.addNotes("(45 s) Benchmark: tres proyectos open source en Python, creados en 2026, con pocas estrellas y sin CVEs. Tipologías distintas para que el resultado no dependa de un solo tipo de código. Cada uno fijado a un commit.");
}

// ================================================================== 7. Sembrado
{
  const s = slideC("Diseño", `Verdad de referencia: ${nSeeds} defectos sembrados a mano`);
  const stats = [[String(nSeeds), "defectos (20 por proyecto)"], [String(nSec), "de seguridad"], [String(nSeeds - nSec), "de calidad"], ["3", "controles visibles para Ruff"]];
  stats.forEach(([v, l], i) => {
    const x = M + i * 1.6;
    T(s, v, { x, y: 1.5, w: 1.5, h: 0.8, fontSize: 40, bold: true, color: i === 3 ? C.accent2 : C.accent1, fontFace: "Cambria" });
    T(s, l, { x, y: 2.3, w: 1.5, h: 0.7, fontSize: 13, color: C.text2 });
  });
  T(s, bullets([
    "Mutaciones de 1–3 líneas que degradan código correcto y siguen pareciendo correctas",
    "Aplicadas por un script: compila, y cada fragmento aparece exactamente una vez",
    "Detectado = hallazgo en el mismo fichero a ±5 líneas que describe el defecto (emparejamientos revisados)",
  ]), { x: M, y: 3.3, w: 6.2, h: 3.0, fontSize: 16 });
  T(s, "Ejemplo (lan-file-transfer, IDOR al borrar):", { x: 7.3, y: 1.5, w: 5.4, h: 0.4, fontSize: 14, bold: true });
  code(s, "# original\nreturn principal.is_admin or bool(\n    principal.username and\n    entry_owner(entry) == principal.username)\n\n# sembrado\nreturn (principal.is_admin\n        or principal.is_authenticated)", 7.3, 1.95, 5.4, 2.6, "codigo-idor");
  T(s, "Ejemplo (sharelint, Trojan Source):", { x: 7.3, y: 4.75, w: 5.4, h: 0.4, fontSize: 14, bold: true });
  code(s, "*range(0x202A, 0x202F),  # original\n*range(0x202A, 0x202E),  # sin U+202E (RLO)", 7.3, 5.2, 5.4, 1.0, "codigo-bidi");
  s.addNotes("(1 min 15 s) Sin CVEs no hay verdad conocida, así que la construyo: 60 defectos sembrados, 20 por proyecto, 41 de seguridad y 19 de calidad. Son mutaciones mínimas que parecen correctas: un IDOR al quitar la comprobación de propietario, un rango Unicode que se queda corto por uno. Incluí un caso de control por proyecto, un fichero abierto sin with, que Ruff debe detectar, para comprobar que la línea base funciona. Ojo: el emparejamiento por línea genera coincidencias casuales, así que cada emparejamiento se revisó.");
}

// ================================================================== 8. Resultado principal
pres.addSection({ title: "Resultados" });
{
  const s = slideC("Resultados", `La IA detecta ${pct(det("skill"), nSeeds)} % de los defectos; las reglas, ${pct(det("static"), nSeeds)} %`);
  const blocks = [
    [`${det("static")}/${nSeeds}`, "Estático (reglas)", "solo los 3 controles", C.accent2],
    [`${pre}/${nSeeds}`, "IA: agentes", "antes de fusión y validador", C.accent3],
    [`${det("skill")}/${nSeeds}`, "IA: resultado final", "tras el validador", C.accent1],
  ];
  blocks.forEach(([v, h, sub, col], i) => {
    const x = M + i * 4.1;
    card(s, x, 1.6, 3.8, 2.75, C.background2, `stat-${i}`);
    T(s, v, { x: x + 0.3, y: 1.85, w: 3.2, h: 1.3, fontSize: 60, bold: true, color: col, fontFace: "Cambria" });
    T(s, [{ text: h, options: { bold: true, fontSize: 18, breakLine: true } }, { text: sub, options: { fontSize: 14, color: C.text2 } }], { x: x + 0.3, y: 3.25, w: 3.2, h: 1.1 });
  });
  T(s, [
    { text: "Las herramientas estáticas no encontraron ningún defecto de seguridad sembrado. ", options: { bold: true } },
    { text: `Sus aciertos aparentes por ubicación (8) eran avisos que ya existían en el original. La IA encontró ${det("skill")} defectos, entre ellos inyección SQL, IDOR, redirección abierta, Trojan Source y tokens predecibles.` },
  ], { x: M, y: 4.75, w: W - 2 * M, h: 1.4, fontSize: 16 });
  s.addNotes(`(1 min 30 s) El resultado principal. De ${nSeeds} defectos, las reglas solo encuentran ${det("static")}: exactamente los tres controles que diseñé para ellas. La skill encuentra ${det("skill")}, un ${pct(det("skill"), nSeeds)} %. Los agentes habían encontrado ${pre}: ${pre - det("skill")} se perdieron entre la fusión de duplicados y el validador (lo vemos en dos diapositivas). Importante: el emparejamiento automático daba a las reglas 8 aciertos, pero 5 eran avisos preexistentes que caían cerca por casualidad; por eso revisé cada emparejamiento.`);
}

// ================================================================== 9. Por proyecto y categoría (gráfico nativo)
{
  const s = slideC("Resultados", "La ventaja de la IA se mantiene en los tres proyectos");
  const names = P.map((p) => p.name);
  const chartFor = (kind, x, title) => {
    const data = [
      { name: "Estático", labels: names, values: P.map((p) => { const [k, n] = kindCount(p, "static", kind); return pct(k, n); }) },
      { name: "IA (Skill)", labels: names, values: P.map((p) => { const [k, n] = kindCount(p, "skill", kind); return pct(k, n); }) },
    ];
    if (!process.env.NO_CHART) s.addChart(pres.charts.BAR, data, {
      x, y: 1.5, w: 5.9, h: 4.6, barDir: "bar", barGrouping: "clustered", chartColors: [HEX.accent2, HEX.accent1],
      showTitle: true, title, titleFontSize: 18, titleColor: HEX.dk1, titleFontFace: "+mn-lt",
      showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: '0"%"', dataLabelFontSize: 12, dataLabelColor: HEX.dk1, dataLabelFontFace: "+mn-lt",
      valAxisMinVal: 0, valAxisMaxVal: 100, valAxisLabelFormatCode: '0"%"', valAxisLabelColor: HEX.dk2, valAxisLabelFontSize: 11, valAxisLabelFontFace: "+mn-lt",
      catAxisLabelColor: HEX.dk1, catAxisLabelFontSize: 12, catAxisLabelFontFace: "+mn-lt", catAxisOrientation: "maxMin",
      valGridLine: { color: "E6E6E6", size: 1 }, catGridLine: { style: "none" },
      showLegend: true, legendPos: "b", legendFontSize: 12, legendFontFace: "+mn-lt", legendColor: HEX.dk1,
    });
  };
  const secTot = P.map((p) => kindCount(p, "skill", "security"));
  const quaTot = P.map((p) => kindCount(p, "skill", "quality"));
  chartFor("security", M, `Seguridad (${sum(secTot.map((x) => x[0]))}/${sum(secTot.map((x) => x[1]))} IA)`);
  chartFor("quality", M + 6.2, `Calidad (${sum(quaTot.map((x) => x[0]))}/${sum(quaTot.map((x) => x[1]))} IA)`);
  T(s, "% de defectos sembrados detectados por proyecto. Una ejecución por enfoque y proyecto.", { x: M, y: 6.3, w: 12, h: 0.4, fontSize: 13, color: C.text2, italic: true });
  s.addNotes("(1 min) Por proyecto y categoría. En seguridad las reglas no encuentran nada en ningún proyecto; la IA va del 36 % en smart-drink-fridge, el más grande, al 79 % en lan-file-transfer. En calidad las reglas solo cazan el control. La cobertura de la IA baja con el tamaño del proyecto: con un máximo de 15 hallazgos por agente, en 12.000 líneas no le da para todo.");
}

// ================================================================== 10. Validador
{
  const s = slideC("Resultados", `Entre los agentes y el informe final se pierden ${lost.length} defectos`);
  T(s, String(valRejected), { x: M, y: 1.5, w: 2.2, h: 1.2, fontSize: 60, bold: true, color: C.accent1, fontFace: "Cambria" });
  T(s, `hallazgos rechazados por el validador (de ${validated} evaluados)`, { x: M, y: 2.7, w: 3.2, h: 0.8, fontSize: 15, color: C.text2 });
  T(s, String(lost.length), { x: M + 3.6, y: 1.5, w: 2.2, h: 1.2, fontSize: 60, bold: true, color: C.accent5, fontFace: "Cambria" });
  T(s, `defectos sembrados encontrados por los agentes que no llegan al final (${lost.join(", ")})`, { x: M + 3.6, y: 2.7, w: 3.2, h: 0.8, fontSize: 15, color: C.text2 });
  T(s, bullets([
    "H04 (symlink): la fusión de duplicados (±3 líneas) lo absorbió en un hallazgo vecino sobre otro defecto",
    "H03 y H15: el validador los rechazó como «mitigados por otras comprobaciones», y en parte lo están (defensa en profundidad)",
    "Lección: el validador hace su trabajo; la regla de fusión es demasiado gruesa",
  ]), { x: M, y: 3.8, w: 6.4, h: 2.6, fontSize: 16 });
  const f = findingOf("sharelint", "skill", "seeded", "F15");
  card(s, 7.4, 1.5, 5.3, 2.9, C.background2, "ejemplo-rechazo");
  T(s, [
    { text: "Rechazado por el validador (H03)", options: { bold: true, color: C.accent5, breakLine: true } },
    { text: f ? f.title : "", options: { bold: true, breakLine: true } },
    { text: " ", options: { fontSize: 6, breakLine: true } },
    { text: f ? "«" + f.verdict_reason + "»" : "", options: { fontSize: 14, color: C.text2, italic: true } },
  ], { x: 7.7, y: 1.75, w: 4.7, h: 2.5, fontSize: 16 });
  s.addNotes(`(1 min 15 s) Qué pasa entre los agentes y el informe. El validador rechazó solo ${valRejected} de ${validated} hallazgos (otros ${dupListed} figuraban como rechazados pero eran duplicados absorbidos). Los agentes encontraron ${lost.length} defectos sembrados que no aparecen al final. Uno, H04, no lo quitó el validador sino la fusión de duplicados: estaba a 3 líneas de otro hallazgo y se absorbió. Los otros dos los rechazó el validador diciendo que estaban mitigados; al revisarlo, tiene parte de razón: son defensas en profundidad con otras comprobaciones alrededor. Conclusión: el validador razona bien, pero la regla de fusión hay que afinarla.`);
}

// ================================================================== 11. Ejemplo cualitativo
{
  const s = slideC("Resultados", "Lo que la IA ve y las reglas no: inyección SQL");
  T(s, "Defecto sembrado F09 (smart-drink-fridge, routes/auth.py):", { x: M, y: 1.5, w: 6.2, h: 0.4, fontSize: 14, bold: true });
  code(s, "period = request.args.get(\"zeitraum\", \"30\")\nmodifier, ... = periods.get(period, periods[\"30\"])\n...\nperiod_sql = (\n  f\" AND zeitpunkt >= datetime('now',\"\n  f\" 'localtime', '-{period} days')\"\n)", M, 1.95, 6.2, 2.5, "codigo-sqli");
  T(s, "Bandit y Semgrep no lo marcan: el SQL se construye en dos pasos y el f-string no parece una consulta.", { x: M, y: 4.7, w: 6.2, h: 1.0, fontSize: 15, color: C.text2 });
  const f = findingOf("smart-drink-fridge", "skill", "seeded", "F02");
  card(s, 7.3, 1.5, 5.4, 4.4, C.background2, "hallazgo-ia");
  pill(s, 7.6, 1.75, 2.8, 0.45, C.accent1, `IA · severidad ${f ? ({ critical: "crítica", high: "alta", medium: "media", low: "baja", info: "info" })[f.severity] : ""} · confirmado`, C.background1, 13);
  T(s, [
    { text: f ? f.title : "", options: { bold: true, fontSize: 17, breakLine: true } },
    { text: " ", options: { fontSize: 6, breakLine: true } },
    { text: f ? f.description : "", options: { fontSize: 14, color: C.text2 } },
  ], { x: 7.6, y: 2.4, w: 4.8, h: 3.4 });
  s.addNotes("(1 min) Un ejemplo concreto. El parámetro zeitraum de la URL acaba dentro de un f-string que se concatena a la consulta. Para las reglas es invisible: no hay execute con formato en la misma línea. La IA sigue el dato desde la petición hasta la consulta y explica cómo explotarlo. Ese razonamiento de flujo es justo lo que aporta.");
}

// ================================================================== 12. Tiempo y coste
{
  const s = slideC("Resultados", "El precio: minutos y dólares frente a segundos y cero");
  const head = ["Proyecto", "Estático: tiempo", "IA: tiempo", "IA: coste equivalente", "IA: tokens"].map((t) => ({ text: t, options: { bold: true, color: C.background1, fill: { color: C.text1 } } }));
  const rows = P.map((p, i) => [
    { text: p.name, options: { bold: true } },
    fmtS(staticRuns[i].meta.wall_time_s),
    fmtS(skillRuns[i].meta.wall_time_s),
    usd(skillRuns[i].meta.cost_usd),
    `${(skillRuns[i].meta.tokens_in / 1e6).toFixed(1).replace(".", ",")} M`,
  ]);
  const totT = sum(skillRuns.map((r) => r.meta.wall_time_s));
  const totC = sum(skillRuns.map((r) => r.meta.cost_usd));
  rows.push([{ text: "Total", options: { bold: true } }, fmtS(sum(staticRuns.map((r) => r.meta.wall_time_s))), { text: fmtS(totT), options: { bold: true } }, { text: usd(totC), options: { bold: true } }, ""]);
  if (!process.env.NO_TABLE) s.addTable([head, ...rows], {
    x: M, y: 1.6, w: W - 2 * M, colW: [3.0, 2.3, 2.1, 2.7, 2.03], fontSize: 15, fontFace: "Calibri", color: C.text1,
    border: { type: "solid", pt: 1, color: HEX.lt2 }, rowH: 0.55, valign: "middle", margin: 0.08,
  });
  card(s, M, 4.75, W - 2 * M, 1.6, C.background2, "coste-defecto");
  T(s, [
    { text: `≈ ${usd(totC / det("skill"))} por defecto sembrado encontrado`, options: { bold: true, fontSize: 22, color: C.accent1, fontFace: "Cambria", breakLine: true } },
    { text: "Coste equivalente informado por Claude Code (ejecutado con suscripción, sin API de pago). Las herramientas estáticas tardan segundos y son gratuitas, pero aquí casi no encontraron nada.", options: { fontSize: 14, color: C.text2 } },
  ], { x: M + 0.3, y: 4.9, w: W - 2 * M - 0.6, h: 1.35, valign: "middle" });
  s.addNotes(`(1 min) El coste. Las reglas tardan segundos. La skill tarda entre 4 y 6 minutos por proyecto y un coste equivalente de ${usd(totC)} en total para los tres, unos ${usd(totC / det("skill"))} por defecto encontrado. Para una auditoría profesional es barato; para ejecutarlo en cada commit, no. Lo razonable es combinarlos: reglas en CI y la IA en auditorías periódicas.`);
}

// ================================================================== 13. Limitaciones
pres.addSection({ title: "Cierre" });
{
  const s = slideC("Cierre", "Limitaciones y amenazas a la validez");
  const lim = [
    ["Muestra pequeña", "3 proyectos y 1 ejecución por enfoque: los LLM no son deterministas; faltan repeticiones"],
    ["Defectos artificiales", "Mutaciones mínimas elegidas por el autor; con 20 por proyecto se repiten tipos"],
    ["Emparejamiento", "±5 líneas con revisión de cada caso; revisión asistida, pendiente de confirmar por el autor"],
    ["Precisión real", labelsDone ? `Etiquetado a ciegas de ${labelsDone} grupos de hallazgos` : "El etiquetado a ciegas de hallazgos reales (TP/FP) está pendiente: no hay cifra de precisión"],
    ["Aislamiento desigual", "Las ejecuciones originales (11/12) usaron un aislamiento más débil que las sembradas (14/12)"],
    ["Coste estimado", "Coste equivalente de Claude Code con suscripción, no factura real de API"],
  ];
  lim.forEach(([h, d], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = M + col * 6.15, y = 1.5 + row * 1.7;
    card(s, x, y, 5.9, 1.5, C.background2, `lim-${i}`);
    T(s, [{ text: h, options: { bold: true, fontSize: 17, breakLine: true } }, { text: d, options: { fontSize: 14, color: C.text2 } }], { x: x + 0.25, y: y + 0.15, w: 5.4, h: 1.2 });
  });
  s.addNotes("(1 min) Limitaciones, con honestidad. Muestra pequeña y una sola ejecución; los defectos son artificiales; el emparejamiento se revisó pero conviene una segunda revisión; la precisión sobre hallazgos reales necesita el etiquetado a ciegas; y el aislamiento no fue idéntico en las dos tandas.");
}

// ================================================================== 14. Conclusiones
{
  const s = pres.addSlide({ masterName: "CIERRE", sectionTitle: "Cierre" });
  s.addText("Conclusiones", { placeholder: "title" });
  const cs = [
    [`${pct(det("skill"), nSeeds)} % frente a ${pct(det("static"), nSeeds)} %`, "La skill multiagente encuentra defectos de lógica y seguridad que las reglas no ven."],
    ["Cada paso se mide", `${lost.length} defectos encontrados por los agentes no llegan al informe: 1 por la fusión de duplicados y 2 rechazados como mitigados.`],
    ["Complementarios", "Reglas en cada commit (segundos, gratis); IA en auditorías periódicas (minutos, dólares)."],
  ];
  cs.forEach(([h, d], i) => {
    const x = M + i * 4.1;
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 1.6, w: 3.8, h: 2.7, fill: { color: "2A3038" }, line: { color: "2A3038" }, rectRadius: 0.12, objectName: `conc-${i}` });
    T(s, [{ text: h, options: { bold: true, fontSize: 24, color: C.accent1, fontFace: "Cambria", breakLine: true } }, { text: " ", options: { fontSize: 8, breakLine: true } }, { text: d, options: { fontSize: 16, color: C.background1 } }], { x: x + 0.3, y: 1.9, w: 3.2, h: 2.2 });
  });
  T(s, "Trabajo futuro: repeticiones para medir la varianza, etiquetado a ciegas de los hallazgos reales, más proyectos y lenguajes y una fusión de duplicados que compare el contenido, no solo las líneas.", { x: M, y: 4.75, w: W - 2 * M, h: 0.9, fontSize: 15, color: C.accent6 });
  s.addNotes("(1 min) Tres mensajes. Uno: la IA multiagente encuentra muchos más defectos que las reglas, sobre todo de seguridad y de lógica. Dos: cada paso de la tubería hay que medirlo; la fusión de duplicados perdió un defecto real y el validador descartó dos parcialmente mitigados. Tres: no compiten, se complementan. Todo el experimento es reproducible desde el repositorio y hay un visor web con todos los hallazgos. Gracias, ¿preguntas?");
}

(async () => {
  await pres.writeFile({ fileName: OUT });
  const { applyTheme } = require("./apply_theme.cjs");
  if (!process.env.NO_THEME) await applyTheme(OUT, THEME);
  console.log("OK ->", OUT);
})();
