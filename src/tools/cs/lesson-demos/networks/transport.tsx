import { useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, DemoMetrics, DemoStepper, Note, PlayerButtons, Segments, Status, f, useElementWidth, usePlayer, type Cell, type Tone } from '../kit';
import { congestionRun, deliverRun, type DeliverState, type Piece, type Round } from './transport-math';

// networks/transport's demos. deliver (step 2): six pieces of which one is lost, by TCP and by UDP. congestion (step 5): the
// congestion window round trip by round trip, on a road as wide as you like.

const TONE: Record<Piece, Tone | undefined> = { waiting: 'dim', here: 'ok', held: 'now', lost: 'bad' };

function sayDeliver(s: DeliverState, tcp: boolean, lost: number) {
  if (s.event === 'start') return '6個に分けて送り出しました。「1つ進む」で、受信側に着く様子を見ます。';
  if (s.event === 'lost') return `${s.at}番は途中で消えました。受信側は、まだ気づいていません。`;
  if (s.event === 'arrive') return !tcp ? `${s.at}番が届き、すぐアプリに渡しました。返事は出しません。`
    : s.same ? `${s.at}番が届きましたが、${s.ack}番が抜けています。手元に置いて、もう一度「次は${s.ack}番」と返します。`
      : `${s.at}番が届きました。アプリに渡して、「次は${s.ack}番」と返します。`;
  if (s.event === 'fast') return `同じ「次は${s.ack}番」の追加が3回になった時点で、送信側は時間切れを待たずに${s.at}番を送り直しました。`;
  if (s.event === 'timeout') return `同じ返事の追加が${s.same}回だけでは、遅れているだけかもしれません。待ち時間が切れてから、${s.at}番を送り直します。`;
  return !lost ? '6個とも順番どおりに、アプリへ渡りました。'
    : tcp ? '送り直した分が届き、置いてあった分も続けて渡しました。アプリから見れば、何も欠けていません。' : `${lost}番は欠けたままです。その代わり、後ろの荷物は一度も待たされませんでした。`;
}

function Deliver() {
  const [protocol, setProtocol] = useState<'tcp' | 'udp'>('tcp');
  const [lost, setLost] = useState(2);
  const tcp = protocol === 'tcp', states = deliverRun(protocol, lost);
  const player = usePlayer(states.length, `${protocol} ${lost}`), s = states[player.at];
  const arrived: Cell[] = s.pieces.map((piece, k) => ({ text: piece === 'waiting' ? '…' : piece === 'lost' ? '×' : k + 1, tone: TONE[piece] }));
  return <DemoCard title="1つ消えたら、どうなる？">
    <Segments label="送り方" value={protocol} onChange={setProtocol} options={[{ value: 'tcp', label: 'TCP' }, { value: 'udp', label: 'UDP' }]} />
    <Segments label="途中で消える荷物" value={lost} onChange={setLost} options={[{ value: 0, label: '消えない' }, { value: 2, label: '2番が消える' }, { value: 5, label: '5番が消える' }]} />
    <Cells label="受信側に着いた荷物" cells={arrived} />
    <Cells label="アプリに渡った荷物" cells={s.app.map(n => ({ text: n, tone: 'ok' as Tone }))} from={null} empty="まだない" />
    <DemoMetrics items={[{ label: '送信側に最後に届いた返事', value: s.ack === null ? (tcp ? 'まだない' : 'UDPは返事をしない') : s.ack > 6 ? '全部そろった' : `次は${s.ack}番${s.same ? `（くり返し${s.same}回）` : ''}`, accent: tcp }]} />
    <Status tone={s.event === 'end' ? (tcp || !lost ? 'ok' : 'warn') : s.event === 'lost' ? 'warn' : undefined}>{sayDeliver(s, tcp, lost)}</Status>
    <PlayerButtons player={player} unit="つ" />
  </DemoCard>;
}

const ROUNDS = 25;

