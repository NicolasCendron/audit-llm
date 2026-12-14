"""Genera figuras PNG (1920x1080) para la presentación a partir de results/index.json.

Uso:
    python scripts/make_figures.py

Salida: results/figures/<proyecto>/*.png, results/figures/global/*.png y
results/figures/manifest.json (orden de las figuras; el visor importa los PNG directamente). Cada figura se genera solo si hay
datos para ella (p. ej. la de sembrado necesita ejecuciones "seeded").
"""
from __future__ import annotations

import json
from collections import Counter
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

from common import RESULTS  # noqa: E402

FIG = RESULTS / "figures"
# Paleta validada (dataviz skill, slots 1-2): color fijo por enfoque, nunca por rango.
C = {"static": "#257de0", "skill": "#f47230", "both": "#6a4ce2"}
SKILL_PRE = "#f9b48f"  # skill antes del validador (mismo tono, más claro)
NAME = {"static": "Herramienta", "skill": "Skill IA"}
SEV = ["critical", "high", "medium", "low", "info"]
SEV_ES = {"critical": "crítica", "high": "alta", "medium": "media", "low": "baja", "info": "info"}
SEV_C = {"critical": "#0e3d7e", "high": "#1b64be", "medium": "#519ced", "low": "#9dc8f7", "info": "#cce3fd"}
TEXT, TEXT2, GRID = "#191919", "#666666", "#e6e6e6"

plt.rcParams.update({
    "font.family": ["Segoe UI", "DejaVu Sans"], "font.size": 15,
    "axes.edgecolor": GRID, "axes.labelcolor": TEXT2, "axes.titlesize": 22, "axes.titleweight": "bold",
    "axes.titlelocation": "left", "axes.titlepad": 18, "axes.spines.top": False, "axes.spines.right": False,
    "axes.grid": True, "grid.color": GRID, "grid.linewidth": 1, "axes.axisbelow": True,
    "xtick.color": TEXT2, "ytick.color": TEXT, "xtick.labelsize": 13, "ytick.labelsize": 14,
    "legend.frameon": False, "legend.fontsize": 14, "figure.facecolor": "white", "axes.facecolor": "white",
})


def new(nrows=1, ncols=1, **kw):
    fig, ax = plt.subplots(nrows, ncols, figsize=(12, 6.75), dpi=160, **kw)
    return fig, ax


def subtitle(fig, text):
    fig.text(0.012, 0.015, text, color=TEXT2, fontsize=12)


def save(fig, path: Path, made: list[str]):
    path.parent.mkdir(parents=True, exist_ok=True)
    fig.tight_layout(rect=(0, 0.04, 1, 1))
    fig.savefig(path, facecolor="white")
    plt.close(fig)
    made.append(path.relative_to(FIG).as_posix())
    print("  ", path.relative_to(RESULTS))


def eff(run):
    if run["meta"]["approach"] == "skill":
        return [f for f in run["findings"] if f.get("verdict") == "confirmed"]
    return run["findings"]


def pick(runs, approach, variant=None, rep=1):
    for r in runs:
        m = r["meta"]
        if m["approach"] == approach and m["rep"] == rep and (variant is None or m["variant"] == variant):
            return r
    return None


def main_variant(runs):
    return "seeded" if any(r["meta"]["variant"] == "seeded" for r in runs) else "original"


def label_bars(ax, bars, fmt="{:.0f}", horizontal=True):
    for b in bars:
        v = b.get_width() if horizontal else b.get_height()
        if v <= 0:
            continue
        if horizontal:
            ax.text(v, b.get_y() + b.get_height() / 2, " " + fmt.format(v), va="center", color=TEXT, fontsize=13)
        else:
            ax.text(b.get_x() + b.get_width() / 2, v, fmt.format(v), ha="center", va="bottom", color=TEXT, fontsize=13)


