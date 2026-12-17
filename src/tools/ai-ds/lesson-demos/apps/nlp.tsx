import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  LOGITS, TOKENS, T_MAX, T_MIN, WORDS, angleDeg, argmax, clampLength, cosine, oneHot, pct, sampleIndex, softmaxT, type Vec2,
} from './nlp-math';

// apps/nlp's demos. word-vectors (step 0): four words as arrows; drag a tip, tap two words for the angle and the cosine
// similarity; double an arrow's length (the cosine stays), or switch to one-hot (every pair 0). next-token-temperature
// (step 3): the next token's probabilities after 「今日はとても」 at temperature T, and a token drawn from them.

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const cellStyle: CSSProperties = { padding: '.25rem .4rem', textAlign: 'center', borderBottom: '1px solid var(--line)', fontVariantNumeric: 'tabular-nums' };
const tableStyle: CSSProperties = { borderCollapse: 'collapse', fontSize: '.88rem', margin: '0 auto' };

// An arrow from (x1, y1) to (x2, y2), its shaft stopping where the head begins.
function Arrow({ x1, y1, x2, y2, accent }: { x1: number; y1: number; x2: number; y2: number; accent: boolean }) {
  const dx = x2 - x1, dy = y2 - y1, length = Math.hypot(dx, dy);
  if (length < 1) return null;
  const ux = dx / length, uy = dy / length, hl = Math.min(11, length * 0.45), hw = hl * 0.5;
  const bx = x2 - ux * hl, by = y2 - uy * hl;
  return <>
    <line x1={x1} y1={y1} x2={bx} y2={by} className={accent ? f.sAccent : f.sText} strokeWidth={accent ? 3 : 2} strokeLinecap="round" />
    <polygon points={`${x2},${y2} ${bx - uy * hw},${by + ux * hw} ${bx + uy * hw},${by - ux * hw}`} className={accent ? f.fAccent : f.fText} />
  </>;
}

const GRIP_R = 22; // px round a tip that grabs it

