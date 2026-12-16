import { useId, useState, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { P_VALUES, dec, distribution, orders, repeated, type PKey } from './independent-math';

// combinatorics/independent's demo. paths (step 3): all 2^n orders of n trials as small cards (○ happens, × not), the
// ones with exactly r ○ coloured (there are nCr), the chance of one order p^r(1 − p)^(n − r), the chance of exactly r,
// and the whole distribution as bars.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
const BADGE = { ja: '動かして体感', en: 'Try it', zh: '动手试试' };
function Card({ lang, title, children }: { lang: Lang; title: string; children: ReactNode }) {
  return <section className={demoStyles.card} aria-label={title}>
    <div className={demoStyles.head}><span className={demoStyles.badge}>{BADGE[lang]}</span><h3>{title}</h3></div>
    {children}
  </section>;
}

const SUB = '₀₁₂₃₄₅₆₇₈₉', SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sub = (k: number) => String(k).split('').map(c => SUB[Number(c)]).join('');
const sup = (k: number) => String(k).split('').map(c => SUP[Number(c)]).join('');
const nCr = (n: number, r: number) => `${sub(n)}C${sub(r)}`;

const T = {
  title: { ja: 'n 回のうち r 回起こる並びを数える', en: 'Count the orders with exactly r of n', zh: '数一数 n 次中恰好发生 r 次的顺序' },
  n: { ja: 'くり返す回数 n', en: 'Trials n', zh: '重复次数 n' },
  r: { ja: '起こる回数 r', en: 'Times it happens r', zh: '发生次数 r' },
  p: { ja: '1回の確率 p', en: 'Chance each time p', zh: '每次的概率 p' },
  pLabels: { half: { ja: '1/2（硬貨の表）', en: '1/2 (heads)', zh: '1/2（硬币正面）' }, p03: { ja: '0.3', en: '0.3', zh: '0.3' }, p08: { ja: '0.8（成功率）', en: '0.8 (success rate)', zh: '0.8（成功率）' } } as Record<PKey, Record<Lang, string>>,
  colored: (lang: Lang, c: number, s: string) => ({ ja: `色のついた並び：${c} 個 = ${s}`, en: `Coloured orders: ${c} = ${s}`, zh: `带颜色的顺序：${c} 种 = ${s}` })[lang],
  one: { ja: '1つの並びの確率', en: 'Chance of one order', zh: '一种顺序的概率' },
  exact: (lang: Lang, r: number) => ({ ja: `ちょうど ${r} 回の確率`, en: `Chance of exactly ${r}`, zh: `恰好 ${r} 次的概率` })[lang],
  legend: { ja: '○ は起こる、× は起こらない', en: '○ happens, × does not', zh: '○ 表示发生，× 表示不发生' },
  bars: { ja: 'r ごとの確率', en: 'Chance for each r', zh: '每个 r 的概率' },
};

const CW = 38, CH = 16, GAP = 4;

function Paths() {
  const lang = useLang();
  const sliderId = useId();
  const [n, setN] = useState(4);
  const [r, setR] = useState(2);
  const [p, setP] = useState<PKey>('p08');
  const all = orders(n);
  const cols = n <= 4 ? 4 : 8;
  const rows = Math.ceil(all.length / cols);
  const gridW = cols * CW + (cols - 1) * GAP, gridH = rows * CH + (rows - 1) * GAP;
  const res = repeated(n, r, p);
  const dist = distribution(n, p);
  const sep = lang === 'en' ? ': ' : '：';
  const q = P_VALUES[p];

  // The texts of the two probability lines.
  let oneText: string, exactText: string;
  if (p === 'half') {
    const den = 2 ** n, [tn, td] = res.totalFrac!;
    oneText = `(1/2)${sup(r)} × (1/2)${sup(n - r)} = 1/${den}`;
    const raw = `${res.c}/${den}`, reduced = td === 1 ? `${tn}` : `${tn}/${td}`;
    const chain = [`${res.c} × 1/${den}`, raw];
    if (reduced !== raw) chain.push(reduced);
    const exact = Math.abs(Number(dec(res.total, 4)) - res.total) < 1e-12;
    exactText = `${chain.join(' = ')} ${exact ? '=' : '≈'} ${dec(res.total, 4)}`;
  } else {
    const a = String(q), b = String(Math.round((1 - q) * 10) / 10);
    const oneExact = Math.abs(Number(dec(res.one, 4)) - res.one) < 1e-12;
    const totalExact = Math.abs(Number(dec(res.total, 4)) - res.total) < 1e-12;
    oneText = `${a}${sup(r)} × ${b}${sup(n - r)} ${oneExact ? '=' : '≈'} ${dec(res.one, 4)}`;
    exactText = `${res.c} × ${dec(res.one, 4)} ${oneExact && totalExact ? '=' : '≈'} ${dec(res.total, 4)}`;
  }

  // Bars for r = 0..n, 0 to 1.
  const BW = 320, BH = 120, BL = 34, top = 18;
  const slot = (BW - BL) / (n + 1);
  const Y = (v: number) => top + BH - v * BH;

  return (
    <Card lang={lang} title={T.title[lang]}>
      <div className={f.svgWrap}>
        <svg width="100%" viewBox={`0 0 ${gridW} ${gridH}`} style={{ maxWidth: gridW }} role="img"
          aria-label={`${T.colored(lang, res.c, nCr(n, r))}`}>
          {all.map((o, k) => {
            const x = (k % cols) * (CW + GAP), y = Math.floor(k / cols) * (CH + GAP);
            const on = o.filter(Boolean).length === r;
            const x0 = x + (CW - o.length * 6) / 2;
            return <g key={k}>
              <rect x={x} y={y} width={CW} height={CH} rx={3}
                style={{ fill: on ? 'var(--accent)' : 'transparent', fillOpacity: on ? 0.3 : 1, stroke: on ? 'var(--accent)' : 'var(--line)', strokeWidth: on ? 1.5 : 1 }} />
              {o.map((h, i) => h
                ? <circle key={i} cx={x0 + i * 6 + 3} cy={y + CH / 2} r={2.3} fill="none" className={f.sText} strokeWidth={1.1} />
                : <path key={i} d={`M ${x0 + i * 6 + 1} ${y + CH / 2 - 2} l 4 4 m 0 -4 l -4 4`} className={f.sMuted} strokeWidth={1.1} />)}
            </g>;
          })}
        </svg>
      </div>
      <p className={f.readout}>{T.legend[lang]}</p>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>{T.colored(lang, res.c, nCr(n, r))}</span>
        <span className={f.line}>{T.one[lang]}{sep}p{sup(r)} × (1 − p){sup(n - r)} = {oneText}</span>
        <span className={f.big} style={{ fontSize: '1rem' }}>{T.exact(lang, r)}{sep}{exactText}</span>
      </p>
      <div className={f.svgWrap}>
        <svg width="100%" viewBox={`0 0 ${BW} ${BH + top + 30}`} style={{ maxWidth: BW }} role="img"
          aria-label={`${T.bars[lang]}: ${dist.map((v, k) => `r = ${k}: ${dec(v, 3)}`).join(', ')}`}>
          {[0, 0.2, 0.4, 0.6, 0.8, 1].map(t => <g key={t}>
            <line x1={BL} x2={BW} y1={Y(t)} y2={Y(t)} className={f.sLine} strokeWidth={0.5} />
            <text x={BL - 4} y={Y(t) + 4} textAnchor="end" className={f.tMuted} style={{ fontSize: 10 }}>{t === 0 || t === 1 ? t : t.toFixed(1)}</text>
          </g>)}
          {dist.map((v, k) => {
            const x = BL + k * slot + slot * 0.15, w = slot * 0.7, on = k === r;
            return <g key={k}>
              <rect x={x} y={Y(v)} width={w} height={top + BH - Y(v)} style={{ fill: on ? 'var(--accent)' : 'var(--muted)', fillOpacity: on ? 0.75 : 0.35 }} />
              <text x={x + w / 2} y={Y(v) - 3} textAnchor="middle" className={on ? f.tAccent : f.tMuted} style={{ fontSize: n >= 6 ? 8 : 10, fontWeight: on ? 700 : 400 }}>{dec(v, 3)}</text>
              <text x={x + w / 2} y={top + BH + 14} textAnchor="middle" className={on ? f.tAccent : f.tMuted} style={{ fontSize: 11 }}>{k}</text>
            </g>;
          })}
          <line x1={BL} x2={BW} y1={top + BH} y2={top + BH} className={f.sText} />
          <text x={BW} y={top + BH + 24} textAnchor="end" className={f.tMuted} style={{ fontSize: 10 }}>r</text>
        </svg>
      </div>
      <div className={f.row} role="group" aria-label={T.n[lang]}>
        <span>{T.n[lang]}</span>
        {[2, 3, 4, 5, 6].map(k => <button key={k} type="button" className={f.button} aria-pressed={n === k}
          onClick={() => { setN(k); setR(v => Math.min(v, k)); }}>{k}</button>)}
      </div>
      <div className={f.slider}>
        <label htmlFor={sliderId}>{T.r[lang]} = <b>{r}</b></label>
        <input id={sliderId} type="range" min={0} max={n} step={1} value={r} onChange={e => setR(Number(e.target.value))} />
      </div>
      <div className={f.row} role="group" aria-label={T.p[lang]}>
        <span>{T.p[lang]}</span>
        {(['half', 'p03', 'p08'] as const).map(k => <button key={k} type="button" className={f.button} aria-pressed={p === k} onClick={() => setP(k)}>{T.pLabels[k][lang]}</button>)}
      </div>
    </Card>
  );
}

export const demos: LessonDemos = {
  'paths': () => <Paths />,
};
