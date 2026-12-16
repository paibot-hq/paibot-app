import { useMemo, useState } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { COLS, ROWS, TOTAL, bin, box, draw, redEstimate, seeded, totalEstimate } from './population-sample-math';

// sampling/population-sample's demos: a box of 1000 beads, n drawn at a time, and each draw's estimate piled up over a
// number line. bead-box (step 3): 300 red, the reds in the box estimated from the sample's proportion, mixed or taken
// from the top unmixed. bead-box:count (sampling/estimate step 3): 100 red in a box of unknown size, its total
// estimated as 100 × n ÷ (reds drawn).

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const APPROX = { ja: '≒', en: '≈', zh: '≈' };
const T = {
  title: { ja: '標本の割合から、箱の赤玉の数を見積もる', en: 'Estimate the red beads in the box from a sample', zh: '由样本的比例估计箱中红球的个数' },
  countTitle: { ja: '赤玉 100 個から、箱の玉の総数を推定する', en: 'Estimate the beads in the box from 100 red ones', zh: '由 100 个红球估计箱中球的总数' },
  mixed: { ja: 'よく混ぜて取る', en: 'Mix well, then draw', zh: '充分混合后取' },
  top: { ja: '混ぜずに上から取る', en: 'Take from the top, unmixed', zh: '不混合，从上面取' },
  n: (lang: Lang, n: number) => ({ ja: `${n} 個`, en: `${n} beads`, zh: `${n} 个` })[lang],
  once: { ja: '1回取り出す', en: 'Draw once', zh: '取一次' },
  twenty: { ja: '20回取り出す', en: 'Draw 20 times', zh: '取 20 次' },
  reset: { ja: 'リセット', en: 'Reset', zh: '重置' },
  reveal: { ja: '答えを見る', en: 'Show the answer', zh: '看答案' },
  limit: { ja: '上限の 200 回です', en: 'That is the limit of 200 draws', zh: '已达到上限 200 次' },
  runs: (lang: Lang, k: number) => ({ ja: `${k} 回`, en: `${k} draws`, zh: `${k} 次` })[lang],
  ratio: (lang: Lang, red: number, n: number, p: string, est: string, approx: boolean) => ({
    ja: `赤 ${red} 個 / ${n} 個 → 割合 ${p} → 箱の赤はおよそ 1000 × ${p} ${approx ? '≒' : '='} ${est} 個`,
    en: `${red} red of ${n} → proportion ${p} → reds in the box about 1000 × ${p} ${approx ? '≈' : '='} ${est}`,
    zh: `红 ${red} 个 / ${n} 个 → 比例 ${p} → 箱中红球约 1000 × ${p} ${approx ? '≈' : '='} ${est} 个`,
  })[lang],
  total: (lang: Lang, red: number, n: number, est: number) => {
    const eq = (100 * n) % red === 0 ? '=' : APPROX[lang];
    return ({
      ja: `赤 ${red} 個 / ${n} 個 → 総数はおよそ 100 × ${n} ÷ ${red} ${eq} ${est} 個`,
      en: `${red} red of ${n} → total about 100 × ${n} ÷ ${red} ${eq} ${est}`,
      zh: `红 ${red} 个 / ${n} 个 → 总数约 100 × ${n} ÷ ${red} ${eq} ${est} 个`,
    })[lang];
  },
  zero: (lang: Lang, n: number) => ({ ja: `赤 0 個 / ${n} 個 → 赤が 0 個なので、この式では推定できません`, en: `0 red of ${n} → with no red, this formula cannot estimate`, zh: `红 0 个 / ${n} 个 → 红球为 0 个，无法用这个式子估计` })[lang],
  failed: (lang: Lang, k: number) => ({ ja: `推定できなかった回数：${k} 回`, en: `Draws that could not estimate: ${k}`, zh: `无法估计的次数: ${k} 次` })[lang],
  actual: (lang: Lang, v: number) => ({ ja: `実際 ${v} 個`, en: `Actual ${v}`, zh: `实际 ${v} 个` })[lang],
  boxTotal: (lang: Lang, v: string) => ({ ja: `箱の玉：赤 100 個、総数 ${v}`, en: `Box: 100 red, ${v} in all`, zh: `箱中: 红球 100 个，总数 ${v}` })[lang],
  boxRed: { ja: '箱の玉：赤 300 個、白 700 個、合わせて 1000 個', en: 'Box: 300 red, 700 white, 1000 in all', zh: '箱中: 红球 300 个，白球 700 个，共 1000 个' },
  over: { ja: '3000 個より多い', en: 'over 3000', zh: '多于 3000 个' },
  plotRed: { ja: '1回ごとの見積もり（箱の赤の個数）', en: 'Each draw\'s estimate (reds in the box)', zh: '每次的估计值（箱中红球个数）' },
  plotTotal: { ja: '1回ごとの推定値（箱の玉の総数）', en: 'Each draw\'s estimate (beads in the box)', zh: '每次的估计值（箱中球的总数）' },
};

