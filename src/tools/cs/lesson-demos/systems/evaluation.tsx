import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoMetrics, DemoStepper, Note, Segments, Status, TimeChart, f, useElementWidth } from '../kit';
import { GAP, SERVICE, counter, meanService, meanWait, visits, waitTimes, type Pattern } from './evaluation-math';

// systems/evaluation's demos. register (step 2): ten customers at one counter, coming evenly or not, with services that vary or not.
// curve (step 3): how the wait grows with the share of time the counter is busy, for customers who come at random.

const LAST = 60;

function Register() {
  const [pattern, setPattern] = useState<Pattern>('even');
  const [service, setService] = useState(SERVICE);
  const run = visits(pattern, service), wait = meanWait(run), longest = Math.max(...run.map(v => v.start - v.come));
  const busy = Math.round(service / GAP * 100);
  const status = wait === 0 ? (service === GAP ? '店員はずっと忙しいのに、待つ人は1人もいません。間隔も会計の長さも、きっちりそろっているからです。' : `待つ人は1人もいません。来る間隔が、いつも会計より長いからです。`)
    : `来た人数も、会計の平均も同じですが、平均${wait.toFixed(1)}分の待ち時間が生まれました。いちばん長い人は${Number(longest.toFixed(2))}分待っています。`;
  return <DemoCard title="同じ10人でも、来かたで列が変わる">
    <Segments label="ばらつき" value={pattern} onChange={setPattern} options={[{ value: 'even', label: 'きっちり5分おき' }, { value: 'come', label: 'ばらばらに来る' }, { value: 'both', label: '会計の長さもばらばら' }]} />
    <TimeChart label={`10人の、来てから会計を終えるまで。平均の待ち時間は${wait.toFixed(1)}分`} end={LAST} unit="分"
      rows={run.map((v, k) => ({ name: `${k + 1}人目`, spans: [...(v.start > v.come ? [{ from: v.come, to: v.start, tone: 'bad' as const }] : []), { from: v.start, to: v.end, tone: 'ok' as const }] }))} />
    <Note>赤は並んでいる時間、緑は会計の時間。横軸は、店を開けてからの分です。</Note>
    <DemoStepper label="会計の平均の長さ" valueText={`${service} 分`} min={2} max={5} step={0.5} value={service} onChange={setService} />
    <Status tone={wait > 0 ? 'warn' : 'ok'}>{status}</Status>
    <DemoMetrics items={[{ label: '待ち時間の平均', value: `${wait.toFixed(1)} 分`, accent: true }, { label: '50分のうち会計をしている割合', value: `${busy}%（平均 ${Number(meanService(run).toFixed(2))} 分 × 10人）` }]} />
  </DemoCard>;
}

const TOP = 20;

function Curve() {
  const [perHour, setPerHour] = useState(30);
  const [seconds, setSeconds] = useState(60);
  const { rho, times, wait, stay, waiting } = counter(perHour, seconds);
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(250, Math.min(width, 480)), h = 210, left = 34, right = 12, top = 22, bottom = 36;
  const x = (r: number) => left + r * (w - left - right), y = (t: number) => h - bottom - Math.min(t, TOP) / TOP * (h - top - bottom);
  const line = Array.from({ length: 96 }, (_, k) => k / 100).map(r => `${x(r).toFixed(1)} ${y(waitTimes(r) ?? TOP).toFixed(1)}`).join(' L ');
  const minutes = (t: number | null) => t === null ? '延び続ける' : t < 1 ? `${Math.round(t * 60)} 秒` : `${Number(t.toFixed(1))} 分`;
  const status = times === null ? '来る人数が、さばける人数に追いつきました。列は長くなり続けて、平均は決まりません。'
    : `利用率 ${Number(rho.toFixed(3))}。並ぶ時間は、会計${times.toFixed(times < 1 ? 2 : 1)}回分です。${rho >= 0.9 ? 'あと少し増えるだけで、列は大きく延びます。' : rho <= 0.5 ? 'まだ余裕があります。' : ''}`;
  return <DemoCard title="忙しさを上げると、待ち時間はどう延びる？">
    <div ref={ref} className={f.svgWrap}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`利用率と待ち時間の曲線。いまの利用率は${rho.toFixed(2)}、待ち時間は${times === null ? '延び続ける' : `会計${times.toFixed(1)}回分`}`}>
        {[0, 5, 10, 15, 20].map(t => <g key={t}>
          <line x1={left} x2={w - right} y1={y(t)} y2={y(t)} className={f.sLine} strokeWidth={1} />
          <text x={left - 6} y={y(t) + 4} textAnchor="end" className={f.tMuted}>{t}</text>
        </g>)}
        {[0, 0.2, 0.4, 0.6, 0.8, 1].map(r => <text key={r} x={x(r)} y={h - bottom + 16} textAnchor="middle" className={f.tMuted}>{r}</text>)}
        <text x={left - 26} y={13} className={f.tMuted}>待ち時間（会計の何回分か）</text>
        <text x={(left + w - right) / 2} y={h - 4} textAnchor="middle" className={f.tMuted}>利用率</text>
        <line x1={x(1)} x2={x(1)} y1={top} y2={h - bottom} className={`${f.sError} ${f.dash}`} strokeWidth={1.6} />
        <path d={`M ${line}`} className={f.sAccent} strokeWidth={3} strokeLinejoin="round" />
        {times === null ? <text x={x(1) - 8} y={y(17.5)} textAnchor="end" className={f.tError}>限界を超えた</text> : <g>
          <path d={`M ${x(rho)} ${h - bottom} V ${y(times)}${times > TOP ? '' : ` H ${left}`}`} className={`${f.sText} ${f.dash}`} strokeWidth={1.2} />
          {times > TOP ? <text x={x(rho) - 14} y={y(17.5)} textAnchor="end" className={f.tText}>図の上に、はみ出した ↑</text>
            : <circle cx={x(rho)} cy={y(times)} r={7} className={f.fAccent} style={{ stroke: 'var(--surface)', strokeWidth: 2 }} />}
        </g>}
      </svg>
    </div>
    <Status tone={times === null || rho >= 0.9 ? 'warn' : undefined}>{status}</Status>
    <DemoStepper label="1時間に来る人数" valueText={`${perHour} 人`} min={6} max={66} step={3} value={perHour} onChange={setPerHour} />
    <DemoStepper label="1人の会計（平均）" valueText={`${seconds} 秒`} min={30} max={90} step={15} value={seconds} onChange={setSeconds} />
    <DemoMetrics items={[{ label: '並んで待つ時間（平均）', value: minutes(wait), accent: true }, { label: '会計が終わるまで（平均）', value: minutes(stay) }, { label: '列で待っている人数（平均）', value: waiting === null ? '増え続ける' : `${waiting.toFixed(1)} 人` }]} />
    <Note>レジは1台。お客は偶然のタイミングで来て、会計の長さもばらつくものとしています。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'register': Register,
  'curve': Curve,
};
