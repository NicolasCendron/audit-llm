"""Enfoque "Herramienta": Bandit + Semgrep + Ruff.

Uso:
    python scripts/run_static.py <proyecto|all> [--variant original|seeded] [--rep N]

Audita src_dir(proyecto, variante) (fuera del repo). Para la variante "original",
si la copia no existe la crea desde projects/<proyecto> según el scope de projects.yaml.
Salida: results/runs/<proyecto>__static__<variante>__r<N>/ (ver results/SCHEMA.md).
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time
from pathlib import Path

from common import (copy_scope, count_loc, get_project, load_projects, now_iso,
                    project_commit, src_dir, write_run)
from i18n_es import translate

BIN = Path(sys.executable).parent
RUFF_SELECT = "F,B,E7,E9,PLE,PLW,SIM,C90"


def run(cmd: list[str], cwd: Path) -> tuple[str, float]:
    t0 = time.perf_counter()
    env = {**os.environ, "PYTHONUTF8": "1", "SEMGREP_SEND_METRICS": "off"}
    proc = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, encoding="utf-8", env=env)
    if proc.returncode not in (0, 1):
        print(f"[aviso] {Path(cmd[0]).name} rc={proc.returncode}: {proc.stderr[-400:]}", file=sys.stderr)
    return proc.stdout, time.perf_counter() - t0


def version(tool: str) -> str:
    out = subprocess.run([str(BIN / tool), "--version"], capture_output=True, text=True).stdout
    return out.splitlines()[0].split()[-1] if out else "?"


def rel(path: str, src: Path) -> str:
    p = Path(path)
    if p.is_absolute():
        try:
            p = p.resolve().relative_to(src.resolve())
        except ValueError:
            pass
    return p.as_posix()


def parse_bandit(out: str, src: Path) -> list[dict]:
    sev = {"HIGH": "high", "MEDIUM": "medium", "LOW": "low"}
    return [{
        "category": "security",
        "title": f"{r['test_id']} {r['test_name']}",
        "description": r["issue_text"],
        "file": rel(r["filename"], src),
        "line_start": r["line_number"],
        "line_end": (r.get("line_range") or [r["line_number"]])[-1],
        "severity": sev.get(r["issue_severity"], "low"),
        "confidence": r["issue_confidence"].lower(),
        "cwe": f"CWE-{r['issue_cwe']['id']}" if r.get("issue_cwe") else None,
        "evidence": r.get("code", "").strip(),
        "source": "bandit",
        "rule": r["test_id"],
    } for r in json.loads(out or "{}").get("results", [])]


def parse_semgrep(out: str, src: Path) -> list[dict]:
    sev = {"ERROR": "high", "WARNING": "medium", "INFO": "low"}
    res = []
    for r in json.loads(out or "{}").get("results", []):
        meta = r["extra"].get("metadata", {})
        cats = " ".join([str(meta.get("category", ""))] + [str(x) for x in meta.get("subcategory", [])])
        cwe = meta.get("cwe")
        if isinstance(cwe, list):
            cwe = cwe[0] if cwe else None
        lines = r["extra"].get("lines", "").strip()
        res.append({
            "category": "security" if ("security" in cats or cwe) else "quality",
            "title": r["check_id"].split(".")[-1],
            "description": r["extra"]["message"],
            "file": rel(r["path"], src),
            "line_start": r["start"]["line"],
            "line_end": r["end"]["line"],
            "severity": sev.get(r["extra"].get("severity"), "low"),
            "confidence": str(meta.get("confidence", "")).lower() or None,
            "cwe": cwe.split(":")[0] if cwe else None,
            "evidence": None if lines == "requires login" else lines,
            "source": "semgrep",
            "rule": r["check_id"],
        })
    return res


def parse_ruff(out: str, src: Path) -> list[dict]:
    return [{
        "category": "quality",
        "title": f"{r['code']} {r.get('name') or ''}".strip(),
        "description": r["message"],
        "file": rel(r["filename"], src),
        "line_start": r["location"]["row"],
        "line_end": r["end_location"]["row"],
        "severity": "medium" if r["code"][0] in "FBE" else "low",
        "source": "ruff",
        "rule": r["code"],
    } for r in json.loads(out or "[]")]


TOOLS = {
    "bandit": (lambda: [str(BIN / "bandit"), "-r", ".", "-f", "json", "-q"], parse_bandit, "json"),
    "semgrep": (lambda: [str(BIN / "semgrep"), "scan", "--config", "p/python", "--json",
                         "--metrics", "off", "--quiet", "."], parse_semgrep, "json"),
    "ruff": (lambda: [str(BIN / "ruff"), "check", ".", "--select", RUFF_SELECT,
                      "--output-format", "json", "--no-cache", "--exit-zero"], parse_ruff, "json"),
}


def audit(name: str, variant: str, rep: int) -> None:
    project = get_project(name)
    src = src_dir(name, variant)
    if not src.exists():
        if variant != "original":
            raise SystemExit(f"No existe la copia sembrada {src}. Ejecuta antes scripts/seed.py.")
        copy_scope(project, src)

    started = now_iso()
    findings, raw, times = [], {}, {}
    for tool, (cmd, parse, ext) in TOOLS.items():
        out, dt = run(cmd(), src)
        res = parse(out, src)
        findings += res
        raw[f"{tool}.{ext}"] = out
        times[tool] = round(dt, 2)
        print(f"  {tool:8} {len(res):4} hallazgos  {dt:6.1f}s")

    meta = {
        "project": name,
        "approach": "static",
        "variant": variant,
        "rep": rep,
        "started_at": started,
        "finished_at": now_iso(),
        "wall_time_s": round(sum(times.values()), 2),
        "time_by_tool_s": times,
        "cost_usd": 0.0,
        "tokens_in": 0,
        "tokens_out": 0,
        "model": None,
        "tool_versions": {t: version(t) for t in TOOLS},
        "project_commit": project_commit(name),
        "source_dir": str(src),
        "loc": count_loc(src),
        "notes": "",
    }
    findings = [translate(f) for f in findings]  # textos en español (originales en *_orig)
    d = write_run(meta, findings, raw)
    print(f"  -> {d.relative_to(d.parents[2])}  ({len(findings)} hallazgos)")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("project", help="nombre del proyecto o 'all'")
    ap.add_argument("--variant", default="original", choices=["original", "seeded"])
    ap.add_argument("--rep", type=int, default=1)
    args = ap.parse_args()
    names = [p["name"] for p in load_projects()] if args.project == "all" else [args.project]
    for n in names:
        print(f"== {n} ({args.variant})")
        audit(n, args.variant, args.rep)


if __name__ == "__main__":
    main()
