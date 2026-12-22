import type { Fetcher } from '../../lib/js-judge.ts';

// The made-up server the lessons about fetch talk to: it lives in the same worker as the learner's code, so nothing is sent anywhere and
// the answers are always the same. Its "AI" is a few rules. Answers come after a short wait, on the clock of the run.
export const ROOMS = [
  { id: 1, name: 'みどり荘', size: 25, walk: 12, rent: 62000 },
  { id: 2, name: '駅前ハイツ', size: 20, walk: 3, rent: 78000 },
  { id: 3, name: 'さくらコーポ', size: 40, walk: 15, rent: 95000 },
  { id: 4, name: '川ぞい館', size: 32, walk: 8, rent: 88000 },
];
const WEATHER: Record<string, { city: string; temperature: number; sky: string }> = {
  tokyo: { city: '東京', temperature: 8, sky: '晴れ' }, sapporo: { city: '札幌', temperature: -3, sky: '雪' }, naha: { city: '那覇', temperature: 19, sky: 'くもり' },
};
const GOOD = ['おいし', '最高', '好き', 'よかった', '楽し', 'きれい', '便利'], BAD = ['まず', '最悪', '嫌い', '残念', '遅い', '高い', '壊れ'];

function judge(text: string) {
  const good = GOOD.filter(word => text.includes(word)).length, bad = BAD.filter(word => text.includes(word)).length;
  if (good === bad) return { label: 'neutral', score: 0.5 };
  return { label: good > bad ? 'positive' : 'negative', score: Math.min(99, 70 + 10 * Math.abs(good - bad)) / 100 };
}
function reply(messages: { role: string; content: string }[]) {
  const said = messages.filter(message => message.role === 'user').map(message => message.content), last = said.at(-1) ?? '';
  const name = said.map(text => /(?:私|わたし|僕|ぼく|俺|名前)(?:の名前)?は([^\s、。]{1,10}?)(?:です|といいます|と申します)/.exec(text)?.[1]).find(Boolean);
  if (last.includes('名前') && /[？?]|教え|覚え/.test(last)) return name ? `${name}さんですね。` : 'まだお名前を聞いていません。';
  if (last.includes('こんにちは')) return 'こんにちは。何をお手伝いしましょうか？';
  if (last.includes('JavaScript')) return 'JavaScriptは、Webページを動かす言葉です。';
  if (last.includes('ありがとう')) return 'どういたしまして。';
  return `「${last}」についてですね。もう少しくわしく教えてください。`;
}

export function answer(url: string, method: string, body: unknown): { status: number; text: string } {
  const json = (value: unknown, status = 200) => ({ status, text: JSON.stringify(value) });
  const [path, query = ''] = url.split('?');
  let given: Record<string, unknown> = {};
  if (method === 'POST') {
    try { given = JSON.parse(String(body)); } catch { return json({ error: '送られてきた文字を JSON として読めません' }, 400); }
    if (path === '/api/ai') {
      const { messages } = given as { messages?: { role: string; content: string }[] };
      if (!Array.isArray(messages) || !messages.length || messages.some(message => typeof message?.content !== 'string')) return json({ error: 'messages がありません' }, 400);
      if (!messages.at(-1)!.content.trim()) return json({ error: '質問が空です' }, 400);
      return json({ reply: reply(messages) });
    }
    if (path === '/api/classify') return typeof given.text === 'string' ? json(judge(given.text)) : json({ error: 'text がありません' }, 400);
    return json({ error: 'その住所はありません' }, 404);
  }
  if (path === '/api/rooms') return json(ROOMS);
  const room = /^\/api\/rooms\/(\w+)$/.exec(path);
  if (room) { const one = ROOMS.find(entry => String(entry.id) === room[1]); return one ? json(one) : json({ error: 'その部屋はありません' }, 404); }
  if (path === '/api/weather') { const one = WEATHER[/(?:^|&)city=([^&]*)/.exec(query)?.[1] ?? '']; return one ? json(one) : json({ error: 'その街はありません' }, 404); }
  if (path === '/api/broken') return json({ error: 'サーバーで問題が起きました' }, 500);
  return json({ error: 'その住所はありません' }, 404);
}

// fetch, for the learner's code.
export const practiceFetch: Fetcher = ({ setTimeout }) => (url, options = {}) => new Promise((resolve, reject) => {
  const address = String(url).replace(/^https?:\/\/[^/]+(?=\/api\/)/, '');
  setTimeout(() => {
    if (!address.startsWith('/api/')) { reject(new TypeError('Failed to fetch (この練習では /api/ で始まる住所だけ使えます)')); return; }
    const { status, text } = answer(address, (options.method ?? 'GET').toUpperCase(), options.body);
    resolve({
      ok: status >= 200 && status < 300, status, url: address,
      async json() { return JSON.parse(text); },
      async text() { return text; },
    });
  }, address.startsWith('/api/ai') ? 600 : 300);
});
