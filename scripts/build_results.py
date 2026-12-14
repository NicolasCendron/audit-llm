"""Agrega viewer/results/runs/* en viewer/results/index.json, que importa el visor (viewer/).

Uso:
    python scripts/build_results.py [--labeling-sheet]

Calcula por ejecución: recuentos, cobertura de defectos sembrados y precisión (si hay
etiquetas); por proyecto y variante: clusters (pooling) y comparaciones entre ejecuciones.
Con --labeling-sheet genera results/labels/blind_sheet.csv y key.csv.
"""
from __future__ import annotations

import argparse
import csv
import json
import random
from collections import Counter

from common import PROJECTS_DIR, RESULTS, RUNS, load_projects, now_iso

LINE_TOL = 5


# ---------------------------------------------------------------- utilidades
def effective(run: dict) -> list[dict]:
    """Hallazgos que cuentan: todos en static; solo confirmados en skill."""
    if run["meta"]["approach"] == "skill":
        return [f for f in run["findings"] if f.get("verdict") == "confirmed"]
    return run["findings"]


def near(a: dict, b: dict, tol: int = LINE_TOL) -> bool:
    return (a["file"] == b["file"]
            and a["line_start"] - tol <= b["line_end"]
            and b["line_start"] - tol <= a["line_end"])


def compare(fa: list[dict], fb: list[dict]) -> dict:
    """Emparejamiento voraz 1 a 1 por fichero + proximidad de líneas."""
    used, pairs = set(), []
    for a in fa:
        best, dist = None, None
        for j, b in enumerate(fb):
            if j in used or not near(a, b):
                continue
            d = abs(a["line_start"] - b["line_start"])
            if dist is None or d < dist:
                best, dist = j, d
        if best is not None:
            used.add(best)
            pairs.append([a["id"], fb[best]["id"]])
    matched_a = {p[0] for p in pairs}
    return {
        "both": pairs,
        "only_a": [f["id"] for f in fa if f["id"] not in matched_a],
        "only_b": [f["id"] for j, f in enumerate(fb) if j not in used],
    }


def load_runs() -> list[dict]:
    runs = []
    for d in sorted(RUNS.iterdir()) if RUNS.exists() else []:
        if (d / "meta.json").exists():
            runs.append({
                "meta": json.loads((d / "meta.json").read_text(encoding="utf-8")),
                "findings": json.loads((d / "findings.json").read_text(encoding="utf-8")),
            })
    return runs


def load_seeds(project: str) -> list[dict]:
    p = PROJECTS_DIR / "seeds" / f"{project}.applied.json"
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else []


def load_labels() -> dict[str, str]:
    """Etiquetas TP / FP / DUDOSO (= UNCLEAR). Se leen de labels.csv o, si no existe, de la propia
    blind_sheet.csv rellenada a mano."""
    d = RESULTS / "labels"
    p = d / "labels.csv" if (d / "labels.csv").exists() else d / "blind_sheet.csv"
    if not p.exists():
        return {}
    alias = {"DUDOSO": "UNCLEAR", "?": "UNCLEAR", "VP": "TP", "FALSO": "FP"}
    text = p.read_text(encoding="utf-8-sig")
    header = text.split("\n", 1)[0]
    rows = list(csv.DictReader(text.splitlines(), delimiter=";" if header.count(";") > header.count(",") else ","))
    out = {}
    for r in rows:
        lab = (r.get("label") or "").strip().upper()
        if lab:
            out[r["cluster_id"]] = alias.get(lab, lab)
    return out


# ---------------------------------------------------------------- clusters
def load_seed_review() -> set[tuple[str, str, str]]:
    """Emparejamientos excluidos tras la revisión manual (results/seed_review.json)."""
    p = RESULTS / "seed_review.json"
    if not p.exists():
        return set()
    doc = json.loads(p.read_text(encoding="utf-8"))
    return {(e["run_id"], e["seed_id"], e["finding_id"]) for e in doc.get("exclude", [])}


SEED_EXCLUDE: set[tuple[str, str, str]] = set()


def matches(run_id: str, f: dict, s: dict) -> bool:
    """El hallazgo f detecta el defecto s: cerca (±5) y no excluido en la revisión."""
    return near(f, s) and (run_id, s["id"], f["id"]) not in SEED_EXCLUDE


