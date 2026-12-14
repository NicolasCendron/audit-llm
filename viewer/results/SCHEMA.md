# Estructura de resultados

## Cómo se usa

```bash
.venv/Scripts/python scripts/run_static.py all [--variant seeded]     # enfoque Herramienta
.venv/Scripts/python scripts/run_skill.py <proyecto> [--variant seeded] # enfoque Skill (sesión nueva de claude -p)
.venv/Scripts/python scripts/build_results.py [--labeling-sheet]      # agrega -> viewer/results/index.json
.venv/Scripts/python scripts/make_figures.py                          # PNG para la presentación
```
Visor: abrir `viewer/dist/index.html` en el navegador (funciona con doble clic, sin servidor). Es la compilación de la app React de `viewer/`, que lee esta carpeta y `viewer/projects/` directamente (`cd viewer && npm run build` tras regenerar resultados; ver `viewer/README.md`). Un proyecto por vista; pestañas Resumen · Hallazgos · Comparar · Código (PR) · Defectos sembrados · Figuras · Metodología. Se puede enlazar a una vista concreta con `index.html#<proyecto>/<pestaña>/<variante>`.

Todo resultado se guarda como una **ejecución** (*run*) = proyecto × enfoque × variante × repetición. Nada se sobrescribe a mano: los scripts escriben y `build_results.py` agrega.

```
viewer/results/
  runs/<proyecto>__<enfoque>__<variante>__r<N>/
      meta.json          # métricas de la ejecución
      findings.json      # hallazgos normalizados (esquema común)
      raw/               # salida bruta de las herramientas / transcripción de claude -p
  labels/
      blind_sheet.csv    # hoja de etiquetado a ciegas (generada)
      key.csv            # cluster -> enfoques (no mirar al etiquetar)
      labels.csv         # cluster_id,label  (TP | FP | unclear) <- la rellena el usuario
  index.json             # agregado generado por scripts/build_results.py
  figures/<proyecto>/*.png   figures/global/*.png   figures/manifest.json   # make_figures.py
  skill_out/             # salida directa de la skill antes de convertirla a runs/
```

- `<enfoque>`: `static` (Herramienta) | `skill` (Skill IA multiagente)
- `<variante>`: `original` (sin sembrar) | `seeded` (con defectos sembrados)

## meta.json

| campo | tipo | descripción |
|---|---|---|
| run_id | str | `<proyecto>__<enfoque>__<variante>__r<N>` |
| project, approach, variant, rep | | identifican la ejecución |
| started_at, finished_at | ISO-8601 | |
| wall_time_s | float | tiempo de pared |
| cost_usd | float | 0 para static; `total_cost_usd` de `claude -p` para skill |
| tokens_in, tokens_out | int | 0 para static |
| num_turns | int | solo skill |
| model | str/null | modelo usado por la skill |
| tool_versions | dict | versiones de bandit/semgrep/ruff (static) |
| project_commit | str | SHA del proyecto auditado |
| source_dir | str | carpeta auditada (fuera del repo) |
| loc | int | líneas de Python no vacías auditadas |
| skill_summary | dict | solo skill: `n_raw_security, n_raw_quality, n_after_dedup, n_confirmed, n_rejected` |
| notes | str | incidencias |

## findings.json (lista)

| campo | descripción |
|---|---|
| id | `T001…` (static) / `F01…` (skill) |
| category | `security` \| `quality` |
| title, description | en español. Si se tradujeron, el original está en `title_orig` y `description_orig` (y `verdict_reason_orig` en skill) |
| file | ruta relativa a la carpeta auditada, con `/` |
| line_start, line_end | int |
| severity | `critical` \| `high` \| `medium` \| `low` \| `info` |
| cwe | `CWE-xxx` o null |
| evidence | fragmento de código o null |
| source | `bandit` \| `semgrep` \| `ruff` \| `auditor-seguridad` \| `auditor-calidad` |
| rule | id de la regla (solo static) |
| confidence | según la herramienta, o null |
| verdict, verdict_reason, adjusted_severity, merged_from | solo skill (validador) |

**Hallazgo efectivo:** para static, todos; para skill, solo `verdict == "confirmed"` (los rechazados se usan para medir el efecto del validador).

## Defectos sembrados

`viewer/projects/seeds/<proyecto>.applied.json` (lo genera `seed.py`): lista de `{id, file, line_start, line_end, kind, cwe, type, expected_static}`. Un defecto se considera **detectado** por una ejecución `seeded` si algún hallazgo efectivo está en el mismo `file` con líneas solapadas (±5).

## Clusters (pooling)

`build_results.py` agrupa los hallazgos efectivos de ambos enfoques por proyecto y variante (mismo fichero, misma categoría, líneas a ≤5 de distancia). `cluster_id = <proyecto>:<variante>:<n>`. Las etiquetas de `labels.csv` se aplican a todos los hallazgos del cluster.
