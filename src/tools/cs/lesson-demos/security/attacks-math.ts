// The logic of the attacks demos (./attacks.tsx). Reading where a link goes (link), and what a statement becomes when an input is
// joined into it or handed over as a value (mixing). The crafted input is only named, never spelled out.

export const GENUINE = 'minato-bank.example';
export const LINKS = [
  'https://minato-bank.example.check-id.test/login',
  'https://login.minato-bank.example/start',
  'https://check-id.test/minato-bank.example/login',
  'https://minato-bank-help.example/login',
  'https://rninato-bank.example/login',
] as const;

export interface LinkParts { scheme: string; host: string; path: string; labels: string[]; site: string; genuine: boolean }
export function readLink(url: string): LinkParts {
  const start = url.indexOf('://') + 3, slash = url.indexOf('/', start), end = slash < 0 ? url.length : slash;
  const host = url.slice(start, end), labels = host.split('.'), site = labels.slice(-2).join('.');
  return { scheme: url.slice(0, start), host, path: url.slice(end), labels, site, genuine: site === GENUINE };
}

export interface Order { member: string; item: string }
export const ORDERS: readonly Order[] = [
  { member: '林', item: '文庫本' },
  { member: "O'Brien", item: '万年筆' },
  { member: '森', item: '胃薬' },
  { member: '佐藤', item: '絵本' },
];

export type Method = 'join' | 'bind';
export type Input = 'plain' | 'quote' | 'crafted';
export const INPUTS: Record<Input, string> = { plain: '林', quote: "O'Brien", crafted: "'＋いつも成り立つ条件" };

// The pieces of the statement: command (written by the program), value (read as the name), leak (typed, but read as command).
export interface Piece { text: string; as: 'command' | 'value' | 'leak' }
export interface Outcome { pieces: Piece[]; bound: string | null; result: 'rows' | 'error'; shown: boolean[] }

export function lookUp(input: Input, method: Method): Outcome {
  const typed = INPUTS[input], head = 'SELECT 品名 FROM 注文 WHERE 会員名 = ';
  const matching = ORDERS.map(order => order.member === typed);
  if (method === 'bind') return { pieces: [{ text: `${head}?`, as: 'command' }], bound: typed, result: 'rows', shown: matching };
  // Joined between two quotes: what stands before the first quote in the input is the value, the rest is read as command.
  const quote = typed.indexOf("'");
  if (quote < 0) return { pieces: [{ text: `${head}'`, as: 'command' }, { text: typed, as: 'value' }, { text: "'", as: 'command' }], bound: null, result: 'rows', shown: matching };
  const pieces: Piece[] = [{ text: `${head}'`, as: 'command' }, { text: typed.slice(0, quote), as: 'value' as const }, { text: typed.slice(quote), as: 'leak' as const }, { text: "'", as: 'command' as const }].filter(piece => piece.text !== '') as Piece[];
  // A name that spills over leaves a broken statement; one made to fit widens the condition to every row.
  return input === 'crafted'
    ? { pieces, bound: null, result: 'rows', shown: ORDERS.map(() => true) }
    : { pieces, bound: null, result: 'error', shown: ORDERS.map(() => false) };
}
