# Visor de resultados (React + TypeScript + Vite)

Aplicación web para explorar el experimento *Estático (reglas) vs IA (Skill)*: un proyecto por vista,
con las pestañas Resumen, Hallazgos, Comparar, Código (PR), Defectos sembrados, Figuras, Metodología y Presentación (visor del .pptx con notas del orador).

El proyecto web **contiene** los datos del experimento y los lee en su sitio, sin copias:

```
viewer/
  projects/            clones auditados (ignorados por git) + projects.yaml + seeds/<p>.yaml|.applied.json
  results/             runs/, skill_out/, labels/, figures/, index.json (ver results/SCHEMA.md)
  plugins/auditData.ts plugin de Vite: expone results/ y projects/ como módulos virtuales
  src/                 la aplicación React
  dist/index.html      visor compilado y autocontenido (se versiona; se abre con doble clic)
```

## Uso

```bash
npm install        # una vez
npm run dev        # desarrollo con recarga (http://localhost:5173)
npm run build      # tipos + compilación a dist/index.html
```

En PowerShell, si la política de ejecución bloquea `npm.ps1`, usar `npm.cmd`.

`npm run build` produce **un único** `dist/index.html` (≈3 MB) con todo incrustado: JS, CSS, `results/index.json`,
el código auditado y las figuras PNG. Se abre con doble clic (`file://`), sin servidor y sin el resto del repo.
**Después de regenerar resultados** (`build_results.py`, `make_figures.py`) hay que volver a ejecutar
`npm run build`; con `npm run dev` los cambios se recargan solos.

## Módulos virtuales (`plugins/auditData.ts`)

| módulo | contenido |
|---|---|
| `virtual:audit/results` | `results/index.json` (lo genera `scripts/build_results.py`) |
| `virtual:audit/sources` | índice `{proyecto: {variante: {fichero: () => import(texto)}}}`. `original` = ficheros del `scope` de `projects.yaml` en el clon (sin `tests/`, `docs/`, `scripts/`…, solo texto, ≤400 KB, saltos de línea → LF). `seeded` = lo mismo con las mutaciones de `projects/seeds/<p>.yaml` aplicadas (`original→mutated` y `extra_edits`; cada reemplazo debe aparecer una sola vez, si no se avisa y se salta). Las **líneas** de cada defecto no se calculan aquí: vienen de `seeds/<p>.applied.json` vía `index.json`. |
| `virtual:audit/src/<n>` | texto de un fichero (se carga al abrirlo) |
| `virtual:audit/figures` | PNG de `results/figures/` por proyecto y `global`, en el orden de `figures/manifest.json` |

En desarrollo, cualquier cambio en `results/`, `projects/projects.yaml` o `projects/seeds/` invalida estos
módulos y recarga la página.

Aviso conocido en la build: `vite-plugin-singlefile` advierte de un `Content-Security-Policy`. Es un falso
positivo: lo encuentra dentro del código HTML auditado de lan-file-transfer, que va incrustado como texto.

## Estructura de `src/`

```
main.tsx, App.tsx      arranque y selección de pestaña
types.ts               tipos de los datos (ver results/SCHEMA.md)
virtual.d.ts           declaración de los módulos virtuales
data/                  datos (D, TOL, figures()) y carga bajo demanda del código auditado (useSource)
lib/                   constantes, formato, reglas de negocio (effective, compare…) y resaltado de sintaxis
state/                 contexto del estado (localStorage + hash de la URL) y del panel de revisión
components/            cabecera, piezas comunes y la vista de código estilo PR
tabs/<pestaña>/        un componente (y su CSS) por pestaña
styles/                paleta (claro/oscuro) y estilos comunes
```

`tsconfig.json` cubre `src/`; `tsconfig.node.json`, `vite.config.ts` y `plugins/`. `npm run typecheck` comprueba ambos.

Las reglas de negocio de `lib/findings.ts` (hallazgo efectivo, emparejamiento a ±5 líneas) deben coincidir con
las de `scripts/build_results.py`.
