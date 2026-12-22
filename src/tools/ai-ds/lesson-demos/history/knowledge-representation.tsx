import { useState, type CSSProperties, type KeyboardEvent } from 'react';
import { DemoCard, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import {
  BASE_FACTS, GOALS, INITIAL_FACTS, ISA, NET_NODES, RULES, backward, backwardStepText, chain, derivedIsa, forwardTrace, goalView, inherit, termText,
  type GoalNode,
} from './knowledge-representation-math';

// history/knowledge-representation's demos. inference-chain (step 1): the same four rules used forward (from the facts) and
// backward (from a goal). semantic-net (step 3): is-a links, the properties a concept inherits, an exception, and part-of.

const panel: CSSProperties = { borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--line)', borderRadius: 8, padding: '.45rem .6rem', background: 'var(--surface)' };

const CHAIN_JA = {
  rule: (id: string, conds: string[], then: string) => `${id}：${conds.join(' かつ ')} ならば ${then}`,
  marks: { ok: '✓ 成り立つ', fail: '✗ 不成立', skip: '— 確かめずに打ち切り', checking: '… 確かめ中', pending: '' } as Record<string, string>,
  byRule: (id: string) => `（${id} でさかのぼる）`, byFact: '（事実を確かめる）',
  fwStart: '事実から出発し、R1 から順にルールの条件を照らします。',
  fwDone: (added: string[], checks: number) => `1周して新しい事実が増えなかったので止まります。導いた事実：${added.join('、')}。照らしたルール 延べ ${checks} 本`,
  fwNone: (checks: number) => `何も導けませんでした。照らしたルール 延べ ${checks} 本`,
  fwStep: (round: number, id: string, then: string, added: boolean, holds: boolean) =>
    `${round}周目：${id} を照らす → ${added ? `条件がすべて成り立つので「${then}」を事実に加える` : holds ? '成り立つが、結論はもう事実にある' : '条件がそろわない'}`,
  bwStart: (goal: string) => `「${goal}」を確かめるために、これを結論に持つルールからさかのぼります。`,
  bwDone: (last: string, goal: string, ok: boolean, ids: string[], checks: number) =>
    `${last}${goal}：${ok ? '成り立つ' : '不成立'}。使ったルール ${ids.join(', ')}（${ids.length}本）。前向きでは同じ事実で延べ ${checks} 本を照らします。`,
  added: '成り立つ → 追加', known: '成り立つ（結論は既知）', notHold: '成り立たない', used: '使ったルール', unused: '使わなかったルール',
  title: '同じルールを、前向きと後ろ向きでたどる', direction: '推論の向き', forward: '前向き', backward: '後ろ向き', goalGroup: '確かめたい結論',
  goalButton: (goal: string) => `${goal.replace('である', '')}？`,
  rules: 'ルール', facts: '事実', factsNote: '（タップでオン・オフ）', derived: '導いた事実：', tree: 'サブゴールの木', next: '1手進む', reset: '最初から',
};
const CHAIN_T: Record<Lang, typeof CHAIN_JA> = {
  ja: CHAIN_JA,
  en: {
    rule: (id, conds, then) => `${id}: if ${conds.join(' and ')}, then ${then}`,
    marks: { ok: '✓ holds', fail: '✗ fails', skip: '— skipped, not checked', checking: '… checking', pending: '' },
    byRule: id => ` (work back with ${id})`, byFact: ' (check the facts)',
    fwStart: 'Starting from the facts, the rules\' conditions are checked in turn, from R1.',
    fwDone: (added, checks) => `A whole pass added no new facts, so it stops. Facts derived: ${added.join(', ')}. Rules checked: ${checks} in all`,
    fwNone: checks => `Nothing could be derived. Rules checked: ${checks} in all`,
    fwStep: (round, id, then, added, holds) =>
      `Pass ${round}: check ${id} → ${added ? `all its conditions hold, so "${then}" is added to the facts` : holds ? 'it holds, but the conclusion is already a fact' : 'its conditions aren\'t all met'}`,
    bwStart: goal => `To check "${goal}", work back from the rule that has it as its conclusion.`,
    bwDone: (last, goal, ok, ids, checks) =>
      `${last} "${goal}": ${ok ? 'holds' : 'fails'}. Rules used: ${ids.join(', ')} (${ids.length}). Forward chaining checks ${checks} rules in all with the same facts.`,
    added: 'holds → added', known: 'holds (conclusion already known)', notHold: 'doesn\'t hold', used: 'rule used', unused: 'rule not used',
    title: 'Trace the same rules forward and backward', direction: 'Direction of reasoning', forward: 'Forward', backward: 'Backward', goalGroup: 'Conclusion to check',
    goalButton: goal => (goal === 'ペンギンである' ? 'Penguin?' : 'Zebra?'),
    rules: 'Rules', facts: 'Facts', factsNote: ' (tap to switch on or off)', derived: 'Facts derived: ', tree: 'Tree of subgoals', next: 'Next step', reset: 'From the start',
  },
  zh: {
    rule: (id, conds, then) => `${id}：如果 ${conds.join(' 且 ')}，那么 ${then}`,
    marks: { ok: '✓ 成立', fail: '✗ 不成立', skip: '— 未确认就中止', checking: '… 确认中', pending: '' },
    byRule: id => `（用 ${id} 回溯）`, byFact: '（确认事实）',
    fwStart: '从事实出发，从 R1 开始依次对照规则的条件。',
    fwDone: (added, checks) => `一轮下来没有增加新的事实，所以停止。推出的事实：${added.join('、')}。累计对照了 ${checks} 条规则`,
    fwNone: checks => `什么也推不出来。累计对照了 ${checks} 条规则`,
    fwStep: (round, id, then, added, holds) =>
      `第 ${round} 轮：对照 ${id} → ${added ? `条件全部成立，所以把“${then}”加入事实` : holds ? '成立，但结论已经在事实中' : '条件不齐全'}`,
    bwStart: goal => `为了确认“${goal}”，从以它为结论的规则开始回溯。`,
    bwDone: (last, goal, ok, ids, checks) =>
      `${last}“${goal}”：${ok ? '成立' : '不成立'}。用到的规则 ${ids.join(', ')}（${ids.length} 条）。前向推理在同样的事实下累计对照 ${checks} 条规则。`,
    added: '成立 → 加入', known: '成立（结论已知）', notHold: '不成立', used: '用到的规则', unused: '没用到的规则',
    title: '沿前向和后向追溯同样的规则', direction: '推理的方向', forward: '前向推理', backward: '后向推理', goalGroup: '想确认的结论',
    goalButton: goal => (goal === 'ペンギンである' ? '企鹅？' : '斑马？'),
    rules: '规则', facts: '事实', factsNote: '（点击切换开关）', derived: '推出的事实：', tree: '子目标树', next: '前进一步', reset: '从头开始',
  },
};

const TONE: Record<string, string> = {
  ok: 'var(--success)', fail: 'var(--error)', skip: 'var(--muted)', checking: 'var(--accent)', pending: 'var(--muted)',
};

function GoalTree({ node, step, lang }: { node: GoalNode; step: number; lang: Lang }) {
  const view = goalView(node, step);
  if (view === 'hidden') return null;
  const t = CHAIN_T[lang];
  const tone = { color: TONE[view], mark: t.marks[view] };
  const lit = node.checkedAt === step;
  return (
    <li style={{ margin: '.3rem 0' }}>
      <span style={{ ...panel, display: 'inline-block', borderColor: tone.color, borderWidth: lit ? 2 : 1, color: 'var(--text)' }}>
        {termText(node.goal, lang)}
        {node.rule !== null && view !== 'pending' && <small style={{ color: 'var(--muted)' }}>{t.byRule(RULES[node.rule].id)}</small>}
        {node.rule === null && view !== 'pending' && view !== 'skip' && <small style={{ color: 'var(--muted)' }}>{t.byFact}</small>}
        {tone.mark && <b style={{ color: tone.color, marginLeft: '.4em' }}>{tone.mark}</b>}
      </span>
      {node.children.length > 0 && step >= node.checkedAt && <ul style={{ listStyle: 'none', paddingLeft: '1.1rem', margin: 0, borderLeft: '1px dashed var(--line)' }}>
        {node.children.map(c => <GoalTree key={c.goal} node={c} step={step} lang={lang} />)}
      </ul>}
    </li>
  );
}

function InferenceChain() {
  const lang = useLang(), t = CHAIN_T[lang], word = (x: string) => termText(x, lang);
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
    if (s.last === null) status = t.fwStart;
    else if (s.done) {
      status = s.added.length ? t.fwDone(s.added.map(word), s.checks) : t.fwNone(s.checks);
      tone = s.added.length ? 'ok' : 'warn';
    } else {
      const r = RULES[s.last.rule];
      status = t.fwStep(s.round, r.id, word(r.then), s.last.added, s.last.holds);
    }
  } else if (at === 0) status = t.bwStart(word(goal));
  else if (done) {
    const ok = bw.tree.status === 'ok';
    status = t.bwDone(backwardStepText(bw, at, RULES, lang), word(goal), ok, bw.used.map(i => RULES[i].id), fwEnd.checks);
    tone = ok ? 'ok' : 'warn';
  } else status = backwardStepText(bw, at, RULES, lang);

  const ruleState = (i: number): { label: string; color: string; dim: boolean } => {
    if (forward) {
      if (s.last?.rule === i) return { label: s.last.added ? t.added : s.last.holds ? t.known : t.notHold, color: s.last.holds ? 'var(--success)' : 'var(--error)', dim: false };
      return { label: '', color: 'var(--line)', dim: false };
    }
    const used = bw.used.indexOf(i);
    if (used >= 0 && at >= 1) {
      // a rule is "used" from the step its conclusion was expanded
      const find = (n: GoalNode): GoalNode | null => n.rule === i ? n : n.children.map(find).find(Boolean) ?? null;
      const node = find(bw.tree);
      if (node && at >= node.checkedAt) return { label: t.used, color: 'var(--accent)', dim: false };
    }
    if (done) return { label: t.unused, color: 'var(--line)', dim: true };
    return { label: '', color: 'var(--line)', dim: false };
  };

  return (
    <DemoCard title={t.title}>
      <div className={f.row} role="group" aria-label={t.direction}>
        <button type="button" className={f.button} aria-pressed={forward} onClick={() => { setMode('forward'); setStep(0); }}>{t.forward}</button>
        <button type="button" className={f.button} aria-pressed={!forward} onClick={() => { setMode('backward'); setStep(0); }}>{t.backward}</button>
      </div>
      {!forward && <div className={f.row} role="group" aria-label={t.goalGroup}>
        {GOALS.map(g => <button key={g} type="button" className={f.button} aria-pressed={goal === g} onClick={() => { setGoal(g); setStep(0); }}>{t.goalButton(g)}</button>)}
      </div>}
      <div className={f.readout}><b>{t.rules}</b></div>
      <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '.3rem' }}>
        {RULES.map((_, i) => {
          const st = ruleState(i);
          return <li key={i} style={{ ...panel, borderColor: st.color, borderWidth: st.color === 'var(--line)' ? 1 : 2, opacity: st.dim ? 0.5 : 1, fontSize: '.9rem' }}>
            {t.rule(RULES[i].id, RULES[i].if.map(word), word(RULES[i].then))}{st.label && <b style={{ color: st.dim ? 'var(--muted)' : st.color, marginLeft: '.5em' }}>{st.label}</b>}
          </li>;
        })}
      </ol>
      <div className={f.readout}><b>{t.facts}</b>{t.factsNote}</div>
      <div className={f.row}>
        {BASE_FACTS.map(fact => <button key={fact} type="button" className={f.button} aria-pressed={on.includes(fact)} onClick={() => toggle(fact)}>
          {on.includes(fact) ? '✓ ' : ''}{word(fact)}
        </button>)}
      </div>
      {forward && s.added.length > 0 && <div className={f.readout}>{t.derived}{s.added.map(x => <b key={x} style={{ ...panel, display: 'inline-block', borderColor: 'var(--success)', margin: '0 .3rem .3rem 0' }}>{word(x)}</b>)}</div>}
      {!forward && <ul style={{ listStyle: 'none', padding: 0, margin: 0 }} aria-label={t.tree}><GoalTree node={bw.tree} step={at} lang={lang} /></ul>}
      <p className={f.status} data-tone={tone} aria-live="polite">{status}</p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={done} onClick={() => setStep(at + 1)}>{t.next}</button>
        <button type="button" className={f.button} disabled={at === 0} onClick={() => setStep(0)}>{t.reset}</button>
      </div>
    </DemoCard>
  );
}

