import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoMetrics, GraphView, MiniTable, Note, PlayerButtons, Segments, Status, f, usePlayer, type GraphEdge, type GraphNode, type Tone } from '../kit';
import { EMPTY, HOSTS, TABLES, TTL, choose, hops, matches, send, without, type Box, type Host, type HopState, type Place, type Target } from './routing-lan-math';

// networks/routing-lan's demos. hops (step 2): a packet handed from machine to machine, each choosing one row of its own table; take a
// row away and it goes round about, or in circles until its TTL runs out. switch (step 5): frames on a LAN while a switch learns.

const SPOTS: Record<Place, [number, number]> = { PC: [0, 0.75], R1: [0.3, 0.75], R2: [0.6, 0.45], R3: [0.6, 1], R4: [1, 0.45], A: [0.6, 0], B: [1, 1], C: [1, 0] };
const LINKS: [Place, Place][] = [['PC', 'R1'], ['R1', 'R2'], ['R1', 'R3'], ['R2', 'R3'], ['R2', 'R4'], ['R2', 'A'], ['R3', 'B'], ['R4', 'C']];
const TARGETS = [{ value: '198.51.100.200', label: 'B' }, { value: '198.51.100.7', label: 'A' }, { value: '203.0.113.9', label: 'C' }, { value: '10.0.0.5', label: 'どこにも無い相手' }] as const;
type Ip = typeof TARGETS[number]['value'];
const CUTS = {
  none: { label: 'そのまま', tables: TABLES },
  detour: { label: 'R1 の /25 の行を消す', tables: without(TABLES, 'R1', '198.51.100.128/25') },
  loop: { label: 'R4 の C 宛ての行を消す', tables: without(TABLES, 'R4', '203.0.113.0/24') },
} as const;
type Cut = keyof typeof CUTS;

function sayHop(s: HopState, hopsSoFar: number) {
  if (s.result === 'delivered') return `${s.at} に届きました。通ったルータは ${hopsSoFar} 台です。`;
  if (s.result === 'noroute') return `${s.at} の表に合う行がありません。渡す相手が決まらないので、捨てます。`;
  if (s.result === 'expired') return `${s.at} で残り回数（TTL）が 0 になりました。ぐるぐる回り続けないように、捨てます。`;
  const row = `/${s.route!.len}`, hand = s.route!.via === null ? `同じネットワークの ${s.next} へ直接渡します。` : `${s.next} へ渡します。`;
  return s.fits > 1 ? `${s.at}：合う行は ${s.fits} つ。いちばん範囲の狭い ${row} の行を使い、${hand}` : `${s.at}：合う行は ${row} の1つだけ。${hand}`;
}

function Hops() {
  const [ip, setIp] = useState<Ip>('198.51.100.200');
  const [cut, setCut] = useState<Cut>('none');
  const tables = CUTS[cut].tables, states = hops(tables, ip);
  const player = usePlayer(states.length, `${ip} ${cut}`);
  const s = states[player.at], walked = states.slice(0, player.at + 1).map(state => state.at);
  const ended = s.result === 'noroute' || s.result === 'expired';
  const nodes: GraphNode[] = (Object.keys(SPOTS) as Place[]).map(id => ({
    id, x: SPOTS[id][0], y: SPOTS[id][1],
    tone: id === s.at ? (s.result === 'delivered' ? 'ok' : ended ? 'bad' : 'on') : undefined,
  }));
  const used = (a: Place, b: Place) => walked.some((place, i) => i > 0 && ((walked[i - 1] === a && place === b) || (walked[i - 1] === b && place === a)));
  const edges: GraphEdge[] = LINKS.map(([from, to]) => {
    const next = s.next !== null && ((from === s.at && to === s.next) || (to === s.at && from === s.next));
    return next ? { from: s.at, to: s.next!, tone: 'now', directed: true } : { from, to, tone: used(from, to) ? 'on' : undefined };
  });
  const table = tables[s.at] ?? null, chosen = table && choose(table, ip);
  return <DemoCard title="荷物を1台ずつ手渡していく">
    <Segments label="宛先" value={ip} onChange={setIp} options={TARGETS.map(({ value, label }) => ({ value, label: value === '10.0.0.5' ? label : `${label} 宛て` }))} />
    <GraphView nodes={nodes} edges={edges} height={230} label={`PC からルータ R1〜R4 を通って、サーバ A・B・C へつながる図。荷物はいま ${s.at} にある`} />
    <MiniTable label="いま運んでいる荷物" head={['宛先 IP', ip]} rows={[['TTL', s.ttl], ['次の相手', s.next ?? '—']]} tone={(row, c): Tone | undefined => c === 0 ? undefined : row === 1 && s.next ? 'now' : row === 0 && s.result === 'expired' ? 'bad' : undefined} />
    <Status tone={s.result === 'delivered' ? 'ok' : ended ? 'warn' : undefined}>{sayHop(s, walked.length - 2)}</Status>
    <PlayerButtons player={player} />
    {table && <MiniTable label={`${s.at} の経路表`} head={[`${s.at} の表`, '次の相手']} rows={table.map(route => [`${route.net}/${route.len}`, route.via ?? '直接'])}
      tone={row => s.result === 'expired' ? 'dim' : table[row] === chosen ? 'on' : matches(table[row], ip) ? 'now' : 'dim'} />}
    {table && <Note>枠つきの行が宛先に合う行、色つきの行が実際に使う行です。</Note>}
    <Segments label="表の行を消してみる" value={cut} onChange={setCut} options={(Object.keys(CUTS) as Cut[]).map(value => ({ value, label: CUTS[value].label }))} />
    <Note>残り回数（TTL）は、ルータが受け取るたびに1つ減ります。この図では {TTL} から始めます。</Note>
  </DemoCard>;
}

