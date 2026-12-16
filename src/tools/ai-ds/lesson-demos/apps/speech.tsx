import { useState, type CSSProperties } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  BLANK, CHIRP_FROM, CHIRP_TO, CLICK_AT, FS_CHOICES, chirpHz, ctcCollapse, ctcWrongOrder, mergeRepeats, nextSymbol, removeBlanks,
  spectrogramTiles, stft,
} from './speech-math';

// apps/speech's demos. stft-frames (step 1, used again by step 2): one second of a rising tone with a click at 0.5 s, the
// frames a window and a hop cut from it, and a schematic spectrogram tiled with N/fs s × fs/N Hz tiles. ctc-collapse
// (step 5): frames of symbols, tapped to change, collapsed the CTC way (merge, then drop ε) and, on a toggle, the wrong way.

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
// 40 → "40", 40.018… → "40.02".
const hz = (x: number) => (Math.abs(x - Math.round(x)) < 1e-9 ? String(Math.round(x)) : x.toFixed(2));

// The waveform drawn: a schematic of the rising tone (slow enough to see, not to scale) and the click.
const wave = (t: number) => 0.5 * Math.sin(2 * Math.PI * (3 * t + 16 * t * t));

function StftFrames() {
  const [fs, setFs] = useState<number>(16000);
  const [win, setWin] = useState(25);
  const [hop, setHop] = useState(10);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const st = stft(fs, win, hop), tiles = spectrogramTiles(fs, st.n);
  const w = Math.max(260, Math.min(width, 560)), gl = 46, gr = 8, pw = w - gl - gr;
  const waveTop = 20, waveH = 60, laneTop = waveTop + waveH + 24, laneBox = 46, specTop = laneTop + laneBox + 28, specH = 150;
  const h = specTop + specH + 22;
  const X = (t: number) => gl + t * pw;
  const FY = (hzValue: number) => specTop + specH - (hzValue / (fs / 2)) * specH;

  let wavePath = '';
  const points = Math.round(pw * 2);
  for (let i = 0; i <= points; i++) {
    const t = i / points;
    wavePath += `${i ? 'L' : 'M'}${X(t).toFixed(1)} ${(waveTop + waveH / 2 - wave(t) * (waveH / 2 - 2)).toFixed(1)}`;
  }

  const lanes = clamp(Math.ceil(st.n / st.s), 1, 6), laneH = laneBox / lanes;
  const frameW = Math.max(1, st.span * pw);
  const frames = [];
  for (let k = 0; k < st.frames; k++) {
    const x = X((k * st.s) / fs), lead = k < 2;
    frames.push(<rect key={k} x={x} y={laneTop + (k % lanes) * laneH + 1} width={frameW} height={Math.max(2, laneH - 2)}
      className={lead ? f.fAccent : f.fMuted} fillOpacity={lead ? 0.8 : 0.35} style={frameW >= 6 ? { stroke: 'var(--surface, var(--bg))', strokeWidth: 1 } : undefined} />);
  }
  const covered = st.frames ? ((st.frames - 1) * st.s + st.n) / fs : 0;

  // The schematic spectrogram's tiles.
  const colW = st.span * pw, rowH = specH / (fs / 2) * st.df;
  const paintH = Math.max(2, rowH), paintW = Math.max(2, colW);
  const tonePaint = tiles.tone.map((row, k) => {
    const x = X(k * st.span), y = FY((row + 1) * st.df);
    return <rect key={k} x={x} y={y + rowH / 2 - paintH / 2} width={Math.min(colW, gl + pw - x)} height={paintH} className={f.fAccent} />;
  });
  const clickX = X(tiles.clickCol * st.span);
  const colLines: number[] = [], rowLines: number[] = [];
  if (colW >= 4) for (let k = 1; k < tiles.cols; k++) colLines.push(X(k * st.span));
  if (rowH >= 4) for (let k = 1; k < tiles.rows; k++) rowLines.push(FY(k * st.df));
  let chirpPath = '';
  for (let i = 0; i <= 40; i++) chirpPath += `${i ? 'L' : 'M'}${X(i / 40).toFixed(1)} ${FY(chirpHz(i / 40)).toFixed(1)}`;

  return (
    <DemoCard title="窓長とシフト幅を変えて、フレームとマスの形を見る">
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={`1秒の波形を窓長 ${win} ms、シフト幅 ${hop} ms で ${st.frames} 個のフレームに切った図と、スペクトログラムの模式図`}>
          <text x={gl} y={waveTop - 6} className={f.tMuted}>波形（1 秒）</text>
          <rect x={X(0)} y={waveTop} width={frameW} height={waveH} className={f.fSoft} />
          <path d={wavePath} className={f.sText} strokeWidth={1} />
          <path d={`M${X(CLICK_AT) - 3} ${waveTop + waveH / 2}L${X(CLICK_AT) - 1.5} ${waveTop + 2}L${X(CLICK_AT)} ${waveTop + waveH - 2}L${X(CLICK_AT) + 1.5} ${waveTop + 8}L${X(CLICK_AT) + 3} ${waveTop + waveH / 2}`}
            className={f.sAccent} strokeWidth={2} />
          <text x={X(CLICK_AT) + 6} y={waveTop - 6} className={f.tAccent}>クリック音</text>
          <text x={gl} y={laneTop - 6} className={f.tMuted}>フレーム {st.frames} 個（濃い色は1・2番目）</text>
          {frames}
          {st.frames > 0 && <line x1={X(covered)} y1={laneTop - 4} x2={X(covered)} y2={laneTop + laneBox + 2} className={`${f.sMuted} ${f.dash}`} />}

          <text x={gl} y={specTop - 6} className={f.tMuted}>スペクトログラム（模式図、縦が周波数）</text>
          <rect x={gl} y={specTop} width={pw} height={specH} className={f.fSoft} />
          {colLines.map(x => <line key={`c${x}`} x1={x} y1={specTop} x2={x} y2={specTop + specH} className={f.sLine} strokeWidth={0.7} />)}
          {rowLines.map(y => <line key={`r${y}`} x1={gl} y1={y} x2={gl + pw} y2={y} className={f.sLine} strokeWidth={0.7} />)}
          <rect x={clickX} y={specTop} width={Math.min(paintW, gl + pw - clickX)} height={specH} className={f.fAccent} fillOpacity={0.75} />
          {tonePaint}
          <path d={chirpPath} className={`${f.sText} ${f.dash}`} strokeWidth={1} strokeOpacity={0.6} />
          <rect x={gl} y={specTop} width={pw} height={specH} className={f.sMuted} />
          <text x={gl - 6} y={specTop + 10} textAnchor="end" className={f.tMuted}>{fs / 2}</text>
          <text x={gl - 6} y={specTop + specH} textAnchor="end" className={f.tMuted}>0 Hz</text>
          {[0, 0.5, 1].map(t => <text key={t} x={X(t)} y={specTop + specH + 16} textAnchor={t === 0 ? 'start' : t === 1 ? 'end' : 'middle'}
            className={f.tMuted}>{t === 1 ? '1 秒' : t}</text>)}
        </svg>
      </div>
      {st.gap && <p className={f.status} data-tone="warn" aria-live="polite">シフト幅が窓長より大きいので、フレームの間にすき間ができます。</p>}
      <div className={f.readout}>
        <span className={f.line}><b>窓長</b> N = {win} ms × {fs} ÷ 1000 = {st.n} サンプル</span>
        <span className={f.line}><b>シフト幅</b> S = {hop} ms × {fs} ÷ 1000 = {st.s} サンプル</span>
        <span className={f.line}><b>フレーム数</b> = ⌊({fs} − {st.n}) / {st.s}⌋ + 1 = <b>{st.frames}</b>（L = {fs}）</span>
        <span className={f.line}><b>周波数の刻み</b> fs/N = {hz(st.df)} Hz</span>
        <span className={f.line}><b>1フレームが覆う時間</b> N/fs = {(st.span * 1000).toFixed(2)} ms</span>
        <span className={f.line}><b>マス1つ</b>：横 {st.span.toFixed(4)} 秒 × 縦 {hz(st.df)} Hz = 1（横 × 縦 = 1）</span>
        <span className={f.line}>上がっていく音（{CHIRP_FROM}→{CHIRP_TO} Hz、点線）は各列の中央の時刻のマスを、クリック音は 0.5 秒を含む列を塗っています。
          {rowH < 2 && 'マスの縦は細すぎるので、見えるよう太めに塗っています。'}点線の縦線より右は、どのフレームにも入りません。</span>
      </div>
      <div role="group" aria-label="サンプリング周波数" className={f.row}>
        {FS_CHOICES.map(x => <button key={x} type="button" className={f.button} aria-pressed={fs === x} onClick={() => setFs(x)}>{x} Hz</button>)}
      </div>
      <DemoStepper label="窓長" valueText={`${win} ms`} min={5} max={100} step={5} value={win} onChange={x => setWin(clamp(Math.round(x / 5) * 5, 5, 100))} />
      <DemoStepper label="シフト幅" valueText={`${hop} ms`} min={5} max={50} step={5} value={hop} onChange={x => setHop(clamp(Math.round(x / 5) * 5, 5, 50))} />
    </DemoCard>
  );
}

