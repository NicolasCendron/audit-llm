"""Utilidades compartidas: rutas, proyectos y escritura de ejecuciones (runs).

Formato de almacenamiento: ver viewer/results/SCHEMA.md.
"""
from __future__ import annotations

import fnmatch
import json
import shutil
import subprocess
import tempfile
from datetime import datetime, timezone
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "viewer"                     # proyecto web: contiene projects/ y results/
PROJECTS_DIR = WEB / "projects"
RESULTS = WEB / "results"
RUNS = RESULTS / "runs"
SRC_BASE = Path(tempfile.gettempdir()) / "auditllm_src"   # copias (sembradas o no) que se auditan
EXCLUDE_DIRS = (".git", "tests", "test", "docs", "scripts", "__pycache__", ".venv")

APPROACHES = ("static", "skill")
VARIANTS = ("original", "seeded")
CATEGORIES = ("security", "quality")
SEVERITIES = ("critical", "high", "medium", "low", "info")

FINDING_FIELDS = (
    "id", "category", "title", "description", "file", "line_start", "line_end",
    "severity", "cwe", "evidence", "source", "rule", "confidence",
    # solo skill:
    "verdict", "verdict_reason", "adjusted_severity", "merged_from",
)


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def load_projects() -> list[dict]:
    return yaml.safe_load((PROJECTS_DIR / "projects.yaml").read_text(encoding="utf-8"))["projects"]


def get_project(name: str) -> dict:
    for p in load_projects():
        if p["name"] == name:
            return p
    raise SystemExit(f"Proyecto desconocido: {name}")


def project_commit(name: str) -> str | None:
    try:
        return subprocess.run(["git", "-C", str(PROJECTS_DIR / name), "rev-parse", "HEAD"],
                              capture_output=True, text=True, check=True).stdout.strip()
    except Exception:
        return None


def src_dir(project: str, variant: str) -> Path:
    """Carpeta (fuera del repo) que auditan ambos enfoques. El nombre no delata el sembrado."""
    return SRC_BASE / (project if variant == "original" else f"{project}_v2")


def copy_scope(project: dict, dest: Path) -> None:
    src_root = PROJECTS_DIR / project["name"]
    if dest.exists():
        shutil.rmtree(dest)
    dest.mkdir(parents=True)
    ignore = shutil.ignore_patterns(*EXCLUDE_DIRS)
    for entry in project["scope"]:
        if entry.endswith("/"):
            d = entry.rstrip("/")
            shutil.copytree(src_root / d, dest / d, ignore=ignore)
        else:
            for f in src_root.iterdir():
                if f.is_file() and fnmatch.fnmatch(f.name, entry):
                    shutil.copy2(f, dest / f.name)


def count_loc(src: Path) -> int:
    return sum(
        sum(1 for line in f.read_text(encoding="utf-8", errors="ignore").splitlines() if line.strip())
        for f in src.rglob("*.py")
    )


def run_id(project: str, approach: str, variant: str, rep: int) -> str:
    return f"{project}__{approach}__{variant}__r{rep}"


def normalize_finding(f: dict, idx: int, prefix: str) -> dict:
    out = {k: f.get(k) for k in FINDING_FIELDS}
    out["id"] = f.get("id") or f"{prefix}{idx:03d}"
    out["category"] = f.get("category") if f.get("category") in CATEGORIES else "quality"
    out["severity"] = (f.get("severity") or "low").lower()
    if out["severity"] not in SEVERITIES:
        out["severity"] = "low"
    out["file"] = (f.get("file") or "").replace("\\", "/").lstrip("./")
    out["line_start"] = int(f.get("line_start") or 0)
    out["line_end"] = int(f.get("line_end") or out["line_start"])
    out["merged_from"] = f.get("merged_from") or []
    return out


def write_run(meta: dict, findings: list[dict], raw: dict[str, str] | None = None) -> Path:
    """Guarda una ejecución en results/runs/<run_id>/ (meta.json, findings.json, raw/)."""
    rid = run_id(meta["project"], meta["approach"], meta["variant"], meta.get("rep", 1))
    d = RUNS / rid
    d.mkdir(parents=True, exist_ok=True)
    prefix = "T" if meta["approach"] == "static" else "F"
    norm = [normalize_finding(f, i, prefix) for i, f in enumerate(findings, 1)]
    meta = {"run_id": rid, "rep": 1, **meta, "n_findings": len(norm)}
    (d / "meta.json").write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
    (d / "findings.json").write_text(json.dumps(norm, indent=2, ensure_ascii=False), encoding="utf-8")
    if raw:
        (d / "raw").mkdir(exist_ok=True)
        for name, content in raw.items():
            (d / "raw" / name).write_text(content, encoding="utf-8")
    return d
