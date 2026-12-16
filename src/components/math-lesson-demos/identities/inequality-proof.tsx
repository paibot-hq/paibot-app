import { useId, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles, figureStyles as f, useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { AREA, X_MAX, X_MIN, am, fence, gm, num, other } from './inequality-proof-math';

// identities/inequality-proof's demo. rectangle (step 4): a bed of area 16 m², x by 16/x (1 m = 18px, its lower left
// corner fixed), its fence 2(x + 16/x), and the arithmetic and geometric means of x and 16/x as two bars; they meet only
// at the square, x = 4. x from the slider, or a sideways scrub on the figure (to the right: wider).

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
const BADGE = { ja: '動かして体感', en: 'Try it', zh: '动手试试' };
function Card({ lang, title, children }: { lang: Lang; title: string; children: ReactNode }) {
  return <section className={demoStyles.card} aria-label={title}>
    <div className={demoStyles.head}><span className={demoStyles.badge}>{BADGE[lang]}</span><h3>{title}</h3></div>
    {children}
  </section>;
}
function Stepper({ lang, label, valueText, value, min, max, step, onChange }: { lang: Lang; label: string; valueText: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  const id = useId();
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v / step) * step)));
  const down = { ja: `${label}を ${step} 減らす`, en: `Decrease ${label} by ${step}`, zh: `${label}减 ${step}` }[lang];
  const up = { ja: `${label}を ${step} 増やす`, en: `Increase ${label} by ${step}`, zh: `${label}加 ${step}` }[lang];
  return <div className={f.stepper}>
    <label htmlFor={id}>{label} <output htmlFor={id}>{valueText}</output></label>
    <button type="button" className={f.button} aria-label={down} disabled={value <= min} onClick={() => set(value - step)}>−</button>
    <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={e => set(Number(e.target.value))} />
    <button type="button" className={f.button} aria-label={up} disabled={value >= max} onClick={() => set(value + step)}>＋</button>
  </div>;
}

const T = {
  title: { ja: '面積 16 m² の花壇の柵の長さ', en: 'The fence around a 16 m² flower bed', zh: '面积 16 m² 的花坛的篱笆长度' },
  tate: { ja: 'たて x', en: 'Side x', zh: '长 x' },
  side: (lang: Lang, v: string) => ({ ja: `たて ${v} m`, en: `${v} m`, zh: `长 ${v} m` })[lang],
  across: (lang: Lang, v: string) => ({ ja: `よこ ${v} m`, en: `${v} m`, zh: `宽 ${v} m` })[lang],
  area: { ja: '面積 16 m²（いつも同じ）', en: 'Area 16 m² (always the same)', zh: '面积 16 m²（始终不变）' },
  fence: { ja: '柵の長さ', en: 'Fence', zh: '篱笆长度' },
  am: { ja: '相加平均', en: 'Arithmetic mean', zh: '算术平均数' },
  gm: { ja: '相乗平均', en: 'Geometric mean', zh: '几何平均数' },
  equal: { ja: '等号成立：正方形のとき柵は最短の 16 m', en: 'Equality: as a square, the fence is the shortest, 16 m', zh: '等号成立：正方形时篱笆最短，为 16 m' },
  longer: (lang: Lang, d: string) => ({ ja: `柵は 16 m より長い（差 ${d} m）`, en: `The fence is longer than 16 m (by ${d} m)`, zh: `篱笆比 16 m 长（差 ${d} m）` })[lang],
  square: { ja: '正方形 x = 4', en: 'Square x = 4', zh: '正方形 x = 4' },
  scrub: { ja: '図を横になぞると、花壇の形も変えられます（右へ：横長）。', en: 'Scrub sideways on the figure to change the shape too (to the right: wider).', zh: '在图上左右滑动也能改变形状（向右：变宽）。' },
};

const U = 18, FRAME = 300, BAR_MAX = 8.5;