function WordVectors() {
  const [vs, setVs] = useState<Vec2[]>(WORDS.map(w => w.v));
  const [sel, setSel] = useState<number[]>([0, 1]); // in the order picked; the first is the one "2倍" acts on
  const [doubled, setDoubled] = useState<number | null>(null);
  const [hot, setHot] = useState(false);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const size = Math.max(240, Math.min(width, 400)), pad = 12;
  const R = doubled === null ? 4 : 8, sc = (size / 2 - pad) / R, c = size / 2;
  const X = (x: number) => c + x * sc, Y = (y: number) => c - y * sc;
  const drawn = vs.map((v, i): Vec2 => (i === doubled ? [v[0] * 2, v[1] * 2] : v));

  const pick = (i: number) => setSel(old => (old.includes(i) ? old.filter(j => j !== i) : [...old, i].slice(-2)));

  // A tip's grip: a tap picks the word, a move of 4px or more drags the tip (the page does not scroll under a grip).
  const now = useRef({ sc, c, doubled });
  now.current = { sc, c, doubled };
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ i: number; id: number; x: number; y: number; moved: boolean } | null>(null);
  const toVec = (event: ReactPointerEvent<SVGSVGElement>, i: number): [number, number] => {
    const rect = svgRef.current!.getBoundingClientRect(), k = size / rect.width;
    const { sc: s, c: center, doubled: d } = now.current, factor = d === i ? 2 : 1;
    return clampLength([((event.clientX - rect.left) * k - center) / s / factor, -((event.clientY - rect.top) * k - center) / s / factor]);
  };
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button) return;
    if (!(event.target as Element).closest?.('[data-grip]')) return;
    // The tip nearest the press (within the grip's 22px), not the grip drawn last: the tips of 犬 and 猫 start 24px apart.
    const rect = svgRef.current!.getBoundingClientRect(), k = size / rect.width;
    const px = (event.clientX - rect.left) * k, py = (event.clientY - rect.top) * k;
    let i = -1, best = GRIP_R;
    drawn.forEach((v, j) => { const d = Math.hypot(X(v[0]) - px, Y(v[1]) - py); if (d <= best) { best = d; i = j; } });
    if (i < 0) return;
    drag.current = { i, id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    event.preventDefault();
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    if (!d.moved && Math.hypot(event.clientX - d.x, event.clientY - d.y) < 4) return;
    d.moved = true;
    const v = toVec(event, d.i);
    setVs(old => old.map((w, j) => (j === d.i ? v : w)));
  };
  const onPointerEnd = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    drag.current = null;
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* not captured */ }
    if (!d.moved && event.type === 'pointerup') pick(d.i);
  };
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const stop = (event: TouchEvent) => { if ((event.target as Element).closest?.('[data-grip]')) event.preventDefault(); };
    svg.addEventListener('touchstart', stop, { passive: false });
    return () => svg.removeEventListener('touchstart', stop);
  }, []);

  const first = sel[0] ?? null;
  const pair = sel.length === 2 ? [sel[0], sel[1]] as const : null;
  const ticks: number[] = [];
  for (let k = -R; k <= R; k += R === 4 ? 1 : 2) if (k !== 0) ticks.push(k);

  let arc = null;
  if (pair) {
    const a = drawn[pair[0]], b = drawn[pair[1]];
    const ta = Math.atan2(a[1], a[0]), tb = Math.atan2(b[1], b[0]);
    let delta = tb - ta;
    while (delta > Math.PI) delta -= 2 * Math.PI;
    while (delta < -Math.PI) delta += 2 * Math.PI;
    const r = 30, sx = c + r * Math.cos(ta), sy = c - r * Math.sin(ta), ex = c + r * Math.cos(ta + delta), ey = c - r * Math.sin(ta + delta);
    const mid = ta + delta / 2;
    arc = <g>
      <path d={`M${c} ${c} L${sx.toFixed(1)} ${sy.toFixed(1)} A${r} ${r} 0 0 ${delta > 0 ? 0 : 1} ${ex.toFixed(1)} ${ey.toFixed(1)} Z`} className={f.fAccent} fillOpacity={0.22} />
      <path d={`M${sx.toFixed(1)} ${sy.toFixed(1)} A${r} ${r} 0 0 ${delta > 0 ? 0 : 1} ${ex.toFixed(1)} ${ey.toFixed(1)}`} className={f.sAccent} strokeWidth={1.5} />
      <text x={c + 46 * Math.cos(mid)} y={c - 46 * Math.sin(mid) + 5} textAnchor="middle" className={f.tAccent}>θ</text>
    </g>;
  }

  const name = (i: number) => WORDS[i].word;
  const vec = (v: Vec2) => `(${fmt(v[0], 1)}, ${fmt(v[1], 1)})`;
  let status: string;
  if (hot) status = 'one-hot では4単語が互いに直交するので、異なる単語どうしの類似度はすべて 0 です。';
  else if (pair) {
    const cs = cosine(drawn[pair[0]], drawn[pair[1]]);
    status = `${name(pair[0])} と ${name(pair[1])}：cos θ = ${fmt(cs)}（θ = ${Math.round(angleDeg(drawn[pair[0]], drawn[pair[1]]))}°）`;
  } else status = sel.length === 1 ? `${name(sel[0])} を選びました。もう1つ単語をタップしてください。` : '単語を2つタップすると、間の角度とコサイン類似度を出します。';

  const pairs: [number, number][] = [[0, 1], [0, 2], [0, 3], [1, 3], [2, 3], [1, 2]];
  const hotTable = oneHot(WORDS.length);

  return (
    <DemoCard title="単語の矢印を動かして、コサイン類似度を見る">
      <div ref={wrapRef} className={f.svgWrap} hidden={hot}>
        <svg ref={svgRef} width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img"
          aria-label={`4つの単語のベクトルを原点からの矢印で描いた図（範囲 −${R}〜${R}）。${status}`}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
          {ticks.map(k => <g key={k}>
            <line x1={X(k)} y1={pad} x2={X(k)} y2={size - pad} className={f.sLine} />
            <line x1={pad} y1={Y(k)} x2={size - pad} y2={Y(k)} className={f.sLine} />
          </g>)}
          <line x1={pad} y1={c} x2={size - pad} y2={c} className={f.sMuted} strokeWidth={0.8} />
          <line x1={c} y1={pad} x2={c} y2={size - pad} className={f.sMuted} strokeWidth={0.8} />
          <text x={X(R) - 2} y={c + 14} textAnchor="end" className={f.tMuted}>{R}</text>
          <text x={c + 4} y={Y(R) + 12} className={f.tMuted}>{R}</text>
          {arc}
          {drawn.map((v, i) => <Arrow key={i} x1={c} y1={c} x2={X(v[0])} y2={Y(v[1])} accent={sel.includes(i)} />)}
          {drawn.map((v, i) => {
            const n = Math.hypot(v[0], v[1]), lx = X(v[0]) + (v[0] / n) * 16, ly = Y(v[1]) - (v[1] / n) * 16 + 5;
            return <text key={`t${i}`} x={clamp(lx, 14, size - 14)} y={clamp(ly, 14, size - 4)} textAnchor="middle"
              className={sel.includes(i) ? f.tAccent : f.tText}>{name(i)}</text>;
          })}
          {drawn.map((v, i) => <g key={`g${i}`} data-grip={i} className={f.grip}>
            <circle cx={X(v[0])} cy={Y(v[1])} r={GRIP_R} fill="transparent" />
            <circle cx={X(v[0])} cy={Y(v[1])} r={5} className={sel.includes(i) ? f.fAccent : f.fText} fillOpacity={0.85} />
          </g>)}
        </svg>
      </div>
      {hot && <div className={f.readout}>
        <table style={tableStyle} aria-label="one-hot 表現のベクトル">
          <thead><tr><th style={cellStyle}></th>{WORDS.map((w, j) => <th key={j} style={cellStyle}>軸 {j + 1}</th>)}</tr></thead>
          <tbody>{WORDS.map((w, i) => <tr key={i}><th style={cellStyle}>{w.word}</th>{hotTable[i].map((x, j) => <td key={j} style={cellStyle}>{x}</td>)}</tr>)}</tbody>
        </table>
        <table style={{ ...tableStyle, marginTop: '.6rem' }} aria-label="one-hot 表現でのコサイン類似度の表">
          <caption style={{ fontSize: '.85rem', color: 'var(--muted)' }}>コサイン類似度（one-hot）</caption>
          <thead><tr><th style={cellStyle}></th>{WORDS.map((w, j) => <th key={j} style={cellStyle}>{w.word}</th>)}</tr></thead>
          <tbody>{WORDS.map((w, i) => <tr key={i}><th style={cellStyle}>{w.word}</th>{WORDS.map((_, j) => <td key={j} style={cellStyle}>
            {i === j ? '1.00' : <b>0.00</b>}</td>)}</tr>)}</tbody>
        </table>
      </div>}
      <p className={f.status} data-tone={hot ? 'warn' : undefined} aria-live="polite">{status}</p>
      {!hot && <div className={f.readout}>
        {pair && <span className={f.line}>a·b / (|a||b|) = {fmt(drawn[pair[0]][0] * drawn[pair[1]][0] + drawn[pair[0]][1] * drawn[pair[1]][1])} ÷
          ({fmt(Math.hypot(...drawn[pair[0]]))} × {fmt(Math.hypot(...drawn[pair[1]]))})</span>}
        {doubled !== null && <span className={f.line}>{name(doubled)} の矢印は長さだけ2倍です（向きは同じ）。コサイン類似度は変わりません。</span>}
        {pairs.map(([i, j]) => <span key={`${i}${j}`} className={f.line}>{name(i)}–{name(j)}：<b>{fmt(cosine(drawn[i], drawn[j]))}</b></span>)}
        <span className={f.line}>{WORDS.map((w, i) => `${w.word} ${vec(drawn[i])}`).join('　')}</span>
      </div>}
      {!hot && <div className={f.row} role="group" aria-label="単語を選ぶ">
        {WORDS.map((w, i) => <button key={w.word} type="button" className={f.button} aria-pressed={sel.includes(i)} onClick={() => pick(i)}>{w.word}</button>)}
      </div>}
      <div className={f.row}>
        {!hot && <button type="button" className={f.button} disabled={first === null && doubled === null}
          onClick={() => setDoubled(doubled !== null && (first === null || doubled === first) ? null : first)}>
          {doubled !== null && (first === null || doubled === first) ? '2倍に戻す' : '長さだけ2倍にする'}</button>}
        <button type="button" className={f.button} aria-pressed={hot} onClick={() => setHot(!hot)}>{hot ? '埋め込みに戻す' : 'one-hot にする'}</button>
        {!hot && <button type="button" className={f.button} onClick={() => { setVs(WORDS.map(w => w.v)); setDoubled(null); setSel([0, 1]); }}>最初に戻す</button>}
      </div>
    </DemoCard>
  );
}

