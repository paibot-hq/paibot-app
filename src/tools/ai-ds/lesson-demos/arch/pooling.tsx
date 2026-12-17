import { useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { INITIAL, backward, formula, increment, num, pool, shiftRight, windowMax, windowOf, type Grid, type Mode } from './pooling-math';

// arch/pooling's demos. grid (step 0): a 4×4 feature map in four 2×2 windows (stride 2), each tinted its own colour; a tap
// adds 1 to a cell (9 → 0). Max, average or global average pooling (GAP) gives the output and its formula; in max the
// chosen cells are boxed. "逆伝播を見る" writes the gradient that comes back to each cell; "入力を 1 マス右へずらす" sets the
// outputs before and after the shift side by side.

const WINDOW_TINTS = ['var(--accent)', 'var(--error)', 'var(--success)', 'var(--muted)'];
const tint = (k: number): CSSProperties => ({ background: `color-mix(in srgb, ${WINDOW_TINTS[k]} 20%, transparent)` });
const MODES: { key: Mode; label: string }[] = [{ key: 'max', label: '最大値' }, { key: 'avg', label: '平均値' }, { key: 'gap', label: 'GAP' }];
const cellStyle: CSSProperties = {
  minWidth: 48, minHeight: 48, padding: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
  border: '1px solid var(--line)', borderRadius: 6, fontVariantNumeric: 'tabular-nums', fontSize: '1rem', color: 'var(--text)', fontFamily: 'inherit',
};
// 10px between the 2×2 windows (3px within one), so that the windows read without their colours.
const windowGap = (r: number, c: number): CSSProperties => ({ marginLeft: c === 2 ? 7 : 0, marginTop: r === 2 ? 7 : 0 });
const gradText = (g: number, mode: Mode) => (mode === 'gap' ? '1/16' : num(g));

function Output({ out, mode, label, changed }: { out: number[][]; mode: Mode; label: string; changed?: boolean[] }) {
  return <div style={{ display: 'grid', gap: 4 }}>
    <span className={f.readout}><b>{label}</b></span>
    <div role="img" aria-label={`${label}：${out.flat().map(num).join('、')}`}
      style={{ display: 'grid', gridTemplateColumns: `repeat(${out[0].length}, auto)`, gap: 3, justifyContent: 'start' }}>
      {out.flat().map((v, k) => <span key={k} style={{ ...cellStyle, minWidth: 52, minHeight: 40, ...(mode === 'gap' ? null : tint(k)) }}>
        <b>{num(v)}</b>
        {changed && <small style={{ fontSize: '.68rem', color: changed[k] ? 'var(--error)' : 'var(--muted)' }}>{changed[k] ? '変わった' : '同じ'}</small>}
      </span>)}
    </div>
  </div>;
}

function PoolingGrid() {
  const [x, setX] = useState<Grid>(INITIAL);
  const [mode, setMode] = useState<Mode>('max');
  const [back, setBack] = useState(false);
  const [shifted, setShifted] = useState(false);
  const out = pool(x, mode), grads = backward(x, mode);
  const chosen = new Set(mode === 'max' ? [0, 1].flatMap(wr => [0, 1].map(wc => windowMax(x, wr, wc).at.join(','))) : []);
  const ties = mode === 'max' && [0, 1].some(wr => [0, 1].some(wc => windowMax(x, wr, wc).tie));
  const sx = shiftRight(x), after = pool(sx, mode);
  const changed = out.flat().map((v, k) => Math.abs(v - after.flat()[k]) > 1e-9);

  return (
    <DemoCard title="マスをタップして値を変え、窓ごとの出力を見る">
      <div className={f.row} role="group" aria-label="プーリングの種類">
        {MODES.map(m => <button key={m.key} type="button" className={f.button} aria-pressed={mode === m.key} onClick={() => setMode(m.key)}>{m.label}</button>)}
      </div>
      <div style={{ display: 'grid', gap: 4 }}>
        <span className={f.readout}><b>入力（特徴マップ 4×4）</b>　マスをタップすると 1 増えます（9 の次は 0）</span>
        <div role="group" aria-label="入力の特徴マップ" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, auto)', gap: 3, justifyContent: 'start' }}>
          {x.flatMap((row, r) => row.map((v, c) => {
            const on = chosen.has(`${r},${c}`);
            return <button key={`${r}-${c}`} type="button" aria-label={`${r + 1} 行 ${c + 1} 列：${v}${on ? '（選ばれた最大値）' : ''}`}
              style={{ ...cellStyle, ...tint(windowOf(r, c)), cursor: 'pointer', ...windowGap(r, c), ...(on ? { border: '3px solid var(--text)', fontWeight: 700 } : null) }}
              onClick={() => setX(increment(x, r, c))}>
              <span>{v}</span>
              {back && <small style={{ fontSize: '.68rem', color: grads[r][c] ? 'var(--accent)' : 'var(--muted)', fontWeight: 700 }}>勾配 {gradText(grads[r][c], mode)}</small>}
            </button>;
          }))}
        </div>
      </div>
      <Output out={out} mode={mode} label={mode === 'gap' ? '出力（GAP：1つの数）' : '出力（2×2）'} />
      <div className={f.readout} aria-live="polite">
        {mode === 'gap' ? <div>{formula(x, mode)}</div>
          : [0, 1].flatMap(wr => [0, 1].map(wc => <div key={`${wr}${wc}`}><span style={{ ...tint(2 * wr + wc), padding: '0 4px', borderRadius: 3 }}>窓 {2 * wr + wc + 1}</span>　{formula(x, mode, wr, wc)}</div>))}
        {ties && <div>窓の中に最大値が2つ以上あるときは、左上に近いマスを選んでいます。</div>}
        {back && <div>{mode === 'max' ? '逆伝播：選ばれたマスだけに勾配 1 が戻り、ほかは 0 です。'
          : mode === 'avg' ? '逆伝播：窓の4マスに 1/4 = 0.25 ずつ分けて戻ります。' : '逆伝播：16 マス全部に 1/16 ずつ分けて戻ります。'}（出力の各マスに勾配 1 が来たとき）</div>}
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={back} onClick={() => setBack(!back)}>{back ? '逆伝播を隠す' : '逆伝播を見る'}</button>
        <button type="button" className={f.button} aria-pressed={shifted} onClick={() => setShifted(!shifted)}>{shifted ? 'ずらした結果を隠す' : '入力を 1 マス右へずらす'}</button>
        <button type="button" className={f.button} onClick={() => setX(INITIAL)}>最初の値に戻す</button>
      </div>
      {shifted && <>
        <span className={f.readout}><b>ずらした入力</b>：{sx.map(r => r.join(' ')).join(' ／ ')}（左端の列は 0）</span>
        <div className={f.row} style={{ gap: '1rem', alignItems: 'flex-start' }}>
          <Output out={out} mode={mode} label="ずらす前" />
          <Output out={after} mode={mode} label="ずらした後" changed={changed} />
        </div>
        <p className={f.readout}>
          {mode === 'max' ? `最大値が同じ窓の中にとどまれば出力は変わらず、隣の窓へ出たり入ったりすると変わります。いまは ${changed.filter(c => !c).length} 個の窓が同じで、${changed.filter(Boolean).length} 個が変わりました。`
            : `${changed.filter(c => !c).length} 個が同じで、${changed.filter(Boolean).length} 個が変わりました。`}
        </p>
      </>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'grid': () => <PoolingGrid />,
};
