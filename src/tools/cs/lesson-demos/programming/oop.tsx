import { useMemo, useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, Note, PlayerButtons, Segments, Status, f, useElementWidth, usePlayer } from '../kit';
import { ATTACK, CLASSES, MANY, SCENES, inWords, judge, lookup, type ClassName, type LookState, type Many, type Method, type Scene } from './oop-math';

// programming/oop's demos. lookup (step 4): a method asked of an object is looked for from the object's own class upwards, a class a
// step, and again from the bottom when the method found calls self. multiplicity (step 6): a line of a class diagram with a
// multiplicity at each end, and four scenes it allows or not.

const NAMES: readonly ClassName[] = ['Slime', 'Dragon', 'FireDragon'];
const MONO = { fontFamily: 'ui-monospace, Menlo, Consolas, monospace', fontSize: 12 } as const;

function Tree({ state }: { state: LookState }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(256, Math.min(width, 440)), bw = 112;
  const place: Record<ClassName, { x: number; y: number }> = { Monster: { x: w / 2, y: 4 }, Slime: { x: bw / 2 + 4, y: 106 }, Dragon: { x: w - bw / 2 - 4, y: 106 }, FireDragon: { x: w - bw / 2 - 4, y: 198 } };
  const height = (name: ClassName) => 26 + Math.max(1, CLASSES[name].methods.length) * 18 + 6;
  const h = 198 + height('FireDragon') + 6;
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Monster の子が Slime と Dragon、Dragon の子が FireDragon。いま見ているクラスは ${state.at ?? 'まだない'}`}>
      {(Object.keys(CLASSES) as ClassName[]).map(name => {
        const parent = CLASSES[name].parent;
        if (!parent) return null;
        const from = place[name], to = place[parent], bottom = to.y + height(parent), mid = bottom + 24;
        return <g key={name}>
          <path d={`M ${from.x} ${from.y} V ${mid} H ${to.x} V ${bottom + 11}`} className={f.sMuted} strokeWidth={1.6} />
          <polygon points={`${to.x},${bottom} ${to.x - 7},${bottom + 12} ${to.x + 7},${bottom + 12}`} className={f.sMuted} style={{ fill: 'var(--surface)' }} strokeWidth={1.6} />
        </g>;
      })}
      {(Object.keys(CLASSES) as ClassName[]).map(name => {
        const { x, y } = place[name], { methods } = CLASSES[name], now = state.at === name, tone = now ? (state.found ? f.sOk : f.sAccent) : f.sMuted;
        return <g key={name}>
          <rect x={x - bw / 2} y={y} width={bw} height={height(name)} rx={3} style={{ fill: 'var(--bg)' }} />
          <rect x={x - bw / 2} y={y} width={bw} height={height(name)} rx={3} className={tone} strokeWidth={now ? 3.5 : 1.5} />
          <line x1={x - bw / 2} y1={y + 24} x2={x + bw / 2} y2={y + 24} className={tone} strokeWidth={1} />
          <text x={x} y={y + 17} textAnchor="middle" className={state.self === name ? f.tAccent : f.tText} style={{ fontWeight: 700 }}>{name}</text>
          {methods.length === 0 && <text x={x} y={y + 40} textAnchor="middle" className={f.tMuted}>（追加なし）</text>}
          {methods.map((method, row) => {
            const lit = now && state.found && state.method === method;
            return <text key={method} x={x - bw / 2 + 8} y={y + 40 + row * 18} className={lit ? f.tOk : f.tText} style={{ ...MONO, fontWeight: lit ? 700 : 400 }}>{method}(){method === 'attack' ? ` → ${ATTACK[name]}` : ''}</text>;
          })}
        </g>;
      })}
    </svg>
  </div>;
}

function Lookup() {
  const [name, setName] = useState<ClassName>('Dragon');
  const [method, setMethod] = useState<Method>('attack');
  const states = useMemo(() => lookup(name, method), [name, method]);
  const player = usePlayer(states.length, `${name} ${method}`);
  const s = states[player.at], failed = s.result === 'エラー';
  return <DemoCard title="どのクラスのメソッドが動く？">
    <Segments label="頼む相手" value={name} onChange={setName} options={NAMES.map(value => ({ value, label: value }))} />
    <Segments label="頼むこと" value={method} onChange={setMethod} options={(['attack', 'introduce', 'breath'] as const).map(value => ({ value, label: `${value}()` }))} />
    <Tree state={s} />
    <Status tone={failed ? 'warn' : s.result !== null ? 'ok' : undefined}>{s.say}</Status>
    <PlayerButtons player={player} />
    <Note>introduce は self.attack() の答えに「攻撃力」を付けて返し、breath は self.attack() の2倍を返します。</Note>
  </DemoCard>;
}

function Diagram({ customer, order }: { customer: Many; order: Many }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(250, Math.min(width, 380)), bw = 64;
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={58} viewBox={`0 0 ${w} 58`} role="img" aria-label={`クラス図。客の側に ${customer}、注文の側に ${order}`}>
      <line x1={bw + 2} y1={32} x2={w - bw - 2} y2={32} className={f.sText} strokeWidth={2} />
      {[{ x: 2, name: '客' }, { x: w - bw - 2, name: '注文' }].map(box => <g key={box.name}>
        <rect x={box.x} y={12} width={bw} height={40} rx={3} className={f.sText} strokeWidth={1.8} />
        <text x={box.x + bw / 2} y={37} textAnchor="middle" className={f.tText} style={{ fontWeight: 700 }}>{box.name}</text>
      </g>)}
      <text x={bw + 9} y={25} className={f.tAccent}>{customer}</text>
      <text x={w - bw - 9} y={25} textAnchor="end" className={f.tAccent}>{order}</text>
    </svg>
  </div>;
}

function Objects({ scene, badCustomer, badOrder }: { scene: Scene; badCustomer: number; badOrder: number }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(250, Math.min(width, 380)), rows = 3, h = rows * 34 + 4;
  const y = (count: number, k: number) => h / 2 + (k - (count - 1) / 2) * 34;
  const dot = (x: number, count: number, k: number, bad: boolean, text: string) => <g key={`${text}${k}`}>
    <circle cx={x} cy={y(count, k)} r={14} className={bad ? f.sError : f.sAccent} strokeWidth={bad ? 3.5 : 2} style={{ fill: 'var(--surface)' }} />
    <text x={x} y={y(count, k) + 5} textAnchor="middle" className={bad ? f.tError : f.tText}>{text}</text>
  </g>;
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`実物の図：${scene.name}`}>
      {scene.links.map(([c, o]) => <line key={`${c}${o}`} x1={48} y1={y(scene.customers, c)} x2={w - 48} y2={y(scene.orders, o)} className={f.sMuted} strokeWidth={2} />)}
      {Array.from({ length: scene.customers }, (_, k) => dot(34, scene.customers, k, k === badCustomer, '客'))}
      {Array.from({ length: scene.orders }, (_, k) => dot(w - 34, scene.orders, k, k === badOrder, '注'))}
    </svg>
  </div>;
}

function Multiplicity() {
  const [customer, setCustomer] = useState<Many>('1');
  const [order, setOrder] = useState<Many>('0..*');
  const [at, setAt] = useState(1);
  const scene = SCENES[at], verdict = judge(scene, customer, order), ok = verdict.badCustomer < 0 && verdict.badOrder < 0;
  const many = MANY.map(value => ({ value, label: value }));
  return <DemoCard title="線の両端の数字が、何を許すか">
    <Diagram customer={customer} order={order} />
    <Note>客の側に書く数</Note>
    <Segments label="客の側に書く数" value={customer} onChange={setCustomer} options={many} />
    <Note>注文の側に書く数</Note>
    <Segments label="注文の側に書く数" value={order} onChange={setOrder} options={many} />
    <Note>読み方：注文1件につき、客は{inWords(customer, '人')}。客1人につき、注文は{inWords(order, '件')}。</Note>
    <Segments label="実際の場面" value={at} onChange={setAt} options={SCENES.map(({ name }, value) => ({ value, label: name }))} />
    <Objects scene={scene} badCustomer={verdict.badCustomer} badOrder={verdict.badOrder} />
    <Status tone={ok ? 'ok' : 'warn'}>{ok ? `「${scene.name}」は、この図で許されます。`
      : verdict.badCustomer >= 0 ? `許されません。客につながる注文が ${verdict.ordersOf[verdict.badCustomer]} 件で、注文の側の「${order}」に合いません。`
        : `許されません。注文につながる客が ${verdict.customersOf[verdict.badOrder]} 人で、客の側の「${customer}」に合いません。`}</Status>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'lookup': Lookup,
  'multiplicity': Multiplicity,
};