const CTC_START = { frames: ['b', 'b', BLANK, 'b', 'a', 'a', BLANK, 'a'], letters: ['a', 'b', 'c'] };
const CTC_HELLO = { frames: ['h', 'h', 'e', BLANK, 'l', 'l', BLANK, 'l', 'o', 'o'], letters: ['h', 'e', 'l', 'o'] };

const chip: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: '2rem', height: '2rem', padding: '0 .35rem',
  border: '1px solid var(--line)', borderRadius: '6px', color: 'var(--text)', fontWeight: 600,
};
const chipRow: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: '.3rem', alignItems: 'center', margin: '.2rem 0 .5rem' };
const stageLabel: CSSProperties = { fontSize: '.88rem', color: 'var(--muted)', margin: '.4rem 0 0' };

// A list of symbols as chips; `faint` marks the ones that go at the next stage.
function Chips({ xs, faint, counts }: { xs: readonly string[]; faint?: (x: string) => boolean; counts?: number[] }) {
  if (xs.length === 0) return <div style={chipRow}><span style={{ color: 'var(--muted)' }}>（空の列）</span></div>;
  return <div style={chipRow}>
    {xs.map((x, i) => <span key={i} style={{ ...chip, opacity: faint?.(x) ? 0.35 : 1, borderStyle: faint?.(x) ? 'dashed' : 'solid' }}>
      {x}{counts && counts[i] > 1 && <small style={{ color: 'var(--muted)', fontWeight: 400, marginLeft: '.1rem' }}>×{counts[i]}</small>}
    </span>)}
  </div>;
}
const tuple = (xs: readonly string[]) => (xs.length ? `(${xs.join(', ')})` : '空の列');

