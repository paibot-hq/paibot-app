import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoMetrics, DemoStepper, Note, Segments, Status, TimeChart, f, useElementWidth } from '../kit';
import { HOURS, START, availability, breakdowns, cellsOf, counts, phases, working, works, type Case, type Link, type Machine } from './reliability-math';

// systems/reliability's demos. repair (step 1): how long a machine runs and how long its repair takes, against the one it started as.
// grid (steps 3 and 4): two machines in series or in parallel, a hundred cells of which pattern works, and the wiring for one pattern.

const percent = (x: number) => `${(x * 100).toFixed(1)}%`;
const PRESETS = [
  { value: 'start', label: '元の機械', machine: START },
  { value: 'longer', label: 'MTBFを2倍', machine: { ...START, mtbf: START.mtbf * 2 } },
  { value: 'faster', label: 'MTTRを半分', machine: { ...START, mttr: START.mttr / 2 } },
] as const;

function Repair() {
  const [m, setM] = useState<Machine>(START);
  const preset = PRESETS.find(p => p.machine.mtbf === m.mtbf && p.machine.mttr === m.mttr)?.value ?? null;
  const row = (name: string, machine: Machine) => ({ name, spans: phases(machine).map(({ from, to, up }) => ({ from, to, tone: up ? 'ok' as const : 'bad' as const })) });
  const mine = availability(m), base = availability(START), same = Math.abs(mine - base) < 1e-9;
  const status = preset === 'start' ? `平均${m.mtbf}時間動いて、${m.mttr}時間で直る機械です。稼働率は${percent(mine)}。`
    : preset === 'longer' ? `壊れるまでの長さを2倍にすると、${percent(mine)}。壊れる回数が減りました。`
      : preset === 'faster' ? `修理を半分の時間で終えると、${percent(mine)}。壊れる回数は減らないのに、MTBFを2倍にしたときと同じ稼働率です。`
        : same ? `MTBFとMTTRが同じ倍率で変わったので、稼働率は元と同じ${percent(mine)}です。` : `稼働率は${percent(mine)}。元の機械より${mine > base ? '上がりました' : '下がりました'}。`;
  return <DemoCard title="長く動かすか、早く直すか">
    <Segments label="変え方" value={preset} onChange={value => setM(PRESETS.find(p => p.value === value)!.machine)} options={PRESETS} />
    <TimeChart label={`${HOURS}時間のあいだの、動いている時間と修理の時間。元の機械は${breakdowns(START)}回、いまの機械は${breakdowns(m)}回止まる`} end={HOURS} rows={[row('元', START), row('いま', m)]} />
    <Note>緑は動いている時間、赤は修理の時間、横軸は時間です。実際の長さは毎回ばらつきますが、ここでは平均の長さで並べています。</Note>
    <DemoStepper label="MTBF（壊れるまで）" valueText={`${m.mtbf} 時間`} min={20} max={200} step={20} value={m.mtbf} onChange={mtbf => setM({ ...m, mtbf })} />
    <DemoStepper label="MTTR（直るまで）" valueText={`${m.mttr} 時間`} min={5} max={50} step={5} value={m.mttr} onChange={mttr => setM({ ...m, mttr })} />
    <Status tone={mine > base + 1e-9 ? 'ok' : mine < base - 1e-9 ? 'warn' : undefined}>{status}</Status>
    <DemoMetrics items={[{ label: '稼働率', value: mine.toFixed(3), accent: true }, { label: `${HOURS}時間で止まる回数`, value: `${breakdowns(m)} 回` }]} />
  </DemoCard>;
}

const CASES: readonly { value: Case; label: string }[] = [{ value: 'both', label: '両方動く' }, { value: 'a', label: 'Aだけ動く' }, { value: 'b', label: 'Bだけ動く' }, { value: 'none', label: '両方止まる' }];

