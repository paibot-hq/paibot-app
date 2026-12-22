import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoMetrics, GraphView, Note, PressGrid, Segments, Status, f, useElementWidth, type GraphEdge, type GraphNode } from '../kit';
import { EVENTS, EVENT_NAME, HANDED, HOLES, PARTS, STATES, STATE_NAME, affected, outcome, type BookEvent, type BookState, type Link, type Trouble } from './design-math';

// software-engineering/design's demos. holes (step 2): a library book's states; an event tried in a state nobody thought of shows what
// the requirements forgot. coupling (step 5): how four parts get an order's data, and which of them a change or a wrong value reaches.

const PLACE: Record<BookState, { x: number; y: number }> = { shelf: { x: 0.04, y: 0.1 }, lent: { x: 0.96, y: 0.1 }, wanted: { x: 0.96, y: 0.95 }, held: { x: 0.04, y: 0.95 } };
// The longer names break in two in the table's narrow first column (a word joiner keeps each half whole).
const ROW: Partial<Record<BookState, string>> = { wanted: '予\u2060約 待\u2060ち', held: '取\u2060り 置\u2060き' };
const MARK = { move: '○', never: '−', same: '同', hole: '？' } as const;

function Holes() {
  const [state, setState] = useState<BookState>('shelf');
  const [tried, setTried] = useState<readonly string[]>([]);
  const [last, setLast] = useState<{ from: BookState; event: BookEvent } | null>(null);
  const now = last && outcome(last.from, last.event), found = HOLES.filter(key => tried.includes(key)).length;
  const press = (event: BookEvent) => {
    const result = outcome(state, event), key = `${state} ${event}`;
    setTried(keys => keys.includes(key) ? keys : [...keys, key]);
    setLast({ from: state, event });
    if (result.kind === 'move') setState(result.to);
  };
  const reset = () => { setState('shelf'); setTried([]); setLast(null); };
  const edge = (from: BookState, event: BookEvent, bend?: number): GraphEdge => {
    const result = outcome(from, event);
    return { from, to: result.kind === 'move' ? result.to : from, label: EVENT_NAME[event], directed: true, bend, tone: last?.from === from && last.event === event ? 'on' : undefined };
  };
  const nodes: GraphNode[] = STATES.map(id => ({ id, label: STATE_NAME[id], ...PLACE[id], tone: id === state ? 'on' : undefined }));
  return <DemoCard title="図書館の本に、起きそうなことを全部ためす">
    <GraphView label={`本の状態の図。いまは「${STATE_NAME[state]}」`} nodes={nodes} height={250} radius={33}
      edges={[edge('shelf', 'borrow', -30), edge('lent', 'return', -30), edge('lent', 'reserve'), edge('wanted', 'return'), edge('held', 'borrow')]} />
    <Note>いまは<b>「{STATE_NAME[state]}」</b>。次に、何が起きますか。</Note>
    <div className={f.row}>
      {EVENTS.map(event => <button key={event} type="button" className={f.button} onClick={() => press(event)}>{event === 'wait' ? '1週間たつ' : event === 'reserve' ? '予約する' : EVENT_NAME[event]}</button>)}
    </div>
    <Status tone={now?.kind === 'hole' ? 'warn' : now?.kind === 'move' ? 'ok' : undefined}>{now ? now.say : 'ボタンを押して、本を動かしてみてください。'}</Status>
    <PressGrid label="ためした組合せ" rows={STATES.map(id => ROW[id] ?? STATE_NAME[id])} columns={EVENTS.map(id => EVENT_NAME[id])} cell={(r, c) => {
      const kind = outcome(STATES[r], EVENTS[c]).kind;
      return tried.includes(`${STATES[r]} ${EVENTS[c]}`) ? { text: MARK[kind], tone: kind === 'hole' ? 'bad' : kind === 'move' ? 'ok' : 'dim' } : {};
    }} />
    <Note>見つけた聞き忘れ <b>{found} / {HOLES.length}</b>（○ 次の状態が決まっている、− 起こらない、同 変わらない、？ 決めていない）</Note>
    <div className={f.row}><button type="button" className={f.button} disabled={!last} onClick={reset}>最初から</button></div>
  </DemoCard>;
}

