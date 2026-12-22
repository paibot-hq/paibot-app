import { useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, GraphView, Note, Segments, Status, f, type GraphEdge, type GraphNode } from '../kit';
import { ENDS, ODD, THREE, accepted, fromTheEnd, sets, subsets, type Machine } from './automata-math';

// theory/automata's demos. walk (step 2): a deterministic machine read by hand, one letter a press, in three machines (the third is
// explained in step 4). branch (step 5): a nondeterministic machine is in several states at once, and the sets met so far are kept.

const LONGEST = 12;
const PLACES: Record<string, readonly [number, number]> = { 偶: [0.12, 0.7], 奇: [0.88, 0.7], A: [0.05, 0.4], B: [0.5, 0.4], C: [0.95, 0.4], 0: [0.05, 0.7], 1: [0.5, 0.7], 2: [0.95, 0.7] };

// The letters from one state to another on one arrow ("0, 1"); arrows both ways between two states bend apart, and one that passes
// over a state bends around it.
function arrows(m: Machine, lit: readonly string[]): GraphEdge[] {
  const out = new Map<string, { from: string; to: string; letters: string[] }>();
  for (const from of m.states) for (const letter of ['0', '1']) for (const to of m.delta[from][letter]) {
    const key = `${from} ${to}`, edge = out.get(key) ?? { from, to, letters: [] };
    edge.letters.push(letter);
    out.set(key, edge);
  }
  return [...out.values()].map(({ from, to, letters }) => {
    const far = Math.abs(m.states.indexOf(from) - m.states.indexOf(to)) > 1;
    return { from, to, label: letters.join(', '), directed: true, tone: lit.includes(`${from} ${to}`) ? 'on' : undefined, bend: from === to ? 0 : far ? -50 : out.has(`${to} ${from}`) ? -22 : 0 };
  });
}
const nodesOf = (m: Machine, at: readonly string[], place: (state: string, index: number) => readonly [number, number]): GraphNode[] => m.states.map((id, i) => {
  const [x, y] = place(id, i), here = at.includes(id);
  return { id, x, y, ring: m.accept.includes(id), tone: here ? (m.accept.includes(id) ? 'ok' : 'on') : undefined, badge: id === m.start ? '開始' : undefined, badgeAt: 'below' };
});

function Keys({ input, onChange }: { input: string; onChange: (input: string) => void }) {
  return <div className={f.row}>
    {['0', '1'].map(letter => <button key={letter} type="button" className={f.button} disabled={input.length >= LONGEST} onClick={() => onChange(input + letter)}>{letter} を読む</button>)}
    <button type="button" className={f.button} disabled={input === ''} onClick={() => onChange(input.slice(0, -1))}>1文字戻す</button>
    <button type="button" className={f.button} disabled={input === ''} onClick={() => onChange('')}>最初から</button>
  </div>;
}