// From the left end to the right one through A and B, one after the other or side by side.
function Wiring({ link, at }: { link: Link; at: Case }) {
  const w = 280, h = 92, mid = h / 2, upA = at === 'both' || at === 'a', upB = at === 'both' || at === 'b', ok = works(link, at);
  const boxW = 54, boxH = 32, y = link === 'series' ? [mid, mid] : [mid - 24, mid + 24], x = link === 'series' ? [86, 194] : [w / 2, w / 2];
  const wires: { d: string; on: boolean }[] = link === 'series'
    ? [{ d: `M 24 ${mid} H ${x[0] - boxW / 2}`, on: ok }, { d: `M ${x[0] + boxW / 2} ${mid} H ${x[1] - boxW / 2}`, on: ok }, { d: `M ${x[1] + boxW / 2} ${mid} H ${w - 24}`, on: ok }]
    : [[upA, 0], [upB, 1]].flatMap(([up, k]) => [
      { d: `M 24 ${mid} H 64 V ${y[Number(k)]} H ${x[0] - boxW / 2}`, on: Boolean(up) }, { d: `M ${x[0] + boxW / 2} ${y[Number(k)]} H ${w - 64} V ${mid} H ${w - 24}`, on: Boolean(up) }]);
  return <div className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Aは${upA ? '動いている' : '止まっている'}。Bは${upB ? '動いている' : '止まっている'}。左から右への道は${ok ? '通じている' : '通じていない'}`}>
      {[...wires].sort((p, q) => Number(p.on) - Number(q.on)).map(wire => <path key={wire.d} d={wire.d} className={`${wire.on ? f.sOk : f.sMuted}${wire.on ? '' : ` ${f.dash}`}`} strokeWidth={wire.on ? 4 : 2} />)}
      {[24, w - 24].map(cx => <circle key={cx} cx={cx} cy={mid} r={6} className={ok ? f.fOk : f.fMuted} />)}
      {(['A', 'B'] as const).map((name, k) => {
        const up = k === 0 ? upA : upB, color = up ? 'var(--success)' : 'var(--error)';
        return <g key={name}>
          <rect x={x[k] - boxW / 2} y={y[k] - boxH / 2} width={boxW} height={boxH} rx={6} strokeWidth={1.8} style={{ stroke: color, fill: `color-mix(in srgb, ${color} 16%, var(--surface))` }} />
          <text x={x[k]} y={y[k] + 5} textAnchor="middle" className={f.tText} style={{ fontWeight: 700 }}>{up ? name : `✕ ${name}`}</text>
        </g>;
      })}
    </svg>
  </div>;
}

function Grid() {
  const [link, setLink] = useState<Link>('series');
  const [a, setA] = useState(9);
  const [b, setB] = useState(8);
  const [at, setAt] = useState<Case>('both');
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(250, Math.min(width, 340)), left = 30, top = 24, size = (w - left - 2) / 10, tall = size * 0.72, h = top + tall * 10 + 2;
  const cells = cellsOf(a, b), count = counts(a, b), total = working(link, a, b);
  const how = CASES.find(c => c.value === at)!.label;
  const status = count[at] === 0 ? `「${how}」のマスは、この稼働率では1つもありません。`
    : `「${how}」は${count[at]}マス。${link === 'series' ? '直列' : '並列'}では、全体は${works(link, at) ? '動いています' : '止まっています'}。`;
  // The words beside the grid: which columns and rows a machine works in.
  const span = (up: number, k: number) => k === 0 ? up / 2 : up + (10 - up) / 2;
  return <DemoCard title="100マスのうち、全体が動くのは何マス？">
    <Segments label="つなぎ方" value={link} onChange={setLink} options={[{ value: 'series', label: '直列' }, { value: 'parallel', label: '並列' }]} />
    <Segments label="2台の様子" value={at} onChange={setAt} options={CASES} />
    <Wiring link={link} at={at} />
    <div ref={ref} className={f.svgWrap}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`100マスのうち、両方動くが${count.both}、Aだけ動くが${count.a}、Bだけ動くが${count.b}、両方止まるが${count.none}。全体が動くのは${total}マス`}>
        {[0, 1].map(k => (k === 0 ? a : 10 - a) > 0 && <text key={k} x={left + span(a, k) * size} y={15} textAnchor="middle" className={k === 0 ? f.tOk : f.tError} style={{ fontSize: 12 }}>{k === 0 ? 'Aが動く' : 'A✕'}</text>)}
        {[0, 1].map(k => (k === 0 ? b : 10 - b) > 0 && <text key={k} x={left - 6} y={top + span(b, k) * tall + 4} textAnchor="end" className={k === 0 ? f.tOk : f.tError} style={{ fontSize: 12 }}>{k === 0 ? 'B○' : 'B✕'}</text>)}
        {cells.map((cell, k) => {
          const ok = works(link, cell), color = ok ? 'var(--success)' : 'var(--error)', chosen = cell === at;
          return <rect key={k} x={left + (k % 10) * size + 1} y={top + Math.floor(k / 10) * tall + 1} width={size - 2} height={tall - 2} rx={2.5} strokeWidth={1}
            style={{ stroke: color, fill: `color-mix(in srgb, ${color} ${chosen ? 85 : 25}%, var(--surface))` }} />;
        })}
      </svg>
    </div>
    <Status tone={count[at] === 0 ? undefined : works(link, at) ? 'ok' : 'warn'}>{status}</Status>
    <DemoStepper label="Aの稼働率" valueText={(a / 10).toFixed(1)} min={1} max={10} step={1} value={a} onChange={setA} />
    <DemoStepper label="Bの稼働率" valueText={(b / 10).toFixed(1)} min={1} max={10} step={1} value={b} onChange={setB} />
    <DemoMetrics items={[{ label: `${link === 'series' ? '直列' : '並列'}の全体の稼働率`, value: (total / 100).toFixed(2), accent: true }, { label: '全体が止まるマス', value: `${100 - total}` }]} />
    <Note>緑のマスは全体が動いている場合、赤のマスは止まっている場合です。はっきり塗られたマスが、選んだ様子にあたります。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'repair': Repair,
  'grid': Grid,
};
