"""Enfoque "Skill": lanza /auditoria-ia en una sesión NUEVA de Claude Code (headless)
y guarda el resultado en el formato de results/runs/.

Uso:
    python scripts/run_skill.py <proyecto> [--variant original|seeded] [--rep N] [--model sonnet]

Requisitos: `claude` en el PATH, con la sesión iniciada en tu plan. La copia a auditar
(src_dir) debe existir: run_static.py la crea para "original" y seed.py para "seeded".
"""
from __future__ import annotations

import argparse
import glob
import json
import os
import shutil
import subprocess
import time
from pathlib import Path

from common import (RESULTS, ROOT, SRC_BASE, count_loc, now_iso, project_commit, run_id,
                    src_dir, write_run)

WS_BASE = Path(os.environ.get("TEMP", "/tmp")) / "auditllm_ws"
# Herramientas que necesita la receta: copiar (shell), leer, lanzar subagentes y escribir SALIDA.
ALLOWED = "Read,Grep,Glob,Write,Bash,PowerShell,Agent,Task"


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


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("project")
    ap.add_argument("--variant", default="seeded", choices=["original", "seeded"])
    ap.add_argument("--rep", type=int, default=1)
    ap.add_argument("--model", default=None, help="modelo de claude -p (por defecto, el de tu configuración)")
    ap.add_argument("--timeout", type=int, default=3600)
    args = ap.parse_args()

    src = src_dir(args.project, args.variant)
    if not src.exists():
        raise SystemExit(f"No existe {src}. Créala antes (run_static.py / seed.py).")
    rid = run_id(args.project, "skill", args.variant, args.rep)
    if (RESULTS / "runs" / rid / "meta.json").exists():
        raise SystemExit(f"{rid} ya existe. Bórralo o usa otro --rep.")

    out = RESULTS / "skill_out" / f"{rid}.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    WS_BASE.mkdir(parents=True, exist_ok=True)
    cmd = [find_claude(), "-p", f"/auditoria-ia {args.project} {src.as_posix()} {out.relative_to(ROOT).as_posix()}",
           "--output-format", "json",
           "--disallowedTools", "WebFetch,WebSearch",
           "--allowedTools", ALLOWED,
           # sin memoria automática: la del repo menciona assets/ (contaminación)
           "--settings", json.dumps({"autoMemoryEnabled": False}),
           "--add-dir", str(WS_BASE), str(SRC_BASE)]
    if args.model:
        cmd += ["--model", args.model]

    print("Ejecutando:", " ".join(cmd))
    started, t0 = now_iso(), time.perf_counter()
    proc = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, encoding="utf-8", timeout=args.timeout)
    wall = time.perf_counter() - t0
    try:
        cli = json.loads(proc.stdout)
    except json.JSONDecodeError:
        cli = {"is_error": True, "result": proc.stdout[-2000:], "stderr": proc.stderr[-2000:]}

    if not out.exists():
        raise SystemExit(f"La skill no escribió {out}. Respuesta de claude:\n{json.dumps(cli, indent=2)[:3000]}")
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