const T_PRESETS = [['ほぼ貪欲（T = 0.1）', 0.1], ['標準（T = 1.0）', 1.0], ['平ら（T = 3.0）', 3.0]] as const;

function NextTokenTemperature() {
  const [t, setT] = useState(1.0);
  // What was picked, with the T and the probability at that moment (moving T afterwards does not change them).
  const [chosen, setChosen] = useState<{ index: number; how: 'sample' | 'greedy'; t: number; p: number } | null>(null);
  const [counts, setCounts] = useState<number[]>(TOKENS.map(() => 0));
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const p = softmaxT(LOGITS, t);
  const w = Math.max(240, Math.min(width, 480)), rowH = 34, labelW = 108, pctW = 58, h = rowH * TOKENS.length + 4;
  const barMax = w - labelW - pctW;
  const top = argmax(p);
  const drawn = counts.reduce((a, b) => a + b, 0);

  const sample = () => {
    const i = sampleIndex(p, Math.random());
    setChosen({ index: i, how: 'sample', t, p: p[i] });
    setCounts(old => old.map((x, j) => (j === i ? x + 1 : x)));
  };
  const reset = () => { setChosen(null); setCounts(TOKENS.map(() => 0)); };

  let note: string;
  if (t <= 0.15) note = `T = ${fmt(t, 1)}：「${TOKENS[top]}」がほぼ 100% です（貪欲に選ぶのとほぼ同じ）。`;
  else if (t >= 2.5) note = `T = ${fmt(t, 1)}：順位は同じまま差が縮み、平らに近づきます。`;
  else note = `T = ${fmt(t, 1)}：1位は「${TOKENS[top]}」（${pct(p[top])}）。T を動かしても順位は変わりません。`;

  return (
    <DemoCard title="温度 T を動かして、次のトークンの確率を見る">
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>今日はとても{chosen ? <span style={{ color: 'var(--accent)' }}>{TOKENS[chosen.index]}</span> : '…'}</span>
        <span className={f.line}>{chosen ? (chosen.how === 'greedy' ? `T = ${fmt(chosen.t, 1)} の分布で確率が最大の「${TOKENS[chosen.index]}」（確率 ${pct(chosen.p)}）を選びました（貪欲）。`
          : `T = ${fmt(chosen.t, 1)} の分布から「${TOKENS[chosen.index]}」（確率 ${pct(chosen.p)}）を引きました。`) : '次のトークンはまだ選んでいません。'}</span>
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`温度 ${fmt(t, 1)} のときの次のトークンの確率：${TOKENS.map((x, i) => `${x} ${pct(p[i])}`).join('、')}`}>
          {TOKENS.map((token, i) => {
            const y = 2 + i * rowH, bw = Math.max(p[i] > 0 ? 1.5 : 0, p[i] * barMax);
            return <g key={token}>
              <text x={0} y={y + rowH / 2 + 4} className={i === chosen?.index ? f.tAccent : f.tText}>{token}</text>
              <text x={labelW - 6} y={y + rowH / 2 + 4} textAnchor="end" className={f.tMuted}>z = {fmt(LOGITS[i], 1)}</text>
              <rect x={labelW} y={y + 6} width={barMax} height={rowH - 12} className={f.fSoft} />
              <rect x={labelW} y={y + 6} width={bw} height={rowH - 12} className={f.fAccent} />
              <text x={w} y={y + rowH / 2 + 4} textAnchor="end" className={f.tText}>{pct(p[i])}</text>
            </g>;
          })}
        </svg>
      </div>
      <p className={f.status} aria-live="polite">{note}</p>
      <DemoStepper label="温度 T" valueText={fmt(t, 1)} min={T_MIN} max={T_MAX} step={0.1} value={t}
        onChange={x => setT(clamp(Math.round(x * 10) / 10, T_MIN, T_MAX))} />
      <div className={f.row}>
        {T_PRESETS.map(([label, x]) => <button key={label} type="button" className={f.button} aria-pressed={t === x} onClick={() => setT(x)}>{label}</button>)}
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} onClick={sample}>1つサンプリング</button>
        <button type="button" className={f.button} onClick={() => setChosen({ index: argmax(p), how: 'greedy', t, p: p[argmax(p)] })}>最大を選ぶ（貪欲）</button>
        <button type="button" className={f.button} disabled={!chosen && drawn === 0} onClick={reset}>やり直す</button>
      </div>
      {drawn > 0 && <p className={f.readout}>これまでに引いた {drawn} 回：{TOKENS.map((x, i) => `${x} ${counts[i]}`).join('・')}</p>}
      <p className={f.readout}>p<sub>i</sub> = exp(z<sub>i</sub>/T) / Σ exp(z<sub>j</sub>/T)。T = 0 は割り算ができないので選べません（代わりに「最大を選ぶ」）。</p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'word-vectors': () => <WordVectors />,
  'next-token-temperature': () => <NextTokenTemperature />,
};
