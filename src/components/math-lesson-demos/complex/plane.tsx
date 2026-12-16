import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles as ds, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { W_CHOICES, abs, arg, form, isZero, mul, short, snap, wrap, type C } from './plane-math';

// complex/plane's demo. multiply (step 3): the complex plane from −6 to 6; z (drag its dot, in steps of 0.5 within −2..2,
// or use the buttons), w chosen from i, −1, (√3 + i)/2, 2i, 1/2, and zw. Arcs show arg z and the turn by arg w from z to
// zw; the readout puts the numbers into |zw| = |z||w| and arg zw = arg z + arg w.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
const BADGE = { ja: '動かして体感', en: 'Try it', zh: '动手试试' };
function Card({ lang, title, children }: { lang: Lang; title: string; children: ReactNode }) {
  return <section className={ds.card} aria-label={title}>
    <div className={ds.head}><span className={ds.badge}>{BADGE[lang]}</span><h3>{title}</h3></div>{children}
  </section>;
}

const T = {
  title: { ja: 'かけ算は回転と拡大', en: 'Multiplication is rotation and scaling', zh: '乘法是旋转和伸缩' },
  re: { ja: 'z の実部', en: 'Re z', zh: 'z 的实部' },
  im: { ja: 'z の虚部', en: 'Im z', zh: 'z 的虚部' },
  zero: { ja: '0 には偏角がありません', en: '0 has no argument', zh: '0 没有辐角' },
  half: { ja: '回転なし・長さ 1/2 倍', en: 'No rotation; the length is halved', zh: '不旋转，长度变为 1/2 倍' },
  absCol: { ja: '絶対値', en: 'Absolute value', zh: '模' },
  argCol: { ja: '偏角', en: 'Argument', zh: '辐角' },
  point: { ja: '点 z', en: 'Point z', zh: '点 z' },
};

const S = 300, U = 25, O = S / 2;
const px = (z: C) => ({ x: O + z.re * U, y: O - z.im * U });
const deg = (t: number) => `${(Math.round(t * 1800 / Math.PI) / 10).toFixed(1).replace('-', '−')}°`;
const rad = (t: number) => (Math.round(t * 100) / 100).toFixed(2).replace('-', '−');

// An arrow from the origin to p, its head inside the length.
function Arrow({ to, color, width }: { to: C; color: string; width: number }) {
  const p = px(to), dx = p.x - O, dy = p.y - O, len = Math.hypot(dx, dy);
  if (len < 1) return null;
  const ux = dx / len, uy = dy / len, hl = Math.min(10, len * 0.5), hw = hl * 0.5 + width / 2;
  const bx = p.x - ux * hl, by = p.y - uy * hl;
  return <g>
    <line x1={O} y1={O} x2={bx} y2={by} style={{ stroke: color }} strokeWidth={width} strokeLinecap="round" />
    <polygon points={`${p.x},${p.y} ${bx - uy * hw},${by + ux * hw} ${bx + uy * hw},${by - ux * hw}`} style={{ fill: color }} />
  </g>;
}

// An arc around the origin from angle a0 turning by `by` (radians, counterclockwise when positive), as a polyline.
function arcPath(r: number, a0: number, by: number) {
  const steps = Math.max(8, Math.ceil(Math.abs(by) * 20));
  let d = '';
  for (let i = 0; i <= steps; i++) {
    const a = a0 + by * i / steps;
    d += `${i ? 'L' : 'M'}${(O + r * Math.cos(a)).toFixed(1)},${(O - r * Math.sin(a)).toFixed(1)}`;
  }
  return d;
}

