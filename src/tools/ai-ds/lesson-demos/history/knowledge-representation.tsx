import { useState, type CSSProperties, type KeyboardEvent } from 'react';
import { DemoCard, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  BASE_FACTS, GOALS, INITIAL_FACTS, ISA, NET_NODES, RULES, backward, backwardStepText, chain, derivedIsa, forwardTrace, goalView, inherit,
  type GoalNode,
} from './knowledge-representation-math';

// history/knowledge-representation's demos. inference-chain (step 1): the same four rules used forward (from the facts) and
// backward (from a goal). semantic-net (step 3): is-a links, the properties a concept inherits, an exception, and part-of.

const panel: CSSProperties = { borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--line)', borderRadius: 8, padding: '.45rem .6rem', background: 'var(--surface)' };
const ruleText = (i: number) => `${RULES[i].id}：${RULES[i].if.join(' かつ ')} ならば ${RULES[i].then}`;

const TONE: Record<string, { color: string; mark: string }> = {
  ok: { color: 'var(--success)', mark: '✓ 成り立つ' },
  fail: { color: 'var(--error)', mark: '✗ 不成立' },
  skip: { color: 'var(--muted)', mark: '— 確かめずに打ち切り' },
  checking: { color: 'var(--accent)', mark: '… 確かめ中' },
  pending: { color: 'var(--muted)', mark: '' },
};

function GoalTree({ node, step }: { node: GoalNode; step: number }) {
  const view = goalView(node, step);
  if (view === 'hidden') return null;
  const tone = TONE[view];
  const lit = node.checkedAt === step;
  return (
    <li style={{ margin: '.3rem 0' }}>
      <span style={{ ...panel, display: 'inline-block', borderColor: tone.color, borderWidth: lit ? 2 : 1, color: 'var(--text)' }}>
        {node.goal}
        {node.rule !== null && view !== 'pending' && <small style={{ color: 'var(--muted)' }}>（{RULES[node.rule].id} でさかのぼる）</small>}
        {node.rule === null && view !== 'pending' && view !== 'skip' && <small style={{ color: 'var(--muted)' }}>（事実を確かめる）</small>}
        {tone.mark && <b style={{ color: tone.color, marginLeft: '.4em' }}>{tone.mark}</b>}
      </span>
      {node.children.length > 0 && step >= node.checkedAt && <ul style={{ listStyle: 'none', paddingLeft: '1.1rem', margin: 0, borderLeft: '1px dashed var(--line)' }}>
        {node.children.map(c => <GoalTree key={c.goal} node={c} step={step} />)}
      </ul>}
    </li>
  );
}

