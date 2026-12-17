# audit-llm: auditoría de software con IA frente a herramientas estáticas

Trabajo individual de *Auditoría, Calidad y Fiabilidad Informáticas* (UCM, 2026/27).

Compara dos formas de auditar la seguridad y la calidad de proyectos Python:

| Enfoque | Qué es |
|---|---|
| **Estático (reglas)** | Bandit + Semgrep (`p/python`) + Ruff. |
| **IA (Skill)** | La skill de Claude Code [`auditoria-ia`](.claude/skills/auditoria-ia/SKILL.md): un agente de Seguridad y otro de Calidad en paralelo, fusión de duplicados y un agente Validador que confirma o rechaza cada hallazgo leyendo el código. Solo lectura, sin internet. |

Se auditan 3 proyectos open source recientes y sin CVEs, en dos variantes: **original** y **sembrada**, con 20 defectos introducidos a mano en cada proyecto (60 en total).

## Resultados (una ejecución por enfoque y proyecto)

| | Estático | IA (Skill) |
|---|---|---|
| Defectos sembrados detectados | 3/60 (5 %), solo los 3 casos de control | 36/60 (60 %); 39/60 antes de la fusión y el validador |
| Seguridad | 0/41 | 23/41 |
| Calidad | 3/19 | 13/19 |
| Tiempo (3 proyectos) | 27 s | 15,2 min |
| Coste equivalente | 0 | 7,47 $ (Claude Code con suscripción) |

**Salvedades:**
- **Emparejamiento:** un defecto cuenta como detectado si hay un hallazgo en el mismo fichero a ±5 líneas que lo describe. Los emparejamientos se revisaron uno a uno ([seed_review.json](viewer/results/seed_review.json)).
- **Precisión sobre hallazgos reales:** requiere el etiquetado a ciegas de [blind_sheet.csv](viewer/results/labels/blind_sheet.csv), que está pendiente.

Metodología completa en [METODOLOGIA.md](assets/METODOLOGIA.md). Si `assets/` no está disponible, consulta la pestaña *Metodología* del visor.

## Estructura

```
.claude/skills/auditoria-ia/   receta de la skill
.claude/agents/                agentes de Seguridad, Calidad y Validador (solo lectura)
scripts/                       seed.py, run_static.py, run_skill.py, build_results.py, make_figures.py
viewer/                        visor web (React + Vite); contiene también los datos:
  projects/                      clones auditados (gitignored), projects.yaml y seeds/ (defectos sembrados)
  results/                       runs/, skill_out/, labels/, figures/, index.json, seed_review.json
  presentation/                  build_deck.cjs → audit-llm.pptx; slides/ = PNG + notas para la pestaña «Presentación»
  dist/index.html                visor compilado, autocontenido (se abre con doble clic)
```

## Cómo reproducirlo

Requisitos: Python 3.12+ con `.venv`, Node.js, y Claude Code con la sesión iniciada. En PowerShell usa `npm.cmd`.

```bash
python -m venv .venv && .venv/Scripts/pip install -r requirements.txt
# clonar cada proyecto de viewer/projects/projects.yaml en viewer/projects/<nombre> y fijar el commit indicado

.venv/Scripts/python scripts/run_static.py all                       # variante original (crea las copias)
.venv/Scripts/python scripts/seed.py all                             # variante sembrada
.venv/Scripts/python scripts/run_static.py all --variant seeded
.venv/Scripts/python scripts/run_skill.py <proyecto> --probe --model haiku   # comprobar el aislamiento
.venv/Scripts/python scripts/run_skill.py <proyecto> --variant seeded --model claude-opus-5-5

.venv/Scripts/python scripts/build_results.py [--labeling-sheet]     # viewer/results/index.json
.venv/Scripts/python scripts/make_figures.py
cd viewer && npm install
npm run deck                                                         # viewer/presentation/audit-llm.pptx
npm run deck:slides                                                  # PNG + notas (requiere PowerPoint)
npm run build                                                        # viewer/dist/index.html (incluye la presentación)
```

### Aislamiento del auditor
`run_skill.py` lanza `claude -p` con `--restricted` desde una carpeta vacía:
- sin shell, memoria, MCP ni internet;
- con acceso de ficheros limitado a una copia que contiene **solo** la variante auditada;
- con los agentes pasados mediante `--agents`.

`--probe` comprueba que el agente y sus subagentes reciben «acceso denegado» fuera de esa copia.

### Etiquetado a ciegas (precisión)
`build_results.py --labeling-sheet` genera `viewer/results/labels/blind_sheet.csv`, con los grupos de hallazgos de la variante original en orden aleatorio y sin indicar el enfoque. Rellena la columna `label` con `TP`, `FP` o `DUDOSO` y vuelve a ejecutar `build_results.py` y `make_figures.py`. El etiquetado lo hace una persona, no un LLM.