function Rectangle() {
  const lang = useLang();
  const [x, setX] = useState(2);
  const [barRef, barW] = useElementWidth<HTMLDivElement>(320);
  const y = other(x), A = am(x), G = gm(x), F = fence(x), equal = Math.abs(A - G) < 1e-9;
  const L = 28, B = 26, W = L + FRAME, H = FRAME + B;
  const rw = y * U, rh = x * U, x0 = L, y0 = FRAME; // lower left corner

  const drag = useRef<{ x: number; y: number; id: number; on: boolean; w0: number } | null>(null);
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    if (!d.on) {
      const dx = Math.abs(event.clientX - d.x), dy = Math.abs(event.clientY - d.y);
      if (dx < 6 || dx < dy) return;
      d.on = true;
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    }
    const width = Math.max(1, d.w0 + (event.clientX - d.x) / U);
    setX(Math.min(X_MAX, Math.max(X_MIN, Math.round((AREA / width) * 2) / 2)));
  };
  const stop = () => { drag.current = null; };

  const bw = Math.max(200, barW), bl = 0, bscale = (bw - 54) / BAR_MAX;
  const bar = (label: string, v: number, tone: 'accent' | 'ok' | 'muted', i: number) => {
    const fill = tone === 'accent' ? 'var(--accent)' : tone === 'ok' ? 'var(--success)' : 'var(--muted)';
    return <g key={label}>
      <text x={bl} y={i * 44 + 13} className={f.tText}>{label}</text>
      <rect x={bl} y={i * 44 + 18} width={v * bscale} height={16} rx={3} style={{ fill }} />
      <text x={bl + v * bscale + 6} y={i * 44 + 31} className={f.tText} fontWeight={700}>{num(v)}</text>
    </g>;
  };

  return (
    <Card lang={lang} title={T.title[lang]}>
      <div className={`${f.svgWrap} ${f.scrub}`}
        onPointerDown={event => { if (!event.button) drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, on: false, w0: other(x) }; }}
        onPointerMove={onPointerMove} onPointerUp={stop} onPointerCancel={stop}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${T.side(lang, num(x))}, ${T.across(lang, num(y))}, ${T.fence[lang]} ${num(F)} m`}>
          <rect x={x0} y={0} width={FRAME} height={FRAME} className={`${f.sLine} ${f.dash}`} />
          <rect x={x0} y={y0 - rh} width={rw} height={rh} className={f.fSoft} />
          <rect x={x0} y={y0 - rh} width={rw} height={rh} className={equal ? f.sOk : f.sAccent} strokeWidth={3} />
          <text transform={`translate(${x0 - 8} ${y0 - rh / 2}) rotate(-90)`} textAnchor="middle" className={f.tText}>{T.side(lang, num(x))}</text>
          <text x={x0 + Math.max(rw / 2, 40)} y={y0 + 18} textAnchor="middle" className={f.tText}>{T.across(lang, num(y))}</text>
        </svg>
      </div>
      <div className={f.readout} aria-live="polite">
        <span className={f.line}>{T.area[lang]}</span>
        <span className={f.big}>{T.fence[lang]} 2(x + 16/x) = {num(F)} m</span>
        <span className={f.line} style={{ color: equal ? 'var(--success)' : undefined, fontWeight: 700 }}>{equal ? T.equal[lang] : T.longer(lang, num(F - 16))}</span>
      </div>
      <div ref={barRef} className={f.svgWrap}>
        <svg width={bw} height={88} viewBox={`0 0 ${bw} 88`} role="img" aria-label={`${T.am[lang]} ${num(A)}, ${T.gm[lang]} ${num(G)}`}>
          {bar(`${T.am[lang]} (x + 16/x) ÷ 2`, A, equal ? 'ok' : 'accent', 0)}
          {bar(`${T.gm[lang]} √(x × 16/x)`, G, equal ? 'ok' : 'muted', 1)}
        </svg>
      </div>
      <Stepper lang={lang} label={T.tate[lang]} valueText={`${num(x)} m`} value={x} min={X_MIN} max={X_MAX} step={0.5} onChange={setX} />
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={x === 2} onClick={() => setX(2)}>x = 2</button>
        <button type="button" className={f.button} aria-pressed={x === 4} onClick={() => setX(4)}>{T.square[lang]}</button>
        <button type="button" className={f.button} aria-pressed={x === 8} onClick={() => setX(8)}>x = 8</button>
      </div>
      <p className={f.readout}>{T.scrub[lang]}</p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'rectangle': () => <Rectangle />,
};
