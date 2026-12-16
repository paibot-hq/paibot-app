import { useEffect, useRef, useState } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f, useReducedMotion } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { addOne, addTen, blocksOf, countOf, removeOne, settle, type Blocks, type Step } from './to-100-math';

// place-value/to-100's demo. bundle (step 0): ten-rods on the left and loose blocks on the right; when there are 10 loose
// blocks they slide into one rod (0.5 s), and taking one away with no loose block first breaks a rod into 10.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const T = {
  title: { ja: '10 こ集まったら、1本のまとまりに', en: 'When 10 are collected, they make one group', zh: '满 10 个就合成一条' },
  add1: { ja: '1 こ ふやす', en: 'Add 1', zh: '增加 1 个' },
  sub1: { ja: '1 こ へらす', en: 'Take 1 away', zh: '减少 1 个' },
  add10: { ja: '10 こ ふやす', en: 'Add 10', zh: '增加 10 个' },
  tens: { ja: '10 のまとまり', en: 'groups of ten', zh: '10 个一组' },
  ones: { ja: 'ばら', en: 'ones', zh: '零散的' },
};

function lines(n: number, lang: Lang): [string, string, string] {
  const t = Math.floor(n / 10), o = n % 10;
  if (n === 100) return {
    ja: ['10 のまとまり 10 こ、ばら 0 こ', '百の位 1、十の位 0、一の位 0', '数字で 100'],
    en: ['10 groups of ten, 0 ones', 'hundreds place 1, tens place 0, ones place 0', 'As a number: 100'],
    zh: ['10 个一组的有 10 组，零散的 0 个', '百位 1，十位 0，个位 0', '写成数: 100'],
  }[lang] as [string, string, string];
  if (n === 0) return {
    ja: ['0（なにもない）', '十の位 なし、一の位 0', '数字で 0'],
    en: ['0 (nothing at all)', 'tens place: none, ones place 0', 'As a number: 0'],
    zh: ['0（什么也没有）', '十位 没有，个位 0', '写成数: 0'],
  }[lang] as [string, string, string];
  const onesJa = o === 0 ? 'ばら 0 こ（一の位は 0）' : `ばら ${o} こ`;
  const onesEn = o === 0 ? '0 ones (the ones digit is 0)' : `${o} one${o === 1 ? '' : 's'}`;
  const onesZh = o === 0 ? '零散的 0 个（个位是 0）' : `零散的 ${o} 个`;
  return {
    ja: [`10 のまとまり ${t} つ、${onesJa}`, `十の位 ${t === 0 ? 'なし' : t}、一の位 ${o}`, `数字で ${n}`],
    en: [`${t} group${t === 1 ? '' : 's'} of ten, ${onesEn}`, `tens place ${t === 0 ? 'none' : t}, ones place ${o}`, `As a number: ${n}`],
    zh: [`10 个一组的有 ${t} 组，${onesZh}`, `十位 ${t === 0 ? '没有' : t}，个位 ${o}`, `写成数: ${n}`],
  }[lang] as [string, string, string];
}

// The figure: rods 20 px wide, 6 px apart, a block 15 px tall in a rod; a loose block is the same 20 × 15 block, 2 across
// and up to 5 high, 16 px right of the rods, from the bottom. A 1 px gap between blocks (and each block's own outline)
// shows that a rod is 10 blocks. Every block is one rect moved (and resized) by a CSS transform, so that bundling slides it.
const ROD_W = 20, ROD_GAP = 6, CELL_H = 15, LOOSE_GAP = 4, TOP = 8, W = 340, H = 10 * CELL_H + TOP * 2;
const looseLeft = (blocks: Blocks) => Math.max(blocks.rods.length, 1) * (ROD_W + ROD_GAP) - ROD_GAP + 16;
function placeOf(blocks: Blocks, key: string) {
  for (let r = 0; r < blocks.rods.length; r++) {
    const k = blocks.rods[r].indexOf(key);
    if (k >= 0) return { x: r * (ROD_W + ROD_GAP), y: TOP + (9 - k) * CELL_H + 0.5, w: ROD_W, h: CELL_H - 1 };
  }
  const i = blocks.loose.indexOf(key);
  return { x: looseLeft(blocks) + (i % 2) * (ROD_W + ROD_GAP), y: TOP + 9 * CELL_H - Math.floor(i / 2) * (CELL_H + LOOSE_GAP) + 0.5, w: ROD_W, h: CELL_H - 1 };
}
// About how wide a 12 px caption is (a CJK character 12 px, any other 6.6 px).
const textWidth = (text: string) => [...text].reduce((w, ch) => w + (/[\u3000-\u9fff]/.test(ch) ? 12 : 6.6), 0);