// Where each concept is drawn: x as a fraction of the width, y in rows.
const NET_POS: Record<string, [number, number]> = {
  動物: [0.5, 0], 鳥: [0.25, 1], 哺乳類: [0.78, 1], カナリア: [0, 2], ペンギン: [0.46, 2], 犬: [0.95, 2], 柴犬: [0.95, 3],
};
type PartOf = { label: string; links: [string, string, string]; note: string };
const PART_OF: { ok: boolean; text: Record<Lang, PartOf> }[] = [
  { ok: true, text: {
    ja: { label: '指 → 手 → 体', links: ['指', '手', '体'], note: '指は手の一部、手は体の一部なので、指は体の一部です（推移律が成り立つ）。' },
    en: { label: 'finger → hand → body', links: ['finger', 'hand', 'body'], note: 'A finger is part of a hand, and a hand is part of a body, so a finger is part of a body (transitivity holds).' },
    zh: { label: '手指 → 手 → 身体', links: ['手指', '手', '身体'], note: '手指是手的一部分，手是身体的一部分，所以手指是身体的一部分（传递律成立）。' },
  } },
  { ok: false, text: {
    ja: { label: 'A さんの手 → A さん → 研究チーム', links: ['A さんの手', 'A さん', '研究チーム'],
      note: 'A さんは研究チームの一員ですが、A さんの手は研究チームの一部とはいえません。段ごとに part-of の意味（体の部分／集団の一員）が違うと、推移律は成り立ちません。' },
    en: { label: 'A\'s hand → A → research team', links: ['A\'s hand', 'A', 'research team'],
      note: 'A is a member of the research team, but A\'s hand can\'t be called part of the research team. When part-of means different things at each step (a part of a body / a member of a group), transitivity doesn\'t hold.' },
    zh: { label: 'A 的手 → A → 研究团队', links: ['A 的手', 'A', '研究团队'],
      note: 'A 是研究团队的一员，但 A 的手不能说是研究团队的一部分。如果每一级的 part-of 含义不同（身体的部分／集体的一员），传递律就不成立。' },
  } },
];

