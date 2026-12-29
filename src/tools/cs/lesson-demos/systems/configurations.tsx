import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoStepper, GraphView, Note, Segments, Status, f, useElementWidth, type GraphEdge, type GraphNode } from '../kit';
import { APP, BASE, GUEST, MEMORY, NEW_OFF, OLD_OFF, PRICE, SHOPS, capacity, machinesOf, memoryMap, priceWith, rulesOf, screenOf, type Place, type Use, type Way } from './configurations-math';

// systems/configurations' demos. rule (step 3): the program for a discount kept on five terminals or on one server; update the
// machines, or stop them. boxes (step 5): applications packed into a server's memory in virtual machines or in containers.

const yen = (n: number) => `${n.toLocaleString('ja-JP')}円`;
const nameOf = (id: string) => id === 'AP' || id === 'DB' ? `${id}サーバ` : `店${id}の端末`;

function Rule() {
  const [place, setPlace] = useState<Place>('terminal');
  const [act, setAct] = useState<'fix' | 'stop'>('fix');
  const [updated, setUpdated] = useState<readonly string[]>([]);
  const [stopped, setStopped] = useState<readonly string[]>([]);
  const machines = machinesOf(place), rules = rulesOf(place), screens = SHOPS.map(shop => screenOf(place, shop, updated, stopped));
  const can = (id: string) => act === 'stop' || (rules.includes(id) && !updated.includes(id));
  const press = (id: string) => {
    if (!can(id)) return;
    if (act === 'fix') setUpdated(list => [...list, id]);
    else setStopped(list => list.includes(id) ? list.filter(x => x !== id) : [...list, id]);
  };
  const reset = () => { setUpdated([]); setStopped([]); };
  const nodes: GraphNode[] = machines.map(id => {
    const shop = SHOPS.findIndex(x => x === id), price = shop < 0 ? null : screens[shop];
    return {
      id, label: shop < 0 ? id : `店${id}`, x: shop < 0 ? 0.5 : shop / 4, y: shop >= 0 ? 0 : id === 'AP' ? 0.5 : 1,
      tone: stopped.includes(id) ? 'bad' : updated.includes(id) ? 'ok' : rules.includes(id) ? 'on' : undefined,
      ...(shop >= 0 && { badge: price === null ? '✕' : yen(price), badgeAt: 'above' as const }),
    };
  });
  const off = (a: string, b: string) => stopped.includes(a) || stopped.includes(b);
  const edges: GraphEdge[] = [
    ...SHOPS.map(shop => ({ from: shop, to: place === 'server' ? 'AP' : 'DB' })), ...(place === 'server' ? [{ from: 'AP', to: 'DB' }] : []),
  ].map(edge => ({ ...edge, tone: off(edge.from, edge.to) ? 'dim' as const : undefined }));
  const dead = screens.filter(price => price === null).length, done = rules.every(id => updated.includes(id)), mixed = new Set(screens.filter(price => price !== null)).size > 1;
  const status = dead ? `${machines.filter(id => stopped.includes(id)).map(nameOf).join('、')}が止まり、${dead === 5 ? '5店とも値段を出せません' : `値段を出せないのは${dead}店です。ほかの店は続けられます`}。`
    : done ? (place === 'server' ? `直したのはAPサーバの1台だけ。5店そろって${yen(priceWith(NEW_OFF))}になりました。` : `5台目まで直して、ようやく5店とも${yen(priceWith(NEW_OFF))}にそろいました。`)
      : mixed ? `直したのは${updated.length}台。同じパンなのに、店によって値段が違います。` : `割引が${OLD_OFF}%から${NEW_OFF}%に変わりました。青い機械に割引の計算が入っています。押して直してください。`;
  return <DemoCard title="割引のルールを、どこに置く？">
    <Segments label="割引の計算を置く場所" value={place} onChange={value => { setPlace(value); reset(); }} options={[{ value: 'terminal', label: '端末で計算' }, { value: 'server', label: 'サーバで計算' }]} />
    <GraphView label={`5つの店の端末と${place === 'server' ? 'APサーバ、' : ''}DBサーバ。画面の値段は、${SHOPS.map((shop, k) => `店${shop}が${screens[k] === null ? '出せない' : yen(screens[k])}`).join('、')}`} nodes={nodes} edges={edges} radius={21} height={250} onPick={press} />
    <Status tone={dead || (mixed && !done) ? 'warn' : done ? 'ok' : undefined}>{status}</Status>
    <Segments label="押したときの動き" value={act} onChange={setAct} options={[{ value: 'fix', label: '押すと直る' }, { value: 'stop', label: '押すと止まる' }]} />
    <div className={f.row} role="group" aria-label={act === 'fix' ? '直す機械' : '止める機械'}>
      {machines.map(id => <button key={id} type="button" className={f.button} disabled={!can(id)} aria-pressed={act === 'stop' ? stopped.includes(id) : updated.includes(id)}
        aria-label={`${nameOf(id)}を${act === 'fix' ? '直す' : stopped.includes(id) ? '動かす' : '止める'}`} onClick={() => press(id)}>{id}</button>)}
      <button type="button" className={f.button} disabled={!updated.length && !stopped.length} onClick={reset}>元に戻す</button>
    </div>
    <Note>丸の上の数字は、{yen(PRICE)}のパンを会員に売るときに各店の画面に出る値段です。DBサーバには、割引前の値段がしまってあります。図の丸を押しても、直したり止めたりできます。</Note>
  </DemoCard>;
}