def build_clusters(project: str, variant: str, runs: list[dict], seeds: list[dict]) -> list[dict]:
    items = []
    for r in runs:
        for f in effective(r):
            if variant == "seeded" and any(matches(r["meta"]["run_id"], f, s) for s in seeds):
                continue  # los sembrados se evalúan aparte
            items.append((r["meta"]["approach"], r["meta"]["run_id"], f))
    items.sort(key=lambda x: (x[2]["file"], x[2]["category"], x[2]["line_start"]))
    clusters: list[dict] = []
    for approach, rid, f in items:
        c = clusters[-1] if clusters else None
        if (c and c["file"] == f["file"] and c["category"] == f["category"]
                and f["line_start"] - LINE_TOL <= c["line_end"]):
            c["line_end"] = max(c["line_end"], f["line_end"])
        else:
            c = {"file": f["file"], "category": f["category"], "line_start": f["line_start"],
                 "line_end": f["line_end"], "members": []}
            clusters.append(c)
        c["members"].append({"run_id": rid, "approach": approach, "finding_id": f["id"]})
    for i, c in enumerate(clusters, 1):
        c["cluster_id"] = f"{project}:{variant}:{i:03d}"
        c["approaches"] = sorted({m["approach"] for m in c["members"]})
    return clusters


# ---------------------------------------------------------------- métricas
def run_metrics(run: dict, seeds: list[dict], cl_of: dict, labels: dict) -> dict:
    meta, eff = run["meta"], effective(run)
    m = {
        "n_effective": len(eff),
        "n_total": len(run["findings"]),
        "by_category": dict(Counter(f["category"] for f in eff)),
        "by_severity": dict(Counter(f["severity"] for f in eff)),
        "by_source": dict(Counter(f["source"] for f in eff)),
        "by_rule": dict(Counter(f.get("rule") or f["title"] for f in eff).most_common(15)),
    }
    if meta["approach"] == "skill":
        allf = run["findings"]
        m["validator"] = {
            "raw": len(allf) + sum(len(f.get("merged_from") or []) for f in allf),
            "after_dedup": len(allf),
            "confirmed": sum(f.get("verdict") == "confirmed" for f in allf),
            "rejected": sum(f.get("verdict") == "rejected" for f in allf),
        }
    if meta["variant"] == "seeded" and seeds:
        rid = meta["run_id"]
        hit = {s["id"]: [f["id"] for f in eff if matches(rid, f, s)] for s in seeds}
        det = {k: bool(v) for k, v in hit.items()}
        m["seeded"] = {
            "detected": det,
            "detected_by": hit,
            "n_detected": sum(det.values()),
            "n_seeds": len(seeds),
            "recall": sum(det.values()) / len(seeds),
            "recall_security": _ratio([det[s["id"]] for s in seeds if s["kind"] == "security"]),
            "recall_quality": _ratio([det[s["id"]] for s in seeds if s["kind"] == "quality"]),
            "recall_static_visible": _ratio([det[s["id"]] for s in seeds if s.get("expected_static")]),
            "recall_semantic": _ratio([det[s["id"]] for s in seeds if not s.get("expected_static")]),
        }
        if meta["approach"] == "skill":
            before = {s["id"]: any(matches(rid, f, s) for f in run["findings"]) for s in seeds}
            m["seeded"]["recall_before_validation"] = sum(before.values()) / len(seeds)
            m["seeded"]["lost_after_agents"] = [k for k in before if before[k] and not det[k]]
    lab = [labels.get(cl_of.get((meta["run_id"], f["id"]))) for f in eff]
    tp, fp = lab.count("TP"), lab.count("FP")
    m["labels"] = {"tp": tp, "fp": fp, "unclear": lab.count("UNCLEAR"),
                   "precision": tp / (tp + fp) if tp + fp else None,
                   "fp_rate": fp / (tp + fp + lab.count("UNCLEAR")) if tp + fp else None}
    return m


def _ratio(xs: list[bool]):
    return sum(xs) / len(xs) if xs else None