// The proportion as a short decimal: two places, three when it needs them (n = 200).
const prop = (red: number, n: number) => { const v = red / n; const s = v.toFixed(3); return s.endsWith('0') ? v.toFixed(2) : s; };

const W = 360, BX = 20, CELL = 8;
// A pile shows at most PILE dots (then its count above it), under the row of the "actual" label.
const LIMIT = 200, PILE = 16, DOT = 6.5;

function BeadBox({ count }: { count: boolean }) {
  const lang = useLang();
  const redCount = count ? 100 : 300;
  const sizes = count ? [20, 50, 100, 200] : [10, 50, 200];
  const [n, setN] = useState(count ? 100 : 50);
  const [mixed, setMixed] = useState(true);
  const [seed, setSeed] = useState(1);
  // Seeded so the first render is the same on the server and in the browser.
  const beads = useMemo(() => box(redCount, mixed, seeded(seed * 7919 + redCount)), [redCount, mixed, seed]);
  const [last, setLast] = useState<number[] | null>(null);
  const [estimates, setEstimates] = useState<number[]>([]);
  const [failed, setFailed] = useState(0);
  const [lastRed, setLastRed] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const runs = estimates.length + failed;

  const reset = () => { setLast(null); setEstimates([]); setFailed(0); setLastRed(null); setRevealed(false); setSeed(s => s + 1); };
  const run = (times: number) => {
    const k = Math.min(times, LIMIT - runs);
    const est: number[] = [];
    let fails = 0, pick: number[] = [], red = 0;
    for (let t = 0; t < k; t++) {
      pick = draw(n, mixed);
      red = pick.filter(i => beads[i]).length;
      if (count) { const e = totalEstimate(100, n, red); if (e === null) fails++; else est.push(e); }
      else est.push(redEstimate(red, n));
    }
    if (!k) return;
    setLast(pick); setLastRed(red);
    setEstimates(e => [...e, ...est]); setFailed(x => x + fails);
  };

  // The box: 40 × 25 small beads; drawn ones get a thick ring. Before the answer, the count version shows only the drawn.
  const boxH = ROWS * CELL;
  const drawn = useMemo(() => new Set(last ?? []), [last]);
  const hide = count && !revealed;
  const beadsSvg = <svg width="100%" viewBox={`0 0 ${W} ${boxH + 12}`} style={{ maxWidth: W }} role="img"
    aria-label={count ? T.boxTotal(lang, revealed ? String(TOTAL) : '?') : T.boxRed[lang]}>
    <rect x={BX - 4} y={2} width={COLS * CELL + 8} height={boxH + 8} rx={4} fill="none" className={f.sMuted} strokeWidth={1.5} />
    {beads.map((red, i) => {
      const isDrawn = drawn.has(i);
      if (hide && !isDrawn) return null;
      const cx = BX + (i % COLS) * CELL + CELL / 2, cy = 6 + Math.floor(i / COLS) * CELL + CELL / 2;
      return <circle key={i} cx={cx} cy={cy} r={isDrawn ? 3.2 : 2.6}
        style={{ fill: red ? 'var(--error)' : 'var(--bg)', stroke: isDrawn ? 'var(--text)' : 'var(--muted)', strokeWidth: isDrawn ? 1.6 : 0.6 }} />;
    })}
    {hide && <text x={W / 2} y={boxH / 2 + 18} textAnchor="middle" className={f.tMuted} style={{ fontSize: 48 }}>?</text>}
  </svg>;

  // The pile of estimates: bins centred on multiples of the width, a dot per draw, a number once a bin passes PILE. Rows
  // from the top: the "actual" label (y 12), the piles' counts (y 30, or y 43 when the bin to the left has one on y 30),
  // the piles (from y 50 down to the axis at 156).
  const max = count ? 3000 : 1000, width = count ? 100 : 50, overflow = count ? 31 : 20;
  const PX = 20, PW = count ? 280 : 320, plotH = 180, base = plotH - 24;
  const X = (v: number) => PX + (v / max) * PW;
  const binX = (i: number) => (count && i === overflow ? PX + PW + 32 : X(i * width));
  const counts = new Map<number, number>();
  for (const e of estimates) { const i = bin(e, width, overflow); counts.set(i, (counts.get(i) ?? 0) + 1); }
  // Counts over full piles: on a second row when the full pile to the left is closer than 24px.
  const countRow = new Map<number, number>();
  let prevX = -Infinity, prevRow = 1;
  for (const i of [...counts.keys()].filter(i => (counts.get(i) ?? 0) > PILE).sort((a, b) => a - b)) {
    const row = binX(i) - prevX < 24 && prevRow === 0 ? 1 : 0;
    countRow.set(i, row); prevX = binX(i); prevRow = row;
  }
  const actual = count ? 1000 : 300;
  const showActual = !count || revealed;
  const plot = <svg width="100%" viewBox={`0 0 ${W} ${plotH}`} style={{ maxWidth: W }} role="img" aria-label={count ? T.plotTotal[lang] : T.plotRed[lang]}>
    <line x1={PX - 4} x2={PX + PW + 4} y1={base} y2={base} className={f.sText} strokeWidth={1.5} />
    {Array.from({ length: max / (count ? 500 : 100) + 1 }, (_, i) => i * (count ? 500 : 100)).map(t => <g key={t}>
      <line x1={X(t)} x2={X(t)} y1={base - 3} y2={base + 3} className={f.sMuted} />
      {t % (count ? 500 : 200) === 0 && <text x={X(t)} y={base + 16} textAnchor="middle" className={f.tMuted} style={{ fontSize: 11 }}>{t}</text>}
    </g>)}
    {count && <text x={W - 2} y={base + 16} textAnchor="end" className={f.tMuted} style={{ fontSize: 10 }}>&gt;3000</text>}
    {showActual && <g>
      <line x1={X(actual)} x2={X(actual)} y1={16} y2={base} className={`${f.sError} ${f.dash}`} />
      <text x={X(actual) + 4} y={12} className={f.tError} style={{ fontSize: 11 }}>{T.actual(lang, actual)}</text>
    </g>}
    {[...counts].map(([i, k]) => <g key={i}>
      {Array.from({ length: Math.min(k, PILE) }, (_, j) => <circle key={j} cx={binX(i)} cy={base - 5 - j * DOT} r={3} className={f.fAccent} />)}
      {k > PILE && <text x={binX(i)} y={countRow.get(i) ? 43 : 30} textAnchor="middle" className={f.tAccent}
        style={{ fontSize: 11, paintOrder: 'stroke', stroke: 'var(--bg)', strokeWidth: 4 }}>{k}</text>}
    </g>)}
  </svg>;

  let line: string | null = null;
  if (lastRed !== null) {
    if (count) {
      const e = totalEstimate(100, n, lastRed);
      line = e === null ? T.zero(lang, n) : T.total(lang, lastRed, n, e);
    } else {
      const est = redEstimate(lastRed, n);
      line = T.ratio(lang, lastRed, n, prop(lastRed, n), String(Math.round(est)), !Number.isInteger(est));
    }
  }

  return (
    <DemoCard title={count ? T.countTitle[lang] : T.title[lang]}>
      <div className={f.svgWrap}>{beadsSvg}</div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>{count ? T.boxTotal(lang, revealed ? String(TOTAL) : '?') : T.boxRed[lang]}</span>
        {line && <span className={f.big} style={{ fontSize: '1rem' }}>{line}</span>}
      </p>
      {!count && <div className={f.row} role="group">
        {([true, false] as const).map(m => <button key={String(m)} type="button" className={f.button} aria-pressed={mixed === m}
          onClick={() => { if (m !== mixed) { setMixed(m); reset(); } }}>{m ? T.mixed[lang] : T.top[lang]}</button>)}
      </div>}
      <div className={f.row} role="group">
        {sizes.map(s => <button key={s} type="button" className={f.button} style={{ minHeight: 44 }} aria-pressed={n === s}
          onClick={() => { if (s !== n) { setN(s); reset(); } }}>{T.n(lang, s)}</button>)}
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={runs >= LIMIT} onClick={() => run(1)}>{T.once[lang]}</button>
        <button type="button" className={f.button} disabled={runs >= LIMIT} onClick={() => run(20)}>{T.twenty[lang]}</button>
        <button type="button" className={f.button} onClick={reset}>{T.reset[lang]}</button>
        {count && <button type="button" className={f.button} aria-pressed={revealed} onClick={() => setRevealed(true)}>{T.reveal[lang]}</button>}
      </div>
      <div className={f.svgWrap}>{plot}</div>
      <p className={f.readout}>
        <span className={f.line}>{T.runs(lang, runs)}</span>
        {count && <span className={f.line}>{T.failed(lang, failed)}</span>}
        {count && (counts.get(overflow) ?? 0) > 0 && <span className={f.line}>&gt;3000{lang === 'en' ? ' (' : '（'}{T.over[lang]}{lang === 'en' ? '): ' : lang === 'zh' ? '）: ' : '）：'}{T.runs(lang, counts.get(overflow) ?? 0)}</span>}
        {runs >= LIMIT && <span className={f.warnLine}>{T.limit[lang]}</span>}
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'bead-box': () => <BeadBox count={false} />,
  'bead-box:count': () => <BeadBox count />,
};
