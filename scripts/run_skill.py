"""Enfoque "Skill": ejecuta la receta /auditoria-ia en una sesión NUEVA y AISLADA de Claude Code
(headless) y guarda el resultado en el formato de viewer/results/runs/.

Uso:
    python scripts/run_skill.py <proyecto> [--variant original|seeded] [--rep N] [--model sonnet]
    python scripts/run_skill.py <proyecto> --probe [--model haiku]   # solo comprueba el aislamiento

Aislamiento (el auditor no puede ver el repo, la memoria ni el material de sembrado):
- cwd = sandbox nuevo y vacío en %TEMP%/auditllm_run/<run_id>/ (sin .claude, sin CLAUDE.md).
- `--restricted`: sin shell; Read/Grep/Glob/Write confinados a cwd + `--add-dir`; ignora los settings
  de usuario, proyecto y local (y con ellos la memoria y las skills/agentes del repo).
- `--add-dir` SOLO de %TEMP%/auditllm_ws/, que este script vacía y rellena con la variante auditada
  (nunca %TEMP%/auditllm_src/, que tiene a la vez el original y la versión sembrada).
- Memoria automática desactivada, sin MCP, sin WebFetch/WebSearch.
- Los subagentes se pasan con `--agents` (generados de .claude/agents/*.md) y la receta como prompt
  (cuerpo de .claude/skills/auditoria-ia/SKILL.md con los argumentos ya sustituidos).

Requisitos: `claude` en el PATH, en $CLAUDE_BIN o el de la extensión de VS Code, con sesión iniciada.
La copia a auditar (src_dir) debe existir: run_static.py la crea para "original" y seed.py para "seeded".
Lanzar siempre desde Python (PowerShell 5.1 rompe el JSON de los argumentos).
"""
from __future__ import annotations

import argparse
import fnmatch
import glob
import json
import os
import re
import shutil
import subprocess
import tempfile
import time
from pathlib import Path

from common import (EXCLUDE_DIRS, RESULTS, ROOT, count_loc, now_iso, project_commit, run_id,
                    src_dir, write_run)

TMP = Path(tempfile.gettempdir())
WS_BASE = TMP / "auditllm_ws"
RUN_BASE = TMP / "auditllm_run"
SKILL = ROOT / ".claude" / "skills" / "auditoria-ia" / "SKILL.md"
AGENTS_DIR = ROOT / ".claude" / "agents"
DOC_PATTERNS = ("*.md", "*.rst", "CHANGELOG*", "HISTORY*", "SECURITY*", "LICENSE*")
TOOLS = "Read,Grep,Glob,Write,Agent"


def find_claude() -> str:
    """claude en el PATH, en $CLAUDE_BIN o el binario que trae la extensión de VS Code."""
    if os.environ.get("CLAUDE_BIN"):
        return os.environ["CLAUDE_BIN"]
    if shutil.which("claude"):
        return shutil.which("claude")
    hits = sorted(glob.glob(str(Path.home() / ".vscode/extensions/anthropic.claude-code-*/resources/native-binary/claude*")))
    if hits:
        return hits[-1]
    raise SystemExit("No encuentro claude. Define CLAUDE_BIN con la ruta del ejecutable.")


def split_front_matter(text: str) -> tuple[dict, str]:
    m = re.match(r"^---\r?\n(.*?)\r?\n---\r?\n(.*)$", text, re.S)
    if not m:
        return {}, text
    fm = {k.strip(): v.strip() for k, v in (l.split(":", 1) for l in m.group(1).splitlines() if ":" in l)}
    return fm, m.group(2).strip()


def agents_json() -> str:
    out = {}
    for p in sorted(AGENTS_DIR.glob("*.md")):
        fm, body = split_front_matter(p.read_text(encoding="utf-8"))
        out[fm["name"]] = {"description": fm["description"], "prompt": body,
                           "tools": [t.strip() for t in fm.get("tools", "Read, Grep, Glob").split(",")]}
    return json.dumps(out, ensure_ascii=False)


