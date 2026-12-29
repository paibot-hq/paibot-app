import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoMetrics, DemoStepper, MiniTable, Note, Segments, Status, f, useElementWidth } from '../kit';
import { BASE, HOMES, INSIDE_PORT, MINE, NAT_START, SENDERS, STRANGE_PORT, answer, bitsOf, block, maskOf, send, stranger, type NatState, type SenderId } from './addressing-math';

// networks/addressing' demos. split (step 2): the prefix cuts 192.168.1.0-255 into towns; are two machines in the same one?
// nat (step 5): two homes use the same private addresses, and the routers' tables keep the answers apart.

// The 256 addresses in a line, cut into blocks; mine lit, with the two machines on it.
function Line({ prefix, other }: { prefix: number; other: number }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(240, Math.min(width, 520)), pad = 10, x = (a: number) => pad + a / 256 * (w - 2 * pad);
  const mine = block(MINE, prefix), theirs = block(other, prefix), count = 256 / mine.size, same = mine.first === theirs.first;
  const dot = (a: number, text: string, cls: string) => <g>
    <line x1={x(a + 0.5)} y1={20} x2={x(a + 0.5)} y2={50} className={cls === f.fText ? f.sText : f.sError} strokeWidth={2.5} />
    <text x={Math.max(pad + 4, Math.min(w - pad - 4, x(a + 0.5)))} y={14} textAnchor="middle" className={f.tText} style={{ fontWeight: 700 }}>{text}</text>
  </g>;
  const near = Math.abs(x(MINE) - x(other)) < 16;
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={68} viewBox={`0 0 ${w} 68`} role="img" aria-label={`0から255までが${count}個の区画に分かれ、AとBは${same ? '同じ' : '別の'}区画にあります`}>
      {Array.from({ length: count }, (_, k) => <rect key={k} x={x(k * mine.size)} y={24} width={x((k + 1) * mine.size) - x(k * mine.size)} height={22} className={f.sMuted} strokeWidth={1}
        style={{ fill: k * mine.size === mine.first ? 'color-mix(in srgb, var(--accent) 30%, var(--surface))' : k * mine.size === theirs.first ? 'color-mix(in srgb, var(--error) 18%, var(--surface))' : 'var(--bg)' }} />)}
      {dot(MINE, near ? '' : 'A', f.fText)}
      {dot(other, near ? 'A B' : 'B', f.fText)}
      <text x={x(0)} y={63} textAnchor="start" className={f.tMuted}>0</text>
      {prefix > 24 && <text x={x(128)} y={63} textAnchor="middle" className={f.tMuted}>128</text>}
      <text x={x(256)} y={63} textAnchor="end" className={f.tMuted}>255</text>
    </svg>
  </div>;
}

// The last number's eight bits: those of the network filled, those of the machine open.
function BitRow({ name, value, prefix }: { name: string; value: number; prefix: number }) {
  return <div style={{ display: 'grid', gridTemplateColumns: '3.6em minmax(0, 1fr)', gap: 6, alignItems: 'center', fontVariantNumeric: 'tabular-nums' }}>
    <span style={{ fontSize: 13.5, fontWeight: 700 }}>{name}</span>
    <span style={{ display: 'flex', gap: 2, maxWidth: 260 }}>{bitsOf(value).map((bit, k) => {
      const network = k < prefix - 24;
      return <span key={k} style={{ flex: '1 1 0', textAlign: 'center', padding: '4px 0', borderRadius: 4, fontWeight: 700, marginLeft: k === prefix - 24 && k > 0 ? 6 : 0,
        border: `1.5px solid ${network ? 'var(--accent)' : 'var(--line)'}`, background: network ? 'color-mix(in srgb, var(--accent) 22%, var(--bg))' : 'var(--bg)' }}>{bit}</span>;
    })}</span>
  </div>;
}