# ---------------------------------------------------------------- hoja a ciegas
def labeling_sheet(clusters_by_key: dict, findings_index: dict) -> None:
    rows, keys = [], []
    rng = random.Random(42)
    for (project, variant), clusters in clusters_by_key.items():
        if variant != "original":
            continue  # hallazgos reales: se etiqueta la variante original (sin ruido del sembrado)
        sec = [c for c in clusters if c["category"] == "security"]
        qua = [c for c in clusters if c["category"] == "quality"]
        chosen = sec + rng.sample(qua, min(20, len(qua)))
        for c in chosen:
            descs = {findings_index[(m["run_id"], m["finding_id"])]["description"] for m in c["members"]}
            rows.append({"cluster_id": c["cluster_id"], "file": c["file"],
                         "lines": f"{c['line_start']}-{c['line_end']}", "category": c["category"],
                         "descripcion": " || ".join(sorted(descs))[:600], "label": "", "nota": ""})
            keys.append({"cluster_id": c["cluster_id"], "approaches": "+".join(c["approaches"])})
    rng.shuffle(rows)
    out = RESULTS / "labels"
    out.mkdir(exist_ok=True)
    for name, data in (("blind_sheet.csv", rows), ("key.csv", keys)):
        with (out / name).open("w", newline="", encoding="utf-8") as fh:
            if data:
                w = csv.DictWriter(fh, fieldnames=list(data[0]))
                w.writeheader()
                w.writerows(data)
    print(f"Hoja a ciegas: {len(rows)} clusters -> results/labels/blind_sheet.csv")


# ---------------------------------------------------------------- main
def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--labeling-sheet", action="store_true")
    args = ap.parse_args()

    SEED_EXCLUDE.update(load_seed_review())
    runs, labels = load_runs(), load_labels()
    findings_index = {(r["meta"]["run_id"], f["id"]): f for r in runs for f in r["findings"]}
    projects_out, clusters_by_key = [], {}

    for p in load_projects():
        name = p["name"]
        pruns = [r for r in runs if r["meta"]["project"] == name]
        seeds = load_seeds(name)
        clusters, cl_of = {}, {}
        for variant in sorted({r["meta"]["variant"] for r in pruns}):
            vr = [r for r in pruns if r["meta"]["variant"] == variant]
            cs = build_clusters(name, variant, vr, seeds)
            clusters[variant] = cs
            clusters_by_key[(name, variant)] = cs
            for c in cs:
                for m in c["members"]:
                    cl_of[(m["run_id"], m["finding_id"])] = c["cluster_id"]

        # comparación por defecto: static vs skill (misma variante, rep 1)
        comparisons = []
        for variant in clusters:
            a = next((r for r in pruns if r["meta"]["variant"] == variant
                      and r["meta"]["approach"] == "static" and r["meta"]["rep"] == 1), None)
            b = next((r for r in pruns if r["meta"]["variant"] == variant
                      and r["meta"]["approach"] == "skill" and r["meta"]["rep"] == 1), None)
            if a and b:
                comparisons.append({"a": a["meta"]["run_id"], "b": b["meta"]["run_id"],
                                    **compare(effective(a), effective(b))})

        projects_out.append({
            **{k: p.get(k) for k in ("name", "repo", "commit", "type", "license", "scope", "summary", "audited", "github")},
            "seeds": seeds,
            "runs": [{"meta": r["meta"], "findings": r["findings"],
                      "metrics": run_metrics(r, seeds, cl_of, labels),
                      "cluster_of": {f["id"]: cl_of.get((r["meta"]["run_id"], f["id"]))
                                     for f in r["findings"]}} for r in pruns],
            "clusters": clusters,
            "comparisons": comparisons,
        })

    index = {"generated_at": now_iso(), "line_tolerance": LINE_TOL,
             "labels": labels, "projects": projects_out}
    (RESULTS / "index.json").write_text(json.dumps(index, indent=2, ensure_ascii=False), encoding="utf-8")
    # El visor (viewer/) importa este index.json directamente, junto con el código de viewer/projects/.
    print(f"index.json: {len(runs)} ejecuciones, {len(projects_out)} proyectos")
    if args.labeling_sheet:
        labeling_sheet(clusters_by_key, findings_index)


if __name__ == "__main__":
    main()
