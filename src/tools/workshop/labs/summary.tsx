import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt } from '../../ai-ds/demos/shared';
import type { WorkshopLab } from './index';
import { Arrow, Bar, Choices, DataTable, Plot, type PlotScale } from './parts';
import { COLUMNS, COMPONENTS, PAIR, PLACES, SHOPS, SPREADS, TOTAL, along, apply, column, covariance, mean, shadows, variance } from './summary-math';

// 課題7「データを要約する」's demos:
//   views     eight cafes in five columns: the table, their averages, the finished map (lesson 1)
//   spread    three columns, how far each scatters from its mean (lesson 2)
//   together  two columns against each other, the products of their distances (lesson 3)
//   shadow    the shops' shadows on a direction, and how far they scatter (lesson 4)
//   stretch   the covariance matrix applied to a direction (lesson 4)
//   map       five columns on two axes, and what the axes are made of (lesson 5)

// Points with their shop's letter. Letters sit to the upper right, or the upper left near the right edge.
function Shops({ at, scale: { X, Y, w }, picked, onPick }: { at: readonly (readonly [number, number])[]; scale: PlotScale; picked?: number; onPick?: (i: number) => void }) {
  return <>{at.map(([x, y], i) => {
    const right = X(x) > w - 34;
    return <g key={i} onClick={onPick && (() => onPick(i))} style={onPick && { cursor: 'pointer' }}>
      <circle cx={X(x)} cy={Y(y)} r={i === picked ? 8 : 5.5} className={i === picked ? f.fAccent : f.fText} />
      <text x={X(x) + (right ? -9 : 9)} y={Y(y) - 7} textAnchor={right ? 'end' : 'start'} className={i === picked ? f.tAccent : f.tText}>{SHOPS[i].name}</text>
    </g>;
  })}</>;
}
const MAP = { x: [-6.4, 6.4] as const, y: [-6.2, 7] as const, xLabel: '1本目の軸（店の満足度）→', yLabel: '↑ 2本目の軸（行きやすさ）', square: true, maxHeight: 380 };
const cross = ({ X, Y, w, h }: PlotScale) => <><line x1={0} x2={w} y1={Y(0)} y2={Y(0)} className={f.sLine} /><line x1={X(0)} x2={X(0)} y1={0} y2={h} className={f.sLine} /></>;

type View = 'table' | 'average' | 'map';
function Views() {
  const [view, setView] = useState<View>('table');
  const byAverage = SHOPS.map(shop => ({ ...shop, average: mean(shop.scores) })).sort((a, b) => b.average - a.average);
  return <DemoCard title="8軒のカフェを、どう見る？">
    <Choices label="見方" options={[['表で見る', 'table'], ['平均点で並べる', 'average'], ['2本の軸の地図で見る', 'map']] as const} isPicked={v => v === view} onPick={setView} />
    {view === 'table' && <DataTable head={['店', '味', '接客', '雰囲気', '駅近', '営業時間']} rows={SHOPS.map(shop => [shop.name, ...shop.scores])} />}
    {view === 'average' && byAverage.map(shop => <Bar key={shop.name} label={`店 ${shop.name}`} share={shop.average / 10} value={fmt(shop.average, 1)} />)}
    {view === 'map' && <Plot {...MAP} label="8軒を2本の軸に置いた地図" over={scale => <Shops at={PLACES} scale={scale} />}>{cross}</Plot>}
    <p className={f.readout}>{view === 'table' ? 'どの列も 10点満点。営業時間は、長いほど点が高い。作った例で、実在の店ではありません。'
      : view === 'average' ? 'C と G は、どちらも平均 6.8 点です。' : '右ほど味・接客・雰囲気がよく、上ほど駅に近くて長く開いています。C と G は、離れた場所にいます。'}</p>
  </DemoCard>;
}

