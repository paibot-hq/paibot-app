import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth, useReducedMotion } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { K_MAX, acceleration, arrowLength, direction, pace, position, velocity, type Direction } from './motion-math';

// derivative/motion's number-line demo (step 2): the point P at x = t³ − 9t² + 24t on a number line with its velocity
// arrow, and the x-t graph traced up to now. Move t with the slider, by scrubbing sideways, or play it (0.1 s a step,
// not offered with reduced motion); the readout says which way it goes and whether it speeds up.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const T = {
  ja: {
    title: '速度の符号で、進む向きが決まる',
    line: (x: string, d: string) => `数直線上の点 P。x = ${x}、${d}`,
    graph: 'x-t グラフ。今の時刻までの軌跡を太線で描く',
    play: '再生', pause: '止める',
    dir: { right: '正の向きに進んでいる', left: '負の向きに進んでいる', still: '止まっている' } satisfies Record<Direction, string>,
    faster: '速くなっている', slower: '遅くなっている', sep: '・', hint: '図を横になぞっても t を動かせます。',
  },
  en: {
    title: 'The sign of the velocity decides the direction of travel',
    line: (x: string, d: string) => `The point P on a number line. x = ${x}, ${d}`,
    graph: 'The x-t graph, the path so far drawn thick',
    play: 'Play', pause: 'Stop',
    dir: { right: 'Moving in the positive direction', left: 'Moving in the negative direction', still: 'Stopped' } satisfies Record<Direction, string>,
    faster: 'speeding up', slower: 'slowing down', sep: ', ', hint: 'You can also slide sideways across the figure to change t.',
  },
  zh: {
    title: '速度的符号决定运动的方向',
    line: (x: string, d: string) => `数轴上的点 P。x = ${x}，${d}`,
    graph: 'x-t 图像，到当前时刻为止的轨迹用粗线表示',
    play: '播放', pause: '停止',
    dir: { right: '正在向正方向运动', left: '正在向负方向运动', still: '停止' } satisfies Record<Direction, string>,
    faster: '正在变快', slower: '正在变慢', sep: '，', hint: '在图上横向滑动也能改变 t。',
  },
};

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const TONE: Record<Direction, string> = { right: 'var(--accent)', left: 'var(--error)', still: 'var(--muted)' };