const NET_JA = {
  title: '概念をタップして、受け継ぐ性質を見る',
  picture: (picked: string, path: string[]) => `意味ネットワーク。${picked} から is-a をたどると ${path.join('、')}`,
  colon: '：', groupSep: '、', itemSep: '・', source: (from: string | null) => `〔${from ?? '自分'}〕`,
  derived: '推移律で導ける is-a（点線）：', derivedSep: '、',
  wrong: '注意：ペンギンにも鳥の「飛べる」が受け継がれてしまいました（実際のペンギンは飛べません）。',
  fixed: 'ペンギン自身に書いた「飛べない」が、鳥から受け継ぐ「飛べる」より優先されます。',
  exception: 'ペンギンに例外を書く', partTitle: 'part-of（〜は〜の一部）の推移律', partGroup: 'part-of の例',
  premise: (a: string, b: string, c: string) => `${a} part-of ${b}、${b} part-of ${c}`,
  verdict: (ok: boolean) => `（${ok ? '成り立つ' : '成り立たない'}）`,
};
const NET_T: Record<Lang, typeof NET_JA> = {
  ja: NET_JA,
  en: {
    title: 'Tap a concept to see the properties it inherits',
    picture: (picked, path) => `Semantic network. Following is-a from ${picked}: ${path.join(', ')}`,
    colon: ': ', groupSep: '; ', itemSep: ', ', source: from => ` [${from ?? 'own'}]`,
    derived: 'is-a derived by transitivity (dashed): ', derivedSep: ', ',
    wrong: 'Careful: the penguin also inherited "can fly" from bird (real penguins can\'t fly).',
    fixed: '"Cannot fly," written on the penguin itself, takes priority over "can fly" inherited from bird.',
    exception: 'Write an exception on penguin', partTitle: 'Transitivity of part-of ("... is part of ...")', partGroup: 'part-of examples',
    premise: (a, b, c) => `${a} part-of ${b}, ${b} part-of ${c}`,
    verdict: ok => ` (${ok ? 'holds' : 'doesn\'t hold'})`,
  },
  zh: {
    title: '点击概念，查看它继承的性质',
    picture: (picked, path) => `语义网络。从${picked}沿 is-a 追溯：${path.join('、')}`,
    colon: '：', groupSep: '；', itemSep: '、', source: from => `〔${from ?? '自身'}〕`,
    derived: '由传递律推出的 is-a（虚线）：', derivedSep: '、',
    wrong: '注意：企鹅也继承了鸟的“会飞”（实际上企鹅不会飞）。',
    fixed: '写在企鹅自身上的“不会飞”，优先于从鸟继承来的“会飞”。',
    exception: '给企鹅写上例外', partTitle: 'part-of（……是……的一部分）的传递律', partGroup: 'part-of 的例子',
    premise: (a, b, c) => `${a} part-of ${b}，${b} part-of ${c}`,
    verdict: ok => `（${ok ? '成立' : '不成立'}）`,
  },
};

