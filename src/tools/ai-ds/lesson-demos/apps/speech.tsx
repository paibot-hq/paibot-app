import { useState, type CSSProperties } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  BLANK, CHIRP_FROM, CHIRP_TO, CLICK_AT, FS_CHOICES, chirpHz, ctcCollapse, ctcWrongOrder, labelTuple as tuple, mergeRepeats, nextSymbol, removeBlanks,
  spectrogramTiles, stft,
} from './speech-math';
import { type Lang, useLang } from '../lang';

const ST_T = {
  ja: {
    title: '窓長とシフト幅を変えて、フレームとマスの形を見る',
    aria: (win: number, hop: number, n: number) => `1秒の波形を窓長 ${win} ms、シフト幅 ${hop} ms で ${n} 個のフレームに切った図と、スペクトログラムの模式図`,
    wave: '波形（1 秒）',
    click: 'クリック音',
    frames: (n: number) => `フレーム ${n} 個（濃い色は1・2番目）`,
    spec: 'スペクトログラム（模式図、縦が周波数）',
    oneSec: '1 秒',
    gap: 'シフト幅が窓長より大きいので、フレームの間にすき間ができます。',
    win: '窓長',
    hop: 'シフト幅',
    samples: 'サンプル',
    nFrames: 'フレーム数',
    lParen: (fs: number) => `（L = ${fs}）`,
    df: '周波数の刻み',
    span: '1フレームが覆う時間',
    tile: 'マス1つ',
    tileLine: (sec: string, df: string) => `：横 ${sec} 秒 × 縦 ${df} Hz = 1（横 × 縦 = 1）`,
    paint: (from: number, to: number) => `上がっていく音（${from}→${to} Hz、点線）は各列の中央の時刻のマスを、クリック音は 0.5 秒を含む列を塗っています。`,
    thin: 'マスの縦は細すぎるので、見えるよう太めに塗っています。',
    right: '点線の縦線より右は、どのフレームにも入りません。',
    fsGroup: 'サンプリング周波数',
  },
  en: {
    title: 'Change the window length and the shift, and see the frames and the shape of the tiles',
    aria: (win: number, hop: number, n: number) => `A 1-second waveform cut into ${n} frames with window length ${win} ms and shift ${hop} ms, and a schematic spectrogram`,
    wave: 'Waveform (1 second)',
    click: 'Click',
    frames: (n: number) => `${n} frames (the 1st and 2nd are darker)`,
    spec: 'Spectrogram (schematic; frequency is vertical)',
    oneSec: '1 s',
    gap: 'The shift is larger than the window length, so there are gaps between the frames.',
    win: 'Window length',
    hop: 'Shift',
    samples: 'samples',
    nFrames: 'Number of frames',
    lParen: (fs: number) => ` (L = ${fs})`,
    df: 'Frequency step',
    span: 'Time 1 frame covers',
    tile: '1 tile',
    tileLine: (sec: string, df: string) => `: ${sec} s wide × ${df} Hz high = 1 (width × height = 1)`,
    paint: (from: number, to: number) => `The rising tone (${from}→${to} Hz, dotted) fills the tile at the time of each column's middle, and the click fills the column containing 0.5 s. `,
    thin: 'The tiles are too thin to see, so they are painted thicker. ',
    right: "Right of the dotted vertical line isn't in any frame.",
    fsGroup: 'Sampling frequency',
  },
  zh: {
    title: '改变窗长和帧移，看帧和格子的形状',
    aria: (win: number, hop: number, n: number) => `把 1 秒的波形按窗长 ${win} ms、帧移 ${hop} ms 切成 ${n} 帧的图，以及频谱图的示意图`,
    wave: '波形（1 秒）',
    click: '咔嗒声',
    frames: (n: number) => `${n} 帧（深色的是第 1、2 帧）`,
    spec: '频谱图（示意图，纵轴是频率）',
    oneSec: '1 秒',
    gap: '帧移比窗长大，所以帧与帧之间出现了空隙。',
    win: '窗长',
    hop: '帧移',
    samples: '个样本',
    nFrames: '帧数',
    lParen: (fs: number) => `（L = ${fs}）`,
    df: '频率间隔',
    span: '1 帧覆盖的时间',
    tile: '1 个格子',
    tileLine: (sec: string, df: string) => `：宽 ${sec} 秒 × 高 ${df} Hz = 1（宽 × 高 = 1）`,
    paint: (from: number, to: number) => `上升的音（${from}→${to} Hz，点线）涂在各列中间时刻所在的格子上，咔嗒声涂满包含 0.5 秒的那一列。`,
    thin: '格子的高度太细，为了看得见涂得粗一些。',
    right: '点线竖线右边不属于任何一帧。',
    fsGroup: '采样频率',
  },
} satisfies Record<Lang, unknown>;