# ---------------------------------------------------------------- por proyecto
def fig_por_categoria(p, runs, out, made):
    variant = main_variant(runs)
    present = [a for a in ("static", "skill") if pick(runs, a, variant)]
    if not present:
        return
    cats = [("security", "Seguridad"), ("quality", "Calidad")]
    fig, ax = new()
    h = 0.8 / len(present)
    for i, a in enumerate(present):
        cnt = Counter(f["category"] for f in eff(pick(runs, a, variant)))
        ys = [k + (i - (len(present) - 1) / 2) * h for k in range(len(cats))]
        bars = ax.barh(ys, [cnt.get(c, 0) for c, _ in cats], height=h * 0.92, color=C[a], label=NAME[a])
        label_bars(ax, bars)
    ax.set_yticks(range(len(cats)), [l for _, l in cats])
    ax.invert_yaxis()
    ax.grid(axis="y", visible=False)
    ax.set_xlabel("nº de hallazgos")
    ax.set_title(f"{p['name']}: hallazgos por categoría")
    if len(present) > 1:
        ax.legend(loc="lower right")
    subtitle(fig, f"Variante: {'sembrada' if variant == 'seeded' else 'original'}. Skill: solo hallazgos confirmados por el validador.")
    save(fig, out / "hallazgos_por_categoria.png", made)


def fig_severidad(p, runs, out, made):
    variant = main_variant(runs)
    present = [a for a in ("static", "skill") if pick(runs, a, variant)]
    if not present:
        return
    fig, ax = new()
    left = [0] * len(present)
    for s in SEV:
        vals = [Counter(f["severity"] for f in eff(pick(runs, a, variant))).get(s, 0) for a in present]
        if not any(vals):
            continue
        ax.barh(range(len(present)), vals, left=left, color=SEV_C[s], label=SEV_ES[s], height=0.55,
                edgecolor="white", linewidth=2)
        for i, v in enumerate(vals):
            if v >= 3:
                ax.text(left[i] + v / 2, i, str(v), ha="center", va="center", fontsize=12,
                        color="white" if s in ("critical", "high", "medium") else TEXT)
        left = [l + v for l, v in zip(left, vals)]
    ax.set_yticks(range(len(present)), [NAME[a] for a in present])
    ax.set_ylim(-0.9, max(len(present), 2) - 0.1)
    ax.invert_yaxis()
    ax.grid(axis="y", visible=False)
    ax.set_xlabel("nº de hallazgos")
    ax.set_title(f"{p['name']}: severidad de los hallazgos")
    ax.legend(ncol=5, loc="upper center", bbox_to_anchor=(0.5, -0.12))
    save(fig, out / "severidad.png", made)


def fig_reglas(p, runs, out, made):
    r = pick(runs, "static", main_variant(runs))
    if not r or not r["findings"]:
        return
    cnt = Counter((f.get("rule") or f["title"], f["category"], f["source"]) for f in r["findings"]).most_common(12)
    fig, ax = new()
    labels = [f"{rule.split('.')[-1]}  ({src})" for (rule, _, src), _ in cnt]
    vals = [n for _, n in cnt]
    cols = [C["static"] if cat == "security" else "#9dc8f7" for (_, cat, _), _ in cnt]
    bars = ax.barh(range(len(cnt)), vals, color=cols, height=0.7)
    label_bars(ax, bars)
    ax.set_yticks(range(len(cnt)), labels, fontsize=13)
    ax.invert_yaxis()
    ax.grid(axis="y", visible=False)
    ax.set_xlabel("nº de avisos")
    ax.set_title(f"{p['name']}: qué reporta la herramienta estática")
    from matplotlib.patches import Patch
    ax.legend(handles=[Patch(color=C["static"], label="seguridad"), Patch(color="#9dc8f7", label="calidad")], loc="lower right")
    subtitle(fig, "Reglas más frecuentes de Bandit / Semgrep / Ruff.")
    save(fig, out / "reglas_herramienta.png", made)


def fig_comparacion(p, comparisons, out, made):
    if not comparisons:
        return
    c = comparisons[-1]
    vals = [len(c["only_a"]), len(c["both"]), len(c["only_b"])]
    labels = ["Solo Herramienta", "Ambas", "Solo Skill IA"]
    cols = [C["static"], C["both"], C["skill"]]
    fig, ax = new()
    left = 0
    for v, l, col in zip(vals, labels, cols):
        ax.barh([0], [v], left=left, color=col, height=0.5, edgecolor="white", linewidth=2)
        if v:
            ax.text(left + v / 2, 0, f"{l}\n{v}", ha="center", va="center", color="white", fontsize=15, fontweight="bold")
        left += v
    ax.set_yticks([])
    ax.grid(False)
    ax.spines["left"].set_visible(False)
    ax.set_xlabel("nº de hallazgos (emparejados por fichero y líneas ±5)")
    ax.set_title(f"{p['name']}: ¿encuentran lo mismo?")
    save(fig, out / "comparacion.png", made)


