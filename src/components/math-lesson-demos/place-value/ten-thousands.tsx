import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles as ds, figureStyles as f, useReducedMotion } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { kanji, leadGroup, numerals, shift, withUnits, words } from './ten-thousands-math';

// place-value/ten-thousands's demos. shift-table (ten-thousands, step 3): a place-value chart from 千万 to 一; ×10, ×100
// and ÷10 slide every digit 1 or 2 places left or 1 right (0.4 s), a 0 coming into the ones place. shift-table:large
// (large-numbers, step 3): the same chart out to 千兆, its 万, 億, 兆 groups marked (thousands, millions, … in English), a
// boundary flashing when the leading digit crosses it.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
const BADGE = { ja: '動かして体感', en: 'Try it', zh: '动手试试' };
function Card({ lang, title, children }: { lang: Lang; title: string; children: ReactNode }) {
  return <section className={ds.card} aria-label={title}>
    <div className={ds.head}><span className={ds.badge}>{BADGE[lang]}</span><h3>{title}</h3></div>{children}
  </section>;
}

const T = {
  title: { ja: '10倍・100倍・10でわると、数字が位の表を動く', en: '×10, ×100 and ÷10 move the digits in the place-value chart', zh: '乘 10、乘 100、除以 10，数字在数位顺序表里移动' },
  titleLarge: { ja: '億や兆の区切りをこえて、数字が動く', en: 'Digits moving across the millions, billions and trillions', zh: '数字越过亿级、万亿级的分界移动' },
  x10: { ja: '10倍', en: '×10', zh: '乘 10' },
  x100: { ja: '100倍', en: '×100', zh: '乘 100' },
  d10: { ja: '10でわる', en: '÷10', zh: '除以 10' },
  reset: { ja: 'もとにもどす', en: 'Reset', zh: '还原' },
  start: { ja: 'はじめの数', en: 'Start from', zh: '开始的数' },
  full: { ja: 'この表は千万の位までです', en: 'This chart only goes up to the ten-millions place', zh: '这个表只到千万位' },
  fullLarge: { ja: 'この表は千兆の位までです', en: 'This chart only goes up to the 10¹⁵ place', zh: '这个表只到千万亿位' },
  notZero: { ja: '一の位が 0 でないので、10でわると整数になりません（小数で学びます）', en: 'The ones digit is not 0, so dividing by 10 does not give a whole number (you will learn this with decimals)', zh: '个位不是 0，除以 10 得不到整数（学小数时再学）' },
  up1: { ja: 'どの数字も1つ上の位へ移り、空いた一の位に 0 が入りました', en: 'Every digit moved up one place, and a 0 filled the empty ones place', zh: '每个数字都移到高一位，空出来的个位上补 0' },
  up2: { ja: 'どの数字も2つ上の位へ移り、一の位と十の位に 0 が入りました', en: 'Every digit moved up two places, and 0s filled the ones and tens places', zh: '每个数字都移到高两位，个位和十位上补 0' },
  down1: { ja: 'どの数字も1つ下の位へ移りました', en: 'Every digit moved down one place', zh: '每个数字都移到低一位' },
};
const SMALL_HEAD = {
  ja: ['千万', '百万', '十万', '一万', '千', '百', '十', '一'],
  en: ['10M', '1M', '100K', '10K', '1000', '100', '10', '1'],
  zh: ['千万', '百万', '十万', '万', '千', '百', '十', '个'],
};
// The large chart's groups, from the ones up: 4 places each in ja and zh, 3 in English.
const GROUPS = {
  ja: { size: 4, names: ['（一）', '万', '億', '兆'], cols: ['一', '十', '百', '千'] },
  zh: { size: 4, names: ['个', '万', '亿', '万亿'], cols: ['个', '十', '百', '千'] },
  en: { size: 3, names: ['ones', 'thousands', 'millions', 'billions', 'trillions', '10¹⁵'], cols: ['1', '10', '100'] },
};
const SMALL_PRESETS = ['350', '8000', '47'];
const LARGE_PRESETS = ['200000000000', '470000000', '5000000000000'];

interface Cell { key: string; d: string }
let serial = 0;
const cellsOf = (digits: string): Cell[] => [...digits].map(d => ({ key: `c${serial++}`, d }));

