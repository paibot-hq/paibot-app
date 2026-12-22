import { useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, Note, Segments, Status, f } from '../kit';
import { AS_REGEX, GOALS, KEYS, NEXT, RULES, SAMPLES, START, canReach, leftmost, replaceLeftmost, ride, showForm, showSymbol, type Box, type Symbol } from './grammars-math';

// programming/grammars' demos. derive (step 2): <名前> replaced again and again, the leftmost variable each time, to make a string.
// track (step 4): a string ridden along the syntax diagram of a number with a sign and a fraction.

function Derive() {
  const [goal, setGoal] = useState<string>(GOALS[0]);
  const [history, setHistory] = useState<readonly (readonly Symbol[])[]>([START]);
  const form = history[history.length - 1], at = leftmost(form), now = at < 0 ? null : form[at];
  const variable = now && 'variable' in now ? now.variable : null;
  const done = showForm(form) === goal, dead = !done && !canReach(form, goal), moved = history.length > 1;
  // A goal no rule leads to can still be tried, up to a few symbols.
  const never = !canReach(START, goal);
  const status = done ? `「${goal}」ができました。置き換えは ${history.length - 1} 回です。`
    : !moved ? `<名前> から始めて「${goal}」を作れるでしょうか。どの規則で置き換えますか。`
      : never ? `「${goal}」には届きません。<名前> の先頭は、どう置き換えても英字になるからです。`
        : dead ? `ここからは「${goal}」を作れません。1手戻して、別の規則を選んでください。`
          : `いちばん左の <${variable}> を、次はどう置き換えますか。`;
  return <DemoCard title="規則だけで、文字列を作る">
    <Segments label="作りたい文字列" value={goal} onChange={next => { setGoal(next); setHistory([START]); }} options={GOALS.map(value => ({ value, label: `「${value}」` }))} />
    <Cells label={`いまの形（目標は「${goal}」）`} from={null} cells={form.map((symbol, i) => ({ text: showSymbol(symbol), tone: done ? 'ok' as const : i === at ? 'now' as const : undefined }))} />
    <div className={f.row} role="group" aria-label="置き換える規則" style={{ minHeight: 96, alignContent: 'start' }}>
      {variable ? RULES.filter(rule => rule.from === variable).map(rule => <button key={showForm(rule.to)} type="button" className={f.button} disabled={never ? form.length > 4 : dead} onClick={() => setHistory([...history, replaceLeftmost(form, rule)])}>→ {showForm(rule.to)}</button>)
        : <Note>置き換えるものは、もう残っていません。</Note>}
    </div>
    <Status tone={done ? 'ok' : moved && dead ? 'warn' : undefined}>{status}</Status>
    <div className={f.row}>
      <button type="button" className={f.button} disabled={!moved} onClick={() => setHistory(history.slice(0, -1))}>1手戻す</button>
      <button type="button" className={f.button} disabled={!moved} onClick={() => setHistory([START])}>最初から</button>
    </div>
    {moved && <Note>ここまで：{history.map(showForm).join(' ⇒ ')}</Note>}
  </DemoCard>;
}

const BOXES: Record<Box, { x: number; y: number; w: number; label: string }> = {
  plus: { x: 40, y: 22, w: 34, label: '+' }, minus: { x: 40, y: 94, w: 34, label: '−' }, whole: { x: 138, y: 58, w: 56, label: '数字' },
  point: { x: 44, y: 192, w: 34, label: '.' }, fraction: { x: 124, y: 192, w: 56, label: '数字' },
};
const TRACKS = [
  'M 12 58 H 138', 'M 16 58 Q 26 58 26 40 Q 26 22 40 22', 'M 74 22 Q 92 22 92 40 Q 92 58 104 58', 'M 16 58 Q 26 58 26 76 Q 26 94 40 94', 'M 74 94 Q 92 94 92 76 Q 92 58 104 58',
  'M 194 58 H 236 Q 248 58 248 74 V 112 Q 248 124 236 124 H 22 Q 10 124 10 134 Q 10 146 22 146 H 238',
  'M 204 58 Q 216 58 216 78 Q 216 98 200 98 H 132 Q 116 98 116 78 Q 116 58 130 58',
  'M 20 146 Q 30 146 30 168 Q 30 192 44 192', 'M 78 192 H 124', 'M 180 192 Q 210 192 210 168 Q 210 146 224 146',
  'M 186 192 Q 200 192 200 210 Q 200 226 184 226 H 118 Q 102 226 102 210 Q 102 192 116 192',
];
const HEADS: readonly [number, number, number][] = [[112, 58, 0], [160, 98, 180], [130, 124, 180], [120, 146, 0], [92, 192, 0], [146, 226, 180], [230, 146, 0]];

