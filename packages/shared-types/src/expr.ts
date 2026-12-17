// Formulas the tutor writes for an explorer ("SI = P*R*T/100", "y = a*x^2 + b"),
// read into something the board can work out as the sliders move. The model's
// text is never run as code: it is read here, a token at a time, into a tree of
// the few operations a school formula uses, and anything else is turned away
// with a reason the tutor can act on.

export type Compiled = (values: Record<string, number>) => number;

const FUNCTIONS: Record<string, (...a: number[]) => number> = {
  sqrt: Math.sqrt,
  abs: Math.abs,
  // School trigonometry is in degrees.
  sin: (d) => Math.sin((d * Math.PI) / 180),
  cos: (d) => Math.cos((d * Math.PI) / 180),
  tan: (d) => Math.tan((d * Math.PI) / 180),
  asin: (x) => (Math.asin(x) * 180) / Math.PI,
  acos: (x) => (Math.acos(x) * 180) / Math.PI,
  atan: (x) => (Math.atan(x) * 180) / Math.PI,
  log: Math.log10,
  ln: Math.log,
  exp: Math.exp,
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
  min: Math.min,
  max: Math.max,
};

const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E };

type Token = { t: 'num'; v: number; s: string } | { t: 'name'; v: string } | { t: 'op'; v: string };

/** Writing the model may use for what the reader knows by other names. */
function tidy(src: string): string {
  return src
    .replace(/[×·∙]/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–]/g, '-')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/π/g, 'pi')
    .replace(/√\s*\(/g, 'sqrt(')
    .replace(/√\s*([A-Za-z0-9_.]+)/g, 'sqrt($1)');
}

function tokens(src: string): Token[] | string {
  const out: Token[] = [];
  const s = tidy(src);
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
    if (num) {
      out.push({ t: 'num', v: Number(num[0]), s: num[0] });
      i += num[0].length;
      continue;
    }
    const name = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(i));
    if (name) {
      out.push({ t: 'name', v: name[0] });
      i += name[0].length;
      continue;
    }
    if ('+-*/^(),'.includes(c)) {
      out.push({ t: 'op', v: c });
      i++;
      continue;
    }
    return `It has "${c}", which a formula here cannot use.`;
  }
  return out;
}

/**
 * Reads `src` (the right-hand side of a formula) into a function of the names
 * in `names`. An error says what is wrong, for the tutor to put right.
 */