def fig_sembrado(p, runs, out, made):
    seeds = p["seeds"]
    seeded = [r for r in runs if r["meta"]["variant"] == "seeded" and r["metrics"].get("seeded")]
    if not seeds or not seeded:
        return
    fig, ax = new()
    for j, r in enumerate(seeded):
        det = r["metrics"]["seeded"]["detected"]
        lost = set(r["metrics"]["seeded"].get("lost_after_agents") or [])
        for i, s in enumerate(seeds):
            hit = det.get(s["id"])
            color = C[r["meta"]["approach"]] if hit else (SKILL_PRE if s["id"] in lost else "#efefef")
            ax.scatter(j, i, s=520, marker="s", color=color, edgecolor="white", linewidth=2)
            ax.text(j, i, "✓" if hit else ("R" if s["id"] in lost else "✗"), ha="center", va="center", fontsize=15,
                    color="white" if hit or s["id"] in lost else "#999999", fontweight="bold")
    ax.set_xticks(range(len(seeded)), [f"{NAME[r['meta']['approach']]}\n{r['metrics']['seeded']['recall']:.0%}" for r in seeded])
    ax.set_yticks(range(len(seeds)), [f"{s['id']} · {'seg' if s['kind'] == 'security' else 'cal'} · {(s.get('title') or s['type'])[:42]}"
                                      + ("  (control)" if s.get("control") else "") for s in seeds], fontsize=11)
    ax.set_xlim(-0.6, len(seeded) - 0.4)
    ax.invert_yaxis()
    ax.grid(False)
    ax.set_title(f"{p['name']}: defectos sembrados detectados")
    subtitle(fig, "✓ = hallazgo que describe el defecto (mismo fichero, ±5 líneas, revisado). R = lo encontró un agente pero no llegó al informe final (fusión de duplicados o validador).")
    save(fig, out / "sembrado.png", made)


def fig_validador(p, runs, out, made):
    r = pick(runs, "skill", main_variant(runs))
    if not r or "validator" not in r["metrics"]:
        return
    v = r["metrics"]["validator"]
    steps = [("Hallazgos brutos\n(Seguridad + Calidad)", v["raw"]), ("Tras quitar\nduplicados", v["after_dedup"]),
             ("Confirmados por\nel validador", v["confirmed"])]
    fig, ax = new()
    bars = ax.bar(range(3), [s[1] for s in steps], color=["#f9b48f", "#f6915b", C["skill"]], width=0.6)
    label_bars(ax, bars, horizontal=False)
    ax.set_xticks(range(3), [s[0] for s in steps])
    ax.grid(axis="x", visible=False)
    ax.set_ylabel("nº de hallazgos")
    ax.set_title(f"{p['name']}: el validador filtra {v['rejected']} de {v['after_dedup']} hallazgos")
    save(fig, out / "validador.png", made)


# ---------------------------------------------------------------- globales
def fig_global_tiempo_coste(projects, out, made):
    rows = [(p["name"], a, pick(p["runs"], a, main_variant(p["runs"]))) for p in projects for a in ("static", "skill")]
    rows = [(n, a, r) for n, a, r in rows if r]
    if not rows:
        return
    names = list(dict.fromkeys(n for n, _, _ in rows))
    present = [a for a in ("static", "skill") if any(x == a for _, x, _ in rows)]
    metrics = [("wall_time_s", "Tiempo (s)", "{:.0f}")] + ([("cost_usd", "Coste (USD)", "{:.2f}")] if "skill" in present else [])
    fig, axes = new(1, len(metrics))
    axes = [axes] if len(metrics) == 1 else list(axes)
    h = 0.8 / len(present)
    for ax, (key, title, fmt) in zip(axes, metrics):
        for i, a in enumerate(present):
            vals = [next((r["meta"].get(key) or 0 for n2, a2, r in rows if n2 == n and a2 == a), 0) for n in names]
            bars = ax.barh([k + (i - (len(present) - 1) / 2) * h for k in range(len(names))], vals,
                           height=h * 0.92, color=C[a], label=NAME[a])
            label_bars(ax, bars, fmt)
        ax.set_yticks(range(len(names)), names)
        ax.invert_yaxis()
        ax.grid(axis="y", visible=False)
        ax.set_title(title, fontsize=17)
    if len(present) > 1:
        fig.legend(*axes[0].get_legend_handles_labels(), loc="upper right", ncol=2)
    fig.suptitle("Coste de auditar: tiempo y dinero", x=0.012, ha="left", fontsize=22, fontweight="bold")
    save(fig, out / "tiempo_coste.png", made)