function Diagram({ box, next, exit }: { box: Box | null; next: readonly Box[]; exit: boolean }) {
  return <div className={f.svgWrap}>
    <svg viewBox="0 0 260 236" width="320" height="290" role="img" aria-label="符号、数字のくり返し、小数点と数字のくり返しが線でつながった構文図">
      {TRACKS.map(d => <path key={d} d={d} className={f.sMuted} strokeWidth={1.6} />)}
      {HEADS.map(([x, y, turn]) => <polygon key={`${x} ${y}`} points="5,0 -4,-4 -4,4" transform={`translate(${x} ${y}) rotate(${turn})`} className={f.fMuted} />)}
      <circle cx={10} cy={58} r={5} className={box ? f.fMuted : f.fAccent} />
      <text x={2} y={27} className={f.tMuted}>入口</text>
      {(Object.keys(BOXES) as Box[]).map(name => {
        const { x, y, w, label } = BOXES[name], here = name === box, open = next.includes(name);
        return <g key={name}>
          <rect x={x} y={y - 14} width={w} height={28} rx={name === 'whole' || name === 'fraction' ? 5 : 14} style={{ fill: 'var(--surface)' }} />
          <rect x={x} y={y - 14} width={w} height={28} rx={name === 'whole' || name === 'fraction' ? 5 : 14} className={here ? f.fAccent : undefined} style={here ? undefined : { fill: 'none' }} />
          <rect x={x} y={y - 14} width={w} height={28} rx={name === 'whole' || name === 'fraction' ? 5 : 14} className={open ? f.sAccent : f.sMuted} strokeWidth={open ? 3 : 1.4} />
          <text x={x + w / 2} y={y + 5} textAnchor="middle" className={f.tText} style={{ fontWeight: 700, ...(here && { fill: 'var(--surface)' }) }}>{label}</text>
        </g>;
      })}
      <circle cx={245} cy={146} r={7} className={exit ? f.fOk : f.sMuted} style={exit ? undefined : { fill: 'var(--surface)' }} strokeWidth={1.6} />
      <text x={258} y={170} textAnchor="end" className={exit ? f.tOk : f.tMuted}>出口</text>
    </svg>
  </div>;
}

function Track() {
  const [text, setText] = useState('');
  const at = ride(text);
  const wants = at.place === 'start' ? '符号か数字' : '数字';
  const status = at.stuck !== null ? `「${at.stuck === '-' ? '−' : at.stuck}」へ進む線路がありません。この文字列は規則に合いません。`
    : text === '' ? '入口にいます。色の付いた枠へ進めます。文字を押してください。'
      : at.atExit ? `ここで終われば出口に着きます。「${text}」は規則に合っています。`
        : `まだ出口には行けません。次に${wants}が必要です。`;
  return <DemoCard title="文字列を、線路に走らせる">
    <Diagram box={at.box} next={at.stuck === null ? NEXT[at.place] : []} exit={at.atExit} />
    <Cells label="入れた文字" from={null} empty="まだありません" cells={[...text].map((key, i) => ({ text: key === '-' ? '−' : key, tone: i < at.read ? (at.atExit ? 'ok' as const : 'on' as const) : 'bad' as const }))} />
    <Status tone={at.stuck !== null ? 'warn' : at.atExit ? 'ok' : undefined}>{status}</Status>
    <div className={f.row} role="group" aria-label="文字を入れる">
      {KEYS.map(key => <button key={key} type="button" className={f.button} disabled={at.stuck !== null || text.length >= 12} onClick={() => setText(text + key)}>{key === '-' ? '−' : key}</button>)}
    </div>
    <div className={f.row}>
      <button type="button" className={f.button} disabled={text === ''} onClick={() => setText(text.slice(0, -1))}>1文字消す</button>
      <button type="button" className={f.button} disabled={text === ''} onClick={() => setText('')}>全部消す</button>
    </div>
    <Note>まとめて試す文字列</Note>
    <Segments label="まとめて試す文字列" value={text} onChange={setText} options={SAMPLES.map(value => ({ value: value as string, label: value.replace('-', '−') }))} />
    <Note>この線路は、次に出てくる書き方なら <b style={{ fontFamily: 'ui-monospace, monospace' }}>{AS_REGEX}</b> と1行になります。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'derive': Derive,
  'track': Track,
};
