// Resaltado de sintaxis mínimo (Python y JavaScript) para las vistas de código.

export type TokenClass = "" | "kw" | "str" | "com" | "num" | "fn" | "dec";
export type Token = [TokenClass, string];
type Lang = "py" | "js" | "txt";

const KW: Record<"py" | "js", Set<string>> = {
  py: new Set(
    "False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield self cls".split(
      " ",
    ),
  ),
  js: new Set(
    "const let var function return if else for while do async await new class import export from try catch finally throw true false null undefined this of in typeof instanceof switch case break continue default".split(
      " ",
    ),
  ),
};

const PY_RE =
  /(#.*$)|([rRbBfFuU]{0,2}(?:"""|'''))|([rRbBfFuU]{0,2}(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'))|(\b\d[\d_]*(?:\.\d+)?\b)|(@[A-Za-z_][\w.]*)|([A-Za-z_]\w*)/g;
const JS_RE =
  /(\/\/.*$)|(\/\*)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|(\b\d[\d_]*(?:\.\d+)?\b)|(@@@)|([A-Za-z_$][\w$]*)/g;

const langOf = (file: string): Lang => (/\.py$/.test(file) ? "py" : /\.(m?js|ts)$/.test(file) ? "js" : "txt");

const cache = new Map<string, Token[][]>();

/** Devuelve, por cada línea del fichero, su lista de tokens. Soporta strings y comentarios multilínea. */
export function tokenize(text: string, file: string): Token[][] {
  const ck = file + "\u0000" + text.length;
  const hit = cache.get(ck);
  if (hit) return hit;

  const lang = langOf(file);
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const out: Token[][] = [];
  let open: [string, TokenClass] | null = null; // [cierre, clase] de un string/comentario multilínea abierto

  for (const line of lines) {
    if (lang === "txt") {
      out.push([["", line]]);
      continue;
    }
    const re = lang === "py" ? PY_RE : JS_RE;
    const toks: Token[] = [];
    const push = (c: TokenClass, s: string) => {
      if (s) toks.push([c, s]);
    };
    let i = 0;
    if (open) {
      const j = line.indexOf(open[0]);
      if (j < 0) {
        out.push([[open[1], line]]);
        continue;
      }
      push(open[1], line.slice(0, j + open[0].length));
      i = j + open[0].length;
      open = null;
    }
    re.lastIndex = i;
    let m: RegExpExecArray | null;
    let prev = "";
    while ((m = re.exec(line))) {
      push("", line.slice(i, m.index));
      const s = m[0];
      if (m[2]) {
        const close = lang === "py" ? s.slice(-3) : "*/";
        const cls: TokenClass = lang === "py" ? "str" : "com";
        const j = line.indexOf(close, m.index + s.length);
        if (j < 0) {
          push(cls, line.slice(m.index));
          open = [close, cls];
          i = line.length;
          break;
        }
        push(cls, line.slice(m.index, j + close.length));
        i = re.lastIndex = j + close.length;
        prev = "";
        continue;
      }
      if (m[1]) push("com", s);
      else if (m[3]) push("str", s);
      else if (m[4]) push("num", s);
      else if (m[5]) push("dec", s);
      else if (KW[lang].has(s)) push("kw", s);
      else if (prev === "def" || prev === "class" || prev === "function") push("fn", s);
      else push("", s);
      prev = m[6] ? s : "";
      i = re.lastIndex;
    }
    push("", line.slice(i));
    out.push(toks);
  }
  cache.set(ck, out);
  return out;
}