// apps/speech's demos. stft-frames (step 1, used again by step 2): one second of a rising tone with a click at 0.5 s, the
// frames a window and a hop cut from it, and a schematic spectrogram tiled with N/fs s × fs/N Hz tiles. ctc-collapse
// (step 5): frames of symbols, tapped to change, collapsed the CTC way (merge, then drop ε) and, on a toggle, the wrong way.

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
// 40 → "40", 40.018… → "40.02".
const hz = (x: number) => (Math.abs(x - Math.round(x)) < 1e-9 ? String(Math.round(x)) : x.toFixed(2));

// The waveform drawn: a schematic of the rising tone (slow enough to see, not to scale) and the click.
const wave = (t: number) => 0.5 * Math.sin(2 * Math.PI * (3 * t + 16 * t * t));

function StftFrames() {
  const tx = ST_T[useLang()];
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
    <DemoCard title={tx.title}>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={tx.aria(win, hop, st.frames)}>
          <text x={gl} y={waveTop - 6} className={f.tMuted}>{tx.wave}</text>
          <rect x={X(0)} y={waveTop} width={frameW} height={waveH} className={f.fSoft} />
          <path d={wavePath} className={f.sText} strokeWidth={1} />
          <path d={`M${X(CLICK_AT) - 3} ${waveTop + waveH / 2}L${X(CLICK_AT) - 1.5} ${waveTop + 2}L${X(CLICK_AT)} ${waveTop + waveH - 2}L${X(CLICK_AT) + 1.5} ${waveTop + 8}L${X(CLICK_AT) + 3} ${waveTop + waveH / 2}`}
            className={f.sAccent} strokeWidth={2} />
          <text x={X(CLICK_AT) + 6} y={waveTop - 6} className={f.tAccent}>{tx.click}</text>
          <text x={gl} y={laneTop - 6} className={f.tMuted}>{tx.frames(st.frames)}</text>
          {frames}
          {st.frames > 0 && <line x1={X(covered)} y1={laneTop - 4} x2={X(covered)} y2={laneTop + laneBox + 2} className={`${f.sMuted} ${f.dash}`} />}

          <text x={gl} y={specTop - 6} className={f.tMuted}>{tx.spec}</text>
          <rect x={gl} y={specTop} width={pw} height={specH} className={f.fSoft} />
          {colLines.map(x => <line key={`c${x}`} x1={x} y1={specTop} x2={x} y2={specTop + specH} className={f.sLine} strokeWidth={0.7} />)}
          {rowLines.map(y => <line key={`r${y}`} x1={gl} y1={y} x2={gl + pw} y2={y} className={f.sLine} strokeWidth={0.7} />)}
          <rect x={clickX} y={specTop} width={Math.min(paintW, gl + pw - clickX)} height={specH} className={f.fAccent} fillOpacity={0.75} />
          {tonePaint}
          <path d={chirpPath} className={`${f.sText} ${f.dash}`} strokeWidth={1} strokeOpacity={0.6} />
          <rect x={gl} y={specTop} width={pw} height={specH} className={f.sMuted} />
          <text x={gl - 6} y={specTop + 10} textAnchor="end" className={f.tMuted}>{fs / 2}</text>
          <text x={gl - 6} y={specTop + specH} textAnchor="end" className={f.tMuted}>0 Hz</text>
          {[0, 0.5, 1].map(v => <text key={v} x={X(v)} y={specTop + specH + 16} textAnchor={v === 0 ? 'start' : v === 1 ? 'end' : 'middle'}
            className={f.tMuted}>{v === 1 ? tx.oneSec : v}</text>)}
        </svg>
      </div>
      {st.gap && <p className={f.status} data-tone="warn" aria-live="polite">{tx.gap}</p>}
      <div className={f.readout}>
        <span className={f.line}><b>{tx.win}</b> N = {win} ms × {fs} ÷ 1000 = {st.n} {tx.samples}</span>
        <span className={f.line}><b>{tx.hop}</b> S = {hop} ms × {fs} ÷ 1000 = {st.s} {tx.samples}</span>
        <span className={f.line}><b>{tx.nFrames}</b> = ⌊({fs} − {st.n}) / {st.s}⌋ + 1 = <b>{st.frames}</b>{tx.lParen(fs)}</span>
        <span className={f.line}><b>{tx.df}</b> fs/N = {hz(st.df)} Hz</span>
        <span className={f.line}><b>{tx.span}</b> N/fs = {(st.span * 1000).toFixed(2)} ms</span>
        <span className={f.line}><b>{tx.tile}</b>{tx.tileLine(st.span.toFixed(4), hz(st.df))}</span>
        <span className={f.line}>{tx.paint(CHIRP_FROM, CHIRP_TO)}
          {rowH < 2 && tx.thin}{tx.right}</span>
      </div>
      <div role="group" aria-label={tx.fsGroup} className={f.row}>
        {FS_CHOICES.map(x => <button key={x} type="button" className={f.button} aria-pressed={fs === x} onClick={() => setFs(x)}>{x} Hz</button>)}
      </div>
      <DemoStepper label={tx.win} valueText={`${win} ms`} min={5} max={100} step={5} value={win} onChange={x => setWin(clamp(Math.round(x / 5) * 5, 5, 100))} />
      <DemoStepper label={tx.hop} valueText={`${hop} ms`} min={5} max={50} step={5} value={hop} onChange={x => setHop(clamp(Math.round(x / 5) * 5, 5, 50))} />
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

const CTC_T = {
  ja: {
    emptyChips: '（空の列）',
    title: 'フレームの記号をタップで変えて、縮めた結果を見る',
    framesLabel: (n: number, cycle: string) => `フレームの記号（${n} フレーム、タップで ${cycle}）`,
    frameAria: (i: number, x: string) => `フレーム ${i}：${x === BLANK ? '空白 ε' : x}。タップで切り替え`,
    s1: '① 連続する同じ記号をまとめる（×は元のフレーム数。薄い ε は②で消えます）',
    s2: '② ε を除く（最終のラベル列）',
    result: (x: string) => `ラベル列：${x}`,
    reverse: '順番を逆にすると？',
    r1: '逆の順 ①′ 先に ε を除く',
    r2: '逆の順 ②′ 連続する同じ記号をまとめる',
    same: (x: string) => `この列では逆の順でも ${x} で同じです。(a, ε, a) のように ε で区切られた同じ文字を作ってみてください。`,
    differ: (wrong: string, right: string) => `逆の順では ${wrong} になり、正しい順の ${right} と変わります。ε で区切られた同じ文字が1つにまとめられてしまいます。`,
    start: '最初の列',
    blanks: '空白だけ',
  },
  en: {
    emptyChips: '(empty sequence)',
    title: 'Tap the frame symbols to change them, and see the shrunk result',
    framesLabel: (n: number, cycle: string) => `Frame symbols (${n} frames; tap: ${cycle})`,
    frameAria: (i: number, x: string) => `Frame ${i}: ${x === BLANK ? 'blank ε' : x}. Tap to change`,
    s1: '① Merge consecutive identical symbols (× is the original number of frames; the faint ε go at ②)',
    s2: '② Remove ε (the final label sequence)',
    result: (x: string) => `Label sequence: ${x}`,
    reverse: 'What if the order is reversed?',
    r1: "Reversed ①′ Remove ε first",
    r2: "Reversed ②′ Merge consecutive identical symbols",
    same: (x: string) => `For this sequence, the reversed order gives the same, ${x}. Try making the same letter separated by ε, like (a, ε, a).`,
    differ: (wrong: string, right: string) => `The reversed order gives ${wrong}, different from ${right} in the right order. The same letters separated by ε get merged into 1.`,
    start: 'Starting sequence',
    blanks: 'Blanks only',
  },
  zh: {
    emptyChips: '（空序列）',
    title: '点击帧的符号来改变它，看折叠的结果',
    framesLabel: (n: number, cycle: string) => `帧的符号（${n} 帧，点击依次切换 ${cycle}）`,
    frameAria: (i: number, x: string) => `第 ${i} 帧：${x === BLANK ? '空白 ε' : x}。点击切换`,
    s1: '① 合并连续的相同符号（× 是原来的帧数。浅色的 ε 会在②中去掉）',
    s2: '② 去掉 ε（最终的标签序列）',
    result: (x: string) => `标签序列：${x}`,
    reverse: '顺序反过来会怎样？',
    r1: '反过来的顺序 ①′ 先去掉 ε',
    r2: '反过来的顺序 ②′ 合并连续的相同符号',
    same: (x: string) => `对这个序列，反过来的顺序也同样是 ${x}。试着做出像 (a, ε, a) 这样被 ε 隔开的相同字母。`,
    differ: (wrong: string, right: string) => `反过来的顺序得到 ${wrong}，与正确顺序的 ${right} 不同。被 ε 隔开的相同字母被合并成了 1 个。`,
    start: '最初的序列',
    blanks: '只有空白',
  },
} satisfies Record<Lang, unknown>;

// A list of symbols as chips; `faint` marks the ones that go at the next stage.
function Chips({ xs, faint, counts }: { xs: readonly string[]; faint?: (x: string) => boolean; counts?: number[] }) {
  const t = CTC_T[useLang()];
  if (xs.length === 0) return <div style={chipRow}><span style={{ color: 'var(--muted)' }}>{t.emptyChips}</span></div>;
  return <div style={chipRow}>
    {xs.map((x, i) => <span key={i} style={{ ...chip, opacity: faint?.(x) ? 0.35 : 1, borderStyle: faint?.(x) ? 'dashed' : 'solid' }}>
      {x}{counts && counts[i] > 1 && <small style={{ color: 'var(--muted)', fontWeight: 400, marginLeft: '.1rem' }}>×{counts[i]}</small>}
    </span>)}
  </div>;
}

function CtcCollapse() {
  const lang = useLang(), t = CTC_T[lang];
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
    <DemoCard title={t.title}>
      <p style={stageLabel}>{t.framesLabel(n, `${[BLANK, ...letters].join(' → ')} → ${BLANK}`)}</p>
      <div ref={wrapRef} style={{ display: 'grid', gridTemplateColumns: `repeat(${perRow}, minmax(32px, 1fr))`, gap: `${gap}px` }}>
        {frames.map((x, i) => <button key={i} type="button" className={f.button} aria-label={t.frameAria(i + 1, x)}
          onClick={() => tap(i)} style={{ padding: 0, minWidth: 32, display: 'grid', placeItems: 'center', lineHeight: 1.1, opacity: x === BLANK ? 0.75 : 1 }}>
          <small style={{ fontSize: '.7rem', color: 'var(--muted)' }}>{i + 1}</small>
          <span style={{ fontSize: '1.1rem', fontWeight: 700 }}>{x}</span>
        </button>)}
      </div>
      <p style={stageLabel}>{t.s1}</p>
      <Chips xs={merged} counts={runs} faint={x => x === BLANK} />
      <p style={stageLabel}>{t.s2}</p>
      <Chips xs={result} />
      <p className={f.status} data-tone="ok" aria-live="polite">{t.result(tuple(result, lang))}</p>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={reverse} onClick={() => setReverse(!reverse)}>{t.reverse}</button>
      </div>
      {reverse && <div>
        <p style={stageLabel}>{t.r1}</p>
        <Chips xs={dropped} />
        <p style={stageLabel}>{t.r2}</p>
        <Chips xs={wrong} />
        <p className={f.status} data-tone={same ? undefined : 'warn'} aria-live="polite">{same
          ? t.same(tuple(wrong, lang))
          : t.differ(tuple(wrong, lang), tuple(result, lang))}</p>
      </div>}
      <div className={f.row}>
        <button type="button" className={f.button} onClick={() => load(CTC_START)}>{t.start}</button>
        <button type="button" className={f.button} onClick={() => load(CTC_HELLO)}>hello</button>
        <button type="button" className={f.button} onClick={() => setFrames(frames.map(() => BLANK))}>{t.blanks}</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'stft-frames': () => <StftFrames />,
  'ctc-collapse': () => <CtcCollapse />,
};
