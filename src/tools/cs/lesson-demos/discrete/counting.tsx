import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoMetrics, DemoStepper, Note, Segments, Status, f, useElementWidth } from '../kit';
import { atLeastOne, falling, gathered, hits, product } from './counting-math';

// discrete/counting's demos. choose (step 2): every way to line up a few people, gathered by who they are, so that a permutation and a
// combination are two ways to count the same boxes. at-least-one (step 5): how often a rare draw comes up in many tries.

function Choose() {
  const [n, setN] = useState(5);
  const [r, setR] = useState(3);
  const [order, setOrder] = useState<'line' | 'pick'>('line');
  const groups = gathered(n, r), each = product(falling(r, r)), all = product(falling(n, r)), line = order === 'line';
  const times = (xs: readonly number[]) => xs.join(' × ');
  return <DemoCard title={`${n}人から${r}人。何通り？`}>
    <Segments label="数えるもの" value={order} onChange={setOrder} options={[{ value: 'line', label: '並べる' }, { value: 'pick', label: '選ぶだけ' }]} />
    <DemoMetrics items={[
      { label: `並べ方${r > 1 ? ` ${times(falling(n, r))}` : ''}`, value: `${all} 通り`, accent: line },
      { label: `顔ぶれ ${all} ÷ ${each}`, value: `${groups.length} 通り`, accent: !line },
    ]} />
    <Status>{line ? `文字の並び1つずつを数えて、${all} 通りです。` : each === 1 ? `1人だけなら、並べても選んでも同じ ${all} 通りです。` : `箱1つを1通りと数えて、${groups.length} 通りです。どの箱にも、同じ顔ぶれの並べ方が ${each} 通り入っています。`}</Status>
    <div role="group" aria-label="顔ぶれごとの箱" style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${r === 3 ? 118 : 74}px, 1fr))`, gap: '.45rem' }}>
      {groups.map(({ group, ways }) => <div key={group} style={{ border: `1.5px solid var(${line ? '--line' : '--accent'})`, borderRadius: 8, padding: '.35rem .5rem', background: line ? undefined : 'color-mix(in srgb, var(--accent) 12%, var(--bg))' }}>
        <strong style={{ color: line ? 'var(--muted)' : 'var(--accent)', fontSize: '.9rem' }}>{`{${[...group].join(', ')}}`}</strong>
        <div style={{ display: 'flex', flexWrap: 'wrap', columnGap: '.55rem', fontFamily: 'ui-monospace, monospace', fontSize: '.88rem', fontWeight: line ? 700 : 400, color: line ? 'var(--text)' : 'var(--muted)' }}>
          {ways.map(way => <span key={way}>{way}</span>)}
        </div>
      </div>)}
    </div>
    <DemoStepper label="全体の人数" valueText={`${n} 人`} min={3} max={5} step={1} value={n} onChange={setN} />
    <DemoStepper label="選ぶ人数" valueText={`${r} 人`} min={1} max={3} step={1} value={r} onChange={setR} />
    <Note>{`A から ${'ABCDE'[n - 1]} は人の名前の代わりです。${r > 1 ? `${'ABC'.slice(0, r)} と ${'BAC'.slice(0, r)} は、並べ方としては別、顔ぶれとしては同じです。` : ''}`}</Note>
  </DemoCard>;
}

const percent = (x: number) => x > 0.9995 && x < 1 ? '99.9%以上' : x > 0 && x < 0.0005 ? '0.1%未満' : `${(x * 100).toFixed(1)}%`;
const BARS = ['0回', '1回', '2回', '3回', '4回以上'];

function HitBars({ parts }: { parts: readonly number[] }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(260, Math.min(width, 460)), top = 22, tall = 120, base = top + tall, slot = w / parts.length, bar = Math.min(46, slot - 12);
  const short = (x: number) => x > 0 && x < 0.001 ? '<0.1%' : percent(x).replace('以上', '');
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={base + 40} viewBox={`0 0 ${w} ${base + 40}`} role="img" aria-label={`当たる回数の確率。${parts.map((x, k) => `${BARS[k]}が${percent(x)}`).join('、')}`}>
      {parts.map((x, k) => {
        const h = x * tall, middle = slot * (k + 0.5);
        return <g key={k}>
          <rect x={middle - bar / 2} y={top} width={bar} height={tall} rx={3} className={f.fSoft} />
          <rect x={middle - bar / 2} y={base - h} width={bar} height={h} rx={Math.min(3, h / 2)} className={k ? f.fAccent : f.fMuted} />
          <text x={middle} y={base - h - 6} textAnchor="middle" className={f.tText}>{short(x)}</text>
          <text x={middle} y={base + 17} textAnchor="middle" className={f.tText}>{BARS[k]}</text>
        </g>;
      })}
      <line x1={0} y1={base} x2={w} y2={base} className={f.sText} strokeWidth={1.5} />
      <text x={w / 2} y={base + 35} textAnchor="middle" className={f.tMuted}>当たる回数</text>
    </svg>
  </div>;
}

function AtLeastOne() {
  const [chance, setChance] = useState(1);
  const [n, setN] = useState(10);
  const p = chance / 100, none = (1 - p) ** n, parts = hits(n, p, 3), mean = n * chance / 100;
  const miss = Number(((100 - chance) / 100).toFixed(2));
  return <DemoCard title={`${chance}%で当たるくじを ${n}回引く`}>
    <Segments label="1回で当たる確率" value={chance} onChange={setChance} options={[1, 3, 10].map(value => ({ value, label: `${value}%` }))} />
    <DemoStepper label="引く回数" valueText={`${n} 回`} min={1} max={300} step={1} value={n} onChange={setN} />
    <div className={f.row}>{[10, 50, 100, 300].map(value => <button key={value} type="button" className={f.button} aria-pressed={n === value} onClick={() => setN(value)}>{value}回</button>)}</div>
    <HitBars parts={parts} />
    <DemoMetrics items={[
      { label: '少なくとも1回当たる', value: percent(atLeastOne(n, p)), accent: true },
      { label: '当たる回数の期待値', value: `${Number(mean.toFixed(2))} 回` },
    ]} />
    <Status>{`1回も当たらない確率は${n === 1 ? '' : `、${miss} を${n}回かけ合わせた`} ${percent(none)}。その残りが、少なくとも1回当たる確率です。`}</Status>
    <Note>どの回の当たりやすさも同じで、前の結果は次に影響しないとして計算しています。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'choose': Choose,
  'at-least-one': AtLeastOne,
};