def fig_global_seguridad(projects, out, made):
    names = [p["name"] for p in projects if p["runs"]]
    present = [a for a in ("static", "skill") if any(pick(p["runs"], a, main_variant(p["runs"])) for p in projects)]
    if not names:
        return
    fig, ax = new()
    h = 0.8 / len(present)
    for i, a in enumerate(present):
        vals = []
        for p in projects:
            if not p["runs"]:
                continue
            r = pick(p["runs"], a, main_variant(p["runs"]))
            vals.append(sum(f["category"] == "security" for f in eff(r)) if r else 0)
        bars = ax.barh([k + (i - (len(present) - 1) / 2) * h for k in range(len(names))], vals,
                       height=h * 0.92, color=C[a], label=NAME[a])
        label_bars(ax, bars)
    ax.set_yticks(range(len(names)), names)
    ax.invert_yaxis()
    ax.grid(axis="y", visible=False)
    ax.set_xlabel("nº de hallazgos de seguridad")
    ax.set_title("Hallazgos de seguridad por proyecto")
    if len(present) > 1:
        ax.legend(loc="lower right")
    save(fig, out / "seguridad_por_proyecto.png", made)


def fig_global_sembrado(projects, out, made):
    """Cobertura sembrada por proyecto, separada en seguridad y calidad, con recuentos k/n (también el 0)."""
    rows = []
    for p in projects:
        for a in ("static", "skill"):
            r = pick(p["runs"], a, "seeded")
            if r and r["metrics"].get("seeded"):
                det = r["metrics"]["seeded"]["detected"]
                for kind in ("security", "quality"):
                    ids = [s["id"] for s in p["seeds"] if s["kind"] == kind]
                    rows.append((p["name"], a, kind, sum(det[i] for i in ids), len(ids)))
    if not rows:
        return
    fig, axes = new(1, 2, sharey=True)
    names = list(dict.fromkeys(r[0] for r in rows))
    present = [a for a in ("static", "skill") if any(r[1] == a for r in rows)]
    h = 0.8 / len(present)
    for ax, kind, title in ((axes[0], "security", "Seguridad"), (axes[1], "quality", "Calidad")):
        for i, a in enumerate(present):
            vals = [next((r for r in rows if r[0] == n and r[1] == a and r[2] == kind), None) for n in names]
            ys = [k + (i - (len(present) - 1) / 2) * h for k in range(len(names))]
            ax.barh(ys, [(v[3] / v[4] * 100) if v else 0 for v in vals], height=h * 0.92, color=C[a], label=NAME[a])
            for y, v in zip(ys, vals):
                if v:
                    ax.text(v[3] / v[4] * 100, y, f" {v[3]}/{v[4]}", va="center", color=TEXT, fontsize=13)
        ax.set_xlim(0, 115)
        ax.set_yticks(range(len(names)), names)
        ax.invert_yaxis()
        ax.grid(axis="y", visible=False)
        ax.set_xlabel("% de defectos sembrados detectados")
        ax.set_title(title, fontsize=17)
    if len(present) > 1:
        fig.legend(*axes[0].get_legend_handles_labels(), loc="upper right", ncol=2)
    fig.suptitle("Cobertura sobre defectos sembrados", x=0.012, ha="left", fontsize=22, fontweight="bold")
    subtitle(fig, "Detectado = hallazgo final (en la skill, confirmado por el validador) que describe el defecto: mismo fichero, ±5 líneas, revisado.")
    save(fig, out / "cobertura_sembrada.png", made)


