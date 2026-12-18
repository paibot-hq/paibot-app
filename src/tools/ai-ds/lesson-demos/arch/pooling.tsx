import { useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { INITIAL, backward, formula, increment, num, pool, shiftRight, windowMax, windowOf, type Grid, type Mode } from './pooling-math';

// arch/pooling's demos. grid (step 0): a 4×4 feature map in four 2×2 windows (stride 2), each tinted its own colour; a tap
// adds 1 to a cell (9 → 0). Max, average or global average pooling (GAP) gives the output and its formula; in max the
// chosen cells are boxed. "逆伝播を見る" writes the gradient that comes back to each cell; "入力を 1 マス右へずらす" sets the
// outputs before and after the shift side by side.

const WINDOW_TINTS = ['var(--accent)', 'var(--error)', 'var(--success)', 'var(--muted)'];
const tint = (k: number): CSSProperties => ({ background: `color-mix(in srgb, ${WINDOW_TINTS[k]} 20%, transparent)` });
const MODES: { key: Mode; label: Record<Lang, string> }[] = [
  { key: 'max', label: { ja: '最大値', en: 'Max', zh: '最大值' } },
  { key: 'avg', label: { ja: '平均値', en: 'Average', zh: '平均值' } },
  { key: 'gap', label: { ja: 'GAP', en: 'GAP', zh: 'GAP' } },
];
const T = {
  ja: {
    changed: '変わった', same: '同じ', colon: '：', listSep: '、', title: 'マスをタップして値を変え、窓ごとの出力を見る', kind: 'プーリングの種類',
    input: '入力（特徴マップ 4×4）', tap: '　マスをタップすると 1 増えます（9 の次は 0）', inputMap: '入力の特徴マップ',
    cell: (r: number, c: number, v: number, on: boolean) => `${r} 行 ${c} 列：${v}${on ? '（選ばれた最大値）' : ''}`, grad: '勾配',
    outGap: '出力（GAP：1つの数）', out: '出力（2×2）', window: (k: number) => `窓 ${k}`,
    ties: '窓の中に最大値が2つ以上あるときは、左上に近いマスを選んでいます。',
    backMax: '逆伝播：選ばれたマスだけに勾配 1 が戻り、ほかは 0 です。', backAvg: '逆伝播：窓の4マスに 1/4 = 0.25 ずつ分けて戻ります。',
    backGap: '逆伝播：16 マス全部に 1/16 ずつ分けて戻ります。', backNote: '（出力の各マスに勾配 1 が来たとき）',
    hideBack: '逆伝播を隠す', showBack: '逆伝播を見る', hideShift: 'ずらした結果を隠す', shift: '入力を 1 マス右へずらす', reset: '最初の値に戻す',
    shifted: 'ずらした入力', rowSep: ' ／ ', leftZero: '（左端の列は 0）', before: 'ずらす前', after: 'ずらした後',
    maxNote: (same: number, changed: number) => `最大値が同じ窓の中にとどまれば出力は変わらず、隣の窓へ出たり入ったりすると変わります。いまは ${same} 個の窓が同じで、${changed} 個が変わりました。`,
    note: (same: number, changed: number) => `${same} 個が同じで、${changed} 個が変わりました。`,
  },
  en: {
    changed: 'changed', same: 'same', colon: ': ', listSep: ', ', title: 'Tap cells to change their values, and see each window\'s output', kind: 'Type of pooling',
    input: 'Input (feature map 4×4)', tap: ' — tap a cell to add 1 (after 9 comes 0)', inputMap: 'Input feature map',
    cell: (r: number, c: number, v: number, on: boolean) => `Row ${r}, column ${c}: ${v}${on ? ' (chosen maximum)' : ''}`, grad: 'grad',
    outGap: 'Output (GAP: one number)', out: 'Output (2×2)', window: (k: number) => `Window ${k}`,
    ties: 'When a window has 2 or more maximums, the cell nearest the top left is chosen.',
    backMax: 'Backpropagation: a gradient of 1 goes back only to the chosen cells; the others get 0.',
    backAvg: 'Backpropagation: it\'s split among the window\'s 4 cells, 1/4 = 0.25 each.',
    backGap: 'Backpropagation: it\'s split among all 16 cells, 1/16 each.', backNote: ' (when each output cell receives a gradient of 1)',
    hideBack: 'Hide backpropagation', showBack: 'Show backpropagation', hideShift: 'Hide the shifted result', shift: 'Shift the input 1 cell right', reset: 'Reset the values',
    shifted: 'Shifted input', rowSep: ' / ', leftZero: ' (the left column is 0)', before: 'Before the shift', after: 'After the shift',
    maxNote: (same: number, changed: number) => `If the maximum stays inside the same window, the output doesn't change; if it moves into or out of the next window, it does. Right now ${same} windows are the same and ${changed} changed.`,
    note: (same: number, changed: number) => `${same} are the same and ${changed} changed.`,
  },
  zh: {
    changed: '变了', same: '相同', colon: '：', listSep: '、', title: '点击格子改变数值，看看每个窗口的输出', kind: '池化类型',
    input: '输入（特征图 4×4）', tap: '　点击格子加 1（9 之后是 0）', inputMap: '输入的特征图',
    cell: (r: number, c: number, v: number, on: boolean) => `第 ${r} 行第 ${c} 列：${v}${on ? '（被选中的最大值）' : ''}`, grad: '梯度',
    outGap: '输出（GAP：1 个数）', out: '输出（2×2）', window: (k: number) => `窗口 ${k}`,
    ties: '窗口中有 2 个以上最大值时，选择最靠近左上角的格子。',
    backMax: '反向传播：只有被选中的格子得到梯度 1，其他都是 0。', backAvg: '反向传播：平分给窗口的 4 个格子，每格 1/4 = 0.25。',
    backGap: '反向传播：平分给全部 16 个格子，每格 1/16。', backNote: '（输出的每个格子收到梯度 1 时）',
    hideBack: '隐藏反向传播', showBack: '查看反向传播', hideShift: '隐藏移动后的结果', shift: '把输入向右移动 1 格', reset: '恢复初始值',
    shifted: '移动后的输入', rowSep: ' ／ ', leftZero: '（最左列为 0）', before: '移动前', after: '移动后',
    maxNote: (same: number, changed: number) => `最大值若留在同一个窗口内，输出不变；若移入或移出相邻窗口，输出就会改变。现在有 ${same} 个窗口相同，${changed} 个变了。`,
    note: (same: number, changed: number) => `${same} 个相同，${changed} 个变了。`,
  },
} satisfies Record<Lang, {
  changed: string; same: string; colon: string; listSep: string; title: string; kind: string; input: string; tap: string; inputMap: string;
  cell: (r: number, c: number, v: number, on: boolean) => string; grad: string; outGap: string; out: string; window: (k: number) => string;
  ties: string; backMax: string; backAvg: string; backGap: string; backNote: string; hideBack: string; showBack: string; hideShift: string;
  shift: string; reset: string; shifted: string; rowSep: string; leftZero: string; before: string; after: string;
  maxNote: (same: number, changed: number) => string; note: (same: number, changed: number) => string;
}>;
const cellStyle: CSSProperties = {
  minWidth: 48, minHeight: 48, padding: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
  border: '1px solid var(--line)', borderRadius: 6, fontVariantNumeric: 'tabular-nums', fontSize: '1rem', color: 'var(--text)', fontFamily: 'inherit',
};
// 10px between the 2×2 windows (3px within one), so that the windows read without their colours.
const windowGap = (r: number, c: number): CSSProperties => ({ marginLeft: c === 2 ? 7 : 0, marginTop: r === 2 ? 7 : 0 });
const gradText = (g: number, mode: Mode) => (mode === 'gap' ? '1/16' : num(g));

function Output({ out, mode, label, changed }: { out: number[][]; mode: Mode; label: string; changed?: boolean[] }) {
  const t = T[useLang()];
  return <div style={{ display: 'grid', gap: 4 }}>
    <span className={f.readout}><b>{label}</b></span>
    <div role="img" aria-label={`${label}${t.colon}${out.flat().map(num).join(t.listSep)}`}
      style={{ display: 'grid', gridTemplateColumns: `repeat(${out[0].length}, auto)`, gap: 3, justifyContent: 'start' }}>
      {out.flat().map((v, k) => <span key={k} style={{ ...cellStyle, minWidth: 52, minHeight: 40, ...(mode === 'gap' ? null : tint(k)) }}>
        <b>{num(v)}</b>
        {changed && <small style={{ fontSize: '.68rem', color: changed[k] ? 'var(--error)' : 'var(--muted)' }}>{changed[k] ? t.changed : t.same}</small>}
      </span>)}
    </div>
  </div>;
}

function PoolingGrid() {
  const [x, setX] = useState<Grid>(INITIAL);
  const [mode, setMode] = useState<Mode>('max');
  const [back, setBack] = useState(false);
  const [shifted, setShifted] = useState(false);
  const lang = useLang(), t = T[lang];
  const out = pool(x, mode), grads = backward(x, mode);
  const chosen = new Set(mode === 'max' ? [0, 1].flatMap(wr => [0, 1].map(wc => windowMax(x, wr, wc).at.join(','))) : []);
  const ties = mode === 'max' && [0, 1].some(wr => [0, 1].some(wc => windowMax(x, wr, wc).tie));
  const sx = shiftRight(x), after = pool(sx, mode);
  const changed = out.flat().map((v, k) => Math.abs(v - after.flat()[k]) > 1e-9);

  return (
    <DemoCard title={t.title}>
      <div className={f.row} role="group" aria-label={t.kind}>
        {MODES.map(m => <button key={m.key} type="button" className={f.button} aria-pressed={mode === m.key} onClick={() => setMode(m.key)}>{m.label[lang]}</button>)}
      </div>
      <div style={{ display: 'grid', gap: 4 }}>
        <span className={f.readout}><b>{t.input}</b>{t.tap}</span>
        <div role="group" aria-label={t.inputMap} style={{ display: 'grid', gridTemplateColumns: 'repeat(4, auto)', gap: 3, justifyContent: 'start' }}>
          {x.flatMap((row, r) => row.map((v, c) => {
            const on = chosen.has(`${r},${c}`);
            return <button key={`${r}-${c}`} type="button" aria-label={t.cell(r + 1, c + 1, v, on)}
              style={{ ...cellStyle, ...tint(windowOf(r, c)), cursor: 'pointer', ...windowGap(r, c), ...(on ? { border: '3px solid var(--text)', fontWeight: 700 } : null) }}
              onClick={() => setX(increment(x, r, c))}>
              <span>{v}</span>
              {back && <small style={{ fontSize: '.68rem', color: grads[r][c] ? 'var(--accent)' : 'var(--muted)', fontWeight: 700 }}>{t.grad} {gradText(grads[r][c], mode)}</small>}
            </button>;
          }))}
        </div>
      </div>
      <Output out={out} mode={mode} label={mode === 'gap' ? t.outGap : t.out} />
      <div className={f.readout} aria-live="polite">
        {mode === 'gap' ? <div>{formula(x, mode, 0, 0, lang)}</div>
          : [0, 1].flatMap(wr => [0, 1].map(wc => <div key={`${wr}${wc}`}><span style={{ ...tint(2 * wr + wc), padding: '0 4px', borderRadius: 3 }}>{t.window(2 * wr + wc + 1)}</span>　{formula(x, mode, wr, wc, lang)}</div>))}
        {ties && <div>{t.ties}</div>}
        {back && <div>{mode === 'max' ? t.backMax : mode === 'avg' ? t.backAvg : t.backGap}{t.backNote}</div>}
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={back} onClick={() => setBack(!back)}>{back ? t.hideBack : t.showBack}</button>
        <button type="button" className={f.button} aria-pressed={shifted} onClick={() => setShifted(!shifted)}>{shifted ? t.hideShift : t.shift}</button>
        <button type="button" className={f.button} onClick={() => setX(INITIAL)}>{t.reset}</button>
      </div>
      {shifted && <>
        <span className={f.readout}><b>{t.shifted}</b>{t.colon}{sx.map(r => r.join(' ')).join(t.rowSep)}{t.leftZero}</span>
        <div className={f.row} style={{ gap: '1rem', alignItems: 'flex-start' }}>
          <Output out={out} mode={mode} label={t.before} />
          <Output out={after} mode={mode} label={t.after} changed={changed} />
        </div>
        <p className={f.readout}>
          {(mode === 'max' ? t.maxNote : t.note)(changed.filter(c => !c).length, changed.filter(Boolean).length)}
        </p>
      </>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'grid': () => <PoolingGrid />,
};
