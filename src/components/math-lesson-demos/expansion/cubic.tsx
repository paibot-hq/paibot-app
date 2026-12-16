import { useId, useState, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { COUNT, KINDS, num, pieces, volume, type Kind } from './cubic-math';

// expansion/cubic's demo. cube (step 1): a cube of edge a + b cut into 8 boxes, drawn in isometric projection, the four
// kinds (a³, a²b, ab², b³) in four colours; "take apart" moves each box 14px out from the cuts so the inner ones show.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
const BADGE = { ja: '動かして体感', en: 'Try it', zh: '动手试试' };
function Card({ lang, title, children }: { lang: Lang; title: string; children: ReactNode }) {
  return <section className={demoStyles.card} aria-label={title}>
    <div className={demoStyles.head}><span className={demoStyles.badge}>{BADGE[lang]}</span><h3>{title}</h3></div>
    {children}
  </section>;
}
// A slider with − and ＋ (the site's stepper, its words in the page's language).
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
  title: { ja: '立方体を8つに切ると、1, 3, 3, 1 個', en: 'Cut a cube into 8: 1, 3, 3, 1 pieces', zh: '把正方体切成 8 块：1, 3, 3, 1 块' },
  apart: { ja: 'ばらす', en: 'Take apart', zh: '拆开' },
  together: { ja: 'もどす', en: 'Put together', zh: '合上' },
  hidden: { ja: 'ab² の1個は奥に隠れています（ばらすと見えます）。', en: 'One ab² box is hidden at the back (take it apart to see it).', zh: '有 1 块 ab² 藏在后面（拆开就能看到）。' },
  start: { ja: 'a = 3、b = 1', en: 'a = 3, b = 1', zh: 'a = 3，b = 1' },
  equal: { ja: 'a = b = 2（8個が同じ立方体）', en: 'a = b = 2 (8 equal cubes)', zh: 'a = b = 2（8 块相同的正方体）' },
  thin: { ja: 'a = 4、b = 0.5（薄い板と細い棒）', en: 'a = 4, b = 0.5 (thin slabs and rods)', zh: 'a = 4，b = 0.5（薄板和细棒）' },
  pieces: { ja: '個', en: '', zh: '个' },
};
const rowText = (lang: Lang, name: string, n: number, v: string, sum: string) =>
  lang === 'en' ? `${name}: ${n} × ${v} = ${sum}` : lang === 'zh' ? `${name}：${n} 个 × ${v} = ${sum}` : `${name}：${n}個 × ${v} = ${sum}`;

const NAMES: Record<Kind, string> = { a3: 'a³', a2b: 'a²b', ab2: 'ab²', b3: 'b³' };
const HUE: Record<Kind, string> = { a3: 'var(--accent)', a2b: 'var(--success)', ab2: 'var(--error)', b3: 'var(--muted)' };
const shade = (kind: Kind, k: number) => `color-mix(in srgb, ${HUE[kind]} ${[38, 62, 85][k]}%, var(--bg))`;

const S = 20, C30 = Math.cos(Math.PI / 6), FRAME = 340, GAP = 14 / S;

function Cube() {
  const lang = useLang();
  const [a, setA] = useState(3);
  const [b, setB] = useState(1);
  const [apart, setApart] = useState(false);
  const e = a + b;
  // Isometric: x to the lower right, y to the lower left, z up; the nearest corner is (e, e, 0).
  const P = (x: number, y: number, z: number) => [(x - y) * C30 * S, (x + y) * 0.5 * S - z * S] as const;
  const top = P(0, 0, e)[1], bot = P(e, e, 0)[1];
  const ox = FRAME / 2, oy = (FRAME - (bot - top)) / 2 - top;
  const pt = (x: number, y: number, z: number) => { const [u, v] = P(x, y, z); return `${(ox + u).toFixed(1)},${(oy + v).toFixed(1)}`; };

  const boxes = pieces(a, b).map(p => {
    const d = apart ? p.side.map((s, k) => (k < 2 ? (s ? -GAP : GAP) : s ? GAP : -GAP)) : [0, 0, 0];
    const [x, y, z] = p.at.map((v, k) => v + d[k]);
    const [w, l, h] = p.size;
    return { p, x, y, z, w, l, h, depth: x + w / 2 + y + l / 2 + z + h / 2 };
  }).sort((m, n) => m.depth - n.depth);

  const total = e ** 3;
  const parts = KINDS.map(k => COUNT[k] * volume(k, a, b));
  const equation = `(a + b)³ = a³ + 3a²b + 3ab² + b³ → ${num(total)} = ${parts.map(num).join(' + ')}`;
  const load = (na: number, nb: number) => { setA(na); setB(nb); };

  return (
    <Card lang={lang} title={T.title[lang]}>
      <div className={f.svgWrap}>
        <svg width={FRAME} height={FRAME} viewBox={`0 0 ${FRAME} ${FRAME}`} role="img" aria-label={equation}>
          {boxes.map(({ p, x, y, z, w, l, h }, i) => <g key={i} style={{ stroke: 'var(--text)', strokeWidth: 0.8, strokeLinejoin: 'round' }}>
            {/* top, the +x face, the +y face */}
            <polygon points={[pt(x, y, z + h), pt(x + w, y, z + h), pt(x + w, y + l, z + h), pt(x, y + l, z + h)].join(' ')} style={{ fill: shade(p.kind, 0) }} />
            <polygon points={[pt(x + w, y, z), pt(x + w, y + l, z), pt(x + w, y + l, z + h), pt(x + w, y, z + h)].join(' ')} style={{ fill: shade(p.kind, 2) }} />
            <polygon points={[pt(x, y + l, z), pt(x + w, y + l, z), pt(x + w, y + l, z + h), pt(x, y + l, z + h)].join(' ')} style={{ fill: shade(p.kind, 1) }} />
          </g>)}
        </svg>
      </div>
      <div className={f.readout} aria-live="polite">
        {KINDS.map((k, i) => <span key={k} className={f.line}>
          <span style={{ display: 'inline-block', width: 14, height: 14, borderRadius: 3, verticalAlign: -2, marginRight: 6, background: shade(k, 1), border: '1px solid var(--text)' }} />
          {rowText(lang, NAMES[k], COUNT[k], num(volume(k, a, b)), num(parts[i]))}
        </span>)}
        <span className={f.big} style={{ marginTop: 4, overflowWrap: 'anywhere' }}>{equation}</span>
        {!apart && <span className={f.line}>{T.hidden[lang]}</span>}
      </div>
      <Stepper lang={lang} label="a" valueText={num(a)} value={a} min={1} max={4} step={0.5} onChange={setA} />
      <Stepper lang={lang} label="b" valueText={num(b)} value={b} min={0.5} max={3} step={0.5} onChange={setB} />
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={apart} onClick={() => setApart(v => !v)}>{apart ? T.together[lang] : T.apart[lang]}</button>
      </div>
      <div className={f.row}>
        {([['start', 3, 1], ['equal', 2, 2], ['thin', 4, 0.5]] as const).map(([key, na, nb]) => (
          <button key={key} type="button" className={f.button} aria-pressed={a === na && b === nb} onClick={() => load(na, nb)}>{T[key][lang]}</button>
        ))}
      </div>
    </Card>
  );
}

export const demos: LessonDemos = {
  'cube': () => <Cube />,
};
