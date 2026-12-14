---
name: auditoria-ia
description: Audita la seguridad y la calidad de un proyecto Python con una arquitectura multiagente (agente de Seguridad, agente de Calidad y agente Validador) sobre una copia aislada del código, sin internet y en modo solo lectura. Úsala cuando se pida "auditar con IA" uno de los proyectos del experimento. Argumentos: <nombre-proyecto> <carpeta-origen> [<fichero-salida>].
---

# Receta: auditoría de software con IA (multiagente)

Sigue los pasos **en orden y al pie de la letra**, como una receta. No te saltes ninguno, no añadas pasos y no improvises.

## Ingredientes

- `NOMBRE`: primer argumento (p. ej. `lan-file-transfer`).
- `ORIGEN`: segundo argumento. Carpeta con el código a auditar (p. ej. la copia sembrada del proyecto).
- `WS`: carpeta de trabajo aislada = `<directorio temporal del sistema>/auditllm_ws/<NOMBRE>` (en Windows, `%TEMP%\auditllm_ws\<NOMBRE>`).
- `SALIDA`: tercer argumento (opcional). Por defecto, `viewer/results/skill_out/<NOMBRE>.json` dentro del repo del experimento. Normalmente lo pasa `scripts/run_skill.py`, que después convierte el resultado al formato `viewer/results/runs/` (ver `viewer/results/SCHEMA.md`).
- Tres agentes ya definidos en `.claude/agents/`: `auditor-seguridad`, `auditor-calidad` y `validador-hallazgos`. Todos tienen solo herramientas de lectura (`Read`, `Grep`, `Glob`): no tienen internet, ni shell, ni edición.

Si falta `NOMBRE` u `ORIGEN`, para y pídelo.

## Reglas de cocina (obligatorias durante toda la receta)

1. **No uses internet**: nada de WebFetch, WebSearch ni ninguna herramienta de red. No busques el proyecto, sus issues ni sus CVEs.
2. **No leas nada del repo del experimento** salvo esta skill y la ruta `ORIGEN`. En particular, **nunca abras** `assets/`, `viewer/` (incluidos `viewer/results/`, `viewer/projects/projects.yaml` y `viewer/projects/seeds/`), salvo `ORIGEN`, ni ningún fichero que hable de defectos sembrados.
3. **No modifiques el código auditado.** Solo escribes en `WS` (al copiar) y en `SALIDA`.
4. Los agentes auditores solo reciben la ruta `WS`, nunca rutas del repo del experimento.
5. No inventes hallazgos: cada hallazgo debe citar un fichero y unas líneas que existan en `WS`.
6. **Todo en español:** los textos que escribas en `SALIDA` (`title`, `description`, `verdict_reason`, `notes`) y tu respuesta final van en español. Si un agente devuelve textos en otro idioma, tradúcelos al fusionar. El código citado (`evidence`) y los valores fijos (`category`, `severity`, `verdict`) no se traducen.

## Paso 1 — Preparar la copia aislada

1. Anota la hora de inicio (`T0`).
   - **Si `ORIGEN` y `WS` son la misma carpeta** (la copia ya la preparó `scripts/run_skill.py`, que lanza la receta sin shell): no borres ni copies nada; haz solo las comprobaciones 5 y 6.
2. Si `WS` existe, bórrala por completo. Después créala vacía.
3. Copia `ORIGEN` a `WS` **excluyendo**: `.git/`, `tests/`, `test/`, `docs/`, `scripts/`, `__pycache__/`, `.venv/`, y los ficheros de documentación `*.md`, `*.rst`, `CHANGELOG*`, `HISTORY*`, `SECURITY*`, `LICENSE*`. **Nunca excluyas ficheros de código** (`.py`, `.js`, `.html`…): en Windows los patrones no distinguen mayúsculas y `SECURITY*` coincidiría con `security.py`. Usa una exclusión que solo afecte a ficheros que **no** terminen en `.py`.
4. Comprueba que **todos** los `.py` de `ORIGEN` (fuera de las carpetas excluidas) están en `WS`. Si falta alguno, corrige la copia antes de seguir.
5. Comprueba que `WS` contiene ficheros `.py`. Si no, para e informa del error.
6. Desde aquí, **olvida `ORIGEN`**: todo se hace sobre `WS`.

