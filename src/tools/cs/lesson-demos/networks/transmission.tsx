import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoMetrics, DemoStepper, MiniTable, Note, Segments, Status, f, useElementWidth, type Tone } from '../kit';
import { duration, megabits, place, sendSeconds, trip } from './transmission-math';

// networks/transmission's demos. time (step 3): a file's size, the line's speed and its efficiency, beside what comes out when the 8 or
// the efficiency is forgotten. travel (step 5): the first and the last bit on their way, and what a faster line does to the wait.

const SPEEDS = [{ value: 10, label: '10 Mbps' }, { value: 100, label: '100 Mbps' }, { value: 1000, label: '1 Gbps' }] as const;
const BAR: Partial<Record<Tone, string>> = { ok: 'var(--success)', bad: 'var(--error)', on: 'var(--accent)' };

function Bar({ name, value, share, tone }: { name: string; value: string; share: number; tone: Tone }) {
  return <div>
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '.5rem', fontSize: '.88rem' }}><span>{name}</span><b>{value}</b></div>
    <div style={{ height: 14, borderRadius: 4, background: 'color-mix(in srgb, var(--muted) 18%, transparent)', overflow: 'hidden' }}>
      <div style={{ width: `${Math.max(0.6, share * 100)}%`, height: '100%', background: BAR[tone] }} />
    </div>
  </div>;
}

function Time() {
  const [size, setSize] = useState(100);
  const [speed, setSpeed] = useState<number>(100);
  const [percent, setPercent] = useState(100);
  const right = sendSeconds(size, speed, percent), noEight = right / 8, noShare = sendSeconds(size, speed, 100);
  const real = speed * percent / 100, n = (x: number) => Number(x.toPrecision(6)).toLocaleString('ja-JP');
  return <DemoCard title="ファイルが届くまで、何秒かかる？">
    <DemoStepper label="ファイルの大きさ" valueText={`${size} Mバイト`} min={10} max={500} step={10} value={size} onChange={setSize} />
    <Segments label="回線の速さ" value={speed} onChange={setSpeed} options={SPEEDS} />
    <DemoStepper label="伝送効率" valueText={`${percent}%`} min={10} max={100} step={5} value={percent} onChange={setPercent} />
    <MiniTable label="計算の3段階" head={['計算', '結果']} rows={[
      [`ビットに：${size} × 8`, `${n(megabits(size))} Mb`],
      [`速さ：${n(speed)} × ${percent / 100}`, `${n(real)} Mbps`],
      [`時間：${n(megabits(size))} ÷ ${n(real)}`, duration(right)],
    ]} tone={(row, column) => row === 2 && column === 1 ? 'ok' : undefined} />
    <Bar name="正しい計算" value={duration(right)} share={1} tone="ok" />
    <Bar name="8 を掛け忘れると" value={duration(noEight)} share={1 / 8} tone="bad" />
    <Bar name="効率を忘れると" value={duration(noShare)} share={noShare / right} tone={percent === 100 ? 'ok' : 'bad'} />
    <Status>{percent === 100 ? `看板どおりの速さが出れば ${duration(right)}です。効率を下げると、時間はどう延びるでしょう。`
      : `${duration(right)}。効率 ${percent}% なので、看板どおりのときの ${Number((100 / percent).toPrecision(3))} 倍かかります。`}</Status>
  </DemoCard>;
}

const LOADS = [{ value: 2_000, label: '短い文章 2kB' }, { value: 2_000_000, label: '写真 2MB' }, { value: 200_000_000, label: '動画 200MB' }] as const;
const WAYS = [{ value: 50, label: '50km' }, { value: 1_000, label: '1,000km' }, { value: 9_000, label: '9,000km' }] as const;

function Travel() {
  const [bytes, setBytes] = useState<number>(2_000);
  const [km, setKm] = useState<number>(9_000);
  const [fast, setFast] = useState(false);
  const [tenth, setTenth] = useState(0);
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const slow = trip(bytes, 100e6, km), quick = trip(bytes, 1e9, km), now = fast ? quick : slow;
  const t = now.total * tenth / 20, { head, tail } = place(now, t);
  const w = Math.max(260, Math.min(width, 520)), x = (share: number) => 24 + share * (w - 48);
  const gain = slow.total / quick.total, far = slow.travel / slow.total;
  const where = tenth === 0 ? 'これから送り出します。つまみを動かすと、データが線の上を進みます。'
    : tail >= 1 ? `${duration(now.total)} で、最後の1ビットまで届きました。`
      : head < 1 ? (tail > 0 ? '全部送り出しました。いまは、相手へ向かって移動している途中です。' : '先頭は移動中で、後ろはまだ送り出している途中です。')
        : tail > 0 ? '送り出しは終わりました。残りが次々に届いています。' : '先頭はもう届きましたが、後ろはまだ送り出している途中です。';
  return <DemoCard title="速い回線に替えると、どれだけ早く届く？">
    <Segments label="送るもの" value={bytes} onChange={value => { setBytes(value); setTenth(0); }} options={LOADS} />
    <Segments label="相手までの距離" value={km} onChange={value => { setKm(value); setTenth(0); }} options={WAYS} />
    <Segments label="回線の速さ" value={fast ? 1 : 0} onChange={value => { setFast(value === 1); setTenth(0); }} options={[{ value: 0, label: '100 Mbps' }, { value: 1, label: '1 Gbps（10倍）' }]} />
    <div ref={ref} className={f.svgWrap}>
      <svg width={w} height={84} viewBox={`0 0 ${w} 84`} role="img" aria-label={`送り手から相手までの線の上で、先頭は道のりの ${Math.round(head * 100)}%、最後尾は ${Math.round(tail * 100)}% の場所にある`}>
        <text x={4} y={16} className={f.tText}>送り手</text>
        <text x={w - 4} y={16} textAnchor="end" className={f.tText}>相手</text>
        <line x1={x(0)} y1={42} x2={x(1)} y2={42} className={f.sLine} strokeWidth={16} strokeLinecap="round" />
        {tenth > 0 && tail < 1 && <line x1={x(tail)} y1={42} x2={Math.max(x(tail) + 3, x(head))} y2={42} className={f.sAccent} strokeWidth={12} />}
        <circle cx={x(0)} cy={42} r={11} className={tail > 0 ? f.fOk : f.fMuted} />
        <circle cx={x(1)} cy={42} r={11} className={tail >= 1 ? f.fOk : f.fMuted} />
        <text x={w / 2} y={78} textAnchor="middle" className={f.tMuted}>送り始めてから {duration(t)}</text>
      </svg>
    </div>
    <DemoStepper label="時間を進める" valueText={`${tenth * 5}%`} min={0} max={20} step={1} value={tenth} onChange={setTenth} />
    <Status tone={tail >= 1 ? 'ok' : undefined}>{where}</Status>
    <DemoMetrics items={[{ label: '送り出す時間', value: duration(now.send) }, { label: '線を伝わる時間', value: duration(now.travel) }, { label: '全部届くまで', value: duration(now.total), accent: true }]} />
    <Note>100 Mbps なら {duration(slow.total)}、1 Gbps なら {duration(quick.total)}。{gain > 5 ? `回線を10倍速くすると、およそ ${Number(gain.toFixed(1))} 倍早く届きます。` : gain > 1.05 ? `10倍速い回線でも、早くなるのは ${gain.toFixed(1)} 倍ほどです。` : `待ち時間の ${Math.floor(far * 1000) / 10}% は距離のせいなので、10倍速い回線に替えてもほとんど変わりません。`}</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'time': Time,
  'travel': Travel,
};