function Chart({ run, at, capacity }: { run: readonly Round[]; at: number; capacity: number }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(250, Math.min(width, 520)), h = 190, left = 24, bottom = 24, top = 10, most = Math.max(capacity + 2, 10);
  const x = (k: number) => left + 8 + k / (ROUNDS - 1) * (w - left - 16), y = (v: number) => h - bottom - v / most * (h - bottom - top);
  const seen = run.slice(0, at + 1);
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${at + 1}往復目までの窓の大きさ。いまは${run[at].window}`}>
      <line x1={left} y1={y(0)} x2={w - 4} y2={y(0)} className={f.sMuted} strokeWidth={1.5} />
      {[0, 5, 10, 15, 20].filter(v => v <= most).map(v => <g key={v}>
        {v > 0 && <line x1={left} y1={y(v)} x2={w - 4} y2={y(v)} className={f.sLine} strokeWidth={1} />}
        <text x={left - 5} y={y(v) + 4} textAnchor="end" className={f.tMuted}>{v}</text>
      </g>)}
      {[0, 4, 9, 14, 19, 24].map(k => <text key={k} x={x(k)} y={h - 6} textAnchor="middle" className={f.tMuted}>{k + 1}</text>)}
      <line x1={left} y1={y(capacity)} x2={w - 4} y2={y(capacity)} className={`${f.sError} ${f.dash}`} strokeWidth={2} />
      <polyline points={seen.map((round, k) => `${x(k)},${y(round.window)}`).join(' ')} className={f.sAccent} strokeWidth={2.5} strokeLinejoin="round" />
      {seen.map((round, k) => <circle key={k} cx={x(k)} cy={y(round.window)} r={round.lost || k === at ? 5 : 3} style={{ fill: round.lost ? 'var(--error)' : 'var(--accent)' }} />)}
    </svg>
  </div>;
}

function sayRound(run: readonly Round[], at: number, notice: 'acks' | 'timeout') {
  const now = run[at], before = run[at - 1];
  if (now.lost) return `${now.window}個送ったら、道の太さを超えて荷物が消えました。`;
  if (before?.lost) {
    const half = `目安を半分${run[at - 1].window % 2 ? '（端数は切り捨て）' : ''}の${now.threshold}にして`;
    return notice === 'acks' ? `くり返しの返事で気づきました。${half}、そこから再開します。` : `時間切れで気づきました。${half}、1個からやり直します。`;
  }
  if (!before) return 'まず1個だけ送って、様子を見ます。';
  return before.phase === 'start' ? `全部届いたので、${before.window}個から${now.window}個へ増やしました。${now.phase === 'avoid' ? '目安に達したので、次からは慎重にします。' : ''}` : `目安の${now.threshold}以上なので、1個だけ増やして${now.window}個にしました。`;
}

function Congestion() {
  const [capacity, setCapacity] = useState(12);
  const [notice, setNotice] = useState<'acks' | 'timeout'>('acks');
  const run = congestionRun(capacity, notice, ROUNDS);
  const player = usePlayer(ROUNDS, `${capacity} ${notice}`), now = run[player.at];
  return <DemoCard title="混み具合は、送ってみて探る">
    <Chart run={run} at={player.at} capacity={capacity} />
    <Note>横は何往復目か、縦は一度に送り出す荷物の数。赤い点線が、道が運べる数です。</Note>
    <Status tone={now.lost ? 'warn' : undefined}>{sayRound(run, player.at, notice)}</Status>
    <PlayerButtons player={player} unit="往復" />
    <Segments label="消えたことの気づき方" value={notice} onChange={setNotice} options={[{ value: 'acks', label: '同じ返事のくり返し' }, { value: 'timeout', label: '時間切れ' }]} />
    <DemoStepper label="道が運べる数" valueText={`${capacity} 個`} min={5} max={20} step={1} value={capacity} onChange={setCapacity} />
    <DemoMetrics items={[{ label: 'いま一度に送る数', value: `${now.window} 個`, accent: true }, { label: 'ここから慎重に増やす目安', value: `${now.threshold} 個` }]} />
  </DemoCard>;
}

export const demos: LessonDemos = {
  'deliver': Deliver,
  'congestion': Congestion,
};