def fig_global_sembrado_total(projects, out, made):
    """Total de los 3 proyectos: herramienta, skill antes del validador y skill final."""
    tot = {"static": [0, 0], "pre": [0, 0], "skill": [0, 0]}
    for p in projects:
        for a in ("static", "skill"):
            r = pick(p["runs"], a, "seeded")
            if not (r and r["metrics"].get("seeded")):
                continue
            s = r["metrics"]["seeded"]
            n = len(s["detected"])
            tot[a][0] += sum(s["detected"].values()); tot[a][1] += n
            if a == "skill":
                tot["pre"][0] += round(s["recall_before_validation"] * n); tot["pre"][1] += n
    if not tot["static"][1] and not tot["skill"][1]:
        return
    items = [("Herramienta\n(Bandit + Semgrep + Ruff)", tot["static"], C["static"]),
             ("Skill IA: agentes\n(antes del validador)", tot["pre"], SKILL_PRE),
             ("Skill IA: resultado final\n(tras el validador)", tot["skill"], C["skill"])]
    items = [it for it in items if it[1][1]]
    fig, ax = new()
    ys = range(len(items))
    ax.barh(ys, [k / n * 100 for _, (k, n), _ in items], color=[c for *_, c in items], height=0.6)
    for y, (_, (k, n), _) in zip(ys, items):
        ax.text(k / n * 100, y, f"  {k}/{n}  ({k / n:.0%})", va="center", color=TEXT, fontsize=16)
    ax.set_yticks(list(ys), [it[0] for it in items])
    ax.set_xlim(0, 115)
    ax.invert_yaxis()
    ax.grid(axis="y", visible=False)
    ax.set_xlabel("% de defectos sembrados detectados (3 proyectos)")
    ax.set_title("Defectos sembrados detectados en total")
    subtitle(fig, "60 defectos (20 por proyecto; 41 de seguridad y 19 de calidad). Una ejecución por enfoque y proyecto.")
    save(fig, out / "cobertura_sembrada_total.png", made)


def fig_global_precision(projects, out, made):
    rows = []
    for p in projects:
        for a in ("static", "skill"):
            r = pick(p["runs"], a, "original")  # el etiquetado a ciegas es de la variante original
            if r and r["metrics"]["labels"]["precision"] is not None:
                rows.append((p["name"], a, r["metrics"]["labels"]["precision"]))
    if not rows:
        return
    names = list(dict.fromkeys(r[0] for r in rows))
    present = [a for a in ("static", "skill") if any(r[1] == a for r in rows)]
    fig, ax = new()
    h = 0.8 / len(present)
    for i, a in enumerate(present):
        vals = [next((r[2] * 100 for r in rows if r[0] == n and r[1] == a), 0) for n in names]
        bars = ax.barh([k + (i - (len(present) - 1) / 2) * h for k in range(len(names))], vals,
                       height=h * 0.92, color=C[a], label=NAME[a])
        label_bars(ax, bars, "{:.0f}%")
    ax.set_xlim(0, 110)
    ax.set_yticks(range(len(names)), names)
    ax.invert_yaxis()
    ax.grid(axis="y", visible=False)
    ax.set_xlabel("precisión = TP / (TP + FP), sobre la muestra etiquetada a ciegas")
    ax.set_title("Precisión: ¿cuántos hallazgos son problemas reales?")
    if len(present) > 1:
        ax.legend(loc="lower right")
    save(fig, out / "precision.png", made)


def main():
    index = json.loads((RESULTS / "index.json").read_text(encoding="utf-8"))
    manifest = {}
    for p in index["projects"]:
        if not p["runs"]:
            continue
        out, made = FIG / p["name"], []
        print(p["name"])
        for fn in (fig_por_categoria, fig_severidad, fig_reglas, fig_sembrado, fig_validador):
            fn(p, p["runs"], out, made)
        fig_comparacion(p, p["comparisons"], out, made)
        manifest[p["name"]] = made
    made = []
    print("global")
    for fn in (fig_global_sembrado_total, fig_global_sembrado, fig_global_seguridad, fig_global_precision,
               fig_global_tiempo_coste):
        fn(index["projects"], FIG / "global", made)
    manifest["global"] = made
    (FIG / "manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print("manifest.json OK")


if __name__ == "__main__":
    main()