function Spread() {
  const [at, setAt] = useState(0);
  const { name, values } = SPREADS[at], m = mean(values);
  const seen = new Map<number, number>();
  return <DemoCard title="列ごとの、散らばり具合">
    <Choices label="列" options={SPREADS.map((s, i) => [s.name, i] as const)} isPicked={v => v === at} onPick={setAt} />
    <Plot label={`${name}の点数。平均 ${m}、分散 ${fmt(variance(values))}`} x={[1, 11]} y={[0, 6]} xTicks={[2, 4, 6, 8, 10]} xLabel={`${name}の点数`} ratio={0.42}
      over={({ X, Y }) => values.map((v, i) => { const up = seen.get(v) ?? 0; seen.set(v, up + 1); return <circle key={i} cx={X(v)} cy={Y(0.5 + up * 0.85)} r={7} className={f.fAccent} />; })}>
      {({ X, Y }) => <line x1={X(m)} x2={X(m)} y1={Y(0)} y2={Y(6)} className={`${f.sText} ${f.dash}`} strokeWidth={2} />}
    </Plot>
    <p className={f.readout}>平均 {fmt(m, 0)} との差：{values.map(v => fmt(v - m, 0)).join('、')}</p>
    <p className={f.readout}>差の二乗：{values.map(v => fmt((v - m) ** 2, 0)).join('、')}</p>
    <p className={f.status} aria-live="polite">分散 = 差の二乗の平均 = {fmt(variance(values))}</p>
  </DemoCard>;
}

const PAIRS = [[0, 1], [0, 2], [0, 3], [3, 4]] as const;
function Together() {
  const [at, setAt] = useState(0);
  const [i, j] = PAIRS[at], a = column(i), b = column(j), value = covariance(a, b);
  return <DemoCard title="2つの列は、いっしょに動く？">
    <Choices label="2つの列" options={PAIRS.map(([p, q], k) => [`${COLUMNS[p]} と ${COLUMNS[q]}`, k] as const)} isPicked={v => v === at} onPick={setAt} />
    <Plot label={`${COLUMNS[i]}と${COLUMNS[j]}の散布図。共分散 ${fmt(value)}`} x={[1, 11]} y={[1, 11]} xTicks={[2, 4, 6, 8, 10]} yTicks={[2, 4, 6, 8, 10]} xLabel={COLUMNS[i]} yLabel={COLUMNS[j]} square maxHeight={330}
      over={scale => <Shops at={a.map((v, k) => [v, b[k]] as const)} scale={scale} />}>
      {({ X, Y }) => <>
        <rect x={X(6)} y={Y(11)} width={X(11) - X(6)} height={Y(6) - Y(11)} className={f.fSoft} />
        <rect x={X(1)} y={Y(6)} width={X(6) - X(1)} height={Y(1) - Y(6)} className={f.fSoft} />
        <line x1={X(6)} x2={X(6)} y1={Y(1)} y2={Y(11)} className={`${f.sText} ${f.dash}`} /><line x1={X(1)} x2={X(11)} y1={Y(6)} y2={Y(6)} className={`${f.sText} ${f.dash}`} />
      </>}
    </Plot>
    <p className={f.readout}>点線は平均。色のついた2つの部屋にいる店は、かけ算がプラスになります。</p>
    <p className={f.readout}>差のかけ算：{a.map((v, k) => fmt((v - 6) * (b[k] - 6), 0)).join('、')}</p>
    <p className={f.status} aria-live="polite">共分散 = かけ算の平均 = {fmt(value)}</p>
  </DemoCard>;
}

const AROUND = { x: [-5.4, 5.4] as const, y: [-5, 5] as const, square: true, maxHeight: 330 };
function Shadow() {
  const [degrees, setDegrees] = useState(0);
  const [ux, uy] = along(degrees), s = shadows(degrees), v = mean(s.map(t => t * t));
  return <DemoCard title="軸を回して、影の散らばりを見る">
    <Plot {...AROUND} label={`${degrees}度の軸に落とした影。分散 ${fmt(v)}`} xLabel="味（平均からの差）" yLabel="接客（平均からの差）" over={scale => <Shops at={PAIR} scale={scale} />}>
      {({ X, Y }) => <>
        <line x1={X(-7 * ux)} y1={Y(-7 * uy)} x2={X(7 * ux)} y2={Y(7 * uy)} className={f.sAccent} strokeWidth={2.5} />
        {PAIR.map(([x, y], i) => <line key={i} x1={X(x)} y1={Y(y)} x2={X(s[i] * ux)} y2={Y(s[i] * uy)} className={`${f.sMuted} ${f.dash}`} />)}
        {s.map((t, i) => <circle key={i} cx={X(t * ux)} cy={Y(t * uy)} r={4.5} className={f.fAccent} />)}
      </>}
    </Plot>
    <p className={f.readout}>A〜H の点がお店、軸の上の青い点が影です。</p>
    <Bar label="影の分散" share={v / 9} value={fmt(v)} strong tone={v > 8.99 ? 'success' : 'accent'} />
    <p className={f.status} data-tone={v > 8.99 ? 'ok' : undefined} aria-live="polite">{degrees}度：影の分散 {fmt(v)}{v > 8.99 ? '。いちばん散らばる向きです' : v < 1.01 ? '。いちばん縮こまる向きです' : ''}</p>
    <DemoStepper label="軸の角度" valueText={`${degrees}度`} min={0} max={180} step={5} value={degrees} onChange={setDegrees} />
  </DemoCard>;
}