function NumberLine() {
  const t = T[useLang()];
  const reduced = useReducedMotion();
  const [k, setK] = useState(20);
  const [playing, setPlaying] = useState(false);
  const marker = useId();
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = width, h1 = 70, h2 = 180;
  const gl = 14, gr = 14;
  const NX = (x: number) => gl + (x + 2) / 26 * (w - gl - gr); // the number line, −2 to 24
  const g = { l: 30, r: 10, t: 8, b: 22 };
  const GX = (tt: number) => g.l + tt / 5 * (w - g.l - g.r);
  const GY = (x: number) => h2 - g.b - (x + 2) / 24 * (h2 - g.t - g.b);
  const tt = k / 20, x = position(tt), v = velocity(tt), a = acceleration(tt);
  const dir = direction(k), speed = pace(k), arrow = arrowLength(k);

  // Play: one step each 0.1 s up to t = 5 (from 0 again when it is already there).
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setK(old => Math.min(K_MAX, old + 1)), 100);
    return () => clearInterval(timer);
  }, [playing]);
  useEffect(() => { if (k >= K_MAX) setPlaying(false); }, [k]);

  let done = '', rest = '';
  for (let i = 0; i <= K_MAX; i++) {
    const p = `${GX(i / 20).toFixed(1)},${GY(position(i / 20)).toFixed(1)}`;
    if (i <= k) done += `${i ? 'L' : 'M'}${p}`;
    if (i >= k) rest += `${i === k ? 'M' : 'L'}${p}`;
  }

  const drag = useRef<{ x: number; y: number; id: number; on: boolean; k0: number } | null>(null);
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    if (!d.on) {
      const dx = Math.abs(event.clientX - d.x), dy = Math.abs(event.clientY - d.y);
      if (dx < 6 || dx < dy) return;
      d.on = true;
      setPlaying(false);
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    }
    setK(clamp(d.k0 + Math.round((event.clientX - d.x) / ((w - g.l - g.r) / K_MAX)), 0, K_MAX));
  };
  const stop = () => { drag.current = null; };
  // A press that left the figure and was let go outside never sends pointerup here: drop it once no button is held.
  const onMove = (event: ReactPointerEvent<HTMLDivElement>) => { if (!event.buttons) { stop(); return; } onPointerMove(event); };
  const ticks = Array.from({ length: 27 }, (_, i) => i - 2);
  const arrowEnd = x + Math.sign(v) * arrow;

  return (
    <DemoCard title={t.title}>
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`}
        onPointerDown={event => { if (!event.button) drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, on: false, k0: k }; }}
        onPointerMove={onMove} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onPointerLeave={stop}>
        <svg width={w} height={h1} viewBox={`0 0 ${w} ${h1}`} role="img" aria-label={t.line(fmt(x), t.dir[dir])}>
          <defs>
            <marker id={marker} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0,0L10,5L0,10Z" style={{ fill: TONE[dir] }} />
            </marker>
          </defs>
          <line x1={NX(-2)} x2={NX(24)} y1={44} y2={44} className={f.sText} strokeWidth={1.5} />
          {ticks.map(n => <g key={n}>
            <line x1={NX(n)} x2={NX(n)} y1={n % 4 === 0 ? 38 : 41} y2={n % 4 === 0 ? 50 : 47} className={f.sMuted} />
            {n >= 0 && n % 4 === 0 && <text x={NX(n)} y={64} textAnchor="middle" className={f.tMuted}>{n}</text>}
          </g>)}
          {arrow > 0 && <line x1={NX(x)} x2={NX(arrowEnd)} y1={24} y2={24} style={{ stroke: TONE[dir], strokeWidth: 3 }} markerEnd={`url(#${marker})`} />}
          <circle cx={NX(x)} cy={44} r={7} className={f.fText} />
          <text x={NX(x)} y={14} textAnchor="middle" className={f.tText}>P</text>
        </svg>
        <svg width={w} height={h2} viewBox={`0 0 ${w} ${h2}`} role="img" aria-label={t.graph}>
          {[0, 4, 8, 12, 16, 20].map(v2 => <g key={v2}>
            <line x1={g.l} x2={w - g.r} y1={GY(v2)} y2={GY(v2)} className={v2 === 0 ? f.sMuted : f.sLine} />
            <text x={g.l - 5} y={GY(v2) + 4} textAnchor="end" className={f.tMuted}>{v2}</text>
          </g>)}
          {[0, 1, 2, 3, 4, 5].map(s => <text key={s} x={GX(s)} y={h2 - 6} textAnchor="middle" className={f.tMuted}>{s}</text>)}
          <text x={w - g.r} y={GY(0) - 5} textAnchor="end" className={f.tMuted}>t</text>
          <text x={g.l + 4} y={g.t + 10} className={f.tMuted}>x</text>
          <path d={rest} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.2} />
          <path d={done} className={f.sAccent} strokeWidth={3} />
          <circle cx={GX(tt)} cy={GY(x)} r={6} className={f.fText} />
        </svg>
      </div>
      <DemoStepper label="t" valueText={fmt(tt)} min={0} max={K_MAX / 20} step={0.05} value={tt}
        onChange={v2 => { setPlaying(false); setK(clamp(Math.round(v2 * 20), 0, K_MAX)); }} />
      {!reduced && <div className={f.row}>
        <button type="button" className={f.button} onClick={() => {
          if (playing) { setPlaying(false); return; }
          if (k >= K_MAX) setK(0);
          setPlaying(true);
        }}>{playing ? t.pause : t.play}</button>
      </div>}
      <p className={f.readout} aria-live={playing ? 'off' : 'polite'}>
        <span className={f.line}>t = <b>{fmt(tt)}</b>　x = <b>{fmt(x)}</b>　v = <b>{fmt(v)}</b>　a = <b>{fmt(a)}</b></span>
        <span className={f.big} style={{ color: TONE[dir] }}>{t.dir[dir]}{speed && `${t.sep}${t[speed]}`}</span>
        <span className={f.line}>{t.hint}</span>
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'number-line': () => <NumberLine />,
};