function ShiftTable({ large = false }: { large?: boolean }) {
  const lang = useLang();
  const reduced = useReducedMotion();
  const cols = large ? 16 : 8;
  const presets = large ? LARGE_PRESETS : SMALL_PRESETS;
  const [start, setStart] = useState(presets[0]);
  const [cells, setCells] = useState<Cell[]>(() => cellsOf(presets[0]));
  const [leaving, setLeaving] = useState<Cell | null>(null);
  const [said, setSaid] = useState<string>('');
  const [flash, setFlash] = useState<number | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms)); };

  const digits = cells.map(c => c.d).join('');
  const group = GROUPS[lang];
  const t = (k: keyof typeof T) => T[k][lang];
  const load = (d: string) => { setStart(d); setCells(cellsOf(d)); setLeaving(null); setSaid(''); setFlash(null); };
  const apply = (k: number) => {
    const next = shift(digits, k, cols);
    if (next === null) return;
    if (k > 0) setCells([...cells, ...cellsOf('0'.repeat(k))]);
    else {
      const last = cells[cells.length - 1];
      setCells(cells.length > 1 ? cells.slice(0, -1) : cellsOf('0'));
      if (!reduced) { setLeaving(last); later(() => setLeaving(null), 450); }
    }
    let message = k === 1 ? t('up1') : k === 2 ? t('up2') : t('down1');
    if (large) {
      const g0 = leadGroup(digits, group.size), g1 = leadGroup(next, group.size);
      if (g0 !== g1) {
        message = { ja: `単位が ${group.names[g0]} → ${group.names[g1]} に変わりました`, en: `The unit changed: ${group.names[g0]} → ${group.names[g1]}`,
          zh: `单位从 ${group.names[g0]} 变成了 ${group.names[g1]}` }[lang];
        if (!reduced) { setFlash(Math.max(g0, g1)); later(() => setFlash(null), 400); }
      }
    }
    setSaid(message);
  };

  // The chart: one column per place, the ones on the right.
  const colW = large ? 20 : 40, left = 0, W = cols * colW, headH = large ? 36 : 22, rowH = 34;
  const xOf = (place: number) => left + (cols - 1 - place) * colW;
  const top = headH, H = headH + rowH + 4;
  const n = cells.length;
  const canUp1 = shift(digits, 1, cols) !== null, canUp2 = shift(digits, 2, cols) !== null, canDown = shift(digits, -1, cols) !== null;
  const reading = large ? withUnits(digits, lang) : lang === 'en' ? words(digits) : kanji(digits, lang);
  const fontSize = large ? 14 : 18;

  return (
    <Card lang={lang} title={large ? t('titleLarge') : t('title')}>
      <div className={f.row} role="group" aria-label={t('start')}>
        {presets.map(p => <button key={p} type="button" className={f.button} aria-pressed={start === p}
          onClick={() => load(p)}>{large ? withUnits(p, lang) : numerals(p, lang)}</button>)}
      </div>
      <div className={f.svgWrap}>
        <svg viewBox={`-2 0 ${W + 4} ${H}`} width="100%" style={{ maxWidth: 480, overflow: 'hidden' }} role="img"
          aria-label={lang === 'en' ? `${numerals(digits, lang)} (${reading})` : `${numerals(digits, lang)}（${reading}）`}>
          {Array.from({ length: cols }, (_, place) => {
            const x = xOf(place);
            const label = large ? group.cols[place % group.size] : SMALL_HEAD[lang][cols - 1 - place];
            return <g key={place}>
              <rect x={x} y={top} width={colW} height={rowH} className={f.sLine} />
              <text x={x + colW / 2} y={top - 5} textAnchor="middle" className={f.tMuted} style={{ fontSize: large ? 9 : 11 }}>{label}</text>
            </g>;
          })}
          {large && Array.from({ length: Math.ceil(cols / group.size) }, (_, g) => {
            const hi = Math.min(cols - 1, (g + 1) * group.size - 1), lo = g * group.size;
            const x0 = xOf(hi), x1 = xOf(lo) + colW;
            return <g key={g}>
              <text x={(x0 + x1) / 2} y={11} textAnchor="middle" className={f.tText} style={{ fontSize: 11, fontWeight: 700 }}>{group.names[g]}</text>
              {g > 0 && <line x1={x1} x2={x1} y1={2} y2={top + rowH} className={flash === g ? f.sAccent : f.sText} strokeWidth={flash === g ? 5 : 2}
                style={{ transition: reduced ? undefined : 'stroke-width .2s' }} />}
            </g>;
          })}
          {!large && <line x1={xOf(3)} x2={xOf(3)} y1={top} y2={top + rowH} className={f.sText} strokeWidth={2} />}
          {[...cells.map((c, i) => ({ c, place: n - 1 - i, out: false })), ...(leaving ? [{ c: leaving, place: -1, out: true }] : [])].map(({ c, place, out }) => {
            const zero = c.d === '0';
            return <text key={c.key} x={0} y={top + rowH / 2 + fontSize * 0.36} textAnchor="middle"
              className={zero ? f.tMuted : f.tAccent} style={{ fontSize, opacity: out ? 0 : zero ? 0.55 : 1, transform: `translateX(${xOf(place) + colW / 2}px)`,
                transition: reduced ? undefined : 'transform .4s ease, opacity .4s ease' }}>{c.d}</text>;
          })}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big} style={{ overflowWrap: 'anywhere' }}>{numerals(digits, lang)}</span>
        <span className={f.line}>{reading}</span>
        {said && <span className={f.line}>{said}</span>}
        {!canUp2 && <span className={f.warnLine}>{large ? t('fullLarge') : t('full')}</span>}
        {!canDown && digits !== '0' && <span className={f.warnLine}>{t('notZero')}</span>}
      </p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={!canUp1} onClick={() => apply(1)}>{t('x10')}</button>
        <button type="button" className={f.button} disabled={!canUp2} onClick={() => apply(2)}>{t('x100')}</button>
        <button type="button" className={f.button} disabled={!canDown} onClick={() => apply(-1)}>{t('d10')}</button>
        <button type="button" className={f.button} onClick={() => load(start)}>{t('reset')}</button>
      </div>
    </Card>
  );
}

export const demos: LessonDemos = {
  'shift-table': () => <ShiftTable />,
  'shift-table:large': () => <ShiftTable large />,
};
