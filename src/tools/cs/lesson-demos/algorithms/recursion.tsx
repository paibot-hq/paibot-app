import { useMemo, useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, DemoMetrics, DemoStepper, GraphView, Note, PlayerButtons, Segments, Status, f, treeGraph, useElementWidth, usePlayer, type BinaryNode } from '../kit';
import { PEGS, callRun, canMove, fewestMoves, hanoiRun, moveDisc, startPegs, type Call, type Fn, type Pegs } from './recursion-math';

// algorithms/recursion's demos. calls (step 4): the calls of a factorial or a Fibonacci number growing into a tree, a call or a return a
// step, with or without remembering. hanoi (step 6): the tower, moved by hand or by the recursive program, with the calls that wait.

const toNode = (call: Call): BinaryNode => ({ key: call.key, label: `${call.n}`, left: call.left && toNode(call.left), right: call.right && toNode(call.right) });

function Calls() {
  const [fn, setFn] = useState<Fn>('fib');
  const [n, setN] = useState(4);
  const [memo, setMemo] = useState<'no' | 'yes'>('no');
  const remember = fn === 'fib' && memo === 'yes';
  const run = useMemo(() => callRun(fn, n, remember), [fn, n, remember]);
  const graph = useMemo(() => treeGraph(toNode(run.root)), [run]);
  const player = usePlayer(run.states.length, `${fn} ${n} ${remember}`);
  const s = run.states[player.at];
  const call = run.calls[Number(s.key)], name = `${fn}(${call.n})`;
  const shown = (key: string) => Number(key) < s.called;
  const nodes = graph.nodes.filter(node => shown(node.id)).map(node => {
    const back = s.returned.includes(node.id), running = s.waiting.at(-1) === node.id;
    return { ...node, tone: back ? 'ok' as const : running ? 'now' as const : 'on' as const };
  });
  const edges = graph.edges.filter(edge => shown(edge.to)).map(edge => ({ ...edge, tone: s.returned.includes(edge.to) ? 'ok' as const : 'on' as const, label: s.returned.includes(edge.to) ? `${run.calls[Number(edge.to)].value}` : undefined }));
  let status: string;
  if (s.event === 'call') {
    status = call.known ? `${name} の答えは、もう覚えています。計算し直しません。`
      : call.base ? `${name} を呼び出しました。止まる条件に当たるので、これ以上は呼び出しません。`
        : call.parent === null ? `${name} を呼び出しました。先に ${fn}(${call.n - 1}) の答えが要ります。`
          : `${name} を呼び出しました。呼び出した側は、答えが返るのを待っています。`;
  } else status = player.last ? `${name} が ${call.value} を返しました。呼び出しは全部で ${s.called} 回でした。` : `${name} が ${call.value} を返しました。待っていた側が続きを計算します。`;
  return <DemoCard title="呼び出しが増えて、戻ってくるまで">
    <Segments label="関数" value={fn} onChange={setFn} options={[{ value: 'fib', label: 'フィボナッチ fib' }, { value: 'fact', label: '階乗 fact' }]} />
    <DemoStepper label="はじめの引数 n" valueText={`${n}`} min={1} max={5} step={1} value={n} onChange={setN} />
    <GraphView nodes={nodes} edges={edges} height={52 + (graph.levels - 1) * 48} radius={13} label={`${fn}(${n}) の呼び出しの木。いま ${s.called} 回呼び出し、${s.waiting.length} 個が答えを待っている`} />
    <Status tone={player.last ? 'ok' : undefined}>{status}</Status>
    <PlayerButtons player={player} />
    <DemoMetrics items={[
      { label: '呼び出した回数', value: `${s.called} 回`, accent: true },
      { label: 'まだ終わっていない', value: `${s.waiting.length} 個` },
    ]} />
    {fn === 'fib' && <Segments label="同じ計算を覚えるか" value={memo} onChange={setMemo} options={[{ value: 'no', label: '毎回計算する' }, { value: 'yes', label: '答えを覚えておく' }]} />}
    <Note>丸の中は引数、線の横の数は返した値です。緑は、もう終わった呼び出しです。</Note>
  </DemoCard>;
}

function Tower({ pegs, discs, lit, from, onPick }: { pegs: Pegs; discs: number; lit: number | null; from: number | null; onPick?: (peg: number) => void }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(260, Math.min(width, 480)), third = w / 3, discH = 20, base = 30 + discs * discH, h = base + 30;
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={pegs.map((peg, k) => `棒${PEGS[k]}に${peg.length}枚`).join('、')}>
      {pegs.map((peg, k) => {
        const x = (k + 0.5) * third;
        return <g key={PEGS[k]} onClick={onPick && (() => onPick(k))} style={onPick && { cursor: 'pointer' }}>
          <rect x={k * third} y={0} width={third} height={h} style={{ fill: 'transparent' }} />
          <line x1={x} y1={14} x2={x} y2={base} className={from === k ? f.sAccent : f.sMuted} strokeWidth={from === k ? 6 : 4} />
          <line x1={x - third / 2 + 6} y1={base + 2} x2={x + third / 2 - 6} y2={base + 2} className={f.sMuted} strokeWidth={4} />
          {peg.map((disc, level) => {
            const wide = 26 + (disc - 1) / Math.max(1, discs - 1) * (third - 40);
            return <g key={disc}>
              <rect x={x - wide / 2} y={base - (level + 1) * discH + 1} width={wide} height={discH - 2} rx={6} className={disc === lit ? f.fOk : f.fAccent} />
              <text x={x} y={base - (level + 1) * discH + 15} textAnchor="middle" className={f.tText} style={{ fill: 'var(--surface)', fontWeight: 700 }}>{disc}</text>
            </g>;
          })}
          <text x={x} y={h - 8} textAnchor="middle" className={from === k ? f.tAccent : f.tText}>{PEGS[k]}</text>
        </g>;
      })}
    </svg>
  </div>;
}