const ANGLES = { x: [-9.5, 9.5] as const, y: [-9.5, 9.5] as const, square: true, maxHeight: 320 };
function Stretch() {
  const [degrees, setDegrees] = useState(0);
  const v = along(degrees), out = apply(v), times = Math.hypot(...out);
  const same = Math.abs(v[0] * out[1] - v[1] * out[0]) < 1e-9;
  return <DemoCard title="行列をかけると、向きはどう変わる？">
    <Plot {...ANGLES} label={`${degrees}度の矢印に行列をかけたもの`}>
      {scale => <>{cross(scale)}
        <Arrow x1={scale.X(0)} y1={scale.Y(0)} x2={scale.X(out[0])} y2={scale.Y(out[1])} tone={same ? 'ok' : 'error'} />
        <Arrow x1={scale.X(0)} y1={scale.Y(0)} x2={scale.X(2.5 * v[0])} y2={scale.Y(2.5 * v[1])} tone="text" width={4} />
      </>}
    </Plot>
    <p className={f.readout}>太いほうがもとの矢印（見やすいように長く描いています）、細いほうが行列をかけたあとの矢印です。</p>
    <p className={f.status} data-tone={same ? 'ok' : undefined} aria-live="polite">{degrees}度：{same ? `向きが変わらず、長さだけ ${fmt(times, 0)}倍になりました` : '向きが変わりました'}</p>
    <DemoStepper label="矢印の角度" valueText={`${degrees}度`} min={0} max={180} step={5} value={degrees} onChange={setDegrees} />
  </DemoCard>;
}

function MapDemo() {
  const [picked, setPicked] = useState(6);
  const kept = (COMPONENTS[0].value + COMPONENTS[1].value) / TOTAL;
  return <DemoCard title="5つの列を、2本の軸にまとめる">
    <Plot {...MAP} label="8軒を2本の軸に置いた地図" over={scale => <Shops at={PLACES} scale={scale} picked={picked} onPick={setPicked} />}>{cross}</Plot>
    <Choices label="店" options={SHOPS.map((shop, i) => [shop.name, i] as const)} isPicked={v => v === picked} onPick={setPicked} />
    <p className={f.status} aria-live="polite">店 {SHOPS[picked].name}：{COLUMNS.map((name, i) => `${name} ${SHOPS[picked].scores[i]}`).join('、')}</p>
    <DataTable head={['軸の材料', '1本目', '2本目']} rows={COLUMNS.map((name, i) => [name, fmt(COMPONENTS[0].vector[i]), fmt(COMPONENTS[1].vector[i])])} />
    <p className={f.readout}>軸ごとの分散（固有値）：{COMPONENTS.map(c => fmt(c.value, 1)).join('、')}。合計 {fmt(TOTAL, 0)} のうち、2本で {fmt(100 * kept, 0)}% です。</p>
  </DemoCard>;
}

export const lab: WorkshopLab = {
  demos: { views: Views, spread: Spread, together: Together, shadow: Shadow, stretch: Stretch, map: MapDemo },
  Preview: () => <Plot {...MAP} label="8軒のカフェを2本の軸に置いた地図" over={scale => <Shops at={PLACES} scale={scale} />}>{cross}</Plot>,
};