const MACHINES = { odd: ODD, ends: ENDS, three: THREE };
const NOTES = {
  odd: '0 では動かず、1 を読むたびに行き来します。1 が奇数個のときだけ「奇」にいます。',
  ends: '01 で終わる並びだけを受理します。C を通り過ぎてしまったら、受理ではなくなります。',
  three: '読んだ並びを2進数とみて、3で割り切れるときだけ「余り0」（余0）にいます。3つの丸で足りる理由は、このあと種明かしします。',
};
function Walk() {
  const [which, setWhich] = useState<keyof typeof MACHINES>('odd');
  const [input, setInput] = useState('');
  const m = MACHINES[which], run = sets(m, input), at = run[run.length - 1][0], before = input === '' ? null : run[run.length - 2][0], ok = accepted(m, [at]);
  const last = input.slice(-1), name = (state: string) => which === 'three' ? `余り${state}` : state;
  const moved = before === null ? `まだ何も読んでいません。いまは開始の「${name(at)}」です。` : before === at ? `${last} を読んで「${name(at)}」に留まりました。` : `${last} を読んで「${name(before)}」から「${name(at)}」へ移りました。`;
  const value = which === 'three' && input ? `2進数の ${input} は ${parseInt(input, 2)}。` : '';
  return <DemoCard title="1文字読むたびに、丸から丸へ">
    <Segments label="受理する並び" value={which} onChange={value => { setWhich(value); setInput(''); }} options={[{ value: 'odd', label: '1 が奇数個' }, { value: 'ends', label: '01 で終わる' }, { value: 'three', label: '3の倍数' }]} />
    <GraphView nodes={nodesOf(m, [at], id => PLACES[id]).map(node => which === 'three' ? { ...node, label: `余${node.id}` } : node)} edges={arrows(m, before === null ? [] : [`${before} ${at}`])} height={which === 'ends' ? 172 : 140} radius={21} label={`状態遷移図。いまは ${name(at)}`} />
    <Cells from={null} label="読んだ文字" cells={[...input].map((text, i) => ({ text, tone: i === input.length - 1 ? 'now' as const : undefined }))} empty="まだ無い" />
    <Status tone={ok ? 'ok' : undefined}>{moved}{value}{ok ? 'ここで終われば受理します。' : 'ここで終わると受理しません。'}</Status>
    <Keys input={input} onChange={setInput} />
    <Note>{NOTES[which]}</Note>
  </DemoCard>;
}

const joined = (set: readonly string[]) => set.length ? set.join('・') : '無し';
function Branch() {
  const [back, setBack] = useState<2 | 3>(2);
  const [input, setInput] = useState('');
  const [seen, setSeen] = useState<readonly string[]>(['A']);
  const m = fromTheEnd(back), run = sets(m, input), at = run[run.length - 1], before = input === '' ? null : run[run.length - 2], ok = accepted(m, at);
  const all = subsets(m).states.length;
  const read = (next: string) => {
    setInput(next);
    const names = sets(m, next).map(joined);
    setSeen(old => next === '' ? old : [...old, ...names.filter((name, i) => !old.includes(name) && names.indexOf(name) === i)]);
  };
  const lit = before === null ? [] : before.flatMap(from => m.delta[from][input.slice(-1)].map(to => `${from} ${to}`));
  const gone = before?.some(from => m.delta[from][input.slice(-1)].length === 0);
  const status = before === null ? 'はじめは A だけにいます。' : `${input.slice(-1)} を読んで、いま ${joined(at)} にいます。${gone ? `${m.states[back]} にいた道は、行き先が無いので消えました。` : ''}${ok ? `二重丸の ${m.states[back]} に届いた道があるので、ここで終われば受理します。` : `${m.states[back]} に届いた道が無いので、ここで終わると受理しません。`}`;
  return <DemoCard title="分かれ道では、両方へ進む">
    <Segments label="受理する並び" value={back} onChange={value => { setBack(value); setInput(''); setSeen(['A']); }} options={[{ value: 2, label: '後ろから2番目が 1' }, { value: 3, label: '後ろから3番目が 1' }]} />
    <GraphView nodes={nodesOf(m, at, (_, i) => [0.04 + 0.92 * i / back, 0.7])} edges={arrows(m, lit)} height={140} radius={20} label={`状態遷移図。いまいるのは ${joined(at)}`} />
    <Cells from={null} label={`読んだ文字（後ろから${back}番目に印）`} cells={[...input].map((text, i) => ({ text, tone: i === input.length - back ? (text === '1' ? 'ok' as const : 'bad' as const) : undefined }))} empty="まだ無い" />
    <Status tone={ok ? 'ok' : undefined}>{status}</Status>
    <Keys input={input} onChange={read} />
    <Cells from={null} label={`これまでに現れた「いる場所の組」 ${seen.length} 通り`} cells={seen.map(text => ({ text, tone: text === joined(at) ? 'on' as const : undefined }))} />
    <Note>{seen.length >= all ? `これで全部です。どう読んでも、${all} 通りより増えません。` : '0 と 1 をいろいろな順に読ませると、組は何通りまで増えるでしょう。'}</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'walk': Walk,
  'branch': Branch,
};
