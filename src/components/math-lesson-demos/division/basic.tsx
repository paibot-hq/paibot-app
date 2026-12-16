import { useState } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f, useReducedMotion } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { placeOf, refit, type Scene } from './basic-math';

// division/basic's demo. share-group (step 0): n candies (●) and b. "Share" deals one to each of b plates per press (the
// amount for one person); "Same number each" takes b at a time onto a new plate (how many people). The candies slide from
// the pile onto the plates.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
// − and ＋ that stop at the bounds (so a button is disabled there, which DemoStepper's are not).
function Pm({ label, text, canDec, canInc, onDec, onInc }: { label: string; text: string; canDec: boolean; canInc: boolean; onDec: () => void; onInc: () => void }) {
  const lang = useLang();
  const less = { ja: `${label}を減らす`, en: `Decrease ${label}`, zh: `减少${label}` }[lang];
  const more = { ja: `${label}を増やす`, en: `Increase ${label}`, zh: `增加${label}` }[lang];
  return <div className={f.row} style={{ alignItems: 'center', flexWrap: 'nowrap' }}>
    <span style={{ flex: 1, fontSize: '.92rem' }}>{label} <b style={{ fontVariantNumeric: 'tabular-nums' }}>{text}</b></span>
    <button type="button" className={f.button} aria-label={less} disabled={!canDec} onClick={onDec}>−</button>
    <button type="button" className={f.button} aria-label={more} disabled={!canInc} onClick={onInc}>+</button>
  </div>;
}

const T = {
  title: { ja: '同じ数ずつ分ける', en: 'Sharing equally', zh: '平均分' },
  share: { ja: '分ける（1人分）', en: 'Share (for one person)', zh: '分（每人几个）' },
  group: { ja: '同じ数ずつ（何人分）', en: 'Same number each (how many people)', zh: '每份同样多（分给几人）' },
  n: { ja: 'わられる数', en: 'Dividend', zh: '被除数' },
  b: { ja: 'わる数', en: 'Divisor', zh: '除数' },
  dealOne: { ja: '1 こずつ配る', en: 'Hand out 1 each', zh: '每人发 1 个' },
  all: { ja: '全部配る', en: 'Hand out all', zh: '全部分完' },
  allTake: { ja: '全部とる', en: 'Take all', zh: '全部拿完' },
  one: { ja: '1 でわると、商はわられる数のまま', en: 'Dividing by 1 leaves the quotient equal to the dividend', zh: '除以 1，商就是被除数本身' },
};

// Before the first press "nothing handed out yet (12)"; then "handed out 2 times: 6 left".
function progress(lang: Lang, scene: Scene, rounds: number, n: number, left: number) {
  const times = rounds === 1 ? 'once' : rounds === 2 ? 'twice' : `${rounds} times`;
  if (scene === 'share') return rounds === 0
    ? { ja: `まだ配っていません（${n} こ）`, en: `Nothing handed out yet (${n} in all)`, zh: `还没有分（一共 ${n} 个）` }[lang]
    : { ja: `${rounds} 回配りました：のこり ${left} こ`, en: `Handed out ${times}: ${left} left`, zh: `分了 ${rounds} 次，还剩 ${left} 个` }[lang];
  return rounds === 0
    ? { ja: `まだとっていません（${n} こ）`, en: `Nothing taken yet (${n} in all)`, zh: `还没有拿（一共 ${n} 个）` }[lang]
    : { ja: `${rounds} 回とりました：のこり ${left} こ`, en: `Taken ${times}: ${left} left`, zh: `拿了 ${rounds} 次，还剩 ${left} 个` }[lang];
}

const DOT = 14, PITCH = 17, PER_ROW = 18, PLATE_W = 100, PLATE_GAP = 8, PLATE_H = 110, W = 3 * PLATE_W + 2 * PLATE_GAP;

