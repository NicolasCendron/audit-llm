"""Traducción al español de los mensajes de Bandit, Ruff y Semgrep.

Se aplica en run_static.py al normalizar y, para ejecuciones ya guardadas, con:
    python scripts/i18n_es.py            # traduce results/runs/*static*/findings.json
El texto original se conserva en `title_orig` y `description_orig`.
"""
from __future__ import annotations

import json
import re

# regla -> título en español (se antepone el id de la regla)
TITLES = {
    "B101": "uso de assert",
    "B104": "escucha en todas las interfaces",
    "B105": "posible contraseña en el código",
    "B110": "try/except/pass",
    "B314": "parseo de XML no confiable",
    "B404": "importación de subprocess",
    "B405": "importación de xml.etree",
    "B603": "subprocess sin shell=True",
    "B607": "proceso con ruta parcial",
    "B608": "posible inyección SQL",
    "B008": "llamada a función en valor por defecto",
    "B904": "raise sin from dentro de except",
    "C901": "función demasiado compleja",
    "E702": "varias sentencias en una línea (;)",
    "E731": "asignación de lambda",
    "F401": "importación sin usar",
    "F841": "variable local sin usar",
    "PLW0603": "uso de global",
    "PLW2901": "variable del bucle sobrescrita",
    "SIM102": "if anidados combinables",
    "SIM105": "excepción suprimible",
    "SIM115": "open sin gestor de contexto",
    "SIM117": "with anidados combinables",
    "avoid_app_run_with_bad_host": "app Flask escuchando en 0.0.0.0",
    "ssrf-requests": "posible SSRF",
}

# (regex sobre el mensaje original, plantilla en español)
DESCRIPTIONS = [
    (r"Use of assert detected.*", "Se usa assert. El código del assert se elimina al compilar con optimización."),
    (r"Possible binding to all interfaces\.", "Posible escucha en todas las interfaces de red."),
    (r"Possible hardcoded password: (.*)", r"Posible contraseña fija en el código: \1"),
    (r"Try, Except, Pass detected\.", "Se detecta try/except/pass (el error se ignora en silencio)."),
    (r"Using (\S+) to parse untrusted XML data is known to be vulnerable to XML attacks.*",
     r"Usar \1 para parsear XML no confiable es vulnerable a ataques XML. Sustitúyelo por el equivalente de defusedxml o llama a defusedxml.defuse_stdlib()."),
    (r"Consider possible security implications associated with the (\S+) module\.",
     r"Revisa las implicaciones de seguridad del módulo \1."),
    (r"subprocess call - check for execution of untrusted input\.",
     "Llamada a subprocess: comprueba que no ejecuta entradas no confiables."),
    (r"Starting a process with a partial executable path", "Se lanza un proceso con una ruta parcial del ejecutable."),
    (r"Possible SQL injection vector through string-based query construction\.",
     "Posible vector de inyección SQL por construir la consulta con cadenas."),
    (r"Do not perform function call `(.+?)` in parameter defaults.*",
     r"No llames a la función `\1` en los valores por defecto de los parámetros; hazlo dentro de la función o léelo de una variable a nivel de módulo."),
    (r"Within an `except` clause, raise exceptions with .*",
     "Dentro de un `except`, lanza las excepciones con `raise ... from err` o `raise ... from None` para distinguirlas de los errores del propio manejo de la excepción."),
    (r"`(.+?)` is too complex \((\d+) > (\d+)\)", r"`\1` es demasiado compleja (complejidad \2 > \3)."),
    (r"Multiple statements on one line \(semicolon\)", "Varias sentencias en una línea (punto y coma)."),
    (r"Do not assign a `lambda` expression, use a `def`", "No asignes una expresión `lambda`; usa `def`."),
    (r"`(.+?)` imported but unused", r"`\1` se importa pero no se usa."),
    (r"Local variable `(.+?)` is assigned to but never used", r"La variable local `\1` se asigna pero nunca se usa."),
    (r"Using the global statement to update `(.+?)` is discouraged",
     r"Se desaconseja usar `global` para actualizar `\1`."),
    (r"`for` loop variable `(.+?)` overwritten by assignment target",
     r"La variable `\1` del bucle `for` se sobrescribe con una asignación."),
    (r"Use a single `if` statement instead of nested `if` statements", "Usa un único `if` en lugar de `if` anidados."),
    (r"Use `contextlib.suppress\((.+?)\)` instead of `try`-`except`-`pass`",
     r"Usa `contextlib.suppress(\1)` en lugar de `try`-`except`-`pass`."),
    (r"Use a context manager for opening files", "Usa un gestor de contexto (`with`) para abrir ficheros."),
    (r"Use a single `with` statement with multiple contexts instead of nested `with` statements",
     "Usa un único `with` con varios contextos en lugar de `with` anidados."),
    (r"Running flask app with host 0.0.0.0 could expose the server publicly\.",
     "Ejecutar la app Flask con host 0.0.0.0 puede exponer el servidor públicamente."),
    (r"Data from request object is passed to a new server-side request.*",
     "Datos de la petición se usan en una nueva petición desde el servidor. Esto podría permitir SSRF (Server-Side Request Forgery)."),
]


def rule_key(f: dict) -> str:
    return (f.get("rule") or "").split(".")[-1]


def translate(f: dict) -> dict:
    """Traduce title/description in situ (idempotente). Guarda los originales."""
    if f.get("title_orig") is not None:
        return f
    key = rule_key(f)
    title, desc = f.get("title") or "", f.get("description") or ""
    if key in TITLES:
        f["title_orig"] = title
        f["title"] = f"{key} {TITLES[key]}" if not key.startswith(("avoid_", "ssrf")) else TITLES[key]
    for pat, rep in DESCRIPTIONS:
        if re.fullmatch(pat, desc, flags=re.S):
            f["description_orig"] = desc
            f["description"] = re.sub(pat, rep, desc, flags=re.S)
            break
    return f


def main() -> None:
    from common import RESULTS
    missing = set()
    for p in sorted((RESULTS / "runs").glob("*__static__*/findings.json")):
        data = json.loads(p.read_text(encoding="utf-8"))
        fs = data if isinstance(data, list) else data["findings"]
        for f in fs:
            translate(f)
            if f.get("title_orig") is None or f.get("description_orig") is None:
                missing.add(f"{rule_key(f)}: {f.get('description', '')[:80]}")
        p.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
        print("traducido", p.parent.name)
    for m in sorted(missing):
        print("  SIN TRADUCCIÓN ->", m)


if __name__ == "__main__":
    main()
