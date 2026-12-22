import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, Note, Segments, Status, f, useElementWidth } from '../kit';
import { ACTS, CONTRACTS, MISS, PARTS, RIGHTS, VERDICTS, commander, type ActId, type ContractId, type RightId } from './law-math';

// strategy/law's demos. parts (step 2): the parts of a shop's app, each to be matched with what protects it. contracts (step 6):
// who may tell the worker what, under a contract for work, a quasi-mandate and a dispatch.

const box = { border: '1.5px solid var(--line)', borderRadius: 8, padding: '.5rem .65rem', background: 'var(--bg)' } as const;

function Parts() {
  const [found, setFound] = useState<readonly string[]>([]);
  const [at, setAt] = useState(PARTS[0].id);
  const [miss, setMiss] = useState<RightId | null>(null);
  const part = PARTS.find(p => p.id === at)!, solved = found.includes(at), right = RIGHTS.find(r => r.id === part.answer)!;
  const pick = (id: string) => { setAt(id); setMiss(null); };
  const guess = (id: RightId) => { if (id === part.answer) { setFound([...found, at]); setMiss(null); } else setMiss(id); };
  const next = PARTS.find(p => !found.includes(p.id));
  return <DemoCard title="このアプリの、どこを何で守る？">
    <div style={{ display: 'grid', gap: '.35rem' }} role="group" aria-label="アプリの部分">
      {PARTS.map(p => {
        const done = found.includes(p.id), on = p.id === at;
        return <button key={p.id} type="button" className={f.button} aria-pressed={on} onClick={() => pick(p.id)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '.5rem', textAlign: 'left', padding: '.35rem .6rem', fontSize: '.92rem' }}>
          <span>{p.label}</span>
          <span style={{ flexShrink: 0, fontWeight: 700, color: done ? 'var(--success)' : 'var(--muted)' }}>{done ? RIGHTS.find(r => r.id === p.answer)!.label : '？'}</span>
        </button>;
      })}
    </div>
    {!solved && <>
      <Note>「{part.label}」を守るのは？</Note>
      <div className={f.row} role="group" aria-label="守る方法">
        {RIGHTS.map(r => <button key={r.id} type="button" className={f.button} style={{ padding: '.4rem .65rem' }} onClick={() => guess(r.id)}>{r.label}</button>)}
      </div>
    </>}
    {solved && <div style={{ ...box, borderColor: 'var(--success)', display: 'grid', gap: '.2rem', fontSize: '.92rem', lineHeight: 1.6 }}>
      <b>{right.label}</b>
      <span>手続き：{right.how}</span>
      <span>守られる期間：{right.span}</span>
    </div>}
    <Status tone={solved ? 'ok' : miss ? 'warn' : undefined}>{solved ? `${part.why}。` : miss ? `${MISS[miss]}。ここでは別の守り方が合います。` : 'アプリの部分を1つ選び、守る方法を当ててください。'}</Status>
    <div className={f.row}>
      {solved && next && <button type="button" className={f.button} onClick={() => pick(next.id)}>次の部分へ</button>}
      <button type="button" className={f.button} disabled={!found.length && !miss} onClick={() => { setFound([]); pick(PARTS[0].id); }}>最初から</button>
    </div>
    {!next && <Note>1つのアプリに、守り方の違う部分が重なっています。1つの権利で全部を守ることはできません。</Note>}
  </DemoCard>;
}

