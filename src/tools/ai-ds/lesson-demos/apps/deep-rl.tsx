import { useId, useState, type CSSProperties } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { type Lang, useLang } from '../lang';
import { num, tdTarget, type Method } from './deep-rl-math';

// apps/deep-rl's demos. td-target: the TD target y of a transition (s, a, r, s') from r, γ and the Q values of s', with the
// target network's column alone (named "s' での Q 値", standard DQN only), at steps[2]. td-target:double: the same with the
// online network's column too and the standard DQN / Double DQN switch, at steps[5].

const ACTIONS = [0, 1, 2];
const Q_MIN = -2, Q_MAX = 10;
const LINE_MIN = -3, LINE_MAX = 15; // the number line under y and Q(s, a; θ): y is within −2.98…14.9
const START = { r: 1, gamma: 0.9, online: [2, 5, 4], target: [3, 2, 4], q: 3 };

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const half = (x: number) => clamp(Math.round(x * 2) / 2, Q_MIN, Q_MAX);
const q1 = (x: number) => x.toFixed(1).replace('-', '−');

const T = {
  ja: {
    plus: '＋',
    less: (label: string) => `${label}を 0.5 減らす`,
    more: (label: string) => `${label}を 0.5 増やす`,
    action: (n: number) => `行動${n}`,
    terminalNote: "s' が終端なので将来の価値はなく、y = r です（Q 値は使いません）。",
    maxIs: (full: boolean, a: string, v: string) => `${full ? 'ターゲット列' : "s' での Q 値"}の最大は${a}の ${v} です。`,
    doublePick: (a: string, v: string) => `a* = オンラインネットワークで Q 値が最大の行動（ここでは${a}）。その行動のターゲット列の値 ${v} で評価します。`,
    tie: (a: string) => `最大値が同点なので、番号の小さい${a}を選びました。`,
    gammaZero: 'γ = 0 なので y = r です（将来の価値を見ない）。',
    standard: '標準の DQN',
    btnStandard: '標準の DQN',
    actionRow: (n: number) => `行動${n}`,
    switchTo: (m: string, y: string) => `${m}に切り替えると y = ${y} です。`,
    sameWith: (m: string, y: string) => `いまの値では、${m}でも y は同じ ${y} です。`,
    titleFull: '標準の DQN と Double DQN で、目標値 y を比べる',
    titleOne: "報酬と s' での Q 値を変えて、目標値 y を作る",
    methodGroup: '目標値の作り方',
    terminalBox: "s' は終端（ゲームオーバーなど）",
    qGroup: "s' での 3 つの行動の Q 値",
    online: 'オンライン',
    target: 'ターゲット',
    qAtNext: "s' での Q 値",
    unused: '（使わない）',
    onlineQ: (n: number) => `オンラインネットワークの行動${n}の Q 値`,
    targetQ: (n: number) => `ターゲットネットワークの行動${n}の Q 値`,
    nextQ: (n: number) => `s' での行動${n}の Q 値`,
    pick: '選ぶ（argmax）',
    max: '最大（max）',
    valueWith: 'この値で評価',
    reward: '報酬 r',
    discount: '割引率 γ',
    current: '現在の出力 ',
    toward: ' を y に近づけます。',
    error: '誤差 ',
    squared: '、二乗誤差 ',
    matched: '（もう一致しています）',
    lineAria: (y: string, q: string) => `数直線上の目標値 y = ${y} と現在の Q(s, a; θ) = ${q}`,
    moreSummary: '現在の Q(s, a; θ) を変える・初期値に戻す',
    reset: '初期値に戻す',
  },
  en: {
    plus: '+',
    less: (label: string) => `Decrease ${label} by 0.5`,
    more: (label: string) => `Increase ${label} by 0.5`,
    action: (n: number) => `action ${n}`,
    terminalNote: "s' is terminal, so there's no future value and y = r (the Q values aren't used).",
    maxIs: (full: boolean, a: string, v: string) => `The largest ${full ? 'value in the target column' : "Q value at s'"} is ${a}'s ${v}.`,
    doublePick: (a: string, v: string) => `a* = the action with the largest Q value in the online network (here ${a}). It's evaluated with that action's value in the target column, ${v}.`,
    tie: (a: string) => `The maximum is a tie, so ${a}, the smaller number, was chosen.`,
    gammaZero: "γ = 0, so y = r (the future value isn't looked at).",
    standard: 'standard DQN',
    btnStandard: 'Standard DQN',
    actionRow: (n: number) => `Action ${n}`,
    switchTo: (m: string, y: string) => `Switch to ${m}, and y = ${y}.`,
    sameWith: (m: string, y: string) => `With these values, ${m} gives the same y, ${y}.`,
    titleFull: 'Compare the target value y of standard DQN and Double DQN',
    titleOne: "Change the reward and the Q values at s' to build the target value y",
    methodGroup: 'How the target value is built',
    terminalBox: "s' is terminal (such as game over)",
    qGroup: "Q values of the 3 actions at s'",
    online: 'Online',
    target: 'Target',
    qAtNext: "Q values at s'",
    unused: ' (not used)',
    onlineQ: (n: number) => `Online network's Q value of action ${n}`,
    targetQ: (n: number) => `Target network's Q value of action ${n}`,
    nextQ: (n: number) => `Q value of action ${n} at s'`,
    pick: 'Choose (argmax)',
    max: 'Largest (max)',
    valueWith: 'Evaluate with this',
    reward: 'Reward r',
    discount: 'Discount rate γ',
    current: 'Bring the current output ',
    toward: ' closer to y.',
    error: 'Error ',
    squared: ', squared error ',
    matched: ' (already equal)',
    lineAria: (y: string, q: string) => `The target value y = ${y} and the current Q(s, a; θ) = ${q} on a number line`,
    moreSummary: 'Change the current Q(s, a; θ) or reset',
    reset: 'Reset',
  },
  zh: {
    plus: '＋',
    less: (label: string) => `${label}减少 0.5`,
    more: (label: string) => `${label}增加 0.5`,
    action: (n: number) => `动作 ${n}`,
    terminalNote: "s' 是终止状态，没有将来的价值，y = r（不使用 Q 值）。",
    maxIs: (full: boolean, a: string, v: string) => `${full ? '目标列' : "s' 处 Q 值"}的最大值是${a}的 ${v}。`,
    doublePick: (a: string, v: string) => `a* = 在线网络中 Q 值最大的动作（这里是${a}）。用该动作在目标列中的值 ${v} 来评估。`,
    tie: (a: string) => `最大值并列，所以选了编号较小的${a}。`,
    gammaZero: 'γ = 0，所以 y = r（不看将来的价值）。',
    standard: '标准 DQN',
    btnStandard: '标准 DQN',
    actionRow: (n: number) => `动作 ${n}`,
    switchTo: (m: string, y: string) => `切换到${m}，y = ${y}。`,
    sameWith: (m: string, y: string) => `在现在的值下，${m}的 y 也同样是 ${y}。`,
    titleFull: '比较标准 DQN 与 Double DQN 的目标值 y',
    titleOne: "改变奖励和 s' 处的 Q 值，构造目标值 y",
    methodGroup: '目标值的构造方式',
    terminalBox: "s' 是终止状态（如游戏结束）",
    qGroup: "s' 处 3 个动作的 Q 值",
    online: '在线',
    target: '目标',
    qAtNext: "s' 处的 Q 值",
    unused: '（不使用）',
    onlineQ: (n: number) => `在线网络中动作 ${n} 的 Q 值`,
    targetQ: (n: number) => `目标网络中动作 ${n} 的 Q 值`,
    nextQ: (n: number) => `s' 处动作 ${n} 的 Q 值`,
    pick: '选择（argmax）',
    max: '最大（max）',
    valueWith: '用此值评估',
    reward: '奖励 r',
    discount: '折扣率 γ',
    current: '让当前输出 ',
    toward: ' 逼近 y。',
    error: '误差 ',
    squared: '，平方误差 ',
    matched: '（已经一致）',
    lineAria: (y: string, q: string) => `数轴上的目标值 y = ${y} 与当前的 Q(s, a; θ) = ${q}`,
    moreSummary: '改变当前的 Q(s, a; θ) 或恢复初始值',
    reset: '恢复初始值',
  },
} satisfies Record<Lang, unknown>;