function InferenceChain() {
  const [on, setOn] = useState<string[]>([...INITIAL_FACTS]);
  const [mode, setMode] = useState<'forward' | 'backward'>('forward');
  const [goal, setGoal] = useState<string>(GOALS[0]);
  const [step, setStep] = useState(0);
  const toggle = (fact: string) => { setOn(on.includes(fact) ? on.filter(x => x !== fact) : BASE_FACTS.filter(x => x === fact || on.includes(x))); setStep(0); };

  const fw = forwardTrace(on);
  const fwEnd = fw[fw.length - 1];
  const bw = backward(goal, on);
  const forward = mode === 'forward';
  const total = forward ? fw.length - 1 : bw.steps;
  const at = Math.min(step, total), done = at >= total;
  const s = fw[forward ? at : 0];

  let status: string, tone: 'ok' | 'warn' | undefined;
  if (forward) {
    if (s.last === null) status = '事実から出発し、R1 から順にルールの条件を照らします。';
    else if (s.done) {
      status = s.added.length ? `1周して新しい事実が増えなかったので止まります。導いた事実：${s.added.join('、')}。照らしたルール 延べ ${s.checks} 本`
        : `何も導けませんでした。照らしたルール 延べ ${s.checks} 本`;
      tone = s.added.length ? 'ok' : 'warn';
    } else {
      const r = RULES[s.last.rule];
      status = `${s.round}周目：${r.id} を照らす → ${s.last.added ? `条件がすべて成り立つので「${r.then}」を事実に加える` : s.last.holds ? '成り立つが、結論はもう事実にある' : '条件がそろわない'}`;
    }
  } else if (at === 0) status = `「${goal}」を確かめるために、これを結論に持つルールからさかのぼります。`;
  else if (done) {
    const ok = bw.tree.status === 'ok';
    status = `${backwardStepText(bw, at)}${goal}：${ok ? '成り立つ' : '不成立'}。使ったルール ${bw.used.map(i => RULES[i].id).join(', ')}（${bw.used.length}本）。前向きでは同じ事実で延べ ${fwEnd.checks} 本を照らします。`;
    tone = ok ? 'ok' : 'warn';
  } else status = backwardStepText(bw, at);

  const ruleState = (i: number): { label: string; color: string; dim: boolean } => {
    if (forward) {
      if (s.last?.rule === i) return { label: s.last.added ? '成り立つ → 追加' : s.last.holds ? '成り立つ（結論は既知）' : '成り立たない', color: s.last.holds ? 'var(--success)' : 'var(--error)', dim: false };
      return { label: '', color: 'var(--line)', dim: false };
    }
    const used = bw.used.indexOf(i);
    if (used >= 0 && at >= 1) {
      // a rule is "used" from the step its conclusion was expanded
      const find = (n: GoalNode): GoalNode | null => n.rule === i ? n : n.children.map(find).find(Boolean) ?? null;
      const node = find(bw.tree);
      if (node && at >= node.checkedAt) return { label: '使ったルール', color: 'var(--accent)', dim: false };
    }
    if (done) return { label: '使わなかったルール', color: 'var(--line)', dim: true };
    return { label: '', color: 'var(--line)', dim: false };
  };

  return (
    <DemoCard title="同じルールを、前向きと後ろ向きでたどる">
      <div className={f.row} role="group" aria-label="推論の向き">
        <button type="button" className={f.button} aria-pressed={forward} onClick={() => { setMode('forward'); setStep(0); }}>前向き</button>
        <button type="button" className={f.button} aria-pressed={!forward} onClick={() => { setMode('backward'); setStep(0); }}>後ろ向き</button>
      </div>
      {!forward && <div className={f.row} role="group" aria-label="確かめたい結論">
        {GOALS.map(g => <button key={g} type="button" className={f.button} aria-pressed={goal === g} onClick={() => { setGoal(g); setStep(0); }}>{g.replace('である', '')}？</button>)}
      </div>}
      <div className={f.readout}><b>ルール</b></div>
      <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '.3rem' }}>
        {RULES.map((_, i) => {
          const st = ruleState(i);
          return <li key={i} style={{ ...panel, borderColor: st.color, borderWidth: st.color === 'var(--line)' ? 1 : 2, opacity: st.dim ? 0.5 : 1, fontSize: '.9rem' }}>
            {ruleText(i)}{st.label && <b style={{ color: st.dim ? 'var(--muted)' : st.color, marginLeft: '.5em' }}>{st.label}</b>}
          </li>;
        })}
      </ol>
      <div className={f.readout}><b>事実</b>（タップでオン・オフ）</div>
      <div className={f.row}>
        {BASE_FACTS.map(fact => <button key={fact} type="button" className={f.button} aria-pressed={on.includes(fact)} onClick={() => toggle(fact)}>
          {on.includes(fact) ? '✓ ' : ''}{fact}
        </button>)}
      </div>
      {forward && s.added.length > 0 && <div className={f.readout}>導いた事実：{s.added.map(x => <b key={x} style={{ ...panel, display: 'inline-block', borderColor: 'var(--success)', margin: '0 .3rem .3rem 0' }}>{x}</b>)}</div>}
      {!forward && <ul style={{ listStyle: 'none', padding: 0, margin: 0 }} aria-label="サブゴールの木"><GoalTree node={bw.tree} step={at} /></ul>}
      <p className={f.status} data-tone={tone} aria-live="polite">{status}</p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={done} onClick={() => setStep(at + 1)}>1手進む</button>
        <button type="button" className={f.button} disabled={at === 0} onClick={() => setStep(0)}>最初から</button>
      </div>
    </DemoCard>
  );
}

