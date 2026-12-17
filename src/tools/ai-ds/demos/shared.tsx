import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import styles from '../item-demos.module.css';
import figure from './figure.module.css';

// The language of a demo's own words (the card's badge, the stepper's button labels). The ai-ds demos are Japanese, so the
// default is ja; the math lessons' demos, written in ja/en/zh, set the page's locale around them.
export type DemoLang = 'ja' | 'en' | 'zh';
export const DemoLangContext = createContext<DemoLang>('ja');
const DEMO_WORDS: Record<DemoLang, { badge: string; plus: string; less: (label: string, by: number) => string; more: (label: string, by: number) => string }> = {
  ja: { badge: '動かして体感', plus: '＋', less: (label, by) => `${label}を ${by} 減らす`, more: (label, by) => `${label}を ${by} 増やす` },
  en: { badge: 'Try it', plus: '+', less: (label, by) => `Decrease ${label} by ${by}`, more: (label, by) => `Increase ${label} by ${by}` },
  zh: { badge: '动手试试', plus: '+', less: (label, by) => `将${label}减少 ${by}`, more: (label, by) => `将${label}增加 ${by}` },
};

export function DemoCard({
  title,
  ariaLabel,
  children,
}: {
  title: string;
  ariaLabel?: string;
  children: ReactNode;
}) {
  const words = DEMO_WORDS[useContext(DemoLangContext)];
  return (
    <section className={styles.card} aria-label={ariaLabel ?? title}>
      <div className={styles.head}>
        <span className={styles.badge}>{words.badge}</span>
        <h3>{title}</h3>
      </div>
      {children}
    </section>
  );
}

export function DemoSlider({
  label,
  valueText,
  min,
  max,
  step = 1,
  value,
  onChange,
}: {
  label: string;
  valueText: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className={styles.sliderLabel}>
      <span>{label}: <strong>{valueText}</strong></span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={e => onChange(Number(e.target.value))}
      />
    </label>
  );
}

export function DemoBar({ label, pct, detail }: { label: string; pct: number; detail?: string }) {
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div className={styles.tokenRow}>
      <div className={styles.tokenHead}>
        <strong>{label}</strong>
        {detail && <span>{detail}</span>}
      </div>
      <div className={styles.barWrap}>
        <div className={styles.barFill} style={{ width: `${clamped}%` }} />
        <span className={styles.barText}>{Math.round(clamped)}%</span>
      </div>
    </div>
  );
}

export function DemoMetrics({ items }: { items: { label: string; value: string; accent?: boolean }[] }) {
  return (
    <div className={styles.flowRow}>
      {items.map(item => (
        <div key={item.label} className={styles.flowBox} data-grad={item.accent || undefined}>
          <small>{item.label}</small>
          <strong>{item.value}</strong>
        </div>
      ))}
    </div>
  );
}

export { styles as demoStyles };

// For the lessons' own demos (../lesson-demos/), drawn as the sample pages are: an SVG that fits the column, numbers right
// above or below it, controls under it (extra sliders folded away), 44px touch targets, the page still scrolling vertically
// over the figure.

// The width of an element, for an SVG drawn to the pixel (`fallback` until it is measured, and on the server).
export function useElementWidth<T extends HTMLElement>(fallback = 320) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => { const w = Math.floor(element.clientWidth); if (w > 0) setWidth(w); };
    measure();
    if (typeof ResizeObserver !== 'function') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

// Whether the reader asked for less motion (an animation then is not offered).
export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!query) return;
    setReduced(query.matches);
    const change = () => setReduced(query.matches);
    query.addEventListener?.('change', change);
    return () => query.removeEventListener?.('change', change);
  }, []);
  return reduced;
}

// A slider with − and ＋ buttons on either side (one `bump` each), its value shown in the label. The buttons stop at min and
// max, unless `wrap` (an angle): then they may pass them and the caller wraps the value.
export function DemoStepper({ label, valueText, min, max, step, bump = step, wrap, value, onChange }: {
  label: string; valueText: string; min: number; max: number; step: number; bump?: number; wrap?: boolean; value: number;
  onChange: (value: number, from: 'range' | 'button') => void;
}) {
  const id = useId();
  const words = DEMO_WORDS[useContext(DemoLangContext)];
  const round = (x: number) => {
    const rounded = Number((Math.round(x / step) * step).toFixed(6));
    return wrap ? rounded : Math.min(max, Math.max(min, rounded));
  };
  return (
    <div className={figure.stepper}>
      <label htmlFor={id}>{label} <output htmlFor={id}>{valueText}</output></label>
      <button type="button" className={figure.button} aria-label={words.less(label, bump)} onClick={() => onChange(round(value - bump), 'button')}>−</button>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value), 'range')} />
      <button type="button" className={figure.button} aria-label={words.more(label, bump)} onClick={() => onChange(round(value + bump), 'button')}>{words.plus}</button>
    </div>
  );
}

// "−0.50" rather than "-0.50", and never "−0.00".
export const fmt = (x: number, digits = 2) => (Math.abs(x) < 0.5 * 10 ** -digits ? 0 : x).toFixed(digits).replace('-', '−');

export { figure as figureStyles };