function SemanticNet() {
  const lang = useLang(), t = NET_T[lang], word = (x: string) => termText(x, lang);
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
  const pt = PART_OF[part].text[lang], ptOk = PART_OF[part].ok;

  return (
    <DemoCard title={t.title}>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.picture(word(picked), path.map(word))}>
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
            return <g key={n} role="button" tabIndex={0} aria-pressed={sel} aria-label={word(n)} onClick={() => setPicked(n)} onKeyDown={key(n)} style={{ cursor: 'pointer' }}>
              <rect x={x - bw / 2 - 4} y={y - 22} width={bw + 8} height={44} fill="transparent" />
              <rect x={x - bw / 2} y={y - bh / 2} width={bw} height={bh} rx={8} style={{ fill: 'var(--surface)' }} />
              <rect x={x - bw / 2} y={y - bh / 2} width={bw} height={bh} rx={8} className={f.fSoft} fillOpacity={inPath ? 1 : 0.4} />
              <rect x={x - bw / 2} y={y - bh / 2} width={bw} height={bh} rx={8} className={sel ? f.sText : inPath ? f.sAccent : f.sLine} strokeWidth={sel ? 3 : 1.5} />
              <text x={x} y={y + 5} textAnchor="middle" className={f.tText} style={{ fontWeight: sel ? 700 : 400 }}>{word(n)}</text>
            </g>;
          })}
        </svg>
      </div>
      <div className={f.readout} aria-live="polite">
        <div><b>{word(picked)}</b>{t.colon}{bySource.map((g, i) => <span key={g.from}>{i > 0 && t.groupSep}{g.items.map((p, j) => <span key={p.prop}>
          {j > 0 && t.itemSep}
          <span style={{ textDecoration: p.overridden ? 'line-through' : undefined, color: p.wrong ? 'var(--error)' : p.overridden ? 'var(--muted)' : 'var(--text)' }}>{word(p.prop)}</span>
        </span>)}{t.source(g.from === picked ? null : word(g.from))}</span>)}</div>
        {derived.length > 0 && <div>{t.derived}{derived.map(([lo, up]) => `${word(lo)} is-a ${word(up)}`).join(t.derivedSep)}</div>}
        {wrong && <div className={f.warnLine}>{t.wrong}</div>}
        {exception && picked === 'ペンギン' && <div style={{ color: 'var(--success)' }}>{t.fixed}</div>}
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={exception} onClick={() => { setException(!exception); setPicked('ペンギン'); }}>
          {exception ? '✓ ' : ''}{t.exception}
        </button>
      </div>
      <div className={f.readout} style={{ marginTop: '.4rem' }}><b>{t.partTitle}</b></div>
      <div className={`${f.row} ${f.strip}`} role="group" aria-label={t.partGroup}>
        {PART_OF.map((p, i) => <button key={p.text.ja.label} type="button" className={f.button} aria-pressed={part === i} onClick={() => setPart(i)}>{p.text[lang].label}</button>)}
      </div>
      <div style={{ ...panel, display: 'grid', gap: '.25rem', fontSize: '.92rem' }}>
        <div>{t.premise(pt.links[0], pt.links[1], pt.links[2])}</div>
        <div style={{ color: ptOk ? 'var(--success)' : 'var(--error)', fontWeight: 700 }}>
          {ptOk ? '✓' : '✗'} {pt.links[0]} part-of {pt.links[2]}{t.verdict(ptOk)}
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
