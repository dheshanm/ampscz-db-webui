/**
 * REDCap branching-logic evaluator (the subset used by the AMPSCZ dictionary).
 *
 * Grammar (lowest → highest precedence):
 *   or  →  and  →  comparison (= == <> != < > <= >=)  →  + -  →  * /  →  unary -  →  primary
 *   primary: [var] | [event][var] | [var(code)] | number | 'string' | "string"
 *          | true | false | ( expr ) | fn(args)
 *
 * Semantics follow REDCap:
 *   - a missing value is blank (""); a checkbox option that is missing is 0
 *   - = / <> compare numerically when both sides are numbers, else as strings;
 *     blank only equals blank
 *   - < > <= >= are false when either side is blank
 *   - datediff() with a blank date is blank
 *
 * Two operands side by side (e.g. `[x]''`, what the old HTML-stripping did to
 * `[x]<>''`) are a parse error, so damaged logic is reported, never guessed.
 */

import { checkboxKey, isChecked, isUnchecked } from "./choices";
import { formatValue } from "./format";
import { refKey } from "./piping";

type Val = string | number | boolean;

type Node =
  | { k: "ref"; event?: string; name: string; code?: string }
  | { k: "lit"; v: Val }
  | { k: "bin"; op: string; l: Node; r: Node }
  | { k: "neg"; e: Node }
  | { k: "call"; name: string; args: Node[] };

type Tok =
  | { t: "ref"; event?: string; name: string; code?: string }
  | { t: "num"; v: number }
  | { t: "str"; v: string }
  | { t: "op"; v: string }
  | { t: "id"; v: string }
  | { t: "(" | ")" | "," };

export class BranchingError extends Error {}

/* ------------------------------------------------------------------ tokenizer */

const OPS = ["<>", "!=", "<=", ">=", "==", "=", "<", ">", "+", "-", "*", "/"];

function tokenize(src: string): Tok[] {
  const toks: Tok[] = [];
  let i = 0;
  const readBracket = () => {
    const end = src.indexOf("]", i);
    if (end === -1) throw new BranchingError("unclosed [");
    const content = src.slice(i + 1, end).trim();
    i = end + 1;
    return content;
  };

  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === "[") {
      let content = readBracket();
      let event: string | undefined;
      // [event][var]: an event prefix is immediately followed by another bracket.
      if (src[i] === "[" && /_arm_\d+$/.test(content)) {
        event = content;
        content = readBracket();
      }
      const cb = /^([A-Za-z0-9_]+)\((.+)\)$/.exec(content);
      if (cb) toks.push({ t: "ref", event, name: cb[1], code: cb[2].trim() });
      else if (/^[A-Za-z0-9_]+$/.test(content)) toks.push({ t: "ref", event, name: content });
      else throw new BranchingError(`unsupported reference [${content}]`);
      continue;
    }
    if (ch === "'" || ch === '"') {
      const end = src.indexOf(ch, i + 1);
      if (end === -1) throw new BranchingError("unclosed string");
      toks.push({ t: "str", v: src.slice(i + 1, end) });
      i = end + 1;
      continue;
    }
    const num = /^(\d+(\.\d+)?|\.\d+)/.exec(src.slice(i));
    if (num) {
      toks.push({ t: "num", v: Number(num[0]) });
      i += num[0].length;
      continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (op) {
      toks.push({ t: "op", v: op === "==" ? "=" : op === "!=" ? "<>" : op });
      i += op.length;
      continue;
    }
    if (ch === "(" || ch === ")" || ch === ",") {
      toks.push({ t: ch });
      i++;
      continue;
    }
    const id = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i));
    if (id) {
      const w = id[0].toLowerCase();
      toks.push(w === "and" || w === "or" ? { t: "op", v: w } : { t: "id", v: w });
      i += id[0].length;
      continue;
    }
    throw new BranchingError(`unexpected character "${ch}"`);
  }
  return toks;
}

/* ------------------------------------------------------------------ parser */

