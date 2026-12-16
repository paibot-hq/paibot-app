import { useState, type CSSProperties } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { SIMPSON_INITIAL, Z_ALPHA, Z_POWER, duration, sampleSize, simpson, type Alpha, type Arm, type Power } from './analysis-design-math';

// business/analysis-design's demos. simpson (step 2): two designs' CVR by device; the designs' mixes of devices can make the
// overall winner the opposite of every device's. ab-sample-size (step 5): the visitors an A/B test needs per group, against
// the difference to detect (a log scale), halved with one button.

const cell: CSSProperties = { padding: '.3rem .4rem', borderBottom: '1px solid var(--line)', textAlign: 'right', fontVariantNumeric: 'tabular-nums' };
const head: CSSProperties = { ...cell, textAlign: 'left', fontWeight: 600 };
const pctText = (x: number) => `${fmt(x, 2)}%`;
const people = (n: number) => `${n.toLocaleString('ja-JP')}人`;
// 10^e on the log axis, short enough for a phone: 100, 1,000, 1万, 10万, 100万…
const power10 = (e: number) => (e < 4 ? (10 ** e).toLocaleString('ja-JP') : `${10 ** (e - 4)}万`);

function Simpson() {
  const [a, setA] = useState<Arm>(SIMPSON_INITIAL.a);
  const [b, setB] = useState<Arm>(SIMPSON_INITIAL.b);
  const s = simpson(a, b);
  const name = (w: 'a' | 'b' | null) => (w === 'a' ? 'A 案' : w === 'b' ? 'B 案' : '同率');
  const rows = [
    { arm: 'A 案', n: s.a, x: a },
    { arm: 'B 案', n: s.b, x: b },
  ];
  const layerLine = (i: 0 | 1) => {
    const layer = s.layers[i], key = i ? 'cvrSp' : 'cvrPc';
    if (!layer.has) return `${layer.name}だけ：訪問者なし（判定から外す）`;
    return `${layer.name}だけ：A ${pctText(a[key])}、B ${pctText(b[key])} → ${layer.win ? `${name(layer.win)}が上` : '同率'}`;
  };
  const sameMix = a.pcPct === 50 && b.pcPct === 50;
  const isInitial = JSON.stringify([a, b]) === JSON.stringify([SIMPSON_INITIAL.a, SIMPSON_INITIAL.b]);

  return (
    <DemoCard title="2案の端末の構成を動かして、全体と層ごとの結論を比べる">
      <div style={{ overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: '.88rem' }}>
          <thead><tr><th style={head}>案</th><th style={cell}>PC</th><th style={cell}>スマホ</th><th style={cell}>全体</th></tr></thead>
          <tbody>
            {rows.map(row => <tr key={row.arm}>
              <th style={head}>{row.arm}</th>
              <td style={cell}>{row.n.nPc ? <>{people(row.n.nPc)}<br />{pctText(row.x.cvrPc)}</> : '訪問者なし'}</td>
              <td style={cell}>{row.n.nSp ? <>{people(row.n.nSp)}<br />{pctText(row.x.cvrSp)}</> : '訪問者なし'}</td>
              <td style={cell}>{people(4000)}<br /><b>{pctText(row.n.overall)}</b></td>
            </tr>)}
          </tbody>
        </table>
      </div>
      <div className={f.readout} aria-live="polite">
        <div><b>全体の CVR</b>：A {pctText(s.a.overall)}、B {pctText(s.b.overall)} → {s.overall ? `${name(s.overall)}が上` : '同率'}</div>
        <div><b>{layerLine(0)}</b></div>
        <div><b>{layerLine(1)}</b></div>
        <div><b>B 案を A 案の構成で重み付けした CVR</b>：{pctText(s.bAsA)}（A 案は {pctText(s.a.overall)}）</div>
      </div>
      <p className={f.status} data-tone={s.reversed ? 'warn' : undefined}>
        {s.reversed ? '全体と層ごとで結論が逆（シンプソンのパラドックス）' : '全体と層ごとで結論は逆になっていません'}
      </p>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={isInitial} onClick={() => { setA(SIMPSON_INITIAL.a); setB(SIMPSON_INITIAL.b); }}>逆転する例</button>
        <button type="button" className={f.button} aria-pressed={sameMix} onClick={() => { setA({ ...a, pcPct: 50 }); setB({ ...b, pcPct: 50 }); }}>構成が同じ</button>
      </div>
      <p className={f.readout}><b>PC の割合</b>（各案 4,000 人のうち）</p>
      <DemoStepper label="A 案" valueText={`${a.pcPct}%`} min={0} max={100} step={5} value={a.pcPct} onChange={v => setA({ ...a, pcPct: v })} />
      <DemoStepper label="B 案" valueText={`${b.pcPct}%`} min={0} max={100} step={5} value={b.pcPct} onChange={v => setB({ ...b, pcPct: v })} />
      <details className={f.more}>
        <summary>CVR も変える</summary>
        <p className={f.readout}><b>CVR</b>（案・端末ごと）</p>
        {([['A・PC', a, setA, 'cvrPc'], ['A・スマホ', a, setA, 'cvrSp'], ['B・PC', b, setB, 'cvrPc'], ['B・スマホ', b, setB, 'cvrSp']] as const)
          .map(([label, arm, set, key]) => <DemoStepper key={label} label={label} valueText={`${arm[key].toFixed(1)}%`} min={0.5} max={10} step={0.1}
            value={arm[key]} onChange={v => set({ ...arm, [key]: Math.round(v * 10) / 10 })} />)}
      </details>
    </DemoCard>
  );
}

