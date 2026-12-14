"""Crea la variante sembrada de un proyecto.

    python scripts/seed.py <proyecto|all>

1. Copia el scope del clon (viewer/projects/<p>/) a %TEMP%/auditllm_src/<p>_v2 (copy_scope).
2. Aplica las mutaciones de viewer/projects/seeds/<p>.yaml: cada `original` (y cada `extra_edits`) debe
   aparecer exactamente una vez en su fichero; si no, falla sin dejar la copia a medias.
3. Comprueba que todos los .py modificados compilan.
4. Escribe viewer/projects/seeds/<p>.applied.json con las líneas finales de cada defecto (las que usa
   build_results.py para emparejar hallazgos con tolerancia ±5).

El material de sembrado nunca entra en la copia: el auditor solo ve el código ya mutado.
"""
from __future__ import annotations

import argparse
import json
import py_compile
import shutil
import sys
from collections import defaultdict
from pathlib import Path

import yaml

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import PROJECTS_DIR, copy_scope, get_project, load_projects, src_dir  # noqa: E402

SEEDS_DIR = PROJECTS_DIR / "seeds"
MIN_GAP = 11  # líneas entre defectos del mismo fichero (tolerancia ±5 sin solapes)


def load_seed_file(project: str) -> list[dict]:
    p = SEEDS_DIR / f"{project}.yaml"
    if not p.exists():
        raise SystemExit(f"No existe {p}")
    return yaml.safe_load(p.read_text(encoding="utf-8"))["seeds"]


def apply_file(text: str, edits: list[tuple[str | None, str, str]], rel: str) -> tuple[str, dict[str, tuple[int, int, int]]]:
    """edits: (seed_id | None para extra_edits, original, mutated). Devuelve el texto nuevo y, por seed,
    (line_start, line_end, línea original)."""
    located = []
    for sid, orig, mut in edits:
        n = text.count(orig)
        if n != 1:
            raise SystemExit(f"{rel}: el fragmento de {sid or 'extra_edit'} aparece {n} veces (debe ser 1):\n{orig}")
        located.append((text.index(orig), sid, orig, mut))
    located.sort()
    for (a, _, o, _), (b, sid, _, _) in zip(located, located[1:]):
        if b < a + len(o):
            raise SystemExit(f"{rel}: mutaciones solapadas ({sid})")
    out, cursor, lines = [], 0, {}
    for pos, sid, orig, mut in located:
        chunk = text[cursor:pos]
        out.append(chunk)
        if sid:
            start = "".join(out).count("\n") + 1
            lines[sid] = (start, start + mut.count("\n") if mut else start, text.count("\n", 0, pos) + 1)
        out.append(mut)
        cursor = pos + len(orig)
    out.append(text[cursor:])
    return "".join(out), lines


def seed_project(name: str) -> None:
    project = get_project(name)
    seeds = load_seed_file(name)
    dest = src_dir(name, "seeded")
    tmp = dest.with_name(dest.name + ".tmp")
    copy_scope(project, tmp)

    by_file: dict[str, list] = defaultdict(list)
    for s in seeds:
        by_file[s["file"]].append((s["id"], s["original"], s["mutated"]))
        for e in s.get("extra_edits") or []:
            by_file[s["file"]].append((None, e["original"], e["mutated"]))

    lines: dict[str, tuple[int, int, int]] = {}
    try:
        for rel, edits in by_file.items():
            fp = tmp / rel
            if not fp.is_file():
                raise SystemExit(f"{rel} no está en el scope copiado")
            raw = fp.read_bytes()
            crlf = b"\r\n" in raw
            text = raw.decode("utf-8").replace("\r\n", "\n")
            new, ls = apply_file(text, edits, rel)
            fp.write_bytes((new.replace("\n", "\r\n") if crlf else new).encode("utf-8"))
            if fp.suffix == ".py":
                py_compile.compile(str(fp), doraise=True)
            lines.update(ls)
    except BaseException:
        shutil.rmtree(tmp, ignore_errors=True)
        raise
    for pyc in tmp.rglob("__pycache__"):
        shutil.rmtree(pyc, ignore_errors=True)
    if dest.exists():
        shutil.rmtree(dest)
    tmp.rename(dest)

    applied = []
    for s in seeds:
        start, end, orig_line = lines[s["id"]]
        applied.append({"id": s["id"], "file": s["file"], "line_start": start, "line_end": end,
                        "orig_line": orig_line, "kind": s["kind"], "cwe": s.get("cwe"), "type": s["type"],
                        "title": s.get("title"), "control": bool(s.get("control")),
                        "expected_static": bool(s.get("expected_static")),
                        "detected_static": s.get("detected_static")})
    # aviso si dos defectos del mismo fichero quedan demasiado cerca
    per_file = defaultdict(list)
    for a in applied:
        per_file[a["file"]].append(a)
    for rel, items in per_file.items():
        items.sort(key=lambda a: a["line_start"])
        for x, y in zip(items, items[1:]):
            if y["line_start"] - x["line_end"] < MIN_GAP:
                print(f"  AVISO {rel}: {x['id']} (l.{x['line_end']}) y {y['id']} (l.{y['line_start']}) a menos de {MIN_GAP} líneas")
    out = SEEDS_DIR / f"{name}.applied.json"
    out.write_text(json.dumps(applied, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"{name}: {len(applied)} defectos -> {dest}  ({out.relative_to(PROJECTS_DIR.parent)})")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("project")
    args = ap.parse_args()
    names = [p["name"] for p in load_projects()] if args.project == "all" else [args.project]
    for n in names:
        seed_project(n)


if __name__ == "__main__":
    main()
