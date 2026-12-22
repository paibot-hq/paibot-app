import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoMetrics, DemoStepper, MiniTable, Note, ProgramView, Segments, Status, TimeChart, f, type Span, type Tone } from '../kit';
import { EXPECTED, PIECES, PROGRAM, START, press, step, waitRun, type Bar, type CpuState, type Method } from './io-math';

// architecture/io's demos. interrupt (step 4): press a key at any moment of a running program, with or without putting the register aside.
// wait (step 5): the same four pieces of data by asking, by interrupts and by DMA: what the CPU has left for its own work.

function say(s: CpuState, keep: boolean) {
  if (s.did === 'start') return '1行目から足し算を始めます。好きなところでキーを押してください。';
  if (s.did === 'pressed') return s.saved ? 'キーが押されました。いまは割込みの処理中なので、終わるまで待たせます。' : 'キーが押されました。CPUは、命令の区切りで気づきます。';
  if (s.did === 'taken') return `割込みを受け付けました。戻る場所（${s.saved?.at}行目）${keep ? `と R1 の値を退避` : 'だけを覚え、R1 は退避せず'}して、6行目へ移ります。`;
  if (s.did === 'back') return keep ? `R1 を元の値に戻して、${s.at}行目から続けます。` : `${s.at}行目へ戻りましたが、R1 は ${s.r1} のままです。`;
  if (s.at === null) return s.shown === EXPECTED ? `${s.shown} と表示しました。${!s.keys ? '一度も割り込まれませんでした。' : keep ? '途中で割り込まれても、答えは正しいままです。' : '割り込まれたのが R1 に 0 を入れる前だったので、今回は無事でした。'}` : `${s.shown} と表示しました。正しい答えは ${EXPECTED} です。割込みの処理が R1 を書きつぶしました。`;
  if (s.line === 6) return 'キーの番号 65 を R1 に入れました。R1 の前の中身は消えます。';
  if (s.line === 7) return '入力欄に文字が1つ届きました。';
  return `${s.line}行目を実行して、R1 は ${s.r1} です。`;
}

function Interrupt() {
  const [keep, setKeep] = useState(true);
  const [s, setState] = useState(START);
  const wrong = s.at === null && s.shown !== EXPECTED;
  const show = (x: number | null) => x === null ? '—' : x;
  return <DemoCard title="計算の途中で、キーを押してみる">
    <Segments label="割込みを受け付けるときの R1" value={keep ? 'keep' : 'lose'} onChange={value => { setKeep(value === 'keep'); setState(START); }} options={[{ value: 'keep', label: 'R1 を退避する' }, { value: 'lose', label: '退避しない' }]} />
    <ProgramView code={PROGRAM} at={s.at} />
    <Note>1〜5行目が本来のプログラム、6〜8行目がキーのための処理です。色のついた行を次に実行します。</Note>
    <MiniTable label="CPUと退避場所の中身" head={['R1', '戻る行', '退避した R1', '画面']} tone={(_, column): Tone | undefined => column === 3 && s.shown !== null ? (wrong ? 'bad' : 'ok') : column > 0 && column < 3 && s.saved ? 'on' : undefined}
      rows={[[show(s.r1), s.saved ? s.saved.at : '—', show(s.saved?.r1 ?? null), show(s.shown)]]} />
    <Status tone={s.at === null ? (wrong ? 'warn' : 'ok') : undefined}>{say(s, keep)}</Status>
    <div className={f.row}>
      <button type="button" className={f.button} disabled={s.at === null} onClick={() => setState(x => step(x, keep))}>1命令進める</button>
      <button type="button" className={f.button} disabled={s.at === null || s.pending} onClick={() => setState(press)}>キーを押す</button>
      <button type="button" className={f.button} disabled={s === START} onClick={() => setState(START)}>最初から</button>
    </div>
  </DemoCard>;
}

const METHODS = [{ value: 'ask', label: '聞き続ける' }, { value: 'interrupt', label: '1個ごとに割込み' }, { value: 'dma', label: 'DMA' }] as const;
const TONE: Record<Bar['kind'], Tone> = { own: 'ok', care: 'bad', device: 'dim', dma: 'on' };
const TEXT: Record<Bar['kind'], string> = { own: '仕事', care: '', device: '', dma: '' };
const spans = (bars: readonly Bar[]): Span[] => bars.map(bar => ({ from: bar.from, to: bar.to, tone: TONE[bar.kind], text: TEXT[bar.kind] }));

function Wait() {
  const [method, setMethod] = useState<Method>('ask');
  const [slow, setSlow] = useState(5);
  const run = waitRun(method, slow), asking = waitRun('ask', slow);
  const text = method === 'ask' ? 'CPUは「まだ？」と聞き続け、自分の仕事がまったく進みません。'
    : method === 'interrupt' ? (run.own < run.end - run.own ? `待ち時間が短いので、呼び出し（${run.interrupts} 回）の世話のほうが重くなっています。` : `待つ間は自分の仕事ができます。代わりに、1個届くたび、合わせて ${run.interrupts} 回呼ばれます。`)
      : 'CPUを使うのは、頼むときと、全部終わって呼ばれるときだけです。運ぶのはDMAコントローラです。';
  return <DemoCard title={`${PIECES}個のデータを、誰が待って誰が運ぶか`}>
    <Segments label="読み込み方" value={method} onChange={setMethod} options={METHODS} />
    <TimeChart label={`CPU、装置、DMAの時間の使い方。CPUの自分の仕事は ${run.own}`} end={26 > run.end ? 26 : run.end} rows={[
      { name: '装置', spans: spans(run.device) }, { name: 'CPU', spans: spans(run.cpu) }, { name: 'DMA', spans: spans(run.dma) },
    ]} />
    <Note>緑：CPUの自分の仕事。赤：入出力の世話。青：DMAが運ぶ。うすい色：装置が1個を用意する。</Note>
    <Status tone={method === 'ask' ? 'warn' : undefined}>{text}</Status>
    <DemoStepper label="装置が1個を用意する時間" valueText={`${slow}`} min={1} max={8} step={1} value={slow} onChange={setSlow} />
    <DemoMetrics items={[
      { label: 'CPUの自分の仕事', value: `${run.own} / ${run.end}`, accent: true },
      { label: '読み終わるまで', value: run.end === asking.end ? `${run.end}` : `${run.end}（聞き続けると ${asking.end}）` },
    ]} />
  </DemoCard>;
}

export const demos: LessonDemos = {
  'interrupt': Interrupt,
  'wait': Wait,
};
