import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { K_MAX, K_MIN, N_MAX, Y_LIMIT, destination, firstOut, powText, ratio, terms, type Destination } from './sequence-math';

// limit/sequence's geometric demo (step 3): the 20 points (n, rⁿ), r = k/20 from −1.5 to 1.5. Scrub the figure sideways
// (or the slider, or a preset) and the readout says where the sequence goes; the boundaries are judged on k.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const T = {
  ja: {
    c: '：',
    title: '公比 r を動かして、rⁿ の行き先を見る',
    aria: (r: string, d: string) => `横軸 n、縦軸 rⁿ の点のグラフ。r = ${r}。${d}`,
    ratio: '公比 r',
    out: (n: number) => `n = ${n} から先は表示範囲の外（絶対値が 3 を超える）`,
    dest: {
      'zero-all': 'すべての項が 0。0 に収束', zero: '0 に収束', one: '1 に収束（すべての項が 1）',
      infinity: '正の無限大に発散', 'oscillate-pm1': '振動（発散）：−1 と 1 をくり返す', oscillate: '振動（発散）',
    } satisfies Record<Destination, string>,
    goes: '行き先',
    scrub: '図を横になぞっても r を動かせます。',
  },
  en: {
    c: ': ',
    title: 'Move the common ratio r and see where rⁿ goes',
    aria: (r: string, d: string) => `Points with n across and rⁿ up. r = ${r}. ${d}`,
    ratio: 'Common ratio r',
    out: (n: number) => `From n = ${n} on, the points are off the figure (absolute value over 3)`,
    dest: {
      'zero-all': 'Every term is 0. Converges to 0', zero: 'Converges to 0', one: 'Converges to 1 (every term is 1)',
      infinity: 'Diverges to positive infinity', 'oscillate-pm1': 'Oscillates (diverges): −1 and 1 over and over', oscillate: 'Oscillates (diverges)',
    } satisfies Record<Destination, string>,
    goes: 'Destination',
    scrub: 'You can also slide sideways across the figure to change r.',
  },
  zh: {
    c: ': ',
    title: '移动公比 r，看 rⁿ 的去处',
    aria: (r: string, d: string) => `横轴为 n、纵轴为 rⁿ 的点图。r = ${r}。${d}`,
    ratio: '公比 r',
    out: (n: number) => `从 n = ${n} 起超出显示范围（绝对值超过 3）`,
    dest: {
      'zero-all': '所有项都是 0。收敛于 0', zero: '收敛于 0', one: '收敛于 1（所有项都是 1）',
      infinity: '发散到正无穷大', 'oscillate-pm1': '振荡（发散），−1 与 1 反复出现', oscillate: '振荡（发散）',
    } satisfies Record<Destination, string>,
    goes: '去处',
    scrub: '在图上横向滑动也能改变 r。',
  },
};

const PRESETS = [16, -16, 20, -20, 24]; // r = 0.8 (first), −0.8, 1, −1, 1.2
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function Geometric() {
  const t = T[useLang()];
  const [k, setK] = useState(16);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = width, h = 220;
  const g = { l: 28, r: 22, t: 12, b: 24 }; // room on the right for the axis name past the last tick
  const X = (n: number) => g.l + (n - 0.5) / N_MAX * (w - g.l - g.r);
  const Y = (v: number) => g.t + (Y_LIMIT - v) / (2 * Y_LIMIT) * (h - g.t - g.b);
  const r = ratio(k), ys = terms(k), out = firstOut(k), dest = destination(k);
  const rText = fmt(r);
  const r20 = powText(ys[N_MAX - 1]);

  // A tap changes nothing; k follows the finger (8px a step) once it has moved 6px, mostly sideways.
  const drag = useRef<{ x: number; y: number; id: number; on: boolean; k0: number } | null>(null);
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    if (!d.on) {
      const dx = Math.abs(event.clientX - d.x), dy = Math.abs(event.clientY - d.y);
      if (dx < 6 || dx < dy) return;
      d.on = true;
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    }
    setK(clamp(d.k0 + Math.round((event.clientX - d.x) / 8), K_MIN, K_MAX));
  };
  const stop = () => { drag.current = null; };
  // A press that left the figure and was let go outside never sends pointerup here: drop it once no button is held.
  const onMove = (event: ReactPointerEvent<HTMLDivElement>) => { if (!event.buttons) { stop(); return; } onPointerMove(event); };

  return (
    <DemoCard title={t.title}>
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`}
        onPointerDown={event => { if (!event.button) drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, on: false, k0: k }; }}
        onPointerMove={onMove} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onPointerLeave={stop}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.aria(rText, t.dest[dest])}>
          {[-3, -2, -1, 0, 1, 2, 3].map(v => <text key={v} x={g.l - 6} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{fmt(v, 0)}</text>)}
          <line x1={g.l} x2={w - g.r} y1={Y(0)} y2={Y(0)} className={`${f.sMuted} ${f.dash}`} strokeWidth={1} />
          <line x1={g.l} x2={w - g.r} y1={Y(1)} y2={Y(1)} className={`${f.sMuted} ${f.dash}`} strokeWidth={1} />
          <line x1={g.l} x2={g.l} y1={Y(Y_LIMIT)} y2={Y(-Y_LIMIT)} className={f.sLine} />
          {[1, 5, 10, 15, 20].map(n => <text key={n} x={X(n)} y={h - 6} textAnchor="middle" className={f.tMuted}>{n}</text>)}
          <text x={w - 4} y={h - 6} textAnchor="end" className={f.tMuted}>n</text>
          {ys.map((v, i) => {
            const n = i + 1;
            if (Math.abs(v) <= Y_LIMIT) return <circle key={n} cx={X(n)} cy={Y(v)} r={4} className={f.fAccent} />;
            const up = v > 0, y = up ? g.t + 1 : h - g.b - 1;
            return <path key={n} d={up ? `M${X(n) - 4},${y + 7}L${X(n) + 4},${y + 7}L${X(n)},${y}Z` : `M${X(n) - 4},${y - 7}L${X(n) + 4},${y - 7}L${X(n)},${y}Z`}
              className={f.fMuted} />;
          })}
        </svg>
      </div>
      <DemoStepper label={t.ratio} valueText={rText} min={K_MIN / 20} max={K_MAX / 20} step={0.05} value={r} onChange={x => setK(clamp(Math.round(x * 20), K_MIN, K_MAX))} />
      <div className={f.row}>
        {PRESETS.map(p => <button key={p} type="button" className={f.button} aria-pressed={k === p} onClick={() => setK(p)}>r = {fmt(ratio(p), p % 20 ? 1 : 0)}</button>)}
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>r = {rText}　{t.goes}{t.c}{t.dest[dest]}</span>
        <span className={f.line}>r²⁰ = {'plain' in r20 ? r20.plain : <>≈ {r20.mantissa}×10<sup>{r20.exponent}</sup></>}</span>
        {out !== null && <span className={f.warnLine}>{t.out(out)}</span>}
        <span className={f.line}>{t.scrub}</span>
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'geometric': () => <Geometric />,
};
