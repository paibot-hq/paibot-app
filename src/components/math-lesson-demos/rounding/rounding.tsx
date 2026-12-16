import { useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles as ds, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { intervalFor, lookedDigit, roundCase, roundTo } from './rounding-math';

// rounding/rounding's demo. number-line (step 0): N (100–999) on the stretch between the two round numbers A ≤ N < B
// (tens or hundreds), its middle marked; the end N rounds to is highlighted. Drag the point (or scrub sideways) within
// A–B, or use −10, −1, +1, +10; the stretch is redrawn when N leaves it.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
const BADGE = { ja: '動かして体感', en: 'Try it', zh: '动手试试' };
function Card({ lang, title, children }: { lang: Lang; title: string; children: ReactNode }) {
  return <section className={ds.card} aria-label={title}>
    <div className={ds.head}><span className={ds.badge}>{BADGE[lang]}</span><h3>{title}</h3></div>{children}
  </section>;
}

const T = {
  title: { ja: '近いほうの区切りの数をえらぶ', en: 'Choose the closer round number', zh: '选离得近的整十、整百数' },
  tens: { ja: '十の位まで', en: 'Nearest ten', zh: '精确到十位' },
  hundreds: { ja: '百の位まで', en: 'Nearest hundred', zh: '精确到百位' },
  middle: { ja: '真ん中', en: 'middle', zh: '中间' },
  exact: { ja: 'ちょうど真ん中なので、切り上げる約束です。', en: 'It is exactly in the middle, so the rule is to round up.', zh: '正好在中间，约定进一。' },
  fine: { ja: '百の位まででも、点は 1 ずつ動きます。細かく合わせるときは −1・＋1 を使ってください。', en: 'Even for hundreds, the point moves 1 at a time; use −1 and +1 to set it exactly.', zh: '精确到百位时，点也是 1 个 1 个地移动；要细调时请用 −1、+1。' },
  number: { ja: '数', en: 'number', zh: '数' },
};

const PLACE = { ja: { 10: '十の位', 100: '百の位' }, en: { 10: 'the nearest ten', 100: 'the nearest hundred' }, zh: { 10: '十位', 100: '百位' } };
const DIGIT = { ja: { 10: '一の位', 100: '十の位' }, en: { 10: 'ones digit', 100: 'tens digit' }, zh: { 10: '个位', 100: '十位' } };

function sentence(n: number, unit: 10 | 100, lang: Lang) {
  const r = roundTo(n, unit), d = lookedDigit(n, unit), c = roundCase(n, unit);
  const up = c === 'up' || c === 'middle';
  if (lang === 'ja') {
    if (c === 'same') return `${n} はそのまま ${n}（${DIGIT.ja[unit]}が 0 なので切り捨て）`;
    return `${n} → ${PLACE.ja[unit]}までの概数は ${r}（${DIGIT.ja[unit]}の ${d} を見て${up ? '切り上げ' : '切り捨て'}）`;
  }
  if (lang === 'en') {
    if (c === 'same') return `${n} stays ${n} (the ${DIGIT.en[unit]} is 0, so round down)`;
    return `${n} → rounded to ${PLACE.en[unit]}: ${r} (look at the ${DIGIT.en[unit]} ${d}: round ${up ? 'up' : 'down'})`;
  }
  if (c === 'same') return `${n} 还是 ${n}（${DIGIT.zh[unit]}是 0，舍去）`;
  return `${n} → 精确到${PLACE.zh[unit]}的近似数是 ${r}（看${DIGIT.zh[unit]}的 ${d}，${up ? '进一' : '舍去'}）`;
}

const W = 320, L = 22, R = 22, LINE_Y = 70, H = 112;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function NumberLine() {
  const lang = useLang();
  const [unit, setUnit] = useState<10 | 100>(10);
  const [n, setN] = useState(347);
  const [a, setA] = useState(340);
  const b = a + unit;
  const X = (v: number) => L + (v - a) / unit * (W - L - R);
  const set = (v: number, u: 10 | 100 = unit, dragging = false) => {
    const next = clamp(v, 100, 999);
    setN(next);
    setA(prev => intervalFor(next, u, u === unit ? prev : Math.floor(next / u) * u, dragging));
  };
  const setMode = (u: 10 | 100) => { setUnit(u); setA(Math.floor(n / u) * u); };

  // Scrub sideways anywhere on the figure (or drag the point): N follows the finger inside A–B once it has moved 6px
  // sideways; a tap changes nothing.
  const drag = useRef<{ x: number; y: number; id: number; on: boolean } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const valueAt = (clientX: number) => {
    const rect = svgRef.current!.getBoundingClientRect();
    const x = (clientX - rect.left) * (W / (rect.width || W));
    return clamp(Math.round(a + (x - L) / (W - L - R) * unit), a, Math.min(b, 999));
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    if (!d.on) {
      const dx = Math.abs(event.clientX - d.x), dy = Math.abs(event.clientY - d.y);
      if (dx < 6 || dx < dy) return;
      d.on = true;
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    }
    const v = valueAt(event.clientX);
    setN(v);
  };
  const onPointerEnd = () => {
    if (drag.current?.on) set(n);
    drag.current = null;
  };
  const onKey = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 }[event.key];
    if (!step) return;
    event.preventDefault();
    set(n + step);
  };

  const r = roundTo(n, unit), c = roundCase(n, unit);
  const tick = unit / 10;
  const nearEnd = (n - a) / unit < 0.12 || (b - n) / unit < 0.12;
  const t = (k: keyof typeof T) => T[k][lang];
  const said = sentence(n, unit, lang);
  return (
    <Card lang={lang} title={t('title')}>
      <div className={f.row} role="group">
        <button type="button" className={f.button} aria-pressed={unit === 10} onClick={() => setMode(10)}>{t('tens')}</button>
        <button type="button" className={f.button} aria-pressed={unit === 100} onClick={() => setMode(100)}>{t('hundreds')}</button>
      </div>
      <div className={`${f.svgWrap} ${f.scrub}`}>
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 520 }} role="img" aria-label={said}
          onPointerDown={event => { drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, on: false }; }}
          onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
          <line x1={L} x2={W - R} y1={LINE_Y} y2={LINE_Y} className={f.sText} strokeWidth={2} />
          {Array.from({ length: 11 }, (_, i) => <line key={i} x1={X(a + i * tick)} x2={X(a + i * tick)} y1={LINE_Y - (i % 5 ? 5 : 8)} y2={LINE_Y + (i % 5 ? 5 : 8)}
            className={i % 10 ? f.sMuted : f.sText} strokeWidth={i % 10 ? 1 : 2} />)}
          <text x={X(a + unit / 2)} y={LINE_Y + 34} textAnchor="middle" className={f.tMuted}>▲ {t('middle')}</text>
          {[a, b].map(v => {
            const chosen = v === r;
            return <g key={v}>
              {chosen && <circle cx={X(v)} cy={LINE_Y} r={13} className={f.fSoft} />}
              <text x={X(v)} y={LINE_Y + 22} textAnchor="middle" className={chosen ? f.tAccent : f.tText} style={{ fontSize: 15 }}>{v}</text>
            </g>;
          })}
          <line x1={X(n)} x2={X(r)} y1={LINE_Y - 22} y2={LINE_Y - 22} className={f.sAccent} strokeWidth={2} strokeDasharray="3 3" />
          <circle cx={X(n)} cy={LINE_Y} r={9} className={f.fAccent} />
          <circle cx={X(n)} cy={LINE_Y} r={22} fill="transparent" className={f.grip} tabIndex={0} role="slider" aria-label={t('number')}
            aria-valuemin={100} aria-valuemax={999} aria-valuenow={n} onKeyDown={onKey} />
          <text x={clamp(X(n), 18, W - 18)} y={nearEnd ? LINE_Y + 50 : LINE_Y - 30} textAnchor="middle" className={f.tAccent} style={{ fontSize: 16 }}>{n}</text>
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{said}</span>
        {c === 'middle' && <span className={f.line}>{t('exact')}</span>}
        {unit === 100 && <span className={f.line}>{t('fine')}</span>}
      </p>
      <div className={f.row}>
        {[-10, -1, 1, 10].map(s => <button key={s} type="button" className={f.button} disabled={n + s < 100 || n + s > 999}
          onClick={() => set(n + s)}>{s > 0 ? `＋${s}` : `−${-s}`}</button>)}
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={n === 345 && unit === 10} onClick={() => { setUnit(10); setN(345); setA(340); }}>
          {{ ja: '345（ちょうど真ん中）', en: '345 (exactly in the middle)', zh: '345（正好在中间）' }[lang]}</button>
        <button type="button" className={f.button} aria-pressed={n === 962} onClick={() => set(962, unit)}>962</button>
      </div>
    </Card>
  );
}

export const demos: LessonDemos = {
  'number-line': NumberLine,
};