export function compileExpr(src: string, names: readonly string[]): { fn: Compiled; uses: string[] } | { error: string } {
  if (src.length > 240) return { error: 'The formula is too long.' };
  const toks = tokens(src);
  if (typeof toks === 'string') return { error: toks };
  if (!toks.length) return { error: 'The formula is empty.' };
  const known = new Set(names);
  const uses = new Set<string>();
  let at = 0;
  const peek = () => toks[at];
  const isOp = (v: string) => peek()?.t === 'op' && peek()!.v === v;
  const fail = (why: string): never => {
    throw new Error(why);
  };

  // sum := product (('+' | '-') product)*
  const sum = (): Compiled => {
    let left = product();
    while (isOp('+') || isOp('-')) {
      const op = (toks[at++] as { v: string }).v;
      const right = product();
      const l = left;
      left = op === '+' ? (v) => l(v) + right(v) : (v) => l(v) - right(v);
    }
    return left;
  };
  // product := unary (('*' | '/') unary | unary written straight after, as in 2x or 3(x + 1))*
  const product = (): Compiled => {
    let left = unary();
    for (;;) {
      if (isOp('*') || isOp('/')) {
        const op = (toks[at++] as { v: string }).v;
        const right = unary();
        const l = left;
        left = op === '*' ? (v) => l(v) * right(v) : (v) => l(v) / right(v);
      } else if (peek() && (peek()!.t === 'num' || peek()!.t === 'name' || isOp('('))) {
        const right = unary();
        const l = left;
        left = (v) => l(v) * right(v);
      } else return left;
    }
  };
  // unary := ('-' | '+') unary | power
  const unary = (): Compiled => {
    if (isOp('-')) {
      at++;
      const inner = unary();
      return (v) => -inner(v);
    }
    if (isOp('+')) {
      at++;
      return unary();
    }
    return power();
  };
  // power := atom ('^' unary)?, so that 2^3^2 is 2^(3^2) and -x^2 is -(x^2)
  const power = (): Compiled => {
    const base = atom();
    if (!isOp('^')) return base;
    at++;
    const exp = unary();
    return (v) => base(v) ** exp(v);
  };
  const atom = (): Compiled => {
    const tok = toks[at++];
    if (!tok) return fail('The formula ends too soon.');
    if (tok.t === 'num') return () => tok.v;
    if (tok.t === 'op') {
      if (tok.v !== '(') return fail(`"${tok.v}" is out of place.`);
      const inner = sum();
      if (!isOp(')')) fail('A bracket is not closed.');
      at++;
      return inner;
    }
    const name = tok.v;
    if (isOp('(') && !known.has(name)) {
      const f = FUNCTIONS[name.toLowerCase()];
      if (!f) return fail(`"${name}" is not a function a formula here can use.`);
      at++;
      const args: Compiled[] = [sum()];
      while (isOp(',')) {
        at++;
        args.push(sum());
      }
      if (!isOp(')')) fail('A bracket is not closed.');
      at++;
      return (v) => f(...args.map((a) => a(v)));
    }
    if (known.has(name)) {
      uses.add(name);
      return (v) => v[name] ?? NaN;
    }
    const c = CONSTANTS[name.toLowerCase()];
    if (c !== undefined) return () => c;
    return fail(`"${name}" is not one of the sliders (${names.join(', ') || 'none'}).`);
  };

  try {
    const fn = sum();
    if (at < toks.length) fail(`"${(toks[at] as { v: unknown }).v}" is out of place.`);
    return { fn, uses: [...uses] };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/**
 * A formula "SI = P*R*T/100" split at its equals sign into the name of the
 * answer and how it is worked out. Without one, the answer has no name.
 */
export function splitFormula(formula: string): { name: string; rhs: string } {
  const at = formula.indexOf('=');
  if (at === -1) return { name: '', rhs: formula.trim() };
  return { name: formula.slice(0, at).trim().slice(0, 24), rhs: formula.slice(at + 1).trim() };
}

const SUPER: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };

/** A number as the board writes it: a few significant figures, and Indian grouping for big ones. */
export function numberText(n: number): string {
  if (!Number.isFinite(n)) return n > 0 ? '∞' : n < 0 ? '−∞' : '?';
  const r = Math.abs(n) >= 1000 ? Math.round(n * 100) / 100 : Number(n.toPrecision(4));
  const text = Math.abs(r) >= 10000 ? r.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : String(r);
  return text.replace('-', '−');
}

/**
 * `src` written for the student: × and ÷ for * and /, powers raised, and with
 * `values`, each slider's name replaced by its number ("1000 × 5 × 2 ÷ 100").
 */
export function formulaText(src: string, values?: Record<string, number>): string {
  const toks = tokens(src);
  if (typeof toks === 'string') return src;
  let out = '';
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i];
    const prev = toks[i - 1];
    if (tok.t === 'op') {
      if (tok.v === '^') {
        const next = toks[i + 1];
        if (next?.t === 'num' && /^\d+$/.test(next.s) && next.s.length <= 2) {
          out += [...next.s].map((d) => SUPER[d]).join('');
          i++;
          continue;
        }
        out += '^';
        continue;
      }
      if (tok.v === '-' && (!prev || (prev.t === 'op' && prev.v !== ')'))) {
        out += '−';
        continue;
      }
      // 2*x is written 2x, as a teacher would, and so is m*x once m is a number; 2 × 3 stays as it is.
      const next = toks[i + 1];
      const leftIsNumber = prev?.t === 'num' || (prev?.t === 'name' && values?.[prev.v] !== undefined);
      if (tok.v === '*' && leftIsNumber && next?.t === 'name' && values?.[next.v] === undefined) continue;
      out += tok.v === '*' ? ' × ' : tok.v === '/' ? ' ÷ ' : tok.v === '+' ? ' + ' : tok.v === '-' ? ' − ' : tok.v === ',' ? ', ' : tok.v;
      continue;
    }
    // Written straight after a number or a bracket: 2x, 3(x + 1).
    const joined = prev && (prev.t === 'num' || prev.t === 'name' || (prev.t === 'op' && prev.v === ')'));
    if (tok.t === 'num') {
      out += (joined ? ' × ' : '') + numberText(tok.v);
      continue;
    }
    const value = values?.[tok.v];
    if (value !== undefined) {
      const text = numberText(value);
      out += (joined ? ' × ' : '') + (value < 0 ? `(${text})` : text);
    } else out += (joined && prev?.t !== 'name' ? '' : joined ? ' ' : '') + (tok.v === 'pi' ? 'π' : tok.v);
  }
  let text = out.replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')').trim();
  if (values) {
    // With the numbers put in: "+ (−3)" is "− 3", and 1x is x.
    text = text
      .replace(/\+ \(−([^)]+)\)/g, '− $1')
      .replace(/− \(−([^)]+)\)/g, '+ $1')
      .replace(/(^|[\s(])\(−1\)(?=[A-Za-z(])/g, '$1−')
      .replace(/(^|[\s(])1(?=[A-Za-z(])/g, '$1');
  }
  return text;
}
