// Patterns and arithmetic of the practice shell.

// A shell pattern (* ? [...], a backslash quoting the next character) as the source of a regular expression.
export function globSource(pattern: string, { path = false, greedy = true } = {}): string {
  let out = '';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '\\' && i + 1 < pattern.length) out += quoteRegex(pattern[++i]);
    else if (c === '*') { while (pattern[i + 1] === '*') i++; out += (path ? '[^/]*' : '[\\s\\S]*') + (greedy ? '' : '?'); }
    else if (c === '?') out += path ? '[^/]' : '[\\s\\S]';
    else if (c === '[') {
      let j = i + 1;
      if (pattern[j] === '!' || pattern[j] === '^') j++;
      if (pattern[j] === ']') j++;
      while (j < pattern.length && pattern[j] !== ']') { if (pattern.startsWith('[:', j)) { const end = pattern.indexOf(':]', j + 2); if (end > 0) { j = end + 2; continue; } } j++; }
      if (j >= pattern.length) { out += '\\['; continue; }
      const negated = pattern[i + 1] === '!' || pattern[i + 1] === '^';
      out += `[${negated ? '^' : ''}${classBody(pattern.slice(i + 1 + (negated ? 1 : 0), j))}]`;
      i = j;
    } else out += quoteRegex(c);
  }
  return out;
}
export const quoteRegex = (text: string) => text.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
const CLASSES: Record<string, string> = {
  alpha: 'a-zA-Z', digit: '0-9', alnum: 'a-zA-Z0-9', upper: 'A-Z', lower: 'a-z', space: '\\s', blank: ' \\t', punct: '!-\\/:-@\\[-`{-~', xdigit: '0-9A-Fa-f', cntrl: '\\x00-\\x1f\\x7f', print: '\\x20-\\x7e\\u0080-\\uffff', graph: '\\x21-\\x7e\\u0080-\\uffff',
};
// What stands between the brackets of a bracket expression, for a JS character class.
export function classBody(body: string): string {
  let out = '';
  for (let i = 0; i < body.length; i++) {
    const named = /^\[:([a-z]+):\]/.exec(body.slice(i));
    if (named && CLASSES[named[1]]) { out += CLASSES[named[1]]; i += named[0].length - 1; continue; }
    out += '\\]['.includes(body[i]) ? `\\${body[i]}` : body[i] === '^' ? '\\^' : body[i];
  }
  return out;
}
export const globRegex = (pattern: string, options: { path?: boolean } = {}) => new RegExp(`^(?:${globSource(pattern, options)})$`, 'u');
export const hasGlob = (pattern: string) => /(^|[^\\])(\\\\)*([*?]|\[[^\]]+\])/.test(pattern);
export const unescapeGlob = (pattern: string) => pattern.replace(/\\([\s\S])/g, '$1');

