import { useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { clampSplit, distribute, type Form } from './rules-math';

// arith/rules's demo. array-split (step 2): △ rows of (□ + ○) dots, a vertical line between the □ columns (one colour) and
// the ○ columns (another): (□ + ○) × △ = □ × △ + ○ × △. Drag the line (or scrub the figure sideways), or use ◀ ▶. The
// "subtraction" form takes the ○ columns away from □ (dashed): (□ − ○) × △ = □ × △ − ○ × △.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
// − and ＋ that stop at the bounds (so a button is disabled there, which DemoStepper's are not).
function Pm({ label, text, canDec, canInc, onDec, onInc }: { label: string; text: string; canDec: boolean; canInc: boolean; onDec: () => void; onInc: () => void }) {
  const lang = useLang();
  const less = { ja: `${label}を 1 減らす`, en: `Decrease ${label} by 1`, zh: `将${label}减少 1` }[lang];
  const more = { ja: `${label}を 1 増やす`, en: `Increase ${label} by 1`, zh: `将${label}增加 1` }[lang];
  return <div className={f.row} style={{ alignItems: 'center', flexWrap: 'nowrap' }}>
    <span style={{ flex: 1, fontSize: '.92rem' }}>{label} <b style={{ fontVariantNumeric: 'tabular-nums' }}>{text}</b></span>
    <button type="button" className={f.button} aria-label={less} disabled={!canDec} onClick={onDec}>−</button>
    <button type="button" className={f.button} aria-label={more} disabled={!canInc} onClick={onInc}>+</button>
  </div>;
}

const T = {
  title: { ja: '● の長方形を2つに分ける', en: 'Splitting a rectangle of ● into two', zh: '把 ● 组成的长方形分成两部分' },
  add: { ja: 'たし算の形', en: 'Sum form', zh: '加法的形式' },
  sub: { ja: 'ひき算の形', en: 'Difference form', zh: '减法的形式' },
  rows: { ja: '行の数 △', en: 'Rows △', zh: '行数 △' },
  cols: { ja: '列の数', en: 'Columns', zh: '列数' },
  line: { ja: '分ける線', en: 'Split line', zh: '分界线' },
  left: { ja: '線を左へ', en: 'Line left', zh: '线向左' },
  right: { ja: '線を右へ', en: 'Line right', zh: '线向右' },
  same: { ja: 'どこで分けても、2つの部分の ● の数の合計は全体と同じです', en: 'Wherever you split it, the two parts add up to the whole', zh: '不管在哪里分，两部分 ● 的个数之和都和整体相同' },
};

const D = 12, G = 4, P = D + G, W = 20 * P - G, TOPY = 14;

function ArraySplit() {
  const lang = useLang();
  const [form, setForm] = useState<Form>('add');
  const [rows, setRows] = useState(4);
  const [cols, setCols] = useState(13); // all the columns drawn: □ + ○, or □ in the subtraction form
  const [split, setSplit] = useState(10); // columns left of the line
  const t = (k: keyof typeof T) => T[k][lang];
  const left = form === 'add' ? split : cols, right = cols - split;
  const [l1, l2] = distribute(left, right, rows, form);
  const moveLine = (to: number) => setSplit(clampSplit(to, cols));
  const setColumns = (n: number) => { setCols(n); setSplit(s => clampSplit(s, n)); };

  const ox = (W - (cols * P - G)) / 2, H = TOPY + 9 * P + 4;
  const lineX = ox + split * P - G / 2;

  // Scrub sideways anywhere on the figure: the line follows the finger to the nearest gap between columns.
  const drag = useRef<{ x: number; y: number; id: number; on: boolean } | null>(null);
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    if (!d.on) {
      const dx = Math.abs(event.clientX - d.x), dy = Math.abs(event.clientY - d.y);
      if (dx < 6 || dx < dy) return;
      d.on = true;
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) * ((W + 8) / (rect.width || W)) - 4;
    moveLine(Math.round((x - ox + G / 2) / P));
  };
  const onKey = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    moveLine(split + step);
  };

  const dots = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const inLeft = c < split, cx = ox + c * P + D / 2, cy = TOPY + r * P + D / 2;
    if (form === 'sub' && !inLeft) dots.push(<circle key={`${r}-${c}`} cx={cx} cy={cy} r={D / 2 - 1} className={`${f.sMuted} ${f.dash}`} strokeDasharray="2 2" />);
    else dots.push(<circle key={`${r}-${c}`} cx={cx} cy={cy} r={D / 2} className={inLeft ? f.fAccent : f.fOk} />);
  }
  const presets: { form: Form; rows: number; cols: number; split: number; label: string }[] = [
    { form: 'add', rows: 7, cols: 10, split: 8, label: '(8 + 2) × 7' },
    { form: 'sub', rows: 5, cols: 12, split: 10, label: '(12 − 2) × 5' },
  ];
  return (
    <DemoCard title={t('title')}>
      <div className={f.row} role="group">
        <button type="button" className={f.button} aria-pressed={form === 'add'} onClick={() => setForm('add')}>{t('add')}</button>
        <button type="button" className={f.button} aria-pressed={form === 'sub'} onClick={() => setForm('sub')}>{t('sub')}</button>
      </div>
      <div className={`${f.svgWrap} ${f.scrub}`}>
        <svg viewBox={`-4 0 ${W + 8} ${H}`} width="100%" style={{ maxWidth: 480 }} role="group" aria-label={`${l1} ${l2}`}
          onPointerDown={event => { drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, on: false }; }}
          onPointerMove={onPointerMove} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} onLostPointerCapture={() => { drag.current = null; }}
          onPointerLeave={() => { if (!drag.current?.on) drag.current = null; }}>
          <text x={ox + split * P / 2} y={10} textAnchor="middle" className={f.tAccent} style={{ fontSize: 12 }}>{split}</text>
          <text x={lineX + (cols - split) * P / 2} y={10} textAnchor="middle" className={form === 'add' ? f.tOk : f.tMuted} style={{ fontSize: 12 }}>{form === 'add' ? right : `−${right}`}</text>
          {dots}
          <line x1={lineX} x2={lineX} y1={TOPY - 4} y2={TOPY + rows * P} className={f.sText} strokeWidth={2.5} />
          <rect x={lineX - 22} y={TOPY - 6} width={44} height={rows * P + 8} fill="transparent" className={f.grip} tabIndex={0} role="slider"
            aria-label={t('line')} aria-valuemin={1} aria-valuemax={cols - 1} aria-valuenow={split}
            aria-valuetext={form === 'add' ? `${split} + ${right}` : `${cols} − ${right}`} onKeyDown={onKey} />
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big} style={{ overflowWrap: 'anywhere' }}>{l1} <span style={{ whiteSpace: 'nowrap' }}>{l2}</span></span>
        {form === 'add' && <span className={f.line}>{t('same')}</span>}
      </p>
      <div className={f.row}>
        <button type="button" className={f.button} aria-label={t('left')} disabled={split <= 1} onClick={() => moveLine(split - 1)}>◀</button>
        <button type="button" className={f.button} aria-label={t('right')} disabled={split >= cols - 1} onClick={() => moveLine(split + 1)}>▶</button>
      </div>
      <Pm label={t('rows')} text={String(rows)} canDec={rows > 1} canInc={rows < 9} onDec={() => setRows(rows - 1)} onInc={() => setRows(rows + 1)} />
      <Pm label={form === 'add' ? `${t('cols')} □ + ○` : `${t('cols')} □`} text={String(cols)} canDec={cols > 2} canInc={cols < 20}
        onDec={() => setColumns(cols - 1)} onInc={() => setColumns(cols + 1)} />
      <div className={f.row}>
        {presets.map(p => <button key={p.label} type="button" className={f.button} aria-pressed={form === p.form && rows === p.rows && cols === p.cols && split === p.split}
          onClick={() => { setForm(p.form); setRows(p.rows); setCols(p.cols); setSplit(p.split); }}>{p.label}</button>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'array-split': ArraySplit,
};