function parse(src: string): Node {
  const toks = tokenize(src);
  let p = 0;
  const peek = () => toks[p];
  const isOp = (...ops: string[]) => {
    const t = peek();
    return t?.t === "op" && ops.includes(t.v);
  };
  const expect = (t: Tok["t"]) => {
    if (peek()?.t !== t) throw new BranchingError(`expected "${t}"`);
    p++;
  };

  const binary = (next: () => Node, ops: string[]) => () => {
    let l = next();
    while (isOp(...ops)) {
      const op = (toks[p++] as { v: string }).v;
      l = { k: "bin", op, l, r: next() };
    }
    return l;
  };

  const primary = (): Node => {
    const t = toks[p++];
    if (!t) throw new BranchingError("unexpected end of expression");
    switch (t.t) {
      case "num":
        return { k: "lit", v: t.v };
      case "str":
        return { k: "lit", v: t.v };
      case "ref":
        return { k: "ref", event: t.event, name: t.name, code: t.code };
      case "(": {
        const e = or();
        expect(")");
        return e;
      }
      case "id": {
        if (t.v === "true" || t.v === "false") return { k: "lit", v: t.v === "true" };
        expect("(");
        const args: Node[] = [];
        if (peek()?.t !== ")") {
          args.push(or());
          while (peek()?.t === ",") {
            p++;
            args.push(or());
          }
        }
        expect(")");
        return { k: "call", name: t.v, args };
      }
      default:
        throw new BranchingError(`unexpected "${t.t === "op" ? t.v : t.t}"`);
    }
  };
  const unary = (): Node => {
    if (isOp("-")) {
      p++;
      return { k: "neg", e: unary() };
    }
    if (isOp("+")) {
      p++;
      return unary();
    }
    return primary();
  };
  const mul = binary(unary, ["*", "/"]);
  const add = binary(mul, ["+", "-"]);
  const cmp = (): Node => {
    const l = add();
    if (isOp("=", "<>", "<", ">", "<=", ">=")) {
      const op = (toks[p++] as { v: string }).v;
      return { k: "bin", op, l, r: add() };
    }
    return l;
  };
  const and = binary(cmp, ["and"]);
  const or = binary(and, ["or"]);

  const ast = or();
  if (p < toks.length) {
    const t = toks[p];
    const what = t.t === "op" || t.t === "num" || t.t === "id" || t.t === "str" ? `${t.v}` : t.t === "ref" ? `[${t.name}]` : t.t;
    throw new BranchingError(`unexpected "${what}" (missing operator?)`);
  }
  return ast;
}

const astCache = new Map<string, Node>();
function parseCached(src: string): Node {
  let ast = astCache.get(src);
  if (!ast) {
    ast = parse(src);
    if (astCache.size > 50_000) astCache.clear();
    astCache.set(src, ast);
  }
  return ast;
}

/* ------------------------------------------------------------------ evaluation */

export interface BranchingContext {
  /** Event whose values unqualified [var] references read. */
  event: string;
  /** event -> variable -> stored value (all forms merged). */
  values: Record<string, Record<string, unknown>>;
}

const blank = (v: Val) => v === "";

function toNum(v: Val): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "boolean") return v ? 1 : 0;
  const s = v.trim();
  return /^-?(\d+(\.\d+)?|\.\d+)$/.test(s) ? Number(s) : null;
}

export function truthy(v: Val): boolean {
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return Number.isFinite(v) && v !== 0;
  if (blank(v)) return false;
  const n = toNum(v);
  return n === null ? true : n !== 0;
}

function normalize(raw: unknown): Val {
  if (raw === undefined || raw === null) return "";
  if (typeof raw === "number" || typeof raw === "boolean") return raw;
  if (typeof raw === "string") return formatValue(raw).trim();
  return String(raw);
}

function compare(op: string, a: Val, b: Val): boolean {
  if (op === "=" || op === "<>") {
    let eq: boolean;
    if (blank(a) || blank(b)) eq = blank(a) && blank(b);
    else {
      const na = toNum(a);
      const nb = toNum(b);
      eq = na !== null && nb !== null ? na === nb : String(a) === String(b);
    }
    return op === "=" ? eq : !eq;
  }
  if (blank(a) || blank(b)) return false;
  const na = toNum(a);
  const nb = toNum(b);
  let c: number;
  if (na !== null && nb !== null) c = na - nb;
  else if (typeof a === "string" && typeof b === "string") c = a < b ? -1 : a > b ? 1 : 0;
  else return false;
  switch (op) {
    case "<":
      return c < 0;
    case ">":
      return c > 0;
    case "<=":
      return c <= 0;
    default:
      return c >= 0;
  }
}

function arith(op: string, a: Val, b: Val): Val {
  if (blank(a) || blank(b)) return "";
  const na = toNum(a);
  const nb = toNum(b);
  if (na === null || nb === null) return "";
  const r = op === "+" ? na + nb : op === "-" ? na - nb : op === "*" ? na * nb : na / nb;
  return Number.isFinite(r) ? r : "";
}

const DAY = 86_400_000;
const UNIT_MS: Record<string, number> = {
  y: 365.2425 * DAY,
  M: 30.436875 * DAY,
  d: DAY,
  h: 3_600_000,
  m: 60_000,
  s: 1000,
};