function Split() {
  const [prefix, setPrefix] = useState(24);
  const [other, setOther] = useState(130);
  const mine = block(MINE, prefix), theirs = block(other, prefix), same = mine.first === theirs.first;
  const reserved = other === theirs.first ? 'ネットワークそのものを表す' : other === theirs.last ? '全員宛てに使う' : null;
  const status = other === MINE ? 'AとBが同じアドレスです。同じネットワークの中では、同じアドレスを2台には使えません。'
    : reserved ? `${BASE}.${other} は、この区切り方では${reserved}アドレスなので、機器には付けられません。`
      : same ? `${prefix === 24 ? '前の24ビットが' : '青いビットまで全部'}同じなので、AとBは同じネットワークにいます。直接やり取りできます。`
        : '青いビットに違いがあるので、別のネットワークです。Bへ送るには、ルータに頼みます。';
  return <DemoCard title="区切りを動かすと、隣の人が別の町の人になる">
    <DemoStepper label="ネットワーク部の長さ" valueText={`/${prefix}`} min={24} max={30} step={1} value={prefix} onChange={setPrefix} />
    <Line prefix={prefix} other={other} />
    <Note>前の24ビット（{BASE}）はAもBも同じです。最後の数の8ビットを並べると：</Note>
    <BitRow name={`A .${MINE}`} value={MINE} prefix={prefix} />
    <BitRow name={`B .${other}`} value={other} prefix={prefix} />
    <Status tone={other === MINE || reserved ? 'warn' : same ? 'ok' : undefined}>{status}</Status>
    <DemoStepper label="Bのアドレス" valueText={`${BASE}.${other}`} min={0} max={255} step={1} value={other} onChange={setOther} />
    <MiniTable label="Aのネットワーク" head={['', 'Aのネットワーク']} rows={[
      ['マスク', `255.255.255.${maskOf(prefix)}`], ['最初', `${BASE}.${mine.first}`], ['最後', `${BASE}.${mine.last}`],
    ]} />
    <DemoMetrics items={[{ label: 'できる区画の数', value: `${256 / mine.size}` }, { label: '1区画で機器に付けられる数', value: `${mine.size} − 2 = ${mine.usable}`, accent: true }]} />
  </DemoCard>;
}

const sayNat = (state: NatState) => {
  const event = state.event;
  if (!event) return '送る人を選んで「サーバへ送る」を押してください。3人とも、中では同じ 50000 番を使っています。';
  if (event.kind === 'stranger') return `自宅のルータの ${STRANGE_PORT} 番に、いきなり届きました。表にないので、中の誰宛てか分からず、捨てます。`;
  const who = SENDERS.find(s => s.id === event.sender)!, home = HOMES[who.home];
  return event.kind === 'out' ? `差出人 ${who.address} の ${INSIDE_PORT} 番を、${home.name}のルータが ${home.address} の ${event.port} 番に書き換えて送りました。`
    : `返事は ${home.address} の ${event.port} 番宛て。表を引いて ${who.address} に書き換え、${who.name}に渡しました。`;
};

function Nat() {
  const [who, setWho] = useState<SenderId>('pc');
  const [state, setState] = useState(NAT_START);
  const event = state.event, lit = event && event.kind !== 'stranger' ? event : null;
  const rows = state.tables.flatMap((table, home) => table.map(entry => ({ home, ...entry })));
  return <DemoCard title="同じアドレスの家が2軒。返事は届く？">
    <Segments label="送る人" value={who} onChange={setWho} options={SENDERS.map(s => ({ value: s.id, label: s.name }))} />
    <Note>{SENDERS.find(s => s.id === who)!.name}のアドレスは {SENDERS.find(s => s.id === who)!.address} です。</Note>
    <div className={f.row}>
      <button type="button" className={f.button} onClick={() => setState(s => send(s, who))}>サーバへ送る</button>
      <button type="button" className={f.button} disabled={event?.kind !== 'out'} onClick={() => setState(answer)}>サーバが返事する</button>
      <button type="button" className={f.button} onClick={() => setState(stranger)}>外からいきなり届く</button>
      <button type="button" className={f.button} disabled={state === NAT_START} onClick={() => setState(NAT_START)}>最初から</button>
    </div>
    <Status tone={event?.kind === 'back' ? 'ok' : event?.kind === 'stranger' ? 'warn' : undefined}>{sayNat(state)}</Status>
    {HOMES.map((home, h) => {
      const mine = rows.filter(row => row.home === h);
      return <div key={home.name} style={{ display: 'grid', gap: 4 }}>
        <Note><b>{home.name}のルータの表</b>（外側は {home.address}）</Note>
        <MiniTable label={`${home.name}のルータの表`} head={['外の番号', '中のアドレスと番号']} tone={row => lit && mine[row]?.sender === lit.sender ? 'on' : undefined}
          rows={mine.length ? mine.map(row => [row.port, `${SENDERS.find(s => s.id === row.sender)!.address} の ${INSIDE_PORT}`]) : [['—', 'まだ何もない']]} />
      </div>;
    })}
    <Note>サーバに見えるのは、ルータの外側のアドレスと番号だけです。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'split': Split,
  'nat': Nat,
};
