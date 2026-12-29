import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoMetrics, GraphView, MiniTable, Note, PlayerButtons, Segments, Status, usePlayer, type Tone } from '../kit';
import { SERVER_IP, SERVER_PORT, bytesOf, journey, linkOf, packed, wrapRun, type Part, type WrapState } from './layers-math';

// networks/layers' demos. wrap (step 2): a message goes down the sender's four layers, one envelope each, and up the receiver's.
// journey (step 4): how far each machine between a PC and a server opens the envelopes, and which addresses stay the same.

const LAYERS = ['アプリ', 'TCP', 'IP', 'イーサネット'];
const PART: Record<Part['name'], { text: string; layer: number }> = {
  ether: { text: 'Eth', layer: 3 }, ip: { text: 'IP', layer: 2 }, tcp: { text: 'TCP', layer: 1 }, data: { text: '中身', layer: 0 }, fcs: { text: '検査', layer: 3 },
};
const SIZES = [{ value: 12, label: 'おはよう（12）' }, { value: 1460, label: '1,460' }] as const;

// A message in its envelopes: the box of what is inside wears the colour, the envelope just put on or being read a thick edge.
function Strip({ parts, layer, bad }: { parts: readonly Part[]; layer: number; bad: boolean }) {
  return <span style={{ display: 'flex', gap: 2, minWidth: 0 }}>
    {parts.map(part => {
      const own = PART[part.name].layer === layer, data = part.name === 'data', edge = bad ? 'var(--error)' : 'var(--accent)';
      return <span key={part.name} style={{
        flex: data ? '1 1 40px' : '0 0 auto', width: data ? undefined : 32, boxSizing: 'border-box', padding: '2px 0', textAlign: 'center', borderRadius: 4, lineHeight: 1.25, fontSize: 12, fontWeight: 700,
        border: `1.5px solid ${own ? edge : 'var(--line)'}`, boxShadow: own ? `inset 0 0 0 1px ${edge}` : undefined, color: 'var(--text)',
        background: data ? 'color-mix(in srgb, var(--accent) 22%, var(--bg))' : 'var(--bg)',
      }}>{PART[part.name].text}<br /><span style={{ fontWeight: 400, whiteSpace: 'nowrap' }}>{part.bytes.toLocaleString('ja-JP')}</span></span>;
    })}
  </span>;
}

function Stack({ title, side, states, data }: { title: string; side: WrapState['side']; states: readonly WrapState[]; data: number }) {
  const layers = packed(data), last = states[states.length - 1];
  return <div style={{ display: 'grid', gap: 3 }}>
    <strong style={{ fontSize: 13.5, color: 'var(--muted)' }}>{title}</strong>
    {LAYERS.map((name, layer) => {
      const state = states.find(s => s.side === side && s.layer === layer), now = last.side === side && last.layer === layer;
      return <div key={name} style={{ display: 'grid', gridTemplateColumns: '70px minmax(0, 1fr)', alignItems: 'center', gap: 6, minHeight: 39, opacity: state && !now ? 0.62 : 1 }}>
        <span style={{ fontSize: 11, whiteSpace: 'nowrap', fontWeight: now ? 700 : 400, color: now ? 'var(--accent)' : 'var(--muted)' }}>{name}</span>
        {state ? <Strip parts={layers[layer]} layer={layer} bad={state.lost} /> : <span style={{ borderBottom: '1px dashed var(--line)' }} />}
      </div>;
    })}
  </div>;
}

function sayWrap(s: WrapState, data: number) {
  const size = bytesOf(packed(data)[s.layer]).toLocaleString('ja-JP');
  if (s.lost) return '検査用の値が合いません。壊れたと分かったので、ここで捨てます。上の層には何も渡りません。';
  if (s.side === 'send') return [
    `アプリが ${size} バイトの中身を用意しました。`, `TCPのヘッダを前に付けて ${size} バイト。どのアプリ宛てかが書いてあります。`,
    `IPのヘッダを前に付けて ${size} バイト。どのコンピュータ宛てかが書いてあります。`, `前にヘッダ、後ろに検査用の値を付けて ${size} バイト。これが線を流れます。`,
  ][s.layer];
  return [
    `元の ${size} バイトがアプリに届きました。`, 'TCPのヘッダを読んで外し、書いてあった番号のアプリへ中身を渡します。',
    'IPのヘッダを読んで外し、「中身はTCP」とあるので、TCPの係へ渡します。', '検査に合格。いちばん外のヘッダと検査用の値を外し、「中身はIP」とあるので上へ渡します。',
  ][s.layer];
}

