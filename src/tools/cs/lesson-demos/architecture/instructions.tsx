import { useState, type ReactNode } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoStepper, Note, PlayerButtons, Segments, Status, f, usePlayer, type Tone } from '../kit';
import { CELLS, MODES, PC, PRESETS, assembly, read, resolve, run, type Machine, type Mode, type Phase, type Preset } from './instructions-math';

// architecture/instructions's demos. cycle (steps 3 and 4): the little computer fetching, decoding and executing, one at a time; with the
// HALT left out it runs into its own data. addressing (steps 5 and 6): the same operand 5, read in five ways.

const LINE: Record<Tone, string> = { now: 'var(--accent)', on: 'var(--accent)', ok: 'var(--success)', bad: 'var(--error)', dim: 'var(--line)' };
// Memory as four columns of cells: the address, what is in it, and a word about it.
function Memory({ cells, label }: { cells: readonly { value: number; word?: ReactNode; tone?: Tone }[]; label: string }) {
  return <div role="group" aria-label={label} style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 5 }}>
    {cells.map(({ value, word, tone }, i) => <div key={i} style={{
      display: 'grid', justifyItems: 'center', alignContent: 'start', padding: '2px 1px 4px', minHeight: 62, borderRadius: 7, border: `1.5px solid ${tone ? LINE[tone] : 'var(--line)'}`,
      background: tone && tone !== 'now' && tone !== 'dim' ? `color-mix(in srgb, ${LINE[tone]} 16%, var(--bg))` : 'var(--bg)', boxShadow: tone === 'now' ? 'inset 0 0 0 1.5px var(--accent)' : undefined, lineHeight: 1.35, fontVariantNumeric: 'tabular-nums' }}>
      <small style={{ fontSize: 11, color: 'var(--muted)' }}>{i + 1}番地</small>
      <strong style={{ fontSize: 16 }}>{value}</strong>
      <small style={{ fontSize: 11, color: tone && tone !== 'dim' ? LINE[tone] : 'var(--muted)', whiteSpace: 'nowrap' }}>{word ?? ' '}</small>
    </div>)}
  </div>;
}

// Three values side by side (registers), the one that just changed lit.
function Boxes({ items }: { items: readonly { label: string; value: string; accent?: boolean }[] }) {
  return <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 5 }}>
    {items.map(({ label, value, accent }) => <div key={label} style={{ display: 'grid', alignContent: 'space-between', padding: '4px 7px', borderRadius: 7, border: `1.5px solid ${accent ? 'var(--accent)' : 'var(--line)'}`, background: accent ? 'color-mix(in srgb, var(--accent) 12%, var(--bg))' : 'var(--bg)', lineHeight: 1.4 }}>
      <small style={{ fontSize: 11.5, color: 'var(--muted)' }}>{label}</small><strong style={{ fontSize: 17, fontVariantNumeric: 'tabular-nums' }}>{value}</strong>
    </div>)}
  </div>;
}

const PHASES: readonly { phase: Phase; label: string }[] = [{ phase: 'fetch', label: '取り出す' }, { phase: 'decode', label: '読み解く' }, { phase: 'execute', label: '実行する' }];

function say(now: Machine, before: Machine | undefined, preset: Preset): string {
  if (!before || now.ir === null) return 'PC は 1 です。1番地から始めます。';
  const { op, address } = read(now.ir), stray = preset.data[now.at];
  if (now.phase === 'fetch') return `${now.at}番地の ${now.ir} を取り出しました。PC はもう ${now.pc} に進んでいます。${stray ? `でも、これは${stray}のつもりで置いた数です。` : ''}`;
  if (now.phase === 'decode') return stray && op ? `${now.ir} は「${assembly(now.ir)}」と読めてしまいます。CPU は、${stray}だとは気づきません。` : `${now.ir} は「${assembly(now.ir)}」と読めます。`;
  if (op === 1) return stray ? `${address}番地の ${now.a} が A に入り、A にあった答えは消えました。` : `${address}番地の ${now.a} を A に入れました。`;
  if (op === 2) return `A の ${before.a} に、${address}番地の ${now.a - before.a} を足して ${now.a} です。`;
  if (op === 3) return `A の ${now.a} を、${address}番地に入れました。`;
  if (op === 4) return `A の ${before.a} から、${address}番地の ${before.a - now.a} を引いて ${now.a} です。`;
  if (op === 5) return now.jumped ? `A は 0 ではないので、PC を ${address} に書き換えました。${address}番地へ戻ります。` : 'A が 0 なので、PC はそのまま。次の番地へ進みます。';
  return stray ? '百の位が 0 なので、たまたま HALT と読まれて止まりました。' : '止まりました。';
}

