import { useId, useState, type CSSProperties } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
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

// One Q value: a slider with its value on its right, − / ＋ (0.5) under it, and a word under them when the target uses it.
// The buttons matter in two columns, where a phone leaves the slider about 60px for 25 steps.
function QCell({ label, value, onChange, tag, marked, off }: {
  label: string; value: number; onChange: (x: number) => void; tag?: string; marked: boolean; off: boolean;
}) {
  const id = useId();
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
        <button type="button" className={f.button} style={{ width: 44, padding: 0 }} aria-label={`${label}を 0.5 減らす`}
          disabled={off || value <= Q_MIN} onClick={() => onChange(half(value - 0.5))}>−</button>
        <button type="button" className={f.button} style={{ width: 44, padding: 0 }} aria-label={`${label}を 0.5 増やす`}
          disabled={off || value >= Q_MAX} onClick={() => onChange(half(value + 0.5))}>＋</button>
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

  // The lesson writes the target network's value as Q(s', a'; θ⁻); steps[2] (one column) just says "s' での Q 値".
  const targetQ = (arg: string) => full ? `Q(s', ${arg}; θ⁻)` : `Q(s', ${arg})`;
  const a = t.chosen === null ? '' : `行動${t.chosen + 1}`;
  let formula: string;
  if (terminal) formula = `y = r = ${num(r)}`;
  else if (used === 'dqn') formula = `y = r + γ × max ${targetQ("a'")} = ${num(r)} + ${num(gamma, 2)} × ${t.bootstrap.toFixed(1).replace('-', '−')} = ${num(t.y)}`;
  else formula = `y = r + γ × ${targetQ('a*')} = ${num(r)} + ${num(gamma, 2)} × ${t.bootstrap.toFixed(1).replace('-', '−')} = ${num(t.y)}`;

  const notes: string[] = [];
  if (terminal) notes.push("s' が終端なので将来の価値はなく、y = r です（Q 値は使いません）。");
  else {
    if (used === 'dqn') notes.push(`${full ? 'ターゲット列' : "s' での Q 値"}の最大は${a}の ${t.bootstrap.toFixed(1).replace('-', '−')} です。`);
    else notes.push(`a* = オンラインネットワークで Q 値が最大の行動（ここでは${a}）。その行動のターゲット列の値 ${t.bootstrap.toFixed(1).replace('-', '−')} で評価します。`);
    if (t.tied) notes.push(`最大値が同点なので、番号の小さい${a}を選びました。`);
    if (gamma === 0) notes.push('γ = 0 なので y = r です（将来の価値を見ない）。');
  }
  if (full && !terminal) {
    const other = tdTarget({ r, gamma, online, target, method: used === 'dqn' ? 'double' : 'dqn', terminal, q });
    if (Math.abs(other.y - t.y) > 1e-9) notes.push(`${used === 'dqn' ? 'Double DQN' : '標準の DQN'}に切り替えると y = ${num(other.y)} です。`);
    else notes.push(`いまの値では、${used === 'dqn' ? 'Double DQN' : '標準の DQN'}でも y は同じ ${num(other.y)} です。`);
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
      <DemoCard title={full ? '標準の DQN と Double DQN で、目標値 y を比べる' : "報酬と s' での Q 値を変えて、目標値 y を作る"}>
        {full && <div className={f.row} role="group" aria-label="目標値の作り方">
          {(['dqn', 'double'] as const).map(m => <button key={m} type="button" className={f.button} aria-pressed={method === m}
            onClick={() => setMethodState(m)}>{m === 'dqn' ? '標準の DQN' : 'Double DQN'}</button>)}
        </div>}
        <p className={f.readout} aria-live="polite">
          <span className={f.big}>{formula}</span>
          {notes.map(note => <span key={note} className={f.line}>{note}</span>)}
        </p>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, fontSize: '.92rem' }}>
          <input type="checkbox" checked={terminal} onChange={event => setTerminal(event.target.checked)} style={{ width: 22, height: 22, accentColor: 'var(--accent)' }} />
          s' は終端（ゲームオーバーなど）
        </label>
        <div style={{ display: 'grid', gridTemplateColumns: columns, columnGap: 8, rowGap: 6, alignItems: 'start' }}
          role="group" aria-label="s' での 3 つの行動の Q 値">
          <span />
          {full && <span style={head}>オンライン</span>}
          <span style={head}>{full ? 'ターゲット' : "s' での Q 値"}{terminal ? '（使わない）' : ''}</span>
          {ACTIONS.map(i => <div key={i} style={{ display: 'contents' }}>
            <span style={{ fontSize: '.9rem', alignSelf: 'start', lineHeight: '46px', opacity: terminal ? 0.45 : 1 }}>行動{i + 1}</span>
            {full && <QCell label={`オンラインネットワークの行動${i + 1}の Q 値`} value={online[i]} onChange={x => setOne('online', i, x)}
              marked={used === 'double' && t.chosen === i} tag={used === 'double' && t.chosen === i ? '選ぶ（argmax）' : undefined} off={terminal} />}
            <QCell label={full ? `ターゲットネットワークの行動${i + 1}の Q 値` : `s' での行動${i + 1}の Q 値`} value={target[i]} onChange={x => setOne('target', i, x)}
              marked={t.chosen === i} tag={t.chosen === i ? (used === 'dqn' ? '最大（max）' : 'この値で評価') : undefined} off={terminal} />
          </div>)}
        </div>
        <DemoStepper label="報酬 r" valueText={num(r)} min={-1} max={5} step={0.5} value={r} onChange={x => setR(clamp(x, -1, 5))} />
        <DemoStepper label="割引率 γ" valueText={gamma.toFixed(2)} min={0} max={0.99} step={0.01} value={gamma}
          onChange={x => setGamma(clamp(Math.round(x * 100) / 100, 0, 0.99))} />
        <p className={f.readout}>
          <span className={f.line}>現在の出力 <b>Q(s, a; θ) = {num(q)}</b> を y に近づけます。</span>
          <span className={f.line}>誤差 <b>y − Q = {num(t.y)} − {num(q)} = {num(t.error)}</b>、二乗誤差 <b>{num(t.squared)}</b>{t.error === 0 ? '（もう一致しています）' : ''}</span>
        </p>
        <div ref={wrapRef} className={f.svgWrap}>
          <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`数直線上の目標値 y = ${num(t.y)} と現在の Q(s, a; θ) = ${num(q)}`}>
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
          <summary>現在の Q(s, a; θ) を変える・初期値に戻す</summary>
          <DemoStepper label="Q(s, a; θ)" valueText={num(q)} min={LINE_MIN} max={LINE_MAX} step={0.5} value={q} onChange={x => setQ(clamp(x, LINE_MIN, LINE_MAX))} />
          <div className={f.row}>
            <button type="button" className={f.button} onClick={reset}>初期値に戻す</button>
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