// The layers of one server: three applications, what each brings with it, and what they share.
function Layers({ way, windows }: { way: Way; windows: boolean }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(250, Math.min(width, 420)), rowH = 31, gap = 4, third = (w - 2 * gap) / 3;
  const shared = way === 'vm' ? ['ハイパーバイザ', '物理サーバ'] : ['コンテナの管理', '土台のOS（Linux）', '物理サーバ'], own = way === 'vm' ? 2 : 1, h = (own + shared.length) * (rowH + gap) - gap;
  const box = (key: string, x: number, y: number, width: number, text: string, look: 'app' | 'guest' | 'base' | 'bad') => {
    const color = look === 'bad' ? 'var(--error)' : look === 'base' ? 'var(--muted)' : 'var(--accent)', deep = look === 'app';
    return <g key={key}>
      <rect x={x + 0.7} y={y + 0.7} width={width - 1.4} height={rowH - 1.4} rx={5} strokeWidth={1.3} strokeDasharray={look === 'bad' ? '4 3' : undefined}
        style={{ stroke: color, fill: `color-mix(in srgb, ${color} ${deep ? 100 : look === 'guest' ? 24 : 12}%, var(--surface))` }} />
      <text x={x + width / 2} y={y + rowH / 2 + 5} textAnchor="middle" className={f.tText} style={{ fontWeight: deep ? 700 : 400, ...(deep && { fill: 'var(--surface)' }) }}>{text}</text>
    </g>;
  };
  const broken = way === 'container' && windows;
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`下から${[...shared].reverse().join('、')}。その上に${way === 'vm' ? 'ゲストOSとアプリの組が' : 'アプリが'}3つ並ぶ${broken ? '。アプリCは動かない' : ''}`}>
      {['A', 'B', 'C'].map((name, k) => {
        const x = k * (third + gap), odd = k === 2 && windows;
        return [box(`${name} app`, x, 0, third, odd && broken ? `✕ アプリ${name}` : `アプリ${name}`, odd && broken ? 'bad' : 'app'),
          way === 'vm' && box(`${name} guest`, x, rowH + gap, third, odd ? 'Windows' : 'Linux', 'guest')];
      })}
      {shared.map((text, k) => box(text, 0, (own + k) * (rowH + gap), w, text, 'base'))}
    </svg>
  </div>;
}

const USES: Record<Use, { color: string; share: number }> = {
  base: { color: 'var(--muted)', share: 45 }, guest: { color: 'var(--accent)', share: 24 }, app: { color: 'var(--accent)', share: 100 }, free: { color: 'var(--line)', share: 0 },
};
function Memory({ cells }: { cells: readonly Use[] }) {
  return <div role="img" aria-label={`${MEMORY}GBのうち、アプリが${cells.filter(x => x === 'app').length}GB、ゲストOSが${cells.filter(x => x === 'guest').length}GB、空きが${cells.filter(x => x === 'free').length}GB`}
    style={{ display: 'grid', gridTemplateColumns: 'repeat(16, minmax(0, 1fr))', gap: 3 }}>
    {cells.map((use, k) => <span key={k} style={{ height: 22, borderRadius: 3, border: `1px ${use === 'free' ? 'dashed' : 'solid'} ${USES[use].color}`, background: `color-mix(in srgb, ${USES[use].color} ${USES[use].share}%, var(--surface))` }} />)}
  </div>;
}

function Boxes() {
  const [way, setWay] = useState<Way>('vm');
  const [windows, setWindows] = useState<'linux' | 'windows'>('linux');
  const [count, setCount] = useState(3);
  const max = capacity(way), over = count > max, broken = way === 'container' && windows === 'windows', cells = memoryMap(way, count), free = cells.filter(use => use === 'free').length;
  const status = broken ? 'アプリCは動きません。Windows用のアプリが頼れるカーネルが、この土台には無いからです。'
    : over ? `${count}個は入りません。この方式では${max}個が限界です。${way === 'vm' ? 'コンテナに替えてみてください。' : ''}`
      : way === 'vm' ? `アプリ${count}個のほかに、ゲストOSが${count}個分、合わせて${count * GUEST}GBを使っています。空きは${free}GB。` : `アプリ${count}個が、土台のOSを1つ、みんなで使っています。空きは${free}GB。`;
  return <DemoCard title={`メモリ${MEMORY}GBのサーバに、いくつ入る？`}>
    <Segments label="仕切り方" value={way} onChange={setWay} options={[{ value: 'vm', label: '仮想マシン' }, { value: 'container', label: 'コンテナ' }]} />
    <Layers way={way} windows={windows === 'windows'} />
    <Segments label="アプリCの種類" value={windows} onChange={setWindows} options={[{ value: 'linux', label: 'CもLinux用' }, { value: 'windows', label: 'CはWindows用' }]} />
    <Memory cells={cells} />
    <Note>1マスが1GB。灰色は土台（{BASE}GB）、淡い青はゲストOS（1つ{GUEST}GB）、はっきりした青はアプリ（1つ{APP}GB）です。大きさは説明のための数字です。</Note>
    <DemoStepper label="アプリの数" valueText={`${count} 個`} min={3} max={16} step={1} value={count} onChange={setCount} />
    <Status tone={broken || over ? 'warn' : undefined}>{status}</Status>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'rule': Rule,
  'boxes': Boxes,
};
