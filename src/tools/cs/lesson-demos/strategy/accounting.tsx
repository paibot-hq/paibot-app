import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoStepper, Note, Status, f, useElementWidth } from '../kit';
import {
  DEALS, MAX_DEALS, MOVES, SHOP, assetsOf, blocked, booksAfter, breakEven, breakEvenCups, claimsOf, dealOf, profitAt, shopWith,
  type Books, type MoveId, type Shop,
} from './accounting-math';

// strategy/accounting's demos. break-even (step 2): a coffee stand's sales and costs by the cups sold, with three moves to try.
// books (step 4): transactions pressed one by one change the balance sheet, the profit and the cash, each in its own way.

const yen = (x: number) => `${x < 0 ? '−' : ''}${Math.abs(x).toLocaleString('ja-JP')}円`;
// Two numbers side by side, also on a phone.
function Pair({ items }: { items: readonly { label: string; value: string; tone?: 'ok' | 'warn' }[] }) {
  return <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '.5rem' }}>
    {items.map(i => <div key={i.label} style={{ display: 'grid', padding: '.45rem .6rem', border: '1px solid var(--line)', borderRadius: 10, background: 'var(--bg)' }}>
      <small style={{ color: 'var(--muted)' }}>{i.label}</small>
      <strong style={{ fontVariantNumeric: 'tabular-nums', color: i.tone === 'warn' ? 'var(--error)' : i.tone === 'ok' ? 'var(--success)' : undefined }}>{i.value}</strong>
    </div>)}
  </div>;
}

const MAX_CUPS = 1800, MAX_YEN = 1_000_000;

function Chart({ shop, cups }: { shop: Shop; cups: number }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(280, Math.min(width, 520)), h = 236, left = 44, right = 40, top = 12, bottom = 26;
  const x = (n: number) => left + n / MAX_CUPS * (w - left - right), y = (v: number) => h - bottom - v / MAX_YEN * (h - top - bottom);
  const sales = (n: number) => shop.price * n, cost = (n: number) => shop.fixed + shop.variable * n;
  const be = breakEven(shop), profit = profitAt(shop, cups);
  const beX = x(be), beY = y(sales(be));
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`売れた数と、売上・費用のグラフ。損益分岐点は ${breakEvenCups(shop)}杯`}>
      {[0, 500_000, 1_000_000].map(v => <g key={v}>
        <line x1={left} y1={y(v)} x2={w - right} y2={y(v)} className={f.sLine} strokeWidth={1} />
        <text x={left - 5} y={y(v) + 4} textAnchor="end" className={f.tMuted}>{v ? `${v / 10_000}万` : '0円'}</text>
      </g>)}
      {[600, 1200, 1800].map(n => <text key={n} x={x(n)} y={h - 8} textAnchor="middle" className={f.tMuted}>{n.toLocaleString('ja-JP')}{n === 1800 && '杯'}</text>)}
      <polygon points={`${x(0)},${y(0)} ${x(0)},${y(shop.fixed)} ${beX},${beY}`} style={{ fill: 'var(--error)', fillOpacity: 0.13 }} />
      <polygon points={`${beX},${beY} ${x(MAX_CUPS)},${y(sales(MAX_CUPS))} ${x(MAX_CUPS)},${y(cost(MAX_CUPS))}`} style={{ fill: 'var(--success)', fillOpacity: 0.16 }} />
      <line x1={x(0)} y1={y(shop.fixed)} x2={x(MAX_CUPS)} y2={y(shop.fixed)} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.3} />
      <line x1={x(0)} y1={y(shop.fixed)} x2={x(MAX_CUPS)} y2={y(cost(MAX_CUPS))} className={f.sText} strokeWidth={2.2} />
      <line x1={x(0)} y1={y(0)} x2={x(MAX_CUPS)} y2={y(sales(MAX_CUPS))} className={f.sAccent} strokeWidth={2.6} />
      <text x={w - right + 4} y={y(sales(MAX_CUPS)) + 5} className={f.tAccent}>売上</text>
      <text x={w - right + 4} y={y(cost(MAX_CUPS)) + 5} className={f.tText}>費用</text>
      <text x={w - right - 2} y={y(shop.fixed) + 15} textAnchor="end" className={f.tMuted}>固定費</text>
      <line x1={x(cups)} y1={y(0)} x2={x(cups)} y2={top} className={f.sMuted} strokeWidth={1} />
      <line x1={x(cups)} y1={y(sales(cups))} x2={x(cups)} y2={y(cost(cups))} className={profit < 0 ? f.sError : f.sOk} strokeWidth={5} />
      <circle cx={beX} cy={beY} r={5} className={f.fText} />
      <text x={beX - 8} y={beY - 10} textAnchor="end" className={f.tText} paintOrder="stroke" stroke="var(--surface)" strokeWidth={4} style={{ fontWeight: 700 }}>損益分岐点</text>
    </svg>
  </div>;
}

