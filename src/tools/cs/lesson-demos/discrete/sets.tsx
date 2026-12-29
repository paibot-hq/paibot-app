import { Fragment, useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, MiniTable, Note, Segments, Status, f, useElementWidth } from '../kit';
import { OPERATIONS, PEOPLE, PRESETS, START, classes, elementsOf, inA, inB, judge, nextRegion, regionsOf, toggled, type Region, type Relation } from './sets-math';

// discrete/sets's demos. venn (step 2): eight titles in two circles, the part an expression stands for filled in; a title can be moved.
// relation (step 5): arrows between four people, added and removed in a table, with what keeps each property from holding.

// Where up to eight titles sit in each part, from the middle of that part's circle(s).
const spots = (xs: readonly [number, number]) => [-14, 14, -42, 42].flatMap(y => xs.map(x => [x, y] as const));

function VennFigure({ places, regions, label }: { places: readonly Region[]; regions: readonly Region[]; label: string }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(256, Math.min(width, 420)), r = 80, half = 40, cy = 104, h = 230;
  const [a, b, mid] = [w / 2 - half, w / 2 + half, w / 2], rise = Math.sqrt(r * r - half * half);
  const top = `${mid} ${cy - rise}`, bottom = `${mid} ${cy + rise}`, arc = (large: 0 | 1, sweep: 0 | 1, to: string) => `A ${r} ${r} 0 ${large} ${sweep} ${to}`;
  const shapes: Record<Region, string> = {
    a: `M ${top} ${arc(1, 0, bottom)} ${arc(0, 1, top)} Z`,
    both: `M ${top} ${arc(0, 1, bottom)} ${arc(0, 1, top)} Z`,
    b: `M ${top} ${arc(1, 1, bottom)} ${arc(0, 0, top)} Z`,
    none: `M 1 1 H ${w - 1} V ${h - 1} H 1 Z M ${top} ${arc(1, 0, bottom)} ${arc(1, 0, top)} Z`,
  };
  const at: Record<Region, readonly (readonly [number, number])[]> = {
    a: spots([-52, -22]).map(([x, y]) => [a + x, cy + y]),
    both: spots([-14, 14]).map(([x, y]) => [mid + x, cy + y]),
    b: spots([22, 52]).map(([x, y]) => [b + x, cy + y]),
    none: places.map((_, n) => [mid + (n - (places.length - 1) / 2) * 28, h - 16]),
  };
  const used: Record<Region, number> = { a: 0, both: 0, b: 0, none: 0 };
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>
      {regions.map(region => <path key={region} d={shapes[region]} fillRule="evenodd" className={f.fAccent} style={{ fillOpacity: 0.26 }} />)}
      <rect x={1} y={1} width={w - 2} height={h - 2} rx={6} className={f.sLine} strokeWidth={1.5} />
      <circle cx={a} cy={cy} r={r} className={f.sText} strokeWidth={1.8} />
      <circle cx={b} cy={cy} r={r} className={f.sText} strokeWidth={1.8} />
      <text x={7} y={17} className={f.tText}><tspan style={{ fontWeight: 700 }}>A</tspan> あなた</text>
      <text x={w - 7} y={17} textAnchor="end" className={f.tText}><tspan style={{ fontWeight: 700 }}>B</tspan> 似た人</text>
      {places.map((region, n) => {
        const [x, y] = at[region][region === 'none' ? n : used[region]++];
        return <text key={n} x={x} y={y + 6} textAnchor="middle" className={f.tText} style={{ fontSize: 17, fontWeight: regions.includes(region) ? 700 : 400 }}>{n + 1}</text>;
      })}
    </svg>
  </div>;
}