function CtcCollapse() {
  const [frames, setFrames] = useState<string[]>(CTC_START.frames);
  const [letters, setLetters] = useState<string[]>(CTC_START.letters);
  const [reverse, setReverse] = useState(false);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const n = frames.length, gap = 6;
  const perRow = (width - gap * (n - 1)) / n >= 36 ? n : Math.ceil(n / 2);

  const merged = mergeRepeats(frames), result = ctcCollapse(frames);
  const runs: number[] = [];
  frames.forEach((x, i) => { if (i > 0 && x === frames[i - 1]) runs[runs.length - 1] += 1; else runs.push(1); });
  const dropped = removeBlanks(frames), wrong = ctcWrongOrder(frames);
  const same = wrong.length === result.length && wrong.every((x, i) => x === result[i]);

  const load = (preset: { frames: string[]; letters: string[] }) => { setFrames([...preset.frames]); setLetters([...preset.letters]); };
  const tap = (i: number) => setFrames(old => old.map((x, j) => (j === i ? nextSymbol(x, letters) : x)));

  return (
    <DemoCard title="フレームの記号をタップで変えて、縮めた結果を見る">
      <p style={stageLabel}>フレームの記号（{n} フレーム、タップで {[BLANK, ...letters].join(' → ')} → {BLANK}）</p>
      <div ref={wrapRef} style={{ display: 'grid', gridTemplateColumns: `repeat(${perRow}, minmax(32px, 1fr))`, gap: `${gap}px` }}>
        {frames.map((x, i) => <button key={i} type="button" className={f.button} aria-label={`フレーム ${i + 1}：${x === BLANK ? '空白 ε' : x}。タップで切り替え`}
          onClick={() => tap(i)} style={{ padding: 0, minWidth: 32, display: 'grid', placeItems: 'center', lineHeight: 1.1, opacity: x === BLANK ? 0.75 : 1 }}>
          <small style={{ fontSize: '.7rem', color: 'var(--muted)' }}>{i + 1}</small>
          <span style={{ fontSize: '1.1rem', fontWeight: 700 }}>{x}</span>
        </button>)}
      </div>
      <p style={stageLabel}>① 連続する同じ記号をまとめる（×は元のフレーム数。薄い ε は②で消えます）</p>
      <Chips xs={merged} counts={runs} faint={x => x === BLANK} />
      <p style={stageLabel}>② ε を除く（最終のラベル列）</p>
      <Chips xs={result} />
      <p className={f.status} data-tone="ok" aria-live="polite">ラベル列：{tuple(result)}</p>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={reverse} onClick={() => setReverse(!reverse)}>順番を逆にすると？</button>
      </div>
      {reverse && <div>
        <p style={stageLabel}>逆の順 ①′ 先に ε を除く</p>
        <Chips xs={dropped} />
        <p style={stageLabel}>逆の順 ②′ 連続する同じ記号をまとめる</p>
        <Chips xs={wrong} />
        <p className={f.status} data-tone={same ? undefined : 'warn'} aria-live="polite">{same
          ? `この列では逆の順でも ${tuple(wrong)} で同じです。(a, ε, a) のように ε で区切られた同じ文字を作ってみてください。`
          : `逆の順では ${tuple(wrong)} になり、正しい順の ${tuple(result)} と変わります。ε で区切られた同じ文字が1つにまとめられてしまいます。`}</p>
      </div>}
      <div className={f.row}>
        <button type="button" className={f.button} onClick={() => load(CTC_START)}>最初の列</button>
        <button type="button" className={f.button} onClick={() => load(CTC_HELLO)}>hello</button>
        <button type="button" className={f.button} onClick={() => setFrames(frames.map(() => BLANK))}>空白だけ</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'stft-frames': () => <StftFrames />,
  'ctc-collapse': () => <CtcCollapse />,
};