function Cycle() {
  const [chosen, setChosen] = useState(0);
  const preset = PRESETS[chosen], states = run(preset.memory);
  const player = usePlayer(states.length, chosen);
  const now = states[player.at], next = states.findIndex((s, i) => i > player.at && s.phase === 'execute');
  const cells = now.memory.map((value, i) => {
    const address = i + 1, isCode = now.phase !== 'ready' && address === now.at;
    const tone: Tone | undefined = address === now.touched ? (now.wrote ? 'ok' : 'on') : isCode ? (preset.data[address] ? 'bad' : 'now') : undefined;
    const used = preset.memory[i] !== 0 || address <= (chosen === 1 ? 8 : chosen === 0 ? 4 : 0);
    return { value, tone, word: preset.data[address] ?? (used ? assembly(value) : undefined) };
  });
  const lost = chosen === 2 && player.at >= 10;
  return <DemoCard title="12マスのコンピュータを動かす">
    <Segments label="プログラム" value={chosen} onChange={setChosen} options={PRESETS.map(({ label }, value) => ({ value, label }))} />
    <Memory cells={cells} label="メモリ" />
    <Boxes items={[
      { label: 'PC（次に読む番地）', value: `${now.pc}`, accent: now.phase === 'fetch' || now.jumped },
      { label: '取り出した命令', value: now.ir === null ? '—' : `${now.ir}` },
      { label: 'A（手元の箱）', value: `${now.a}`, accent: now.phase === 'execute' && now.a !== states[player.at - 1].a },
    ]} />
    <p className={f.readout}>{PHASES.map(({ phase, label }, i) => <span key={phase}>{i > 0 && ' → '}{now.phase === phase ? <b style={{ color: 'var(--accent)', fontWeight: 700 }}>{label}</b> : label}</span>)}</p>
    <Status tone={now.halted && !lost ? 'ok' : lost ? 'warn' : undefined}>{say(now, states[player.at - 1], preset)}</Status>
    <PlayerButtons player={player} />
    <div className={f.row}><button type="button" className={f.button} disabled={next < 0} onClick={() => player.go(next)}>1命令ぶん進む</button></div>
  </DemoCard>;
}

function Addressing() {
  const [mode, setMode] = useState<Mode>('immediate');
  const [operand, setOperand] = useState(5);
  const [x, setX] = useState(2);
  const { address, value, looked } = resolve(mode, operand, x);
  const cells = CELLS.map((cell, i) => {
    const turn = looked.indexOf(i + 1);
    return { value: cell, tone: turn < 0 ? undefined : turn === looked.length - 1 ? 'ok' as const : 'on' as const, word: turn < 0 ? undefined : turn < looked.length - 1 ? '次の番地' : 'これを使う' };
  });
  const status = mode === 'immediate' ? `命令に書いた ${operand} が、そのまま使う値です。メモリは見に行きません。`
    : mode === 'direct' ? `${operand}番地の中身、${value} を使います。`
      : mode === 'indirect' ? `${operand}番地を見ると ${address} と書いてあります。それを番地と読んで、${address}番地の ${value} を使います。`
        : mode === 'indexed' ? `${operand} に X の ${x} を足して ${address}番地。その中身の ${value} を使います。`
          : `PC の ${PC} に ${operand} を足して ${address}番地。その中身の ${value} を使います。`;
  return <DemoCard title={`命令に書いた「${operand}」は、何を指す？`}>
    <Segments label="アドレス指定方式" value={mode} onChange={setMode} options={MODES} />
    <Memory cells={cells} label="メモリ" />
    <Status>{status}</Status>
    <Boxes items={[
      { label: '読みに行く番地', value: address === null ? 'なし' : `${address}` }, { label: '使う値', value: `${value}`, accent: true }, { label: 'メモリを見る回数', value: `${looked.length}回` },
    ]} />
    <DemoStepper label="命令に書く数" valueText={`${operand}`} min={1} max={6} step={1} value={operand} onChange={setOperand} />
    {mode === 'indexed' && <DemoStepper label="指標レジスタ X" valueText={`${x}`} min={0} max={6} step={1} value={x} onChange={setX} />}
    {mode === 'relative' && <Note>PC には、次の命令の番地 {PC} が入っているとします。</Note>}
  </DemoCard>;
}

export const demos: LessonDemos = {
  'cycle': Cycle,
  'addressing': Addressing,
};