## Paso 2 — Auditar en paralelo (Seguridad + Calidad)

Lanza **en el mismo mensaje** (en paralelo) dos agentes:

- `auditor-seguridad` con el prompt: `Audita la seguridad del código en: <WS>. Devuelve solo el array JSON indicado en tus instrucciones.`
- `auditor-calidad` con el prompt: `Audita la calidad del código en: <WS>. Devuelve solo el array JSON indicado en tus instrucciones.`

Cada uno devuelve un array JSON de hallazgos (máx. 15).

## Paso 3 — Juntar y quitar duplicados

1. Extrae el array JSON de cada respuesta. Si una respuesta no es JSON válido, vuelve a lanzar **solo ese agente una vez** pidiendo "solo JSON". Si vuelve a fallar, sigue con lo que tengas y anótalo en `notes`.
2. Junta las dos listas.
3. Asigna ids `F01`, `F02`, … en orden.
4. **Duplicados:** dos hallazgos son el mismo si están en el mismo `file` y sus líneas se solapan con un margen de 3 líneas. Conserva el de mayor severidad (`critical > high > medium > low > info`) y anota en `merged_from` los ids que absorbe.

## Paso 4 — Validar

Lanza el agente `validador-hallazgos` con el prompt:

```
Valida estos hallazgos sobre el código en: <WS>
<array JSON fusionado>
Devuelve solo el array JSON de veredictos indicado en tus instrucciones.
```

Recibirás un veredicto por id: `confirmed` o `rejected`, con `reason` y `adjusted_severity`.

## Paso 5 — Emplatar el resultado

1. Anota la hora de fin (`T1`).
2. Escribe `SALIDA` con exactamente esta estructura:

```json
{
  "project": "<NOMBRE>",
  "approach": "skill",
  "workspace": "<WS>",
  "started_at": "<T0 ISO-8601>",
  "finished_at": "<T1 ISO-8601>",
  "wall_time_s": 0,
  "findings": [
    {
      "id": "F01",
      "category": "security | quality",
      "title": "...",
      "description": "...",
      "file": "ruta relativa a WS, con /",
      "line_start": 0,
      "line_end": 0,
      "severity": "critical | high | medium | low | info",
      "cwe": "CWE-xxx o null",
      "evidence": "fragmento de código citado",
      "source": "auditor-seguridad | auditor-calidad",
      "merged_from": [],
      "verdict": "confirmed | rejected",
      "verdict_reason": "...",
      "adjusted_severity": "..."
    }
  ],
  "summary": {
    "n_raw_security": 0,
    "n_raw_quality": 0,
    "n_after_dedup": 0,
    "n_confirmed": 0,
    "n_rejected": 0
  },
  "notes": ""
}
```

3. En `findings` van **todos** los hallazgos, también los rechazados (se usan para medir el efecto del validador). El resultado final de la auditoría son los que tienen `verdict = confirmed`.
4. Responde al usuario con una tabla corta de los hallazgos **confirmados** (id, severidad, fichero:líneas, título) y la ruta de `SALIDA`. No hagas nada más.

## Cómo ejecutarla para el experimento (con métricas de tiempo y coste)

No la lances desde una conversación que haya leído material del experimento. Usa el script, que abre una **sesión nueva y aislada** en modo headless y guarda el resultado en `viewer/results/runs/`:

```bash
.venv/Scripts/python scripts/run_skill.py <NOMBRE> --variant seeded
.venv/Scripts/python scripts/run_skill.py <NOMBRE> --probe --model haiku   # solo comprueba el aislamiento
```

El script prepara la copia en `%TEMP%/auditllm_ws/<NOMBRE>` y ejecuta esta receta como prompt de `claude -p` con `--restricted` (sin shell; ficheros confinados a un sandbox vacío y a `auditllm_ws`), sin memoria, sin MCP ni internet, y con los tres agentes pasados por `--agents`. De la respuesta toma el tiempo, el coste (`total_cost_usd`) y los tokens (`modelUsage`).