// The shop, the company and the worker, with the contract, the employment and the orders between them. `direct` is what the shop
// would do to the worker itself: red where the contract does not let it.
function Relations({ contract, direct }: { contract: ContractId; direct: string | null }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(250, Math.min(width, 400)), h = 204, bw = 80, bh = 48;
  const c = CONTRACTS.find(x => x.id === contract)!, client = commander(contract) === 'client';
  const line = client ? (direct === '選ぶ' ? 'bad' : 'on') : direct ? 'bad' : null;
  const node = (x: number, y: number, name: string, role: string) => <g>
    <rect x={x} y={y} width={bw} height={bh} rx={8} className={f.sMuted} strokeWidth={1.6} />
    <text x={x + bw / 2} y={y + 20} textAnchor="middle" className={f.tText} style={{ fontWeight: 700 }}>{name}</text>
    <text x={x + bw / 2} y={y + 38} textAnchor="middle" className={f.tMuted}>{role}</text>
  </g>;
  const arrow = (x1: number, y1: number, x2: number, y2: number, bad: boolean) => {
    const a = Math.atan2(y2 - y1, x2 - x1), at = (turn: number, r: number) => `${x2 - Math.cos(a + turn) * r},${y2 - Math.sin(a + turn) * r}`;
    return <g style={{ stroke: bad ? 'var(--error)' : 'var(--accent)', fill: bad ? 'var(--error)' : 'var(--accent)' }}>
      <line x1={x1} y1={y1} x2={x2 - Math.cos(a) * 8} y2={y2 - Math.sin(a) * 8} strokeWidth={3.5} />
      <polygon points={`${x2},${y2} ${at(0.45, 13)} ${at(-0.45, 13)}`} strokeWidth={0} />
    </g>;
  };
  const left = bw / 2 + 2, right = w - bw / 2 - 2, foot = h - bh - 2, inner = w / 2, mid = (bh + 2 + foot) / 2;
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${c.label}の関係。働く人に指示を出すのは${client ? '店' : c.company}`}>
      <line x1={bw + 2} y1={bh / 2 + 2} x2={w - bw - 2} y2={bh / 2 + 2} className={f.sMuted} strokeWidth={2} />
      <text x={w / 2} y={bh / 2 - 6} textAnchor="middle" className={f.tText}>{c.name}</text>
      {client
        ? <line x1={right} y1={bh + 2} x2={inner + 18} y2={foot} className={f.sMuted} strokeWidth={2} />
        : arrow(right, bh + 4, inner + 18, foot - 2, false)}
      <text x={(right + inner + 18) / 2 + (client ? 12 : 18)} y={mid + (client ? 8 : 2)} className={f.tText}>雇用</text>
      {!client && <text x={(right + inner + 18) / 2 + 18} y={mid + 20} className={f.tAccent}>と指示</text>}
      {line && arrow(left, bh + 4, inner - 18, foot - 2, line === 'bad')}
      {line && <text x={(left + inner - 18) / 2 - 10} y={mid + 6} textAnchor="end" className={line === 'bad' ? f.tError : f.tAccent}>{line === 'bad' ? `× ${direct}` : '指示'}</text>}
      {node(2, 2, '店', '頼んだ側')}
      {node(w - bw - 2, 2, c.company, client ? '派遣元' : '受けた側')}
      {node(w / 2 - bw / 2, foot, '働く人', '本人')}
    </svg>
  </div>;
}

function Contracts() {
  const [contract, setContract] = useState<ContractId>('work');
  const [act, setAct] = useState<ActId | null>(null);
  const c = CONTRACTS.find(x => x.id === contract)!, result = act && VERDICTS[contract][act];
  const boss = commander(contract), direct = act === 'order' || act === 'overtime' ? '指示' : act === 'pick' ? '選ぶ' : null;
  const says = result && { ok: '○ できます', care: '△ 条件つきです', bad: '× 避けます' }[result.verdict];
  return <DemoCard title="店は、どこまで口を出せる？">
    <Segments label="契約の種類" value={contract} onChange={setContract} options={CONTRACTS.map(x => ({ value: x.id, label: x.label }))} />
    <Relations contract={contract} direct={direct} />
    <Note>{c.name}：{c.company}は、{c.promise}。</Note>
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '.4rem' }} role="group" aria-label="店がしたいこと">
      {ACTS.map(a => <button key={a.id} type="button" className={f.button} style={{ padding: '.35rem .4rem', fontSize: '.9rem' }} aria-pressed={act === a.id} onClick={() => setAct(a.id)}>{a.label}</button>)}
    </div>
    <Status tone={result ? (result.verdict === 'ok' ? 'ok' : result.verdict === 'bad' ? 'warn' : undefined) : undefined}>{result ? `${says}。${result.why}。` : '店がしたいことを1つ選んでください。'}</Status>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'parts': Parts,
  'contracts': Contracts,
};
