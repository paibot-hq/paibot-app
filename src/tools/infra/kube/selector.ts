// Label selectors as they are typed ("app in (a,web),env!=dev,!old"): read as the server reads them, with its words for what it cannot read.
import { labelKey, labelValue, Refused } from './manifest.ts';

export interface Requirement { key: string; operator: '=' | '!=' | 'in' | 'notin' | 'exists' | '!' | 'gt' | 'lt'; values: string[] }
const SIGNS = '=|==|!=|!|(|)|,|<|>', FOUR = 'in, notin, =, ==, !=, gt, lt';
// `about`: what goes before the words of the server.
export function readSelector(text: string, about = 'Error from server (BadRequest): '): Requirement[] {
  const tokens = text.match(/==|!=|[=!(),<>]|[^\s=!(),<>]+/g) ?? [], out: Requirement[] = [], word = (one: string | undefined) => one !== undefined && !SIGNS.split('|').includes(one);
  let at = 0;
  const fault = (why: string) => new Refused(`${about}${why}`), bad = (why: string) => fault(`unable to parse requirement: ${why}`), show = (i = at) => tokens[i] ?? '';
  while (at < tokens.length) {
    const not = tokens[at] === '!';
    if (!not && !word(tokens[at])) throw fault(`found '${show()}', expected: ${out.length ? "identifier after ','" : "!, identifier, or 'end of string'"}`);
    if (not) at++;
    const key = tokens[at];
    if (!word(key)) throw bad(`found '${show()}', expected: identifier`);
    const wrong = labelKey(key);
    if (wrong) throw bad(`key: Invalid value: "${key}": ${wrong}`);
    at++;
    let operator: Requirement['operator'], values: string[] = [];
    if (not || at === tokens.length || tokens[at] === ',') operator = not ? '!' : 'exists';
    else {
      const sign = tokens[at++], known = ({ '=': '=', '==': '=', '!=': '!=', in: 'in', notin: 'notin', gt: 'gt', lt: 'lt', '>': 'gt', '<': 'lt' } as Record<string, Requirement['operator']>)[sign];
      if (!known) throw bad(`found '${sign}', expected: ${FOUR}`);
      operator = known;
      if (known === 'in' || known === 'notin') {
        if (tokens[at] !== '(') throw bad(`found '${show()}' expected: '('`);
        for (at++; tokens[at] !== ')';) {
          // An empty place between commas is the empty value.
          if (tokens[at] === ',') { values.push(''); at++; if (tokens[at] === ')') values.push(''); continue; }
          if (!word(tokens[at])) throw bad(`found '${show()}', expected: ',', ')' or identifier`);
          values.push(tokens[at++]);
          if (tokens[at] === ',') { at++; if (tokens[at] === ')') values.push(''); } else if (tokens[at] !== ')') throw bad(`found '${show()}', expected: ',' or ')'`);
        }
        at++;
        if (!values.length) values = [''];
      } else if (at === tokens.length || tokens[at] === ',') values = [''];
      else if (word(tokens[at])) values = [tokens[at++]]; else throw bad(`found '${show()}', expected: identifier`);
      if ((known === 'gt' || known === 'lt') && !/^-?\d+$/.test(values[0])) throw bad(`values[0][${key}]: Invalid value: "${values[0]}": for 'Gt', 'Lt' operators, the value must be an integer`);
      values.forEach((value, i) => { const why = labelValue(value); if (why) throw bad(`values[${i}][${key}]: Invalid value: "${value}": ${why}`); });
    }
    out.push({ key, operator, values });
    if (at === tokens.length) break;
    if (tokens[at] !== ',') throw fault(`found '${show()}', expected: ',' or 'end of string'`);
    if (++at === tokens.length) throw fault("found '', expected: identifier after ','");
  }
  return out;
}
export const meets = (labels: Record<string, string> = {}, list: Requirement[]) => list.every(({ key, operator, values }) => {
  const has = key in labels, value = String(labels[key] ?? '');
  switch (operator) {
    case 'exists': return has;
    case '!': return !has;
    case '=': case 'in': return has && values.includes(value);
    case '!=': case 'notin': return !has || !values.includes(value);
    default: return has && /^-?\d+$/.test(value) && (operator === 'gt' ? Number(value) > Number(values[0]) : Number(value) < Number(values[0]));
  }
});
// A selector as the objects keep it (a budget, a Service).
export const asSelector = (list: Requirement[]) => {
  const labels = list.filter(one => one.operator === '='), others = list.filter(one => one.operator !== '=');
  return { ...(labels.length && { matchLabels: Object.fromEntries(labels.map(one => [one.key, one.values[0]])) }), ...(others.length && { matchExpressions: others.map(({ key, operator, values }) => ({ key, operator: ({ '!=': 'NotIn', in: 'In', notin: 'NotIn', exists: 'Exists', '!': 'DoesNotExist', gt: 'Gt', lt: 'Lt' } as Record<string, string>)[operator], ...(values.length && { values }) })) }) };
};