const CORNERS: Record<Host, [number, number]> = { A: [0, 0], B: [1, 0], C: [0, 1], D: [1, 1] };

function Switch() {
  const [box, setBox] = useState<Box>('switch');
  const [from, setFrom] = useState<Host>('A');
  const [to, setTo] = useState<Target>('C');
  const [s, setS] = useState(EMPTY);
  const last = s.last, name = box === 'switch' ? 'スイッチ' : 'ハブ';
  const pickFrom = (host: Host) => { setFrom(host); if (host === to) setTo(HOSTS.find(h => h !== host)!); };
  const nodes: GraphNode[] = [
    ...HOSTS.map((host): GraphNode => ({
      id: host, x: CORNERS[host][0], y: CORNERS[host][1], badge: `差込口${HOSTS.indexOf(host) + 1}`, badgeAt: CORNERS[host][1] ? 'below' : 'above',
      tone: !last ? undefined : host === last.from ? 'on' : !last.got.includes(host) ? undefined : last.to === 'all' || last.to === host ? 'ok' : 'bad',
    })),
    { id: 'box', label: box === 'switch' ? 'SW' : 'HUB', x: 0.5, y: 0.5 },
  ];
  const edges: GraphEdge[] = HOSTS.map(host => {
    if (last?.from === host) return { from: host, to: 'box', tone: 'on', directed: true };
    if (last?.got.includes(host)) return { from: 'box', to: host, tone: last.to === 'all' || last.to === host ? 'ok' : 'bad', directed: true };
    return { from: 'box', to: host };
  });
  const text = !last ? `${name}をつないだばかりです。送り手と宛先を選んで、送ってみてください。`
    : `${last.learned ? `「${last.from} は差込口${HOSTS.indexOf(last.from) + 1}」と覚えました。` : ''}${
      last.how === 'direct' ? `${last.to} の場所は表にあるので、差込口${HOSTS.indexOf(last.to as Host) + 1}だけに出します。`
        : last.how === 'flood' ? `${last.to} の場所はまだ知らないので、来た口以外の全部に出します。`
          : last.how === 'hub' ? 'ハブは宛先を見ないので、来た口以外の全部に出します。' : '全員宛てなので、来た口以外の全部に出します。'}`;
  return <DemoCard title="スイッチは、だれの場所を覚えていくか">
    <Segments label="つなぐ箱" value={box} onChange={value => { setBox(value); setS(EMPTY); }} options={[{ value: 'switch', label: 'スイッチ' }, { value: 'hub', label: 'ハブ' }]} />
    <GraphView nodes={nodes} edges={edges} height={210} radius={20} label={`4台の機器 A〜D を${name}につないだ図`} />
    <Note>緑は宛先に届いたもの、赤は関係のない機器にまで届いたものです。</Note>
    <Status>{text}</Status>
    <Note>送り手</Note>
    <Segments label="送り手" value={from} onChange={pickFrom} options={HOSTS.map(value => ({ value, label: value }))} />
    <Note>宛先</Note>
    <Segments label="宛先" value={to} onChange={setTo} options={[...HOSTS.filter(host => host !== from).map(value => ({ value: value as Target, label: value as string })), { value: 'all', label: '全員' }]} />
    <div className={f.row}>
      <button type="button" className={f.button} onClick={() => setS(x => send(x, box, from, to))}>{from} から{to === 'all' ? '全員' : ` ${to} `}へ送る</button>
      <button type="button" className={f.button} disabled={s === EMPTY} onClick={() => setS(EMPTY)}>最初から</button>
    </div>
    {box === 'switch' && <MiniTable label="スイッチが覚えた表" head={['覚えた名札', '差込口']} rows={s.table.length ? s.table.map(host => [`${host} の MAC アドレス`, HOSTS.indexOf(host) + 1]) : [['まだ何も知らない', '—']]}
      tone={row => last?.learned && row === s.table.length - 1 ? 'on' : undefined} />}
    <DemoMetrics items={[{ label: '送った回数', value: `${s.sent}` }, { label: '関係ない機器に届いた数', value: `${s.extra}`, accent: true }]} />
  </DemoCard>;
}

export const demos: LessonDemos = {
  'hops': Hops,
  'switch': Switch,
};