function ShareGroup() {
  const lang = useLang();
  const reduced = useReducedMotion();
  const [scene, setScene] = useState<Scene>('share');
  const [b, setB] = useState(3), [n, setN] = useState(12);
  const [rounds, setRounds] = useState(0);
  const k = n / b;
  const t = (key: keyof typeof T) => T[key][lang];
  const reset = () => setRounds(0);
  const plates = scene === 'share' ? b : Math.max(rounds, 0);
  const poolRows = Math.ceil(n / PER_ROW), poolH = poolRows * PITCH + 6;
  const plateRows = Math.max(1, Math.ceil((scene === 'share' ? b : Math.max(1, rounds)) / 3));
  const H = poolH + plateRows * PLATE_H;
  const plateXY = (p: number) => ({ x: (p % 3) * (PLATE_W + PLATE_GAP), y: poolH + Math.floor(p / 3) * PLATE_H });
  const done = rounds >= k;

  const dots = Array.from({ length: n }, (_, i) => {
    const at = placeOf(i, n, b, scene);
    let x: number, y: number;
    if (at.round < rounds) {
      const p = plateXY(at.plate);
      x = p.x + PLATE_W / 2 + ((at.slot % 3) - 1) * 20;
      y = p.y + 40 + (Math.floor(at.slot / 3) - 1) * 20 + 8;
    } else {
      x = (i % PER_ROW) * PITCH + DOT / 2 + (W - PER_ROW * PITCH) / 2;
      y = Math.floor(i / PER_ROW) * PITCH + DOT / 2 + 2;
    }
    return <circle key={i} cx={0} cy={0} r={DOT / 2} className={f.fAccent}
      style={{ transform: `translate(${x}px, ${y}px)`, transition: reduced ? undefined : 'transform .45s ease' }} />;
  });

  const say = done
    ? (scene === 'share'
      ? { ja: [`${n} ÷ ${b} = ${k}（1 人分は ${k} こ）`, `確かめ：${k} × ${b} = ${n}`], en: [`${n} ÷ ${b} = ${k} (${k} for each person)`, `Check: ${k} × ${b} = ${n}`], zh: [`${n} ÷ ${b} = ${k}（每人 ${k} 个）`, `验算: ${k} × ${b} = ${n}`] }
      : { ja: [`${n} ÷ ${b} = ${k}（${k} 人に分けられる）`, `確かめ：${b} × ${k} = ${n}`], en: [`${n} ÷ ${b} = ${k} (enough for ${k} people)`, `Check: ${b} × ${k} = ${n}`], zh: [`${n} ÷ ${b} = ${k}（可以分给 ${k} 人）`, `验算: ${b} × ${k} = ${n}`] })[lang]
    : [progress(lang, scene, rounds, n, n - rounds * b)];
  const takeLabel = { ja: `${b} こずつとる`, en: `Take ${b}`, zh: `每次拿 ${b} 个` }[lang];

  return (
    <DemoCard title={t('title')}>
      <div className={f.row} role="group">
        <button type="button" className={f.button} aria-pressed={scene === 'share'} onClick={() => { setScene('share'); reset(); }}>{t('share')}</button>
        <button type="button" className={f.button} aria-pressed={scene === 'group'} onClick={() => { setScene('group'); reset(); }}>{t('group')}</button>
      </div>
      <div className={f.svgWrap}>
        <svg viewBox={`-2 0 ${W + 4} ${H}`} width="100%" style={{ maxWidth: 400 }} role="img" aria-label={say.join('. ')}>
          {Array.from({ length: plates }, (_, p) => {
            const at = plateXY(p);
            return <ellipse key={p} cx={at.x + PLATE_W / 2} cy={at.y + 48} rx={PLATE_W / 2 - 2} ry={42} className={f.sMuted} strokeWidth={1.5} style={{ fill: 'var(--line)', fillOpacity: 0.25 }} />;
          })}
          {dots}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        {say.map((s, i) => <span key={i} className={i ? f.line : f.big}>{s}</span>)}
        {b === 1 && <span className={f.line}>{t('one')}</span>}
      </p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={done} onClick={() => setRounds(rounds + 1)}>{scene === 'share' ? t('dealOne') : takeLabel}</button>
        <button type="button" className={f.button} disabled={done} onClick={() => setRounds(k)}>{scene === 'share' ? t('all') : t('allTake')}</button>
      </div>
      <Pm label={t('n')} text={String(n)} canDec={n - b >= b} canInc={n + b <= 9 * b} onDec={() => { setN(n - b); reset(); }} onInc={() => { setN(n + b); reset(); }} />
      <Pm label={t('b')} text={String(b)} canDec={b > 1} canInc={b < 9} onDec={() => { setN(refit(n, b, b - 1)); setB(b - 1); reset(); }}
        onInc={() => { setN(refit(n, b, b + 1)); setB(b + 1); reset(); }} />
      <div className={f.row}>
        {[[30, 5], [16, 8]].map(([x, y]) => <button key={x} type="button" className={f.button} aria-pressed={n === x && b === y}
          onClick={() => { setN(x); setB(y); reset(); }}>{x} ÷ {y}</button>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'share-group': ShareGroup,
};