function Wrap() {
  const [data, setData] = useState<number>(12);
  const [line, setLine] = useState<'fine' | 'damaged'>('fine');
  const states = wrapRun(line === 'damaged');
  const player = usePlayer(states.length, `${line} ${data}`);
  const s = states[player.at], seen = states.slice(0, player.at + 1), total = bytesOf(packed(data)[3]);
  return <DemoCard title="包んで送り、開けて受け取る">
    <Segments label="中身の大きさ（バイト）" value={data} onChange={setData} options={SIZES} />
    <Stack title="送る側（上から下へ）" side="send" states={seen} data={data} />
    <Stack title="受け取る側（下から上へ）" side="receive" states={seen} data={data} />
    <Status tone={s.lost ? 'warn' : player.last ? 'ok' : undefined}>{sayWrap(s, data)}</Status>
    <PlayerButtons player={player} unit="段" />
    <Segments label="線の途中" value={line} onChange={setLine} options={[{ value: 'fine', label: '無事に届く' }, { value: 'damaged', label: '途中で1ビット化ける' }]} />
    <DemoMetrics items={[
      { label: '線を流れるバイト数', value: total.toLocaleString('ja-JP'), accent: true },
      { label: '封筒の分', value: `${total - data}（${Math.round((total - data) / total * 100)}%）` },
    ]} />
  </DemoCard>;
}

function Journey() {
  const [link, setLink] = useState<'wired' | 'wireless'>('wired');
  const wireless = link === 'wireless', stops = journey(wireless);
  const player = usePlayer(stops.length, link);
  const stop = stops[player.at], out = linkOf(player.at, wireless), first = player.first, last = player.last;
  const came = linkOf(Math.max(0, player.at - 1), wireless), wasFor = first ? null : stops[player.at - 1].next;
  // What a layer says when the machine opens it, as it came and as it goes out.
  const both = (layer: number, text: string) => stop.opens > layer ? [first ? '—' : text, last ? '—' : text] : ['開けない', 'そのまま'];
  const rows = [
    ['アプリ', ...both(3, 'おはよう')], ['TCP', ...both(2, `${SERVER_PORT}番宛て`)], ['IPの宛名', both(1, SERVER_IP)[0], first ? SERVER_IP : last ? '—' : 'そのまま'],
    ['外の宛名', wasFor ?? '—', stop.next ?? '—'], ['外の形式', first ? '—' : came, last ? '—' : out],
  ];
  // The rows of what the machine opens (the outer envelope has two).
  const opened = (row: number) => row >= 3 || 4 - row <= stop.opens;
  const status = first ? `中身から順に4段包んで送り出します。いちばん外の宛名は、隣の${stop.next}です。`
    : last ? '自分宛てなので4段とも開け、中身をアプリに渡します。'
      : stop.opens === 2 ? `外の封筒を外してIPの宛名を読み、次は${stop.next}と決めて、新しい封筒に入れ直します。`
        : wireless ? '見るのは外側の宛名だけ。無線の封筒を、同じ宛名の有線の封筒に替えて流します。' : '見るのは外側の宛名だけ。ルータAのつながる口へ、そのまま流します。';
  return <DemoCard title="途中の機器は、何段目まで開ける？">
    <Segments label="家の中のつなぎ方" value={link} onChange={setLink} options={[{ value: 'wired', label: '有線LAN' }, { value: 'wireless', label: '無線LAN' }]} />
    <GraphView label={`パソコンからサーバまでの道。いまは${stop.name}`} height={84} radius={20}
      nodes={stops.map((node, at) => ({ id: node.id, x: at / (stops.length - 1), y: 1, tone: at === player.at ? 'on' as Tone : undefined, badge: at === player.at ? node.name : undefined, badgeAt: 'above' as const }))}
      edges={stops.slice(1).map((node, at) => ({ from: stops[at].id, to: node.id, directed: true, tone: at < player.at ? 'on' as Tone : undefined }))} />
    <MiniTable label={`${stop.name}が開ける段`} head={['', '届く', '送り出す']} rows={rows.map(([name, ...cells]) => [<span key="name" style={{ whiteSpace: 'nowrap' }}>{name}</span>, ...cells])} tone={(row, column) => !opened(row) ? 'dim' : column > 0 && row === 3 && !first && !last && wasFor !== stop.next ? 'now' : row === 2 ? 'ok' : 'on'} />
    <Status tone={last ? 'ok' : undefined}>{status}</Status>
    <PlayerButtons player={player} unit="台" />
    <Note>{last ? 'いちばん外の宛名は区間ごとに ルータA、ルータB、サーバ と変わり、IPの宛名は最後まで同じでした。' : '「外の宛名」と「IPの宛名」の、どちらが変わっていくかに注目してください。'}</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'wrap': Wrap,
  'journey': Journey,
};
