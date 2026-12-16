import { useState, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles as ds, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import MathText from '../../math-text';
import type { LessonDemos } from '../index';
import { canMerge, canSplit, lowest, pushChain } from './simplify-math';

// fraction/simplify's demo. regroup (step 0): a strip cut into b equal parts, a of them shaded; a thick line marks where
// the shading ends. "Cut finer" ×2, ×3 and "Regroup" ÷2, ÷3, ÷5, ÷7 change the cuts, never that line.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
const BADGE = { ja: '動かして体感', en: 'Try it', zh: '动手试试' };
function Card({ lang, title, children }: { lang: Lang; title: string; children: ReactNode }) {
  return <section className={ds.card} aria-label={title}>
    <div className={ds.head}><span className={ds.badge}>{BADGE[lang]}</span><h3>{title}</h3></div>{children}
  </section>;
}

const T = {
  title: { ja: '切り方を変えても、色の長さは同じ', en: 'Changing the cuts does not change the shaded length', zh: '改变剪法，涂色的长度不变' },
  split: { ja: '細かく切る', en: 'Cut finer', zh: '剪得更细' },
  merge: { ja: 'まとめる', en: 'Regroup', zh: '合并' },
  cannot: { ja: '分子と分母の両方をわりきれないので、まとめられません', en: 'This number does not divide both the numerator and the denominator, so the parts cannot be regrouped', zh: '这个数不能同时整除分子和分母，所以不能合并' },
  tooFine: { ja: '分母が 24 をこえるので、これ以上細かく切りません', en: 'The denominator would go past 24, so this demo cuts no finer', zh: '分母会超过 24，这里不再剪得更细' },
  lowest: { ja: 'これ以上約分できません', en: 'This cannot be simplified any further', zh: '不能再约分了' },
  all: { ja: '全部に色＝1', en: 'All of it is shaded = 1', zh: '全部涂色＝1' },
  start: { ja: 'はじめの分数', en: 'Start from', zh: '开始的分数' },
};

const PRESETS: [number, number][] = [[1, 2], [6, 16], [5, 20], [7, 21]];
const W = 300, H = 48;

function Regroup() {
  const lang = useLang();
  const [[a, b], setFrac] = useState<[number, number]>([1, 2]);
  const [chain, setChain] = useState<[number, number][]>([[1, 2]]);
  const [note, setNote] = useState('');
  const t = (k: keyof typeof T) => T[k][lang];
  const load = (p: [number, number]) => { setFrac(p); setChain([p]); setNote(''); };
  const go = (next: [number, number]) => { setFrac(next); setChain(pushChain(chain, next)); setNote(''); };
  const split = (k: number) => (canSplit(b, k) ? go([a * k, b * k]) : setNote(t('tooFine')));
  const merge = (k: number) => (canMerge(a, b, k) ? go([a / k, b / k]) : setNote(t('cannot')));
  const part = W / b, edge = a * part;
  const chainTex = chain.map(([n, d]) => `\\frac{${n}}{${d}}`).join(' = ');
  const faint = (on: boolean) => ({ opacity: on ? 1 : 0.45 });
  return (
    <Card lang={lang} title={t('title')}>
      <div className={f.svgWrap}>
        <svg viewBox={`-4 -4 ${W + 8} ${H + 30}`} width="100%" style={{ maxWidth: 480 }} role="img" aria-label={`${a}/${b}`}>
          <rect x={0} y={0} width={edge} height={H} className={f.fSoft} style={{ fillOpacity: 0.35 }} />
          {Array.from({ length: b - 1 }, (_, i) => <line key={`${b}-${i}`} x1={(i + 1) * part} x2={(i + 1) * part} y1={0} y2={H} className={f.sMuted} />)}
          <rect x={0} y={0} width={W} height={H} className={f.sText} strokeWidth={1.5} />
          <line x1={edge} x2={edge} y1={-4} y2={H + 4} className={f.sAccent} strokeWidth={4} />
          <text x={0} y={H + 18} className={f.tMuted}>0</text>
          <text x={W} y={H + 18} textAnchor="end" className={f.tMuted}>1</text>
          {b <= 12 && Array.from({ length: a }, (_, i) => <text key={i} x={(i + 0.5) * part} y={H / 2 + 5} textAnchor="middle" className={f.tText}>{i + 1}</text>)}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}><MathText text={`$${chainTex}$`} /></span>
        {a === b && <span className={f.line}>{t('all')}</span>}
        {lowest(a, b) && a !== b && <span className={f.line}>{t('lowest')}</span>}
        {note && <span className={f.warnLine}>{note}</span>}
      </p>
      <div className={f.row}>
        {[2, 3].map(k => <button key={k} type="button" className={f.button} aria-disabled={!canSplit(b, k)} style={faint(canSplit(b, k))}
          onClick={() => split(k)}>{t('split')} ×{k}</button>)}
      </div>
      <div className={f.row}>
        {[2, 3, 5, 7].map(k => <button key={k} type="button" className={f.button} aria-disabled={!canMerge(a, b, k)} style={faint(canMerge(a, b, k))}
          onClick={() => merge(k)}>{t('merge')} ÷{k}</button>)}
      </div>
      <div className={f.row} role="group" aria-label={t('start')}>
        {PRESETS.map(p => <button key={p.join('/')} type="button" className={f.button} aria-pressed={chain.length === 1 && a === p[0] && b === p[1]}
          onClick={() => load(p)}><MathText text={`$\\frac{${p[0]}}{${p[1]}}$`} /></button>)}
      </div>
    </Card>
  );
}

export const demos: LessonDemos = {
  'regroup': Regroup,
};