function ByHand({ discs }: { discs: number }) {
  const [pegs, setPegs] = useState<Pegs>(() => startPegs(discs));
  const [from, setFrom] = useState<number | null>(null);
  const [moves, setMoves] = useState(0);
  const [say, setSay] = useState('動かしたい円盤のある棒を押し、次に行き先の棒を押します。');
  const done = pegs[2].length === discs, fewest = fewestMoves(discs);
  const again = () => { setPegs(startPegs(discs)); setFrom(null); setMoves(0); setSay('動かしたい円盤のある棒を押し、次に行き先の棒を押します。'); };
  const pick = (peg: number) => {
    if (done) return;
    if (from === null) {
      if (pegs[peg].length === 0) { setSay(`棒 ${PEGS[peg]} には円盤がありません。`); return; }
      setFrom(peg);
      setSay(`棒 ${PEGS[peg]} のいちばん上の円盤を、どこへ動かしますか。`);
      return;
    }
    setFrom(null);
    if (peg === from) { setSay('選び直してください。'); return; }
    if (canMove(pegs, from, peg) !== 'ok') { setSay(`${pegs[from].at(-1)} の円盤は、それより小さい ${pegs[peg].at(-1)} の上には置けません。`); return; }
    setPegs(moveDisc(pegs, from, peg));
    setMoves(moves + 1);
    setSay(`${pegs[from].at(-1)} の円盤を、${PEGS[from]} から ${PEGS[peg]} へ動かしました。`);
  };
  return <>
    <Tower pegs={pegs} discs={discs} lit={null} from={from} onPick={pick} />
    <Segments label="棒を選ぶ" value={from} onChange={pick} options={PEGS.map((peg, value) => ({ value, label: `棒 ${peg}` }))} />
    <Status tone={done ? 'ok' : undefined}>{done ? (moves === fewest ? `${moves}手で完成。これがいちばん少ない手数です。` : `${moves}手で完成。いちばん少ない手数は ${fewest}手です。`) : say}</Status>
    <div className={f.row}><button type="button" className={f.button} disabled={moves === 0 && from === null} onClick={again}>最初から</button></div>
    <DemoMetrics items={[{ label: '動かした回数', value: `${moves} 手`, accent: true }, { label: 'いちばん少ない手数', value: `${fewest} 手` }]} />
  </>;
}

function ByProgram({ discs }: { discs: number }) {
  const states = useMemo(() => hanoiRun(discs), [discs]);
  const player = usePlayer(states.length, discs);
  const s = states[player.at], ask = s.asks[s.asks.length - 1];
  return <>
    <Tower pegs={s.pegs} discs={discs} lit={s.disc} from={null} />
    <Cells label={player.last ? '最後の1手を頼んだ流れ（左が大もと）' : 'まだ終わっていない頼みごと（左が大もと）'} from={null} cells={s.asks.map((a, at) => ({ text: `${a.count}枚 ${PEGS[a.from]}→${PEGS[a.to]}`, tone: at === s.asks.length - 1 ? 'now' : undefined }))} />
    <Status tone={player.last ? 'ok' : undefined}>{s.disc === null ? `「${discs}枚を A から C へ」と頼まれました。`
      : player.last ? `${states.length - 1}手で、すべて C に移りました。`
        : ask.count === 1 ? `1の円盤を ${PEGS[s.from]} から ${PEGS[s.to]} へ動かしました。`
          : `上の${ask.count - 1}枚がどいたので、${s.disc}の円盤を ${PEGS[s.from]} から ${PEGS[s.to]} へ動かしました。`}</Status>
    <PlayerButtons player={player} />
    <DemoMetrics items={[{ label: '動かした回数', value: `${player.at} 手`, accent: true }, { label: '全部で', value: `${states.length - 1} 手` }]} />
  </>;
}

function Hanoi() {
  const [discs, setDiscs] = useState(3);
  const [mode, setMode] = useState<'hand' | 'program'>('hand');
  return <DemoCard title="ハノイの塔を A から C へ">
    <Segments label="動かし方" value={mode} onChange={setMode} options={[{ value: 'hand', label: '自分で動かす' }, { value: 'program', label: '再帰の手順を見る' }]} />
    <DemoStepper label="円盤の数" valueText={`${discs} 枚`} min={1} max={5} step={1} value={discs} onChange={setDiscs} />
    {mode === 'hand' ? <ByHand key={discs} discs={discs} /> : <ByProgram discs={discs} />}
  </DemoCard>;
}

export const demos: LessonDemos = {
  'calls': Calls,
  'hanoi': Hanoi,
};