// One Q value: a slider with its value on its right, − / ＋ (0.5) under it, and a word under them when the target uses it.
// The buttons matter in two columns, where a phone leaves the slider about 60px for 25 steps.
function QCell({ label, value, onChange, tag, marked, off }: {
  label: string; value: number; onChange: (x: number) => void; tag?: string; marked: boolean; off: boolean;
}) {
  const id = useId();
  const tx = T[useLang()];
  const box: CSSProperties = {
    border: marked && !off ? '2px solid var(--accent)' : '1px solid var(--line)', borderRadius: 8, padding: marked && !off ? '0 5px' : '1px 6px',
    opacity: off ? 0.45 : 1, minWidth: 0,
  };
  return (
    <div style={box}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 2.6em', alignItems: 'center', gap: 4 }}>
        <input id={id} type="range" min={Q_MIN} max={Q_MAX} step={0.5} value={value} aria-label={label}
          onChange={event => onChange(half(Number(event.target.value)))}
          style={{ width: '100%', minWidth: 0, height: 44, margin: 0, accentColor: 'var(--accent)' }} />
        <output htmlFor={id} style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: marked && !off ? 700 : 400 }}>
          {value.toFixed(1).replace('-', '−')}
        </output>
      </div>
      <div style={{ display: 'flex', gap: 4 }}>
        <button type="button" className={f.button} style={{ width: 44, padding: 0 }} aria-label={tx.less(label)}
          disabled={off || value <= Q_MIN} onClick={() => onChange(half(value - 0.5))}>−</button>
        <button type="button" className={f.button} style={{ width: 44, padding: 0 }} aria-label={tx.more(label)}
          disabled={off || value >= Q_MAX} onClick={() => onChange(half(value + 0.5))}>{tx.plus}</button>
      </div>
      <div style={{ minHeight: '1.3em', fontSize: '.78rem', lineHeight: 1.3, color: 'var(--accent)', fontWeight: 700 }}>{off ? '' : tag ?? ''}</div>
    </div>
  );
}