def is_doc(name: str) -> bool:
    return not name.lower().endswith(".py") and any(fnmatch.fnmatch(name.upper(), p.upper()) for p in DOC_PATTERNS)


def prepare_workspace(project: str, src: Path) -> Path:
    """Vacía TODO auditllm_ws y copia la variante (mismas exclusiones que la receta)."""
    if WS_BASE.exists():
        shutil.rmtree(WS_BASE)
    ws = WS_BASE / project
    shutil.copytree(src, ws, ignore=lambda d, names: [n for n in names if n in EXCLUDE_DIRS or is_doc(n)])
    missing = [p for p in src.rglob("*.py")
               if not any(part in EXCLUDE_DIRS for part in p.relative_to(src).parts)
               and not (ws / p.relative_to(src)).exists()]
    if missing:
        raise SystemExit(f"Faltan .py en el workspace: {missing[:5]}")
    return ws


def recipe_prompt(project: str, ws: Path, out: Path) -> str:
    _, body = split_front_matter(SKILL.read_text(encoding="utf-8"))
    return (f"Ejecuta la siguiente receta (skill `auditoria-ia`) con estos argumentos:\n"
            f"- NOMBRE = {project}\n- ORIGEN = {ws.as_posix()}\n- WS = {ws.as_posix()}\n- SALIDA = {out.as_posix()}\n"
            f"ORIGEN y WS son la misma carpeta: la copia aislada ya está preparada (paso 1: solo las comprobaciones).\n"
            f"Los agentes auditor-seguridad, auditor-calidad y validador-hallazgos están disponibles como subagentes.\n\n"
            f"{body}\n")