const LINKS: readonly { value: Link; label: string }[] = [{ value: 'common', label: '共通の置き場で全員が読み書き' }, { value: 'stamp', label: '記録をまるごと渡す' }, { value: 'data', label: '必要な値だけ渡す' }];
const TROUBLES: readonly { value: Trouble; label: string }[] = [{ value: 'birth', label: '生年の形を変えた' }, { value: 'address', label: '住所の形を変えた' }, { value: 'points', label: 'ポイントの値がおかしい' }];

function Parts({ link, hit }: { link: Link; hit: readonly boolean[] }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(270, Math.min(width, 460)), gap = 6, bw = (w - 2 - 3 * gap) / 4, y = 146, h = 196;
  const x = (k: number) => 1 + k * (bw + gap) + bw / 2;
  const box = (cx: number, top: number, wide: number, text: string, bad: boolean, soft = false) => <g>
    <rect x={cx - wide / 2} y={top} width={wide} height={40} rx={6} style={{ fill: 'var(--surface)' }} />
    <rect x={cx - wide / 2} y={top} width={wide} height={40} rx={6} className={soft ? f.fSoft : undefined} style={soft ? undefined : { fill: bad ? 'color-mix(in srgb, var(--error) 16%, var(--surface))' : 'transparent' }} />
    <rect x={cx - wide / 2} y={top} width={wide} height={40} rx={6} className={bad ? f.sError : f.sMuted} strokeWidth={bad ? 3 : 1.6} />
    <text x={cx} y={top + 25} textAnchor="middle" className={f.tText} style={{ fontWeight: 700 }}>{text}</text>
  </g>;
  const from = link === 'common' ? 116 : 44;
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`注文の処理と4つの部品のつながり。確かめるのは ${PARTS.filter((_, k) => hit[k]).map(part => part.name).join('、')}`}>
      {link === 'common' && <line x1={w / 2} y1={44} x2={w / 2} y2={76} className={f.sMuted} strokeWidth={2} />}
      {PARTS.map((part, k) => {
        const start = link === 'common' ? x(k) : w / 2 + (k - 1.5) * 22, middle = (from + y) / 2;
        return <g key={part.name}>
          <line x1={start} y1={from} x2={x(k)} y2={y} className={hit[k] ? f.sError : f.sMuted} strokeWidth={link === 'data' ? 1.6 : 5} />
          {link !== 'common' && <text x={(start + x(k)) / 2 + (k - 1.5) * (link === 'stamp' ? 11 : 14)} y={middle + 18} textAnchor="middle" className={hit[k] ? f.tError : f.tMuted} paintOrder="stroke" stroke="var(--surface)" strokeWidth={5}>{link === 'stamp' ? '記録' : HANDED[k]}</text>}
        </g>;
      })}
      {box(w / 2, 4, 104, '注文の処理', false)}
      {link === 'common' && box(w / 2, 76, w - 4, '会員の記録（共通の置き場）', false, true)}
      {PARTS.map((part, k) => <g key={part.name}>{box(x(k), y, bw, part.name, hit[k])}</g>)}
    </svg>
  </div>;
}

function Coupling() {
  const [link, setLink] = useState<Link>('common');
  const [trouble, setTrouble] = useState<Trouble>('birth');
  const hit = affected(link, trouble), count = hit.filter(Boolean).length, names = PARTS.filter((_, k) => hit[k]).map(part => `「${part.name}」`).join('');
  return <DemoCard title="1か所の変更は、どこまで響く？">
    <Segments label="データの渡し方" value={link} onChange={setLink} options={LINKS} />
    <Segments label="起きたこと" value={trouble} onChange={setTrouble} options={TROUBLES} />
    <Parts link={link} hit={hit} />
    <DemoMetrics items={[{ label: '確かめる部品', value: `${count} / ${PARTS.length}`, accent: true }]} />
    <Status tone={count === 1 ? 'ok' : 'warn'}>{trouble === 'points'
      ? count === 1 ? 'ポイントを返すのは「ポイント」だけ。疑う相手は1つに絞れます。' : 'だれでも書き換えられるので、4つとも疑わなければなりません。'
      : count === 1 ? `その項目を受け取るのは${names}だけ。ほかは、見直さなくて済みます。` : '使っていない部品も、記録全体の形を知っています。4つとも、影響がないか確かめます。'}</Status>
    <Note>記録や値を渡すときは、写しを渡すとします。「注文の処理」はどの場合も確かめるので、数えていません。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'holes': Holes,
  'coupling': Coupling,
};