// Where each concept is drawn: x as a fraction of the width, y in rows.
const NET_POS: Record<string, [number, number]> = {
  動物: [0.5, 0], 鳥: [0.25, 1], 哺乳類: [0.78, 1], カナリア: [0, 2], ペンギン: [0.46, 2], 犬: [0.95, 2], 柴犬: [0.95, 3],
};
const PART_OF = [
  { label: '指 → 手 → 体', links: ['指', '手', '体'], ok: true,
    note: '指は手の一部、手は体の一部なので、指は体の一部です（推移律が成り立つ）。' },
  { label: 'A さんの手 → A さん → 研究チーム', links: ['A さんの手', 'A さん', '研究チーム'], ok: false,
    note: 'A さんは研究チームの一員ですが、A さんの手は研究チームの一部とはいえません。段ごとに part-of の意味（体の部分／集団の一員）が違うと、推移律は成り立ちません。' },
];

function SemanticNet() {
  const [picked, setPicked] = useState('カナリア');
  const [exception, setException] = useState(false);
  const [part, setPart] = useState(0);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(290, Math.min(width, 480)), rowH = 70, top = 26, h = top * 2 + 3 * rowH;
  const bw = Math.min(84, (w - 16) / 3.6), bh = 34;
  const P = (n: string) => [8 + bw / 2 + NET_POS[n][0] * (w - 16 - bw), top + NET_POS[n][1] * rowH] as const;
  const path = chain(picked);
  const onPath = (a: string, b: string) => path.some((n, i) => n === a && path[i + 1] === b);
  const derived = derivedIsa().filter(([lo]) => lo === picked);
  const props = inherit(picked, exception);
  const bySource = path.map(n => ({ from: n, items: props.filter(p => p.from === n) })).filter(g => g.items.length);
  const wrong = props.some(p => p.wrong);
  const key = (n: string) => (event: KeyboardEvent) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setPicked(n); } };
  const pt = PART_OF[part];

  return (
    <DemoCard title="概念をタップして、受け継ぐ性質を見る">
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`意味ネットワーク。${picked} から is-a をたどると ${path.join('、')}`}>
          <defs>
            <marker id="sn-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" style={{ fill: 'var(--muted)' }} />
            </marker>
            <marker id="sn-arrow-on" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" style={{ fill: 'var(--accent)' }} />
            </marker>
          </defs>
          {derived.map(([lo, up]) => {
            // a curve bowed to one side, so that it does not run along the is-a arrows (ペンギン's goes up between 鳥 and
            // 哺乳類); the concepts are drawn over it
            const [x1, y1] = P(lo), [x2, y2] = P(up), mid = lo === 'ペンギン', bow = x1 < w / 2 && !mid ? -1 : 1;
            const sx = mid ? x1 : x1 + bow * bw / 2, sy = mid ? y1 - bh / 2 : y1;
            const ex = mid ? x2 : x2 + bow * bw / 2, ey = mid ? y2 + bh / 2 + 2 : y2 + 4;
            const cx = Math.min(w - 4, Math.max(4, mid ? (x1 + x2) / 2 + 28 : bow < 0 ? Math.min(x1, x2) - bw * 0.9 : Math.max(x1, x2) + bw * 0.9));
            return <path key={lo + up} d={`M${sx},${sy} Q${cx},${(sy + ey) / 2} ${ex},${ey}`}
              className={`${f.sAccent} ${f.dash}`} strokeWidth={1.5} markerEnd="url(#sn-arrow-on)" />;
          })}
          {Object.entries(ISA).map(([lo, up]) => {
            const [x1, y1] = P(lo), [x2, y2] = P(up), on = onPath(lo, up);
            return <g key={lo}>
              <line x1={x1} y1={y1 - bh / 2} x2={x2} y2={y2 + bh / 2 + 2} className={on ? f.sAccent : f.sMuted} strokeWidth={on ? 3 : 1.5}
                markerEnd={on ? 'url(#sn-arrow-on)' : 'url(#sn-arrow)'} />
              <text x={(x1 + x2) / 2 + 4} y={(y1 + y2) / 2 + 4} className={f.tMuted}>is-a</text>
            </g>;
          })}
          {NET_NODES.map(n => {
            const [x, y] = P(n), sel = n === picked, inPath = path.includes(n);
            return <g key={n} role="button" tabIndex={0} aria-pressed={sel} aria-label={n} onClick={() => setPicked(n)} onKeyDown={key(n)} style={{ cursor: 'pointer' }}>
              <rect x={x - bw / 2 - 4} y={y - 22} width={bw + 8} height={44} fill="transparent" />
              <rect x={x - bw / 2} y={y - bh / 2} width={bw} height={bh} rx={8} style={{ fill: 'var(--surface)' }} />
              <rect x={x - bw / 2} y={y - bh / 2} width={bw} height={bh} rx={8} className={f.fSoft} fillOpacity={inPath ? 1 : 0.4} />
              <rect x={x - bw / 2} y={y - bh / 2} width={bw} height={bh} rx={8} className={sel ? f.sText : inPath ? f.sAccent : f.sLine} strokeWidth={sel ? 3 : 1.5} />
              <text x={x} y={y + 5} textAnchor="middle" className={f.tText} style={{ fontWeight: sel ? 700 : 400 }}>{n}</text>
            </g>;
          })}
        </svg>
      </div>
      <div className={f.readout} aria-live="polite">
        <div><b>{picked}</b>：{bySource.map((g, i) => <span key={g.from}>{i > 0 && '、'}{g.items.map((p, j) => <span key={p.prop}>
          {j > 0 && '・'}
          <span style={{ textDecoration: p.overridden ? 'line-through' : undefined, color: p.wrong ? 'var(--error)' : p.overridden ? 'var(--muted)' : 'var(--text)' }}>{p.prop}</span>
        </span>)}〔{g.from === picked ? '自分' : g.from}〕</span>)}</div>
        {derived.length > 0 && <div>推移律で導ける is-a（点線）：{derived.map(([lo, up]) => `${lo} is-a ${up}`).join('、')}</div>}
        {wrong && <div className={f.warnLine}>注意：ペンギンにも鳥の「飛べる」が受け継がれてしまいました（実際のペンギンは飛べません）。</div>}
        {exception && picked === 'ペンギン' && <div style={{ color: 'var(--success)' }}>ペンギン自身に書いた「飛べない」が、鳥から受け継ぐ「飛べる」より優先されます。</div>}
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={exception} onClick={() => { setException(!exception); setPicked('ペンギン'); }}>
          {exception ? '✓ ' : ''}ペンギンに例外を書く
        </button>
      </div>
      <div className={f.readout} style={{ marginTop: '.4rem' }}><b>part-of（〜は〜の一部）の推移律</b></div>
      <div className={`${f.row} ${f.strip}`} role="group" aria-label="part-of の例">
        {PART_OF.map((p, i) => <button key={p.label} type="button" className={f.button} aria-pressed={part === i} onClick={() => setPart(i)}>{p.label}</button>)}
      </div>
      <div style={{ ...panel, display: 'grid', gap: '.25rem', fontSize: '.92rem' }}>
        <div>{pt.links[0]} part-of {pt.links[1]}、{pt.links[1]} part-of {pt.links[2]}</div>
        <div style={{ color: pt.ok ? 'var(--success)' : 'var(--error)', fontWeight: 700 }}>
          {pt.ok ? '✓' : '✗'} {pt.links[0]} part-of {pt.links[2]}（{pt.ok ? '成り立つ' : '成り立たない'}）
        </div>
        <div style={{ color: 'var(--muted)' }}>{pt.note}</div>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'inference-chain': () => <InferenceChain />,
  'semantic-net': () => <SemanticNet />,
};