function Venn() {
  const [id, setId] = useState('both');
  const [places, setPlaces] = useState<readonly Region[]>(START);
  const operation = OPERATIONS.find(o => o.id === id)!, elements = elementsOf(operation, places);
  return <DemoCard title="欲しい作品は、円のどこ？">
    <Segments label="集合の式" value={id} onChange={setId} options={OPERATIONS.map(o => ({ value: o.id, label: o.label }))} />
    <VennFigure places={places} regions={regionsOf(operation)} label={`2つの円のベン図。塗られているのは「${operation.meaning}」場所`} />
    <Status>{operation.meaning}作品は {elements.length ? `{ ${elements.join(', ')} } の ${elements.length}本です。` : '1本もありません（空集合です）。'}</Status>
    <Cells label="作品の番号を押すと、見た人が変わります" from={null} onPick={n => setPlaces(places.map((region, k) => k === n ? nextRegion(region) : region))}
      cells={places.map((region, n) => ({ text: n + 1, mark: region === 'none' ? '－' : region === 'both' ? 'A B' : inA(region) ? 'A' : 'B', tone: operation.has(inA(region), inB(region)) ? 'on' : undefined }))} />
    <Note>番号の下の A は「あなたが見た」、B は「似た人が見た」の印です。</Note>
  </DemoCard>;
}

// The four people at the corners of a rectangle, in order round it: an arrow to oneself loops outward from its corner, and two arrows
// both ways bow apart, so that no arrow lies on another. `path`: the two arrows of the counterexample; the one it lacks is dotted.
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
const RADIUS = 21;
function RelationFigure({ related, path, label }: { related: Relation; path: readonly number[] | null; label: string }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(256, Math.min(width, 400)), h = 236, margin = 56;
  const at = (n: number) => [w / 2 + CORNERS[n][0] * (w / 2 - margin), h / 2 + CORNERS[n][1] * (h / 2 - margin)] as const;
  const arrow = (i: number, j: number, kind: 'plain' | 'step' | 'lacking') => {
    const [x1, y1] = at(i), [x2, y2] = at(j), loop = i === j;
    const both = kind === 'lacking' ? related[j][i] : related[i][j] && related[j][i];
    // Where it leaves and meets the circles, as angles; the curve sets out and arrives straight from the middle of a person.
    const toward = loop ? Math.atan2(CORNERS[i][1], CORNERS[i][0]) : Math.atan2(y2 - y1, x2 - x1), turn = loop ? 0.55 : both ? 0.2 : 0;
    const out = toward - turn, back = loop ? toward + turn : toward + Math.PI + turn;
    const [cosOut, sinOut, cosIn, sinIn] = [Math.cos(out), Math.sin(out), Math.cos(back), Math.sin(back)];
    const pull = loop ? 34 : Math.hypot(x2 - x1, y2 - y1) * 0.3, tip = RADIUS + 3, end = RADIUS + 11, far = (loop ? RADIUS : end) + pull;
    const [ex, ey] = [x2 + cosIn * end, y2 + sinIn * end];
    const [line, head] = kind === 'step' ? [f.sAccent, f.fAccent] : kind === 'lacking' ? [f.sError, undefined] : [f.sMuted, f.fMuted];
    return <g key={`${kind} ${i} ${j}`}>
      <path d={`M ${x1 + cosOut * RADIUS} ${y1 + sinOut * RADIUS} C ${x1 + cosOut * (RADIUS + pull)} ${y1 + sinOut * (RADIUS + pull)}, ${x2 + cosIn * far} ${y2 + sinIn * far}, ${ex} ${ey}`}
        className={line} strokeWidth={kind === 'step' ? 3.2 : 1.8} strokeDasharray={kind === 'lacking' ? '3 5' : undefined} />
      <polygon points={`${x2 + cosIn * tip},${y2 + sinIn * tip} ${ex - sinIn * 5},${ey + cosIn * 5} ${ex + sinIn * 5},${ey - cosIn * 5}`} className={head} style={head ? undefined : { fill: 'var(--error)' }} />
    </g>;
  };
  const onPath = (i: number, j: number) => path !== null && ((i === path[0] && j === path[1]) || (i === path[1] && j === path[2]));
  const pairs = related.flatMap((row, i) => row.flatMap((x, j) => x ? [[i, j] as const] : []));
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>
      {pairs.filter(([i, j]) => !onPath(i, j)).map(([i, j]) => arrow(i, j, 'plain'))}
      {path && arrow(path[0], path[2], 'lacking')}
      {pairs.filter(([i, j]) => onPath(i, j)).map(([i, j]) => arrow(i, j, 'step'))}
      {PEOPLE.map((name, n) => {
        const [x, y] = at(n), on = path?.includes(n);
        return <g key={name}>
          <circle cx={x} cy={y} r={RADIUS} className={on ? f.sAccent : f.sMuted} style={{ fill: 'var(--surface)' }} strokeWidth={on ? 3 : 1.8} />
          <text x={x} y={y + 5} textAnchor="middle" className={f.tText} style={{ fontWeight: 700 }}>{name}</text>
        </g>;
      })}
    </svg>
  </div>;
}

