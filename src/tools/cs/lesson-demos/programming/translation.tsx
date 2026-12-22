import { useMemo, useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, DemoMetrics, GraphView, MiniTable, Note, PlayerButtons, ProgramView, Segments, Status, f, treeGraph, usePlayer } from '../kit';
import { PARTS, SOURCES, compile, lineText, link, type Stage } from './translation-math';

// programming/translation's demos. phases (step 3): one line of a program cut into tokens, put together as a tree, written out as
// instructions and made shorter, a small step at a time; two lines stop on an error on the way. link (step 5): object files laid one
// after another, the names they call looked up.

const STAGES: readonly { value: Stage; label: string }[] = [
  { value: 'lex', label: '1 切る' }, { value: 'tree', label: '2 組む' }, { value: 'code', label: '3 命令にする' }, { value: 'optimize', label: '4 減らす' },
];

function Phases() {
  const [source, setSource] = useState(0);
  const run = useMemo(() => compile(SOURCES[source]), [source]);
  const graph = useMemo(() => treeGraph(run.tree), [run]);
  const player = usePlayer(run.states.length, source);
  const s = run.states[player.at];
  const firstOf = (stage: Stage) => run.states.findIndex(state => state.stage === stage);
  const tones = (key: string) => key === s.node ? 'now' as const : s.stage === 'code' && s.node !== null && Number(key) < Number(s.node) ? 'dim' as const : undefined;
  const nodes = graph.nodes.filter(node => s.built.includes(node.id)).map(node => ({ ...node, tone: tones(node.id) }));
  const edges = graph.edges.filter(edge => s.built.includes(edge.from)).map(edge => ({ ...edge, tone: edge.from === s.node ? 'on' as const : undefined }));
  return <DemoCard title="1行が命令に変わるまで">
    <Segments label="翻訳する1行" value={source} onChange={setSource} options={SOURCES.map((text, value) => ({ value, label: text }))} />
    <div className={f.row} role="group" aria-label="段階">
      {STAGES.map(({ value, label }) => <button key={value} type="button" className={f.button} aria-pressed={s.stage === value} disabled={firstOf(value) < 0} onClick={() => player.go(firstOf(value))}>{label}</button>)}
    </div>
    {(s.stage === 'lex' || s.stage === 'tree') && <Cells label={s.stage === 'lex' ? '切り出したトークン' : 'トークンの列'} from={null} empty="まだありません"
      cells={s.tokens.map((token, at) => ({ text: token.text, mark: s.stage === 'lex' ? token.kind : undefined, tone: at === s.now ? (s.error ? 'bad' as const : 'now' as const) : undefined }))} />}
    {s.stage === 'lex' && <Note>残りの文字：<b style={{ fontFamily: 'ui-monospace, monospace' }}>{run.source.slice(s.tokens.at(-1)?.to ?? 0).trim() || 'なし'}</b></Note>}
    {(s.stage === 'tree' || s.stage === 'code') && run.tree && <GraphView nodes={nodes} edges={edges} height={56 + (graph.levels - 1) * 50} radius={16} label={`構文木。${nodes.length}個の節ができている`} />}
    {(s.stage === 'code' || s.stage === 'optimize') && <ProgramView code={s.lines.map(lineText).join('\n')} at={s.lit === null ? null : Math.min(s.lit, s.lines.length - 1) + 1} />}
    <Status tone={s.error ? 'warn' : player.last ? 'ok' : undefined}>{s.say}</Status>
    <PlayerButtons player={player} />
    {s.stage === 'optimize' && <DemoMetrics items={[{ label: 'はじめの命令', value: `${run.before} 個` }, { label: 'いまの命令', value: `${s.lines.length} 個`, accent: true }]} />}
  </DemoCard>;
}

function Link() {
  const [chosen, setChosen] = useState<readonly number[]>([0, 1]);
  const linked = link(chosen);
  const toggle = (index: number) => setChosen(chosen.includes(index) ? chosen.filter(k => k !== index) : [...chosen, index]);
  const status = linked.result === 'empty' ? '部品を選んでください。'
    : linked.result === 'twice' ? `${linked.twice.join('、')} という名前が2つの部品にあります。どちらをつなぐか決められず、誤りになります。`
      : linked.result === 'missing' ? `${linked.missing.join('、')} がどの部品にもありません。未解決の参照として、誤りになります。`
        : `すべての呼び出しに番地が入りました。${linked.size} バイトの実行できるファイルの完成です。`;
  const shown = (name: string, at: number | null) => <span key={name} style={{ display: 'block', whiteSpace: 'nowrap', ...(at === null && { color: 'var(--error)', fontWeight: 700 }) }}>{name} → {at ?? '？'}</span>;
  return <DemoCard title="部品をつないで、番地を決める">
    <Note>つなぐ部品を選びます。選んだ順に0番地から並び、呼ぶ相手の番地が決まります。</Note>
    <div className={f.row} role="group" aria-label="部品">
      {PARTS.map((part, index) => <button key={part.file} type="button" className={f.button} aria-pressed={chosen.includes(index)} onClick={() => toggle(index)}>{part.file}</button>)}
    </div>
    <MiniTable label="置いた部品と、呼び出し先の番地" head={['番地', '中身', '呼ぶ相手']}
      rows={linked.placed.map(({ part, from, to, calls }) => [
        <span key="at" style={{ whiteSpace: 'nowrap' }}>{from}〜{to}</span>,
        <span key="name" style={{ whiteSpace: 'nowrap' }}>{part.defines}</span>,
        calls.length ? calls.map(({ name, at }) => shown(name, at)) : 'なし',
      ])}
      tone={(row, column) => column === 1 ? (linked.placed[row].twice ? 'bad' : 'on') : undefined} />
    <Status tone={linked.result === 'ok' ? 'ok' : linked.result === 'empty' ? undefined : 'warn'}>{status}</Status>
    <div className={f.row}><button type="button" className={f.button} disabled={chosen.length === 0} onClick={() => setChosen([])}>全部はずす</button></div>
    <Note>oldtax.o には、tax.o と同じ tax という名前の関数が入っています。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'phases': Phases,
  'link': Link,
};