/** Clock is read lazily: only 'today' / 'now' need it (keeps renders free of clock reads). */
type Clock = () => Date;

function parseDate(v: Val, clock: Clock): number | null {
  if (typeof v !== "string" || blank(v)) return null;
  if (v.toLowerCase() === "today") {
    const now = clock();
    return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  }
  if (v.toLowerCase() === "now") return clock().getTime();
  let m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(v);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
  m = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(v); // time-only fields
  if (m) return Date.UTC(1970, 0, 1, +m[1], +m[2], +(m[3] ?? 0));
  return null;
}

function callFn(name: string, args: Val[], now: Clock): Val {
  const nums = () =>
    args
      .filter((a) => !blank(a))
      .map(toNum)
      .filter((n): n is number => n !== null);
  switch (name) {
    case "datediff": {
      if (args.length < 3) throw new BranchingError("datediff needs ≥3 arguments");
      const d1 = parseDate(args[0], now);
      const d2 = parseDate(args[1], now);
      const unit = String(args[2]);
      if (!(unit in UNIT_MS)) throw new BranchingError(`datediff unit "${unit}"`);
      if (d1 === null || d2 === null) return "";
      const signed = args.slice(3).some((a) => a === true || a === "true");
      const diff = (d2 - d1) / UNIT_MS[unit];
      return signed ? diff : Math.abs(diff);
    }
    case "if":
      if (args.length !== 3) throw new BranchingError("if needs 3 arguments");
      return truthy(args[0]) ? args[1] : args[2];
    case "sum":
      return nums().reduce((a, b) => a + b, 0);
    case "min":
      return nums().length ? Math.min(...nums()) : "";
    case "max":
      return nums().length ? Math.max(...nums()) : "";
    case "abs": {
      const n = toNum(args[0] ?? "");
      return n === null ? "" : Math.abs(n);
    }
    case "round": {
      const n = toNum(args[0] ?? "");
      const d = toNum(args[1] ?? 0) ?? 0;
      return n === null ? "" : Math.round(n * 10 ** d) / 10 ** d;
    }
    default:
      throw new BranchingError(`unsupported function ${name}()`);
  }
}

function evalNode(n: Node, ctx: BranchingContext, now: Clock, reads: Set<string>): Val {
  switch (n.k) {
    case "lit":
      return n.v;
    case "ref": {
      reads.add(refKey(n));
      const ev = ctx.values[n.event ?? ctx.event] ?? {};
      if (n.code !== undefined) {
        const v = ev[checkboxKey(n.name, n.code)];
        return isChecked(v) ? 1 : isUnchecked(v) ? 0 : normalize(v);
      }
      return normalize(ev[n.name]);
    }
    case "neg": {
      const v = evalNode(n.e, ctx, now, reads);
      const num = toNum(v);
      return blank(v) || num === null ? "" : -num;
    }
    case "call":
      return callFn(
        n.name,
        n.args.map((a) => evalNode(a, ctx, now, reads)),
        now,
      );
    case "bin": {
      if (n.op === "and") return truthy(evalNode(n.l, ctx, now, reads)) && truthy(evalNode(n.r, ctx, now, reads));
      if (n.op === "or") return truthy(evalNode(n.l, ctx, now, reads)) || truthy(evalNode(n.r, ctx, now, reads));
      const l = evalNode(n.l, ctx, now, reads);
      const r = evalNode(n.r, ctx, now, reads);
      if (["+", "-", "*", "/"].includes(n.op)) return arith(n.op, l, r);
      return compare(n.op, l, r);
    }
  }
}

export interface BranchResult {
  /** true = show, false = hide, null = could not evaluate. */
  show: boolean | null;
  error?: string;
  /**
   * References read to get here (`refKey`), in order. `and` / `or` stop as soon
   * as the result is certain, so these are the values that decided it.
   */
  reads: string[];
}

/** Evaluate a branching-logic expression. Never throws. */
export function evaluateBranching(expr: string, ctx: BranchingContext, now: Clock = () => new Date()): BranchResult {
  const reads = new Set<string>();
  try {
    const show = truthy(evalNode(parseCached(expr), ctx, now, reads));
    return { show, reads: [...reads] };
  } catch (e) {
    return { show: null, error: e instanceof Error ? e.message : String(e), reads: [...reads] };
  }
}

/** Parse only (for diagnostics / tests). Throws BranchingError. */
export function checkBranchingSyntax(expr: string): void {
  parse(expr);
}