function Multiply() {
  const lang = useLang();
  const [z, setZ] = useState<C>({ re: 2, im: 1 });
  const [wKey, setWKey] = useState('i');
  const w = W_CHOICES.find(c => c.key === wKey)!.w;
  const zw = mul(z, w);
  const az = arg(z), aw = arg(w)!, azw = arg(zw);
  const t = (k: keyof typeof T) => T[k][lang];

  // Dragging z's dot: it follows the finger, snapped to 0.5.
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<number | null>(null);
  const toZ = (event: ReactPointerEvent) => {
    const rect = svgRef.current!.getBoundingClientRect(), k = S / (rect.width || S);
    const x = (event.clientX - rect.left) * k, y = (event.clientY - rect.top) * k;
    setZ({ re: snap((x - O) / U), im: snap((O - y) / U) });
  };
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const stop = (event: TouchEvent) => { if ((event.target as Element).closest?.('[data-grip]')) event.preventDefault(); };
    svg.addEventListener('touchstart', stop, { passive: false });
    return () => svg.removeEventListener('touchstart', stop);
  }, []);
  const onKey = (event: KeyboardEvent) => {
    const step = { ArrowLeft: [-0.5, 0], ArrowRight: [0.5, 0], ArrowUp: [0, 0.5], ArrowDown: [0, -0.5] }[event.key];
    if (!step) return;
    event.preventDefault();
    setZ({ re: snap(z.re + step[0]), im: snap(z.im + step[1]) });
  };

  // Arrows: z (accent), w (muted), zw (red); on one line, the longer one thin and the shorter one thick, on top.
  const sameLine = (a: C, b: C) => !isZero(a) && !isZero(b) && Math.abs(a.re * b.im - a.im * b.re) < 1e-9 && a.re * b.re + a.im * b.im > 0;
  const items = [
    { key: 'z', v: z, color: 'var(--accent)' },
    { key: 'w', v: w, color: 'var(--muted)' },
    { key: 'zw', v: zw, color: 'var(--error)' },
  ];
  const widthOf = (item: typeof items[number]) => {
    const others = items.filter(o => o !== item && sameLine(o.v, item.v));
    if (!others.length) return 2.5;
    return others.some(o => abs(o.v) < abs(item.v) - 1e-9) ? 2 : 4;
  };
  const drawOrder = [...items].sort((a, b) => (sameLine(a.v, b.v) ? abs(b.v) - abs(a.v) : 0));

  // Labels by the tips: zw 16px below its dot when it is within 20px of z; one "z = zw" when they coincide.
  const pz = px(z), pzw = px(zw), pw = px(w);
  const close = Math.hypot(pz.x - pzw.x, pz.y - pzw.y);
  const tip = (p: { x: number; y: number }, text: string, cls: string, below = false) => {
    const dx = p.x - O, dy = p.y - O, len = Math.hypot(dx, dy) || 1;
    const x = below ? p.x : p.x + dx / len * 12, y = below ? p.y + 16 + 4 : p.y + dy / len * 12 + 4;
    return <text x={x} y={y} textAnchor="middle" className={cls} style={{ fontSize: 13, fontStyle: 'italic' }}>{text}</text>;
  };

  const rows = [
    { name: 'z', v: z, a: az, cls: 'var(--accent)' },
    { name: 'w', v: w, a: aw as number | null, cls: 'var(--muted)' },
    { name: 'zw', v: zw, a: azw, cls: 'var(--error)' },
  ];
  const sum = az === null ? null : wrap(az + aw);
  const wrapNote = sum && sum.turns !== 0
    ? { ja: `（${rad(az! + aw)} は −π〜π をはみ出すので、2π を${sum.turns < 0 ? '引いて' : '足して'} ${rad(sum.angle)}）`,
      en: ` (${rad(az! + aw)} is outside −π to π, so ${sum.turns < 0 ? 'subtract' : 'add'} 2π: ${rad(sum.angle)})`,
      zh: `（${rad(az! + aw)} 超出了 −π～π，${sum.turns < 0 ? '减去' : '加上'} 2π 得 ${rad(sum.angle)}）` }[lang] : '';
  return (
    <Card lang={lang} title={t('title')}>
      <div className={f.svgWrap}>
        <svg ref={svgRef} viewBox={`0 0 ${S} ${S}`} width="100%" style={{ maxWidth: 360 }} role="img" aria-label={`z = ${form(z)}, w = ${form(w)}, zw = ${form(zw)}`}
          onPointerMove={event => { if (drag.current === event.pointerId) toZ(event); }}
          onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
          {Array.from({ length: 13 }, (_, i) => i - 6).map(k => <g key={k}>
            <line x1={O + k * U} x2={O + k * U} y1={0} y2={S} className={f.sLine} strokeWidth={k === 0 ? 0 : 0.6} />
            <line x1={0} x2={S} y1={O - k * U} y2={O - k * U} className={f.sLine} strokeWidth={k === 0 ? 0 : 0.6} />
            {k !== 0 && k % 2 === 0 && <>
              <text x={O + k * U} y={O + 13} textAnchor="middle" className={f.tMuted} style={{ fontSize: 10 }}>{String(k).replace('-', '−')}</text>
              <text x={O - 4} y={O - k * U + 4} textAnchor="end" className={f.tMuted} style={{ fontSize: 10 }}>{`${String(k).replace('-', '−')}i`}</text>
            </>}
          </g>)}
          <line x1={0} x2={S} y1={O} y2={O} className={f.sMuted} strokeWidth={1.2} />
          <line x1={O} x2={O} y1={0} y2={S} className={f.sMuted} strokeWidth={1.2} />
          {az !== null && <path d={arcPath(30, 0, az)} className={f.sAccent} strokeWidth={2} />}
          {az !== null && aw > 1e-9 && (() => {
            const end = az + aw, r = 42;
            const ex = O + r * Math.cos(end), ey = O - r * Math.sin(end), tx = -Math.sin(end), ty = -Math.cos(end);
            return <g>
              <path d={arcPath(r, az, aw)} className={f.sError} strokeWidth={2} />
              <polygon points={`${ex + tx * 7},${ey + ty * 7} ${ex - ty * 4},${ey + tx * 4} ${ex + ty * 4},${ey - tx * 4}`} style={{ fill: 'var(--error)' }} />
            </g>;
          })()}
          {drawOrder.map(item => <Arrow key={item.key} to={item.v} color={item.color} width={widthOf(item)} />)}
          {tip(pw, 'w', f.tMuted)}
          {close < 0.5
            ? tip(pz, 'z = zw', f.tAccent)
            : <>{tip(pz, 'z', f.tAccent)}{tip(pzw, 'zw', f.tError, close < 20)}</>}
          <circle cx={pz.x} cy={pz.y} r={6} className={f.fAccent} />
          <circle cx={pz.x} cy={pz.y} r={18} fill="transparent" className={f.grip} data-grip="" tabIndex={0} role="slider" aria-label={t('point')}
            aria-valuetext={`z = ${form(z)}`} onKeyDown={onKey}
            onPointerDown={event => { event.preventDefault(); drag.current = event.pointerId; try { svgRef.current!.setPointerCapture(event.pointerId); } catch { /* not capturable */ } }} />
        </svg>
      </div>
      <div className={f.row} role="group" aria-label="w">
        {W_CHOICES.map(c => <button key={c.key} type="button" className={f.button} aria-pressed={wKey === c.key} onClick={() => setWKey(c.key)}>w = {c.label}</button>)}
      </div>
      <div className={f.readout} aria-live="polite" style={{ overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', fontVariantNumeric: 'tabular-nums', fontSize: '.88rem' }}>
          <thead><tr><th /><th style={{ textAlign: 'left', padding: '0 .5rem' }}>a + bi</th><th style={{ padding: '0 .5rem' }}>{t('absCol')}</th><th style={{ padding: '0 .5rem' }}>{t('argCol')}</th></tr></thead>
          <tbody>{rows.map(r => <tr key={r.name}>
            <th style={{ color: r.cls, textAlign: 'left', fontStyle: 'italic' }}>{r.name}</th>
            <td style={{ padding: '0 .5rem', color: 'var(--text)' }}>{form(r.v)}</td>
            <td style={{ padding: '0 .5rem', textAlign: 'right' }}>{abs(r.v).toFixed(2)}</td>
            <td style={{ padding: '0 .5rem', textAlign: 'right' }}>{r.a === null ? '—' : `${rad(r.a)} (${deg(r.a)})`}</td>
          </tr>)}</tbody>
        </table>
        <span className={f.line}><b>|zw| = |z| × |w|</b>{lang === 'en' ? ': ' : '：'}{abs(zw).toFixed(2)} = {abs(z).toFixed(2)} × {abs(w).toFixed(2)}</span>
        {az === null
          ? <span className={f.line}>{t('zero')}</span>
          : <span className={f.line}><b>arg zw = arg z + arg w</b>{lang === 'en' ? ': ' : '：'}{rad(sum!.angle)} = {rad(az)} + {rad(aw)}{wrapNote}</span>}
        {wKey === 'half' && <span className={f.line}>{t('half')}</span>}
      </div>
      <div className={f.row} style={{ alignItems: 'center' }}>
        <span style={{ fontSize: '.88rem' }}>{t('re')} <b>{short(z.re)}</b></span>
        <button type="button" className={f.button} aria-label={`${t('re')} −0.5`} disabled={z.re <= -2} onClick={() => setZ({ ...z, re: snap(z.re - 0.5) })}>−</button>
        <button type="button" className={f.button} aria-label={`${t('re')} +0.5`} disabled={z.re >= 2} onClick={() => setZ({ ...z, re: snap(z.re + 0.5) })}>＋</button>
        <span style={{ fontSize: '.88rem' }}>{t('im')} <b>{short(z.im)}</b></span>
        <button type="button" className={f.button} aria-label={`${t('im')} −0.5`} disabled={z.im <= -2} onClick={() => setZ({ ...z, im: snap(z.im - 0.5) })}>−</button>
        <button type="button" className={f.button} aria-label={`${t('im')} +0.5`} disabled={z.im >= 2} onClick={() => setZ({ ...z, im: snap(z.im + 0.5) })}>＋</button>
      </div>
    </Card>
  );
}

export const demos: LessonDemos = {
  'multiply': Multiply,
};