function RelationDemo() {
  const [preset, setPreset] = useState<string | null>('seen');
  const [related, setRelated] = useState(PRESETS[0].relation);
  const verdict = judge(related), groups = classes(related);
  const name = (at: number) => PEOPLE[at];
  const path = verdict.transitive;
  const arrows = related.flatMap((row, i) => row.flatMap((x, j) => x ? [`${name(i)}から${name(j)}`] : []));
  const missing = verdict.reflexive?.[0];
  const rows = [
    ['反射', missing === undefined ? '○ 全員が自分とつながる' : `× ${name(missing)}→${name(missing)} が無い`],
    ['対称', verdict.symmetric ? `× ${name(verdict.symmetric[0])}→${name(verdict.symmetric[1])} の逆向きが無い` : '○ どの矢印にも逆向きがある'],
    ['推移', path ? `× ${path.map(name).join('→')} と行けるのに ${name(path[0])}→${name(path[2])} が無い` : '○ 2本で行ける先へは直接も行ける'],
  ];
  const holds = [!verdict.reflexive, !verdict.symmetric, !path];
  const status = groups ? `3つとも成り立つ同値関係です。${groups.map(group => `{ ${group.map(name).join(', ')} }`).join(' と ')} に組分けできます。`
    : holds.includes(true) ? `成り立つのは「${rows.filter((_, r) => holds[r]).map(row => row[0]).join('」「')}」です。` : '3つとも成り立ちません。';
  return <DemoCard title="矢印の性質を、反例さがしで調べる">
    <Segments label="関係の例" value={preset} onChange={id => { setPreset(id); setRelated(PRESETS.find(p => p.id === id)!.relation); }} options={PRESETS.map(p => ({ value: p.id, label: p.label }))} />
    <RelationFigure related={related} path={path} label={`4人の関係。${arrows.join('、') || '矢印は無い'}`} />
    {path && <Note>青い2本をたどれるのに、赤い点線の矢印がありません。</Note>}
    <Status tone={groups ? 'ok' : undefined}>{status}</Status>
    <MiniTable label="3つの性質" head={['性質', '調べた結果']} rows={rows} tone={(r, c) => c === 1 ? (holds[r] ? 'ok' : 'bad') : undefined} />
    <Note>表のマスを押すと、左の人から上の人への矢印を付けたり消したりできます。</Note>
    <div role="group" aria-label="矢印の表" style={{ display: 'grid', gridTemplateColumns: '2.6rem repeat(4, 44px)', gap: 4, alignItems: 'center' }}>
      <span aria-hidden="true" />
      {PEOPLE.map(to => <span key={to} aria-hidden="true" className={f.readout} style={{ textAlign: 'center' }}>{to}</span>)}
      {PEOPLE.map((from, i) => <Fragment key={from}>
        <span aria-hidden="true" className={f.readout}>{from}</span>
        {PEOPLE.map((to, j) => <button key={to} type="button" className={f.button} style={{ padding: 0 }} aria-pressed={related[i][j]} aria-label={`${from}から${to}への矢印`}
          onClick={() => { setPreset(null); setRelated(toggled(related, i, j)); }}>{related[i][j] ? '○' : ''}</button>)}
      </Fragment>)}
    </div>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'venn': Venn,
  'relation': RelationDemo,
};