function TdTargetDemo({ full }: { full: boolean }) {
  const [r, setR] = useState(START.r);
  const [gamma, setGamma] = useState(START.gamma);
  const [online, setOnline] = useState(START.online);
  const [target, setTarget] = useState(START.target);
  const [q, setQ] = useState(START.q);
  const [method, setMethodState] = useState<Method>('dqn');
  const [terminal, setTerminal] = useState(false);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const used: Method = full ? method : 'dqn';
  const t = tdTarget({ r, gamma, online, target, method: used, terminal, q });
  const tx = T[useLang()];

  // The lesson writes the target network's value as Q(s', a'; θ⁻); steps[2] (one column) just says "s' での Q 値".
  const targetQ = (arg: string) => full ? `Q(s', ${arg}; θ⁻)` : `Q(s', ${arg})`;
  const a = t.chosen === null ? '' : tx.action(t.chosen + 1);
  let formula: string;
  if (terminal) formula = `y = r = ${num(r)}`;
  else if (used === 'dqn') formula = `y = r + γ × max ${targetQ("a'")} = ${num(r)} + ${num(gamma, 2)} × ${t.bootstrap.toFixed(1).replace('-', '−')} = ${num(t.y)}`;
  else formula = `y = r + γ × ${targetQ('a*')} = ${num(r)} + ${num(gamma, 2)} × ${t.bootstrap.toFixed(1).replace('-', '−')} = ${num(t.y)}`;

  const notes: string[] = [];
  if (terminal) notes.push(tx.terminalNote);
  else {
    if (used === 'dqn') notes.push(tx.maxIs(full, a, q1(t.bootstrap)));
    else notes.push(tx.doublePick(a, q1(t.bootstrap)));
    if (t.tied) notes.push(tx.tie(a));
    if (gamma === 0) notes.push(tx.gammaZero);
  }
  if (full && !terminal) {
    const other = tdTarget({ r, gamma, online, target, method: used === 'dqn' ? 'double' : 'dqn', terminal, q });
    if (Math.abs(other.y - t.y) > 1e-9) notes.push(tx.switchTo(used === 'dqn' ? 'Double DQN' : tx.standard, num(other.y)));
    else notes.push(tx.sameWith(used === 'dqn' ? 'Double DQN' : tx.standard, num(other.y)));
  }

  const setOne = (column: 'online' | 'target', i: number, x: number) => {
    const set = column === 'online' ? setOnline : setTarget;
    set(prev => prev.map((v, k) => k === i ? x : v));
  };
  const reset = () => {
    setR(START.r); setGamma(START.gamma); setOnline(START.online); setTarget(START.target); setQ(START.q); setTerminal(false);
  };

  // The number line: y, Q(s, a; θ) and the error between them.
  const w = Math.max(240, width), h = 74, g = { l: 14, r: 14 };
  const X = (v: number) => g.l + (clamp(v, LINE_MIN, LINE_MAX) - LINE_MIN) / (LINE_MAX - LINE_MIN) * (w - g.l - g.r);
  const base = 40;
  const yX = X(t.y), qX = X(q);
  const ticks: number[] = [];
  for (let v = LINE_MIN; v <= LINE_MAX; v += 3) ticks.push(v);
  const near = Math.abs(yX - qX) < 40;

  const columns = full ? 'auto minmax(0, 1fr) minmax(0, 1fr)' : 'auto minmax(0, 1fr)';
  const head: CSSProperties = { fontSize: '.85rem', color: 'var(--muted)', fontWeight: 700 };

  return (
    <div>
      <DemoCard title={full ? tx.titleFull : tx.titleOne}>
        {full && <div className={f.row} role="group" aria-label={tx.methodGroup}>
          {(['dqn', 'double'] as const).map(m => <button key={m} type="button" className={f.button} aria-pressed={method === m}
            onClick={() => setMethodState(m)}>{m === 'dqn' ? tx.btnStandard : 'Double DQN'}</button>)}
        </div>}
        <p className={f.readout} aria-live="polite">
          <span className={f.big}>{formula}</span>
          {notes.map(note => <span key={note} className={f.line}>{note}</span>)}
        </p>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, fontSize: '.92rem' }}>
          <input type="checkbox" checked={terminal} onChange={event => setTerminal(event.target.checked)} style={{ width: 22, height: 22, accentColor: 'var(--accent)' }} />
          {tx.terminalBox}
        </label>
        <div style={{ display: 'grid', gridTemplateColumns: columns, columnGap: 8, rowGap: 6, alignItems: 'start' }}
          role="group" aria-label={tx.qGroup}>
          <span />
          {full && <span style={head}>{tx.online}</span>}
          <span style={head}>{full ? tx.target : tx.qAtNext}{terminal ? tx.unused : ''}</span>
          {ACTIONS.map(i => <div key={i} style={{ display: 'contents' }}>
            <span style={{ fontSize: '.9rem', alignSelf: 'start', lineHeight: '46px', opacity: terminal ? 0.45 : 1 }}>{tx.actionRow(i + 1)}</span>
            {full && <QCell label={tx.onlineQ(i + 1)} value={online[i]} onChange={x => setOne('online', i, x)}
              marked={used === 'double' && t.chosen === i} tag={used === 'double' && t.chosen === i ? tx.pick : undefined} off={terminal} />}
            <QCell label={full ? tx.targetQ(i + 1) : tx.nextQ(i + 1)} value={target[i]} onChange={x => setOne('target', i, x)}
              marked={t.chosen === i} tag={t.chosen === i ? (used === 'dqn' ? tx.max : tx.valueWith) : undefined} off={terminal} />
          </div>)}
        </div>
        <DemoStepper label={tx.reward} valueText={num(r)} min={-1} max={5} step={0.5} value={r} onChange={x => setR(clamp(x, -1, 5))} />
        <DemoStepper label={tx.discount} valueText={gamma.toFixed(2)} min={0} max={0.99} step={0.01} value={gamma}
          onChange={x => setGamma(clamp(Math.round(x * 100) / 100, 0, 0.99))} />
        <p className={f.readout}>
          <span className={f.line}>{tx.current}<b>Q(s, a; θ) = {num(q)}</b>{tx.toward}</span>
          <span className={f.line}>{tx.error}<b>y − Q = {num(t.y)} − {num(q)} = {num(t.error)}</b>{tx.squared}<b>{num(t.squared)}</b>{t.error === 0 ? tx.matched : ''}</span>
        </p>
        <div ref={wrapRef} className={f.svgWrap}>
          <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={tx.lineAria(num(t.y), num(q))}>
            <line x1={g.l} x2={w - g.r} y1={base} y2={base} className={f.sMuted} />
            {ticks.map(v => <g key={v}>
              <line x1={X(v)} x2={X(v)} y1={base - 4} y2={base + 4} className={f.sMuted} />
              <text x={X(v)} y={base + 18} textAnchor="middle" className={f.tMuted}>{String(v).replace('-', '−')}</text>
            </g>)}
            {Math.abs(yX - qX) > 1 && <line x1={qX} x2={yX} y1={base} y2={base} className={f.sError} strokeWidth={5} strokeLinecap="round" />}
            <circle cx={qX} cy={base} r={6} className={f.fText} />
            <text x={qX} y={base - 12} textAnchor={near && qX < yX ? 'end' : near ? 'start' : 'middle'} className={f.tText}>Q</text>
            <polygon points={`${yX},${base - 3} ${yX - 7},${base - 15} ${yX + 7},${base - 15}`} className={f.fAccent} />
            <text x={yX} y={base - 20} textAnchor={near && yX < qX ? 'end' : near ? 'start' : 'middle'} className={f.tAccent}>y</text>
          </svg>
        </div>
        <details className={f.more}>
          <summary>{tx.moreSummary}</summary>
          <DemoStepper label="Q(s, a; θ)" valueText={num(q)} min={LINE_MIN} max={LINE_MAX} step={0.5} value={q} onChange={x => setQ(clamp(x, LINE_MIN, LINE_MAX))} />
          <div className={f.row}>
            <button type="button" className={f.button} onClick={reset}>{tx.reset}</button>
          </div>
        </details>
      </DemoCard>
    </div>
  );
}

export const demos: LessonDemos = {
  'td-target': () => <TdTargetDemo full={false} />,
  'td-target:double': () => <TdTargetDemo full />,
};
