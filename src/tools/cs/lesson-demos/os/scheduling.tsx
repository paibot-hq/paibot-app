import { useEffect, useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, DemoMetrics, MiniTable, Note, PlayerButtons, Segments, Status, TimeChart, fmt, usePlayer } from '../kit';
import { LEVELS, LINE, LINE_QUANTUM, QUANTA, SLICED, average, plan, response, turnaround, type Method } from './scheduling-math';

// os/scheduling's demos. line (step 3): the same three jobs in four orders, a unit of time a press; the averages of the orders run
// to the end stay for comparison. quantum (step 5): round robin with slices of 1 to 12, with and without the cost of switching.

const METHODS: readonly { value: Method; label: string }[] = [
  { value: 'fcfs', label: '到着順' }, { value: 'sjf', label: '短い順' }, { value: 'rr', label: '少しずつ交代' }, { value: 'priority', label: '優先度順' },
];
const WHY: Record<Method, string> = { fcfs: '先に来た', sjf: 'いちばん短い', rr: '列の先頭の', priority: '優先度がいちばん高い' };
const PLANS = Object.fromEntries((['together', 'apart'] as const).flatMap(when => METHODS.map(({ value }) => [`${when} ${value}`, plan(LINE[when], value, LINE_QUANTUM)])));

function Line() {
  const [when, setWhen] = useState<'together' | 'apart'>('together');
  const [method, setMethod] = useState<Method>('fcfs');
  const [seen, setSeen] = useState<readonly string[]>([]);
  const key = `${when} ${method}`, jobs = LINE[when], run = PLANS[key], player = usePlayer(run.end + 1, key), now = player.at;
  useEffect(() => { if (player.last) setSeen(keys => keys.includes(key) ? keys : [...keys, key]); }, [player.last, key]);
  const tick = now > 0 ? run.ticks[now - 1] : null, before = now > 1 ? run.ticks[now - 2].running : null;
  const times = turnaround(jobs, run), done = (name: string) => run.finish[name] <= now;
  let status = when === 'together' ? '時刻0に、3つとも並んでいます。「1手進む」で時計を1つ進めます。' : 'Aは時刻0、Bは1、Cは2に来ます。「1手進む」で時計を1つ進めます。';
  if (tick?.running) {
    const who = tick.running, cut = before && before !== who && run.finish[before] > tick.time;
    status = `時刻${tick.time}：${cut ? (method === 'rr' ? `${before} は時間切れで列の後ろへ。` : `${before} からCPUを取り上げます。`) : ''}${before === who ? `${who} が続けます。` : `${WHY[method]} ${who} がCPUを使います。`}`;
    if (done(who) && run.finish[who] === now) status += `${now} で ${who} が終わりました。`;
  }
  return <DemoCard title="A・B・C を、どの順に片づける？">
    <Segments label="並べ方" value={method} onChange={setMethod} options={METHODS} />
    <TimeChart label={`時刻${now}までの、CPUの使われ方`} end={run.end} now={now} rows={jobs.map(job => ({
      name: job.name, spans: run.slices.filter(s => s.name === job.name && s.from < now).map(s => ({ from: s.from, to: Math.min(s.to, now), tone: done(job.name) ? 'ok' as const : 'on' as const })) }))} />
    {method === 'rr' && <Note>1回に使えるのは {LINE_QUANTUM} までです。</Note>}
    <Cells cells={(tick?.queue ?? (when === 'together' ? ['A', 'B', 'C'] : ['A'])).map(name => ({ text: name }))} from={null} label="順番を待っている列" empty="誰もいません" />
    <Status>{status}</Status>
    <PlayerButtons player={player} />
    <MiniTable compact label="3つの仕事" head={['', '到着', '処理', '優先度', '到着から完了']} tone={(row, column) => column === 4 && done(jobs[row].name) ? 'ok' : undefined}
      rows={jobs.map((job, k) => [job.name, job.arrive, job.need, LEVELS[job.level], done(job.name) ? times[k] : '…'])} />
    <Segments label="仕事の来方" value={when} onChange={setWhen} options={[{ value: 'together', label: '3つ同時に来る' }, { value: 'apart', label: 'ずれて来る' }]} />
    <MiniTable label="最後まで進めた並べ方の、到着から完了までの平均" head={['最後まで進めると記録', '平均']} tone={row => METHODS[row].value === method ? 'on' : undefined}
      rows={METHODS.map(({ value, label }) => [label, seen.includes(`${when} ${value}`) ? fmt(average(turnaround(jobs, PLANS[`${when} ${value}`])), 2) : '…'])} />
  </DemoCard>;
}

function Quantum() {
  const [q, setQ] = useState(4);
  const [cost, setCost] = useState(1);
  const run = plan(SLICED, 'rr', q, cost), wasted = run.switches.length * cost, wait = average(response(SLICED, run)), end = plan(SLICED, 'rr', 1, 1).end;
  const status = q === 12 ? 'どの仕事も1回で終わるので、到着順と同じになりました。Cは、AとBが両方終わるまで始まりません。'
    : cost === 0 ? `切替えがただなら、細かく刻むほど、後ろの仕事も早く始まります。終わる時刻は ${run.end} のままです。`
      : q === 1 ? `すぐに全員が始まりますが、${run.end} のうち ${wasted} が切替えです。仕事はなかなか終わりません。`
        : `切替えは ${run.switches.length} 回。${run.end} のうち ${wasted} が切替えに消えました。`;
  return <DemoCard title="1回分を、どれだけ長くする？">
    <Segments label="1回に使える時間" value={q} onChange={setQ} options={QUANTA.map(value => ({ value, label: `${value}` }))} />
    <TimeChart label={`1回に使える時間が ${q} のときの、CPUの使われ方`} end={end} rows={[
      ...SLICED.map(job => ({ name: job.name, spans: run.slices.filter(s => s.name === job.name).map(s => ({ from: s.from, to: s.to })) })),
      { name: '切替え', spans: run.switches.map(s => ({ from: s.from, to: s.to, tone: 'bad' as const })) }]} />
    <Status tone={cost > 0 && q === 1 ? 'warn' : undefined}>{status}</Status>
    <DemoMetrics items={[{ label: '始まるまでの平均', value: fmt(wait, 1), accent: true }, { label: '全部終わる時刻', value: `${run.end}` }]} />
    <Segments label="1回の切替えにかかる時間" value={cost} onChange={setCost} options={[{ value: 1, label: '切替えは 1' }, { value: 0, label: '切替えは 0' }]} />
    <Note>時刻0に、A（12）、B（4）、C（8）がこの順に並んでいます。かっこの中は処理時間です。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'line': Line,
  'quantum': Quantum,
};
