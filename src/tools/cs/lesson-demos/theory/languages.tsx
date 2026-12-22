import { useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, GraphView, Note, PlayerButtons, Segments, Status, f, usePlayer, type GraphEdge } from '../kit';
import { PAIRS, brackets, placesOf, reading, type Memory } from './languages-math';

// theory/languages' demos. places (step 2): the letters of a regular expression are the states of a machine; both light up as letters
// are read. stack (step 5): brackets checked one at a time, by remembering them in order or by only counting them.

const LONGEST = 8;
const EXPRESSIONS: Record<string, { letters: string; at: readonly (readonly [number, number])[]; height: number }> = {
  'ab*c': { letters: 'abc', at: [[0, 0.45], [0.33, 0.45], [0.67, 0.45], [1, 0.45]], height: 170 },
  '(a|b)c': { letters: 'abc', at: [[0.05, 0.5], [0.5, 0.05], [0.5, 0.95], [0.95, 0.5]], height: 180 },
  '(ab)*': { letters: 'ab', at: [[0.05, 0.5], [0.5, 0.5], [0.95, 0.5]], height: 130 },
  'a*ab': { letters: 'ab', at: [[0, 0.45], [0.33, 0.45], [0.67, 0.45], [1, 0.45]], height: 170 },
};

function PlacesDemo() {
  const [regex, setRegex] = useState('ab*c');
  const [input, setInput] = useState('');
  const { letters, at, height } = EXPRESSIONS[regex], places = placesOf(regex), run = reading(places, input), here = run[run.length - 1], before = input ? run[run.length - 2] : [];
  const ok = here.some(p => places.last.includes(p)), id = (p: number) => p === 0 ? '始' : `${p}`;
  const edges: GraphEdge[] = places.follow.flatMap((to, from) => to.map(t => ({
    from: id(from), to: id(t), label: places.letters[t], directed: true,
    tone: before.includes(from) && here.includes(t) ? 'on' as const : undefined,
    bend: t === from ? 0 : at[from][1] === at[t][1] && Math.abs(t - from) > 1 ? 50 : places.follow[t].includes(from) ? -20 : 0,
  })));
  let number = 0;
  const cells = [...regex].map(text => {
    if (!/[a-z]/.test(text)) return { text, tone: 'dim' as const };
    number++;
    return { text, mark: `${number}`, tone: here.includes(number) ? 'on' as const : undefined };
  });
  const status = input === '' ? `まだ何も読んでいません。${ok ? '空の文字列も、この式に合います。' : ''}`
    : here.length === 0 ? `${input} まで読むと、合う場所が無くなりました。この先に何が来ても合いません。`
      : `${input} まで読んで、場所 ${here.map(id).join(' と ')} にいます。${ok ? 'ここで終われば式に合います。' : 'ここで終わると、まだ足りません。'}`;
  return <DemoCard title="式の文字1つが、機械の丸1つになる">
    <Segments label="正規表現" value={regex} onChange={value => { setRegex(value); setInput(''); }} options={Object.keys(EXPRESSIONS).map(value => ({ value, label: value }))} />
    <Cells from={null} label="式（文字の番号が、機械の丸の番号）" cells={cells} />
    <GraphView nodes={at.map(([x, y], p) => ({ id: id(p), x, y, ring: places.last.includes(p), tone: here.includes(p) ? (places.last.includes(p) ? 'ok' as const : 'on' as const) : undefined }))}
      edges={edges} height={height} radius={18} label={`式 ${regex} から作った機械。いまいる場所は ${here.map(id).join('、') || '無し'}`} />
    <Status tone={input && here.length === 0 ? 'warn' : ok ? 'ok' : undefined}>{status}</Status>
    <div className={f.row}>
      {[...letters].map(letter => <button key={letter} type="button" className={f.button} disabled={input.length >= LONGEST || here.length === 0} onClick={() => setInput(input + letter)}>{letter} を読む</button>)}
      <button type="button" className={f.button} disabled={input === ''} onClick={() => setInput(input.slice(0, -1))}>1文字戻す</button>
    </div>
    <Note>{regex === 'a*ab' ? 'はじめの a は、1番の a かもしれないし、2番の a かもしれません。両方の場所に同時にいると考えます。' : '二重丸は、そこで式が終わってよい場所です。'}</Note>
  </DemoCard>;
}

const TEXTS = ['([])()', '([)]', '(()', '())'];
function StackDemo() {
  const [text, setText] = useState(TEXTS[0]);
  const [memory, setMemory] = useState<Memory>('stack');
  const states = brackets(text, memory), player = usePlayer(states.length, `${text} ${memory}`), s = states[player.at];
  const right = brackets(text, 'stack'), truth = right[right.length - 1].result === 'match', fooled = s.result === 'match' && !truth;
  const c = text[s.read - 1], open = c === undefined ? undefined : PAIRS[c], ended = s.result !== 'going';
  const kept = memory === 'stack' ? `「${open}」を取り出し` : '1つ減らし';
  const status = player.first ? '左から1文字ずつ読みます。'
    : s.result === 'match' ? (fooled ? '残りは 0 なので「合っている」と答えました。でも、かっこの種類が食い違っています。' : memory === 'stack' ? 'スタックは空です。すべて正しく閉じています。' : '残りは 0 です。「合っている」と答えます。')
      : s.why === 'other' ? `「${c}」が来ましたが、いちばん上は「${s.stack[s.stack.length - 1]}」です。食い違っているので、正しくありません。`
        : s.why === 'none' ? `「${c}」が来ましたが、閉じる相手がいません。正しくありません。`
          : s.why === 'left' ? `読み終えましたが、まだ ${s.count} 個開いたままです。正しくありません。`
            : open === undefined ? `「${c}」は開くかっこなので、${memory === 'stack' ? '上に積みます' : '1つ増やします'}。` : `「${c}」が来たので、${kept}ます。`;
  return <DemoCard title="開いたかっこを、どう覚えておくか">
    <Segments label="調べる並び" value={text} onChange={setText} options={TEXTS.map(value => ({ value, label: value }))} />
    <Segments label="覚え方" value={memory} onChange={setMemory} options={[{ value: 'stack', label: 'スタックに積む' }, { value: 'count', label: '個数だけ数える' }]} />
    <Cells label="入力" cells={[...text].map((t, i) => ({ text: t, tone: i === s.read - 1 && !(ended && s.why !== 'other' && s.why !== 'none') ? (ended ? 'bad' as const : 'now' as const) : i < s.read ? 'dim' as const : undefined }))} />
    {memory === 'stack'
      ? <Cells from={null} label="スタック（右が上）" cells={s.stack.map((t, i) => ({ text: t, tone: 'on' as const, mark: i === s.stack.length - 1 ? '上' : undefined }))} />
      : <Cells from={null} label="開いたままの個数" cells={[{ text: s.count, tone: 'on' }]} />}
    <Status tone={s.result === 'match' && !fooled ? 'ok' : ended ? 'warn' : undefined}>{status}</Status>
    <PlayerButtons player={player} />
    <Note>{memory === 'stack' ? 'いちばん上には、最後に開いたかっこがあります。閉じる相手は、いつもそれです。' : '個数だけでは、どの種類をどの順に開いたかが分かりません。「([)]」で試してください。'}</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'places': PlacesDemo,
  'stack': StackDemo,
};
