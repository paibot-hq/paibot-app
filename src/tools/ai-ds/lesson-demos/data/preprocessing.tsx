import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { METHOD_LABEL, minmaxLeakChange, scaler, type Method } from './preprocessing-math';

// data/preprocessing's scaler demo (step 4): five training values on a number line and the same values scaled by min-max,
// standardisation or robust scaling; a new value (a red diamond marked 新) is scaled with the training values' numbers, or, with the leak box
// ticked, with numbers computed from all six.

const METHODS: readonly Method[] = ['minmax', 'standard', 'robust'];
const niceStep = (span: number) => {
  const raw = span / 5, p = 10 ** Math.floor(Math.log10(raw)), r = raw / p;
  return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 5 ? 5 : 10) * p;
};
// The new value's mark: a diamond (not a dot like the training values), so that it does not rest on its colour alone.
const diamond = (x: number, y: number, r = 7) => `${x},${y - r} ${x + r},${y} ${x},${y + r} ${x - r},${y}`;
const ticks = (lo: number, hi: number) => {
  const step = niceStep(hi - lo), out: number[] = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi + 1e-9; t += step) out.push(Number(t.toFixed(6)));
  return out;
};

function Scaler() {
  const [method, setMethod] = useState<Method>('minmax');
  const [x5, setX5] = useState(80);
  const [newX, setNewX] = useState(86);
  const [leak, setLeak] = useState(false);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const r = scaler(x5, newX, method, leak), fit = r.fit;

  const w = Math.max(260, width), h = 176, padL = 16, padR = 16;
  const topY = 52, botY = 134;
  const rawHi = Math.ceil(Math.max(120, x5) / 20) * 20;
  const RX = (x: number) => padL + (x / rawHi) * (w - padL - padR);
  const all = [...r.scaled, r.newScaled, 0, ...(method === 'minmax' ? [1] : [])];
  let lo = Math.min(...all), hi = Math.max(...all);
  const pad = Math.max(0.1, (hi - lo) * 0.08);
  lo -= pad; hi += pad;
  const SX = (x: number) => padL + ((x - lo) / (hi - lo)) * (w - padL - padR);

  let status: string, tone: 'ok' | 'warn' | undefined;
  const z = r.newScaled;
  const change = minmaxLeakChange(x5, newX);
  if (method === 'minmax') {
    if (leak && !change.changed) status = '新しいデータは訓練データの範囲内なので、今回は最小値・最大値は変わりません（範囲の外の値だと変わります）';
    else if (leak) {
      const moved = [
        change.minFrom !== change.minTo ? `最小値 ${fmt(change.minFrom, 0)} → ${fmt(change.minTo, 0)}` : '',
        change.maxFrom !== change.maxTo ? `最大値 ${fmt(change.maxFrom, 0)} → ${fmt(change.maxTo, 0)}` : '',
      ].filter(Boolean).join('、');
      status = `評価用データに合わせて物差しが変わった（${moved}）。新しいデータも必ず 0〜1 に収まる`; tone = 'warn';
    }
    else if (r.inRange) status = `新しいデータ ${newX} → ${fmt(z)}：範囲内（0〜1 に収まる）`;
    else status = `新しいデータ ${newX} → ${fmt(z)}：訓練データの範囲の外なので、0〜1 に収まらないのは正しい`;
  } else {
    const side = Math.abs(z) < 0.005 ? '' : z > 0 ? '上' : '下';
    status = method === 'standard'
      ? `新しいデータ ${newX} → ${fmt(z)}：平均から標準偏差 ${fmt(Math.abs(z))} 個分${side}`
      : `新しいデータ ${newX} → ${fmt(z)}：中央値から四分位範囲 ${fmt(Math.abs(z))} 個分${side}`;
  }
  const used = leak ? '6個（訓練5個＋新しいデータ）' : '訓練データ5個';
  const params = method === 'minmax' ? `最小値 ${fmt(fit.min, 1)}、最大値 ${fmt(fit.max, 1)}`
    : method === 'standard' ? `平均 ${fmt(fit.mean)}、標準偏差 ${fmt(fit.sd)}`
      : `中央値 ${fmt(fit.median)}、四分位範囲 ${fmt(fit.iqr)}（第1四分位数 ${fmt(fit.q1)}、第3四分位数 ${fmt(fit.q3)}）`;

  return (
    <DemoCard title="方式を切り替えて、変換後の値と新しいデータを見る">
      <div className={f.row} role="group" aria-label="変換の方式">
        {METHODS.map(m => <button key={m} type="button" className={f.button} aria-pressed={method === m} onClick={() => setMethod(m)}>{METHOD_LABEL[m]}</button>)}
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label="元の値の数直線と、変換後の値の数直線">
          <text x={padL} y={16} className={f.tText}>元の値</text>
          <line x1={padL} x2={w - padR} y1={topY} y2={topY} className={f.sMuted} />
          {ticks(0, rawHi).map(t => <g key={`r${t}`}>
            <line x1={RX(t)} x2={RX(t)} y1={topY - 4} y2={topY + 4} className={f.sMuted} />
            <text x={RX(t)} y={topY + 18} textAnchor="middle" className={f.tMuted}>{t}</text>
          </g>)}
          <text x={padL} y={botY - 30} className={f.tText}>変換後</text>
          <line x1={padL} x2={w - padR} y1={botY} y2={botY} className={f.sMuted} />
          {method === 'minmax' && <rect x={SX(0)} y={botY - 9} width={Math.max(0, SX(1) - SX(0))} height={18} className={f.fSoft} />}
          {ticks(lo, hi).map(t => <g key={`s${t}`}>
            <line x1={SX(t)} x2={SX(t)} y1={botY - 4} y2={botY + 4} className={f.sMuted} />
            <text x={SX(t)} y={botY + 18} textAnchor="middle" className={f.tMuted}>{fmt(t, Math.abs(t - Math.round(t)) < 1e-9 ? 0 : Math.abs(t * 10 - Math.round(t * 10)) < 1e-9 ? 1 : 2)}</text>
          </g>)}
          {r.train.map((x, i) => <line key={`m${i}`} x1={RX(x)} y1={topY + 6} x2={SX(r.scaled[i])} y2={botY - 7} className={f.sLine} />)}
          <line x1={RX(newX)} y1={topY + 6} x2={SX(r.newScaled)} y2={botY - 7} stroke="var(--error)" strokeOpacity={0.4} strokeDasharray="3 3" />
          {r.train.map((x, i) => <g key={`p${i}`}>
            <circle cx={RX(x)} cy={topY} r={6} className={f.fAccent} fillOpacity={0.85} />
            <circle cx={SX(r.scaled[i])} cy={botY} r={6} className={f.fAccent} fillOpacity={0.85} />
          </g>)}
          <polygon points={diamond(RX(newX), topY)} fill="var(--error)" />
          <text x={RX(newX)} y={topY - 11} textAnchor="middle" className={f.tError}>新</text>
          <polygon points={diamond(SX(r.newScaled), botY)} fill="var(--error)" />
          <text x={SX(r.newScaled)} y={botY - 11} textAnchor="middle" className={f.tError}>新</text>
        </svg>
      </div>
      <p className={f.status} data-tone={tone} aria-live="polite">{status}</p>
      {leak && <p className={f.status} data-tone={method === 'minmax' && !change.changed ? undefined : 'warn'}>
        {method === 'minmax' && !change.changed ? '評価用データを計算に入れる手順になっている（リーク）' : '評価用データの情報が漏れている'}
      </p>}
      <div className={f.readout}>
        <div><b>訓練データ</b>：{r.train.join(', ')} → {r.scaled.map(x => fmt(x)).join(', ')}</div>
        <div><b>新しいデータ</b>（赤のひし形「新」）：{newX} → {fmt(r.newScaled)}</div>
        <div><b>変換に使う値</b>（{used}）：{params}</div>
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={x5 === 80} onClick={() => setX5(80)}>外れ値なし（80）</button>
        <button type="button" className={f.button} aria-pressed={x5 === 400} onClick={() => setX5(400)}>外れ値あり（400）</button>
      </div>
      <DemoStepper label="5個目の訓練データ" valueText={String(x5)} min={80} max={400} step={5} value={x5} onChange={setX5} />
      <DemoStepper label="新しいデータ" valueText={String(newX)} min={0} max={120} step={1} value={newX} onChange={setNewX} />
      <label style={{ display: 'flex', alignItems: 'center', gap: '.5rem', minHeight: 44, fontSize: '.92rem' }}>
        <input type="checkbox" checked={leak} onChange={e => setLeak(e.target.checked)} style={{ width: 22, height: 22, accentColor: 'var(--accent)' }} />
        新しいデータも含めて計算（リーク）
      </label>
      {x5 >= 120 && method === 'minmax' && !leak && <p className={f.readout}>5個目が大きいと、新しいデータ（0〜120）はほとんど訓練データの範囲に入ります。範囲の外を見るときは、5個目を 80 に戻してください。</p>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'scaler': () => <Scaler />,
};