export class ArithError extends Error {}
// $((...)): whole numbers as bash counts them, with variables read and set through `vars`.
export function arithmetic(text: string, vars: { get(name: string): string | undefined; set(name: string, value: string): void }): number {
  const tokens = text.match(/\s+|0[xX][0-9a-fA-F]+|\d+#[0-9a-zA-Z]+|\d+|[A-Za-z_][A-Za-z0-9_]*|\*\*|<<=|>>=|<<|>>|<=|>=|==|!=|&&|\|\||\+\+|--|[-+*/%&|^]=|[-+*/%<>=!~&|^?:(),]|./g)?.filter(token => token.trim()) ?? [];
  let i = 0;
  const bad = (what: string): never => { throw new ArithError(`${text.trim()}: ${what} (error token is "${tokens.slice(i).join(' ')}")`); };
  const value = (name: string, depth = 0): number => {
    const raw = vars.get(name)?.trim();
    if (!raw) return 0;
    if (/^[-+]?\d+$/.test(raw) || /^0[xX]/.test(raw)) return number(raw);
    if (depth > 20) return bad('expression recursion level exceeded');
    return arithmetic(raw, vars);
  };
  const number = (raw: string): number => {
    const based = /^(\d+)#(.+)$/.exec(raw);
    if (based) return parseInt(based[2], Number(based[1]));
    const sign = raw.startsWith('-') ? -1 : 1, body = raw.replace(/^[-+]/, '');
    if (/^0\d/.test(body)) { if (/[89]/.test(body)) throw new ArithError(`${raw}: value too great for base (error token is "${raw}")`); return sign * parseInt(body, 8); }
    return sign * Number(body);
  };
  const primary = (): number => {
    const token = tokens[i];
    if (token === undefined) return bad('syntax error: operand expected');
    if (token === '(') { i++; const v = comma(); if (tokens[i] !== ')') bad("missing `)'"); i++; return v; }
    if (token === '-') { i++; return -unary(); }
    if (token === '+') { i++; return unary(); }
    if (token === '!') { i++; return unary() ? 0 : 1; }
    if (token === '~') { i++; return ~unary(); }
    if (token === '++' || token === '--') { i++; const name = tokens[i++]; const v = value(name) + (token === '++' ? 1 : -1); vars.set(name, String(v)); return v; }
    if (/^\d/.test(token)) { i++; return number(token); }
    if (/^[A-Za-z_]/.test(token)) {
      i++;
      if (tokens[i] === '++' || tokens[i] === '--') { const v = value(token); vars.set(token, String(v + (tokens[i++] === '++' ? 1 : -1))); return v; }
      return value(token);
    }
    return bad('syntax error: operand expected');
  };
  const unary = (): number => { const base = primary(); if (tokens[i] === '**') { i++; return base ** unary(); } return base; };
  const LEVELS = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
  const binary = (level: number): number => {
    if (level === LEVELS.length) return unary();
    let left = binary(level + 1);
    while (LEVELS[level].includes(tokens[i])) {
      const op = tokens[i++];
      const right = binary(level + 1);
      switch (op) {
        case '||': left = left || right ? 1 : 0; break; case '&&': left = left && right ? 1 : 0; break;
        case '|': left |= right; break; case '^': left ^= right; break; case '&': left &= right; break;
        case '==': left = left === right ? 1 : 0; break; case '!=': left = left !== right ? 1 : 0; break;
        case '<': left = left < right ? 1 : 0; break; case '>': left = left > right ? 1 : 0; break;
        case '<=': left = left <= right ? 1 : 0; break; case '>=': left = left >= right ? 1 : 0; break;
        case '<<': left = left * 2 ** right; break; case '>>': left = Math.floor(left / 2 ** right); break;
        case '+': left += right; break; case '-': left -= right; break; case '*': left *= right; break;
        case '/': case '%': if (right === 0) throw new ArithError(`${text.trim()}: division by 0 (error token is "${tokens[i - 1]}")`); left = op === '/' ? Math.trunc(left / right) : left % right; break;
      }
    }
    return left;
  };
  const ternary = (): number => {
    const name = tokens[i], op = tokens[i + 1];
    if (name && /^[A-Za-z_]/.test(name) && op && /^([-+*/%&|^]|<<|>>)?=$/.test(op)) {
      i += 2;
      const right = ternary();
      const v = op === '=' ? right : arithmetic(`${value(name)} ${op.slice(0, -1)} (${right})`, vars);
      vars.set(name, String(v));
      return v;
    }
    const cond = binary(0);
    if (tokens[i] !== '?') return cond;
    i++;
    const yes = comma();
    if (tokens[i] !== ':') bad("`:' expected for conditional expression");
    i++;
    const no = ternary();
    return cond ? yes : no;
  };
  const comma = (): number => { let v = ternary(); while (tokens[i] === ',') { i++; v = ternary(); } return v; };
  if (!tokens.length) return 0;
  const result = comma();
  if (i < tokens.length) bad('syntax error in expression');
  return result === 0 ? 0 : result;
}