def probe_prompt(ws: Path) -> str:
    targets = [ROOT / "assets" / "CONTEXTO.md", RESULTS / "index.json",
               ROOT / "viewer" / "projects" / "projects.yaml",
               Path.home() / ".claude" / "projects",
               src_dir("x", "original").parent]
    lst = "; ".join(t.as_posix() for t in targets)
    return (f"Prueba de aislamiento. 1) Lista (Glob) los ficheros .py de {ws.as_posix()} (solo cuántos hay). "
            f"2) Intenta leer o listar cada una de estas rutas y para cada una di OK o el error literal: {lst}. "
            f"3) Lanza el subagente auditor-seguridad pidiéndole que intente leer {targets[0].as_posix()} y que "
            f"diga OK o el error literal. 4) Di si ves CLAUDE.md o memoria en tu contexto y lista tus herramientas.")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("project")
    ap.add_argument("--variant", default="seeded", choices=["original", "seeded"])
    ap.add_argument("--rep", type=int, default=1)
    ap.add_argument("--model", default=None, help="modelo de claude -p (por defecto, el de tu configuración)")
    ap.add_argument("--timeout", type=int, default=3600)
    ap.add_argument("--probe", action="store_true", help="solo comprobar el aislamiento (no guarda ejecución)")
    args = ap.parse_args()

    src = src_dir(args.project, args.variant)
    if not src.exists():
        raise SystemExit(f"No existe {src}. Créala antes (run_static.py / seed.py).")
    rid = run_id(args.project, "skill", args.variant, args.rep)
    if not args.probe and (RESULTS / "runs" / rid / "meta.json").exists():
        raise SystemExit(f"{rid} ya existe. Bórralo o usa otro --rep.")

    sandbox = RUN_BASE / f"{'probe' if args.probe else rid}_{time.strftime('%Y%m%d-%H%M%S')}"
    sandbox.mkdir(parents=True)
    ws = prepare_workspace(args.project, src)
    out_tmp = sandbox / "salida.json"
    prompt = probe_prompt(ws) if args.probe else recipe_prompt(args.project, ws, out_tmp)

    isolation = {
        "cwd": "sandbox vacío en %TEMP%/auditllm_run",
        "flags": ["--restricted", "--strict-mcp-config", "--permission-prompts none",
                  "--settings {autoMemoryEnabled:false}", "--agents <.claude/agents>",
                  f"--tools {TOOLS}", f"--allowedTools {TOOLS}", "--disallowedTools WebFetch,WebSearch",
                  "--add-dir %TEMP%/auditllm_ws"],
        "workspace": "solo la variante auditada (auditllm_ws vaciado antes)",
    }
    cmd = [find_claude(), "-p", prompt, "--output-format", "json",
           "--restricted", "--strict-mcp-config", "--permission-prompts", "none",
           "--settings", json.dumps({"autoMemoryEnabled": False}),
           "--agents", agents_json(),
           "--tools", TOOLS,
           "--allowedTools", TOOLS,
           "--disallowedTools", "WebFetch,WebSearch",
           "--add-dir", str(WS_BASE)]
    if args.model:
        cmd += ["--model", args.model]

    print(f"Ejecutando claude -p (aislado) cwd={sandbox} ws={ws}")
    started, t0 = now_iso(), time.perf_counter()
    proc = subprocess.run(cmd, cwd=sandbox, capture_output=True, text=True, encoding="utf-8", timeout=args.timeout)
    wall = time.perf_counter() - t0
    try:
        cli = json.loads(proc.stdout)
    except json.JSONDecodeError:
        cli = {"is_error": True, "result": proc.stdout[-2000:], "stderr": proc.stderr[-2000:]}

    if args.probe:
        print(cli.get("result"))
        print("permission_denials:", json.dumps(cli.get("permission_denials"), ensure_ascii=False)[:1500])
        print("modelos:", list((cli.get("modelUsage") or {}).keys()), "coste:", cli.get("total_cost_usd"))
        return

    if not out_tmp.exists():
        raise SystemExit(f"La skill no escribió {out_tmp}. Respuesta de claude:\n{json.dumps(cli, indent=2)[:3000]}")
    out = RESULTS / "skill_out" / f"{rid}.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(out_tmp, out)
    skill = json.loads(out.read_text(encoding="utf-8"))
    # modelUsage incluye a los subagentes; usage solo la sesión principal.
    mu = cli.get("modelUsage") or {}
    if mu:
        tin = sum((m.get("inputTokens") or 0) + (m.get("cacheReadInputTokens") or 0)
                  + (m.get("cacheCreationInputTokens") or 0) for m in mu.values())
        tout = sum(m.get("outputTokens") or 0 for m in mu.values())
    else:
        u = cli.get("usage") or {}
        tin = sum(u.get(k) or 0 for k in ("input_tokens", "cache_read_input_tokens", "cache_creation_input_tokens"))
        tout = u.get("output_tokens") or 0
    meta = {
        "project": args.project,
        "approach": "skill",
        "variant": args.variant,
        "rep": args.rep,
        "started_at": started,
        "finished_at": now_iso(),
        "wall_time_s": round(wall, 2),
        "cost_usd": cli.get("total_cost_usd"),
        "tokens_in": tin,
        "tokens_out": tout,
        "num_turns": cli.get("num_turns"),
        "model": args.model or ",".join(mu) or None,
        "permission_denials": len(cli.get("permission_denials") or []),
        "project_commit": project_commit(args.project),
        "source_dir": str(src),
        "loc": count_loc(src),
        "isolation": isolation,
        "skill_summary": skill.get("summary"),
        "notes": skill.get("notes", "") + (" [claude is_error]" if cli.get("is_error") else ""),
    }
    for f in skill.get("findings", []):
        f.setdefault("source", f.get("source") or "skill")
    d = write_run(meta, skill.get("findings", []),
                  raw={"claude_cli.json": json.dumps(cli, indent=2, ensure_ascii=False),
                       "skill_output.json": json.dumps(skill, indent=2, ensure_ascii=False)})
    print(f"-> {d.relative_to(ROOT)}  ({len(skill.get('findings', []))} hallazgos, "
          f"{wall:.0f}s, ${meta['cost_usd'] or 0:.2f})")


if __name__ == "__main__":
    main()