function AbSampleSize() {
  const [pA, setPA] = useState(5); // %
  const [diff, setDiff] = useState(1); // points
  const [alpha, setAlpha] = useState<Alpha>(5);
  const [power, setPower] = useState<Power>(80);
  const [dailyText, setDailyText] = useState('2000');
  const [before, setBefore] = useState<number | null>(null);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const pB = pA + diff;
  const n = sampleSize(pA / 100, pB / 100, alpha, power);
  const daily = Number(dailyText);
  const time = n !== null && dailyText.trim() !== '' && Number.isFinite(daily) ? duration(n, daily) : null;
  const change = (update: () => void) => { update(); setBefore(null); };

  const w = Math.max(260, Math.min(width, 520)), h = 200, l = 46, r = 12, t = 12, bt = 36;
  const curve = Array.from({ length: 50 }, (_, i) => 0.1 + i * 0.1).map(d => [d, sampleSize(pA / 100, (pA + d) / 100, alpha, power)!] as const);
  const nMin = Math.min(...curve.map(c => c[1]), n ?? Infinity), nMax = Math.max(...curve.map(c => c[1]), n ?? 0);
  const lo = Math.floor(Math.log10(nMin)), hi = Math.ceil(Math.log10(nMax));
  const X = (d: number) => l + ((d - 0.1) / 4.9) * (w - l - r);
  const Y = (v: number) => t + (h - t - bt) * (1 - (Math.log10(v) - lo) / Math.max(1, hi - lo));
  const path = curve.map(([d, v], i) => `${i ? 'L' : 'M'}${X(d).toFixed(1)} ${Y(v).toFixed(1)}`).join('');

  return (
    <DemoCard title="検出したい差を小さくして、必要な人数を見る">
      <div className={f.readout} aria-live="polite">
        {n === null ? <span className={f.warnLine}>p<sub>B</sub> を p<sub>A</sub> より大きくしてください</span> : <>
          <span className={f.big}>1群あたり {people(n)}</span>
          <span className={f.line}>2群の合計 {people(2 * n)}（p<sub>A</sub> {fmt(pA, 1)}% と p<sub>B</sub> {fmt(pB, 1)}%、差 {fmt(diff, 2)} ポイント）</span>
          {before !== null && <span className={f.line}>差を半分にする前の {people(before)} の <b>{fmt(n / before, 2)} 倍</b>
            （p<sub>B</sub> が変わると分散の項 p<sub>B</sub>(1−p<sub>B</sub>) も変わるので、ちょうど 4 倍にはなりません）</span>}
          {time ? <span className={f.line}>必要な日数 2n ÷ 1日の訪問者数 = {fmt(time.days, 3)} 日 → <b>{time.weeks} 週</b>（7日単位に切り上げ）</span>
            : <span className={f.line}>1日の訪問者数を入れると、必要な週数が出ます。</span>}
        </>}
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label="検出したい差と、1群あたりの必要な人数（対数目盛り）の曲線">
          {Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).map(e => <g key={e}>
            <line x1={l} x2={w - r} y1={Y(10 ** e)} y2={Y(10 ** e)} className={f.sLine} />
            <text x={l - 6} y={Y(10 ** e) + 4} textAnchor="end" className={f.tMuted}>{power10(e)}</text>
          </g>)}
          {[0.1, 1, 2, 3, 4, 5].map(d => <text key={d} x={X(d)} y={h - bt + 16} textAnchor="middle" className={f.tMuted}>{d}</text>)}
          <line x1={l} x2={w - r} y1={h - bt} y2={h - bt} className={f.sMuted} />
          <text x={(l + w - r) / 2} y={h - 4} textAnchor="middle" className={f.tText}>検出したい差（ポイント）</text>
          <path d={path} className={f.sAccent} strokeWidth={2.5} />
          {n !== null && <circle cx={X(diff)} cy={Y(n)} r={7} className={f.fAccent} />}
        </svg>
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={n === null || diff / 2 < 0.1 - 1e-9}
          onClick={() => { setBefore(n); setDiff(diff / 2); }}>差を半分にする</button>
      </div>
      {diff / 2 < 0.1 - 1e-9 && <p className={f.readout}>差が 0.2 ポイントより小さいときは、半分にすると 0.1 ポイントを下回るので押せません。</p>}
      <DemoStepper label="現在の CVR" valueText={`${fmt(pA, 1)}%`} min={1} max={30} step={0.5} value={pA} onChange={v => change(() => setPA(v))} />
      <DemoStepper label="検出したい CVR" valueText={`${fmt(pB, 2)}%`} min={pA + 0.1} max={pA + 5} step={0.1} value={pB}
        onChange={v => change(() => setDiff(Math.min(5, Math.max(0.1, Math.round((v - pA) * 10) / 10))))} />
      <div className={f.row} role="group" aria-label="有意水準 α（両側）">
        <span className={f.readout} style={{ alignSelf: 'center' }}>有意水準 α（両側）</span>
        {([5, 1] as const).map(x => <button key={x} type="button" className={f.button} aria-pressed={alpha === x} onClick={() => change(() => setAlpha(x))}>{x}%</button>)}
      </div>
      <div className={f.row} role="group" aria-label="検出力">
        <span className={f.readout} style={{ alignSelf: 'center' }}>検出力</span>
        {([80, 90] as const).map(x => <button key={x} type="button" className={f.button} aria-pressed={power === x} onClick={() => change(() => setPower(x))}>{x}%</button>)}
      </div>
      <label style={{ display: 'flex', alignItems: 'center', gap: '.4rem', fontSize: '.92rem', flexWrap: 'wrap' }}>1日の訪問者数（2群の合計）
        <input type="number" min={0} step={100} inputMode="numeric" value={dailyText} onChange={e => setDailyText(e.target.value)}
          style={{ width: '7em', minHeight: 44, font: 'inherit', fontSize: '1rem', padding: '0 .4rem', borderRadius: 8, border: '1px solid var(--line)', background: 'var(--bg)', color: 'var(--text)' }} />人
      </label>
      <p className={f.readout}>
        n = (z<sub>1−α/2</sub> ＋ z<sub>1−β</sub>)² {'{'}p<sub>A</sub>(1−p<sub>A</sub>) ＋ p<sub>B</sub>(1−p<sub>B</sub>){'}'} ÷ (p<sub>B</sub> − p<sub>A</sub>)²、
        z<sub>1−α/2</sub> = {Z_ALPHA[alpha]}、z<sub>1−β</sub> = {Z_POWER[power]}（p<sub>A</sub> は現在の CVR、p<sub>B</sub> は検出したい CVR、検出力 = 1 − β）
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'simpson': () => <Simpson />,
  'ab-sample-size': () => <AbSampleSize />,
};