function Bundle() {
  const lang = useLang();
  const reduced = useReducedMotion();
  const [blocks, setBlocks] = useState<Blocks>(() => blocksOf(18));
  const [n, setN] = useState(18);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // Each press first finishes what is still moving, then shows the new state; a bundle or a break-up settles 0.5 s later.
  const act = (op: (b: Blocks) => Step) => {
    clearTimeout(timer.current);
    const next = op(settle(blocks, n));
    const target = countOf(next.final);
    setN(target);
    setBlocks(next.shown);
    if (next.shown !== next.final) {
      if (reduced) setBlocks(next.final);
      else timer.current = setTimeout(() => setBlocks(next.final), 500);
    }
  };
  const keys = [...blocks.rods.flat(), ...blocks.loose];
  const [l1, l2, l3] = lines(n, lang);
  const t = (k: keyof typeof T) => T[k][lang];
  // Each caption under its own blocks: "groups of ten" from the left edge, "ones" centred under the loose blocks (or on
  // a second line when the two would touch); none under nothing.
  const captions: { text: string; x: number; y: number; anchor: 'start' | 'middle' }[] = [];
  const tensEnd = blocks.rods.length ? textWidth(t('tens')) : -Infinity;
  if (blocks.rods.length) captions.push({ text: t('tens'), x: 0, y: H + 14, anchor: 'start' });
  if (blocks.loose.length) {
    const mid = looseLeft(blocks) + (blocks.loose.length > 1 ? ROD_W + ROD_GAP / 2 : ROD_W / 2), half = textWidth(t('ones')) / 2;
    captions.push({ text: t('ones'), x: Math.min(W - 8 - half, mid), y: mid - half < tensEnd + 8 ? H + 30 : H + 14, anchor: 'middle' });
  }
  return (
    <DemoCard title={t('title')}>
      <div className={f.svgWrap}>
        <svg viewBox={`-4 0 ${W} ${H + 38}`} width="100%" style={{ maxWidth: 420 }} role="img" aria-label={l1}>
          {n === 100 && <rect x={-3} y={2} width={10 * (ROD_W + ROD_GAP) - ROD_GAP + 6} height={H - 4} rx={4} className={f.sAccent} strokeWidth={2} />}
          {keys.map(key => {
            const p = placeOf(blocks, key);
            return <rect key={key} x={0} y={0} width={1} height={1} vectorEffect="non-scaling-stroke"
              style={{ fill: 'var(--accent)', fillOpacity: 0.35, stroke: 'var(--accent)', strokeWidth: 1.5, transform: `translate(${p.x}px, ${p.y}px) scale(${p.w}, ${p.h})`, transition: reduced ? undefined : 'transform .45s ease' }} />;
          })}
          {captions.map(c => <text key={c.text} x={c.x} y={c.y} textAnchor={c.anchor} className={f.tMuted}>{c.text}</text>)}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{l3}</span>
        <span className={f.line}>{l1}</span>
        <span className={f.line}>{l2}</span>
        {n === 100 && <span className={f.line}>{{ ja: '100（10 のまとまりが 10 こ）', en: '100 (10 groups of ten)', zh: '100（10 个一组的有 10 组）' }[lang]}</span>}
      </p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={n >= 100} onClick={() => act(addOne)}>{t('add1')}</button>
        <button type="button" className={f.button} disabled={n <= 0} onClick={() => act(removeOne)}>{t('sub1')}</button>
        <button type="button" className={f.button} disabled={n >= 91} onClick={() => act(addTen)}>{t('add10')}</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'bundle': Bundle,
};
