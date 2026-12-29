import { useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, MiniTable, Note, PlayerButtons, Segments, Status, usePlayer, type Cell } from '../kit';
import { GENUINE, INPUTS, LINKS, ORDERS, lookUp, readLink, type Input, type Method } from './attacks-math';

// security/attacks' demos. link (step 2): guess where a link goes, then read its host from the end. mixing (step 3): a name put into
// a statement by joining strings or as a value, and which rows of the orders come out.

const box = { padding: '.55rem .7rem', border: '1px solid var(--line)', borderRadius: 8, background: 'var(--bg)', fontSize: '.92rem', lineHeight: 1.8 } as const;
const code = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Noto Sans Mono CJK JP", monospace', overflowWrap: 'anywhere' } as const;

const whole = { whiteSpace: 'nowrap' } as const;

function Link() {
  const [at, setAt] = useState(0);
  const [guess, setGuess] = useState<'genuine' | 'other' | null>(null);
  const link = readLink(LINKS[at]), player = usePlayer(4, at);
  const pick = (next: number) => { setAt(next); setGuess(null); };
  const step = player.at, site = step >= 2;
  const cells: Cell[] = link.labels.map((text, i) => ({ text, tone: !site ? undefined : i < link.labels.length - 2 ? 'dim' : step < 3 ? 'on' : link.genuine ? 'ok' : 'bad' }));
  const hit = guess !== null && (guess === 'genuine') === link.genuine;
  const said = [
    '本物の銀行へ行くと思いますか。予想してから、1手ずつ読みましょう。',
    `「https://」の次から最初の「/」までを取り出しました。${link.path.includes(GENUINE) ? '銀行の名前は「/」のうしろにあり、行き先には関係しません。' : '行き先を決めるのは、ここだけです。'}`,
    `点で区切って、後ろから2つを読みます。行き先は ${link.site} です。${link.labels.length > 2 ? '薄い部分は、その持ち主が自由に付けた名前です。' : ''}`,
    `${link.genuine ? `${GENUINE} と一致。本物のサイトです。` : at === 4 ? '先頭は m ではなく、r と n の2文字です。別のサイトでした。' : `${GENUINE} ではありません。別のサイトです。`}${guess === null ? '' : hit ? '予想どおりでした。' : '予想は外れました。'}`,
  ][step];
  return <DemoCard title="リンクの行き先を、後ろから読む">
    <Segments label="リンク" value={at} onChange={pick} options={LINKS.map((_, value) => ({ value, label: `${value + 1}` }))} />
    <div style={box}>
      <small style={{ display: 'block', color: 'var(--muted)', lineHeight: 1.6 }}>みなと銀行からという知らせ<br />本物は {GENUINE}</small>
      <div style={{ ...code, fontSize: '.9rem' }}>
        <span style={{ opacity: step ? 0.45 : 1 }}>{link.scheme}</span><wbr />
        <span style={step ? { fontWeight: 700, textDecoration: 'underline', textDecorationColor: 'var(--accent)', textDecorationThickness: 2, textUnderlineOffset: 4 } : undefined}>{link.labels.map((text, i) => <span key={i}><span style={whole}>{i ? '.' : ''}{text}</span><wbr /></span>)}</span>
        <span style={{ ...whole, opacity: step ? 0.45 : 1 }}>{link.path}</span>
      </div>
    </div>
    <Segments label="予想" value={guess} onChange={setGuess} options={[{ value: 'genuine', label: '本物へ行く' }, { value: 'other', label: '別の場所へ行く' }]} />
    {step > 0 && <Cells cells={cells} from={null} label="行き先を決める部分" />}
    <Status tone={step < 3 ? undefined : link.genuine ? 'ok' : 'warn'}>{said}</Status>
    <PlayerButtons player={player} />
  </DemoCard>;
}

const look = {
  command: { color: 'var(--text)' },
  value: { background: 'color-mix(in srgb, var(--success) 22%, transparent)', borderRadius: 4, padding: '.1rem .2rem', fontWeight: 700 },
  leak: { background: 'color-mix(in srgb, var(--error) 20%, transparent)', borderRadius: 4, padding: '.1rem .2rem', fontWeight: 700 },
} as const;

function Mixing() {
  const [input, setInput] = useState<Input>('plain');
  const [method, setMethod] = useState<Method>('join');
  const { pieces, bound, result, shown } = lookUp(input, method), count = shown.filter(Boolean).length;
  const status = result === 'error' ? '文字列が O で終わったと読まれ、残りは意味の通らない命令になりました。エラーです。'
    : count > 1 ? `命令が書き換わり、${count}人分の注文がすべて出てしまいました。`
      : count === 0 ? 'そういう名前の会員はいないので、0件です。書き足した条件も、名前の一部としてしか読まれません。'
        : `${INPUTS[input]} さんの注文だけが出ました。${method === 'bind' && input === 'quote' ? '「\'」が入っていても、ただの1文字です。' : ''}`;
  return <DemoCard title="名前は、値のままでいられるか">
    <Segments label="入れる名前" value={input} onChange={setInput} options={[{ value: 'plain', label: '林' }, { value: 'quote', label: "O'Brien" }, { value: 'crafted', label: '細工した入力' }]} />
    <Segments label="文の作り方" value={method} onChange={setMethod} options={[{ value: 'join', label: '文字をつなぐ' }, { value: 'bind', label: '枠に値を渡す' }]} />
    <div style={{ ...box, ...code }}>
      {pieces.map((piece, i) => <span key={i} style={look[piece.as]}>{piece.text}</span>)}
      {bound !== null && <div>? に渡す値：<span style={look.value}>{bound}</span></div>}
    </div>
    <Note><span style={look.value}>緑</span> は値として、<span style={look.leak}>赤</span> は入力なのに命令として読まれた部分です。</Note>
    <MiniTable label="注文の表" head={['会員名', '品名', '画面']} rows={ORDERS.map((order, i) => [order.member, order.item, shown[i] ? '表示' : '出ない'])}
      tone={row => shown[row] ? (count > 1 ? 'bad' : 'ok') : 'dim'} />
    <Status tone={result === 'error' || count > 1 ? 'warn' : 'ok'}>{status}</Status>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'link': Link,
  'mixing': Mixing,
};