function BreakEven() {
  const [moves, setMoves] = useState<readonly MoveId[]>([]);
  const [cups, setCups] = useState(1000);
  const shop = shopWith(moves), profit = profitAt(shop, cups), need = breakEvenCups(shop);
  const toggle = (id: MoveId) => setMoves(moves.includes(id) ? moves.filter(m => m !== id) : [...moves, id]);
  return <DemoCard title="この店を黒字にする手を探す">
    <div className={f.row} role="group" aria-label="打つ手（いくつでも）">
      {MOVES.map(m => <button key={m.id} type="button" className={f.button} aria-pressed={moves.includes(m.id)} onClick={() => toggle(m.id)}>{m.label}</button>)}
    </div>
    <Chart shop={shop} cups={cups} />
    <DemoStepper label="月に売れた数" valueText={`${cups.toLocaleString('ja-JP')}杯`} min={0} max={MAX_CUPS} step={50} value={cups} onChange={setCups} />
    <Pair items={[{ label: '損益分岐点', value: `${need.toLocaleString('ja-JP')}杯` }, { label: '今月の利益', value: yen(profit), tone: profit < 0 ? 'warn' : 'ok' }]} />
    <Status tone={profit < 0 ? 'warn' : 'ok'}>{profit < 0
      ? `あと${(need - cups).toLocaleString('ja-JP')}杯足りず、${yen(-profit)}の赤字です。`
      : profit === 0 ? 'ちょうど利益が0。ここが損益分岐点です。' : `損益分岐点を越えて、${yen(profit)}の黒字です。`}</Status>
    <Note>1杯の値段 {shop.price}円 − 変動費 {shop.variable}円 ＝ {shop.price - shop.variable}円。固定費は {shop.fixed / 10_000}万円{shop === SHOP || moves.length === 0 ? '（いまの店）' : ''}。</Note>
  </DemoCard>;
}

type Part = { key: string; label: string; value: number; color: string; strong?: boolean };
function Side({ title, parts }: { title: string; parts: readonly Part[] }) {
  return <div style={{ display: 'grid', gap: '.25rem', minWidth: 0, gridTemplateRows: 'auto 1fr' }}>
    <span style={{ fontSize: '.85rem', fontWeight: 600, color: 'var(--muted)' }}>{title}</span>
    <div style={{ display: 'flex', flexDirection: 'column', height: 214, gap: 2 }}>
      {parts.filter(p => p.value > 0).map(p => <div key={p.key} style={{
        flex: `${p.value} 1 0`, minHeight: 26, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '.3rem', padding: '0 .5rem', borderRadius: 5, fontSize: '.85rem',
        fontWeight: p.strong ? 700 : 500, fontVariantNumeric: 'tabular-nums', border: `1.5px solid ${p.color}`, background: `color-mix(in srgb, ${p.color} 14%, var(--bg))`,
      }}><span>{p.label}</span><span>{p.value}</span></div>)}
    </div>
  </div>;
}

const LACK = { cash: '現金が足りません', receivable: '回収する後払いの代金がありません', stock: '材料が足りません', loan: '返す借入金がありません' } as const;
const signed = (x: number) => x === 0 ? '±0' : x > 0 ? `＋${x}` : `−${-x}`;

function BooksDemo() {
  const [done, setDone] = useState<readonly string[]>([]);
  const [refused, setRefused] = useState<string | null>(null);
  const b: Books = booksAfter(done), full = done.length >= MAX_DEALS;
  const last = done.length ? dealOf(done[done.length - 1]) : null;
  const press = (id: string) => {
    if (blocked(b, dealOf(id))) { setRefused(id); return; }
    setDone([...done, id]); setRefused(null);
  };
  const lack = refused ? blocked(b, dealOf(refused)) : null;
  const status = refused && lack
    ? lack === 'cash' && b.profit > 0 ? `「${dealOf(refused).label}」ができません。利益は${b.profit}万円の黒字なのに、現金が${b.cash}万円しかないからです。` : `「${dealOf(refused).label}」はできません。${LACK[lack]}。`
    : full ? `今月の取引はここまで。利益は ${signed(b.profit)}万円、現金の増減は ${signed(b.cash - booksAfter([]).cash)}万円です。`
      : last ? `利益 ${signed(last.change.profit ?? 0)}、現金 ${signed(last.change.cash ?? 0)}。${last.why}。` : '取引を選んで押してください。';
  return <DemoCard title="利益と現金は、別々に動く">
    <Pair items={[{ label: '今月の利益', value: `${signed(b.profit)}万円`, tone: b.profit < 0 ? 'warn' : b.profit > 0 ? 'ok' : undefined }, { label: '手元の現金', value: `${b.cash}万円` }]} />
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '.5rem' }}>
      <Side title={`持っているもの ${assetsOf(b)}`} parts={[
        { key: 'cash', label: '現金', value: b.cash, color: 'var(--accent)', strong: true }, { key: 'receivable', label: '売掛金', value: b.receivable, color: 'var(--muted)' },
        { key: 'stock', label: '在庫', value: b.stock, color: 'var(--muted)' }, { key: 'machine', label: '設備', value: b.machine, color: 'var(--muted)' },
      ]} />
      <Side title={`お金の出どころ ${claimsOf(b)}`} parts={[
        { key: 'loan', label: '借入金', value: b.loan, color: 'var(--error)' }, { key: 'equity', label: '純資産', value: b.capital + b.profit, color: 'var(--success)', strong: true },
      ]} />
    </div>
    <Status tone={refused ? 'warn' : undefined}>{status}</Status>
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '.4rem' }} role="group" aria-label="取引">
      {DEALS.map(d => <button key={d.id} type="button" className={f.button} style={{ padding: '.35rem .4rem', fontSize: '.88rem' }} disabled={full} onClick={() => press(d.id)}>{d.label}</button>)}
    </div>
    <div className={f.row}>
      <button type="button" className={f.button} disabled={!done.length} onClick={() => { setDone(done.slice(0, -1)); setRefused(null); }}>1つ取り消す</button>
      <button type="button" className={f.button} disabled={!done.length && !refused} onClick={() => { setDone([]); setRefused(null); }}>最初から</button>
    </div>
    <Note>単位は万円。{done.length}/{MAX_DEALS}件目まで。左の合計と右の合計は、どの取引のあとでも同じです。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'break-even': BreakEven,
  'books': BooksDemo,
};
