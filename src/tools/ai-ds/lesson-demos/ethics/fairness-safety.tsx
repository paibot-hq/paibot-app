import { useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  ATTACKS, ATTACK_ORDER, GROUP_KEYS, KEY_NAME, PARITY_PRESETS, SCENES, START, attackById, closeness, isMatch, range, rateFractions, rates,
  ratio, ratioWords, setCount, type Fraction, type Group, type GroupKey,
} from './fairness-safety-math';

// ethics/fairness-safety's demos. parity-ratio (step 2): two groups' counts → pass rates (demographic parity), true
// positive rates (equal opportunity) and false positive rates, each with B ÷ A. attack-match (step 6): attacks on AI
// matched with what they do, then the stage they aim at and the main defences.

const UNDEFINED = '定義できない（分母が0）';
// Green near 1, red far from it (fully red at 0.5 or 2), from the theme's own colours.
const ratioColor = (r: number) => {
  const green = Math.round(Math.min(1, Math.max(0, (closeness(r) - 0.5) / 0.5)) * 100);
  return `color-mix(in srgb, var(--success) ${green}%, var(--error))`;
};

function RateRow({ title, a, b, fa, fb, note, big }: { title: string; a: number | null; b: number | null; fa: Fraction; fb: Fraction; note: string; big?: boolean }) {
  const r = ratio(a, b);
  const color = r === null ? 'var(--muted)' : ratioColor(r);
  // the rate with the counts it comes from, so that the ratio can be checked from the people: "0.03（2/60）"
  const bar = (name: string, v: number | null, [num, den]: Fraction) => <div style={{ display: 'grid', gridTemplateColumns: '1.4em 1fr auto', gap: '.4rem', alignItems: 'center' }}>
    <b>{name}</b>
    <div style={{ height: 14, background: 'color-mix(in srgb, var(--line) 50%, transparent)', borderRadius: 4, overflow: 'hidden' }}>
      {v !== null && <div style={{ width: `${v * 100}%`, height: '100%', background: color }} />}
    </div>
    <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{v === null ? '—' : <>{fmt(v)}<small style={{ color: 'var(--muted)' }}>（{num}/{den}）</small></>}</span>
  </div>;
  return <div style={{ borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--line)', borderRadius: 8, padding: '.45rem .6rem', display: 'grid', gap: '.25rem' }}>
    <div style={{ fontSize: '.9rem' }}><b>{title}</b> <small style={{ color: 'var(--muted)' }}>{note}</small></div>
    {bar('A', a, fa)}{bar('B', b, fb)}
    {(a === null || b === null) && <small style={{ color: 'var(--error)' }}>{a === null ? 'A' : 'B'} の率は{UNDEFINED}</small>}
    <div style={{ fontSize: big ? '1.15rem' : '.95rem', fontWeight: 700 }}>
      比（B ÷ A）＝ <span style={{ color }}>{r === null ? UNDEFINED : fmt(r)}</span>
      {r !== null && <small style={{ fontWeight: 400, color: 'var(--muted)' }}>　{ratioWords(r)}</small>}
    </div>
    {big && a !== null && b !== null && <div style={{ fontSize: '1.05rem', fontWeight: 700 }}>差（A − B）＝ {fmt(a - b)}</div>}
  </div>;
}

function ParityRatio() {
  const [groups, setGroups] = useState<{ a: Group; b: Group }>(START);
  const [tab, setTab] = useState<'a' | 'b'>('a');
  const [notice, setNotice] = useState('');
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const wide = width >= 560;
  const ra = rates(groups.a), rb = rates(groups.b);
  const fa = rateFractions(groups.a), fb = rateFractions(groups.b);
  const ratioText = (x: number | null, y: number | null) => { const r = ratio(x, y); return r === null ? '定義できない' : fmt(r); };

  const change = (side: 'a' | 'b', key: GroupKey, value: number) => {
    const { group, cut } = setCount(groups[side], key, value);
    setGroups({ ...groups, [side]: group });
    setNotice(cut.length ? `${side.toUpperCase()} の${cut.map(c => `${KEY_NAME[c.key]}を ${c.from} → ${c.to}`).join('、')}に切り詰めました（範囲の外に出たため）。` : '');
  };
  const sliders = (side: 'a' | 'b') => <div style={{ display: 'grid', gap: '.35rem' }}>
    {GROUP_KEYS.map(key => {
      const g = groups[side], [lo, hi] = range(g, key), name = `${side.toUpperCase()} の${KEY_NAME[key]}`;
      return <div key={key} style={{ display: 'grid', gap: '.1rem' }}>
        <span style={{ fontSize: '.9rem' }}>{name}：<b>{g[key]}人</b> <small style={{ color: 'var(--muted)' }}>（{lo}〜{hi}）</small></span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '.35rem' }}>
          <button type="button" className={f.button} aria-label={`${name}を 1 減らす`} disabled={g[key] <= lo} onClick={() => change(side, key, g[key] - 1)}>−</button>
          <input type="range" aria-label={name} min={lo} max={Math.max(lo, hi)} step={1} value={g[key]} disabled={lo === hi}
            onChange={event => change(side, key, Number(event.target.value))} style={{ flex: '1 1 auto', minWidth: 0, height: 44, margin: 0, accentColor: 'var(--accent)' }} />
          <button type="button" className={f.button} aria-label={`${name}を 1 増やす`} disabled={g[key] >= hi} onClick={() => change(side, key, g[key] + 1)}>＋</button>
        </div>
      </div>;
    })}
  </div>;
  const samePreset = (p: { a: Group; b: Group }) => GROUP_KEYS.every(k => p.a[k] === groups.a[k] && p.b[k] === groups.b[k]);

  return (
    <DemoCard title="2つのグループの人数を動かして、率と比を見る">
      <div ref={wrapRef} style={{ display: 'grid', gap: '.45rem' }} aria-live="polite">
        <RateRow title="通過率" note="通過者 ÷ 応募者（人口統計的パリティ）" a={ra.pass} b={rb.pass} fa={fa.pass} fb={fb.pass} big />
        <RateRow title="真陽性率" note="適した人のうちの通過者 ÷ 適した人数（機会均等）" a={ra.tpr} b={rb.tpr} fa={fa.tpr} fb={fb.tpr} />
        <RateRow title="偽陽性率" note="（通過者 − 適した人のうちの通過者）÷（応募者 − 適した人数）" a={ra.fpr} b={rb.fpr} fa={fa.fpr} fb={fb.fpr} />
      </div>
      <p className={f.readout}>比の算出式：比 ＝ B の率 ÷ A の率（1 に近いほど、そろっている）</p>
      <div className={`${f.row} ${f.strip}`} role="group" aria-label="プリセット">
        {PARITY_PRESETS.map(p => <button key={p.label} type="button" className={f.button} aria-pressed={samePreset(p)} onClick={() => { setGroups({ a: p.a, b: p.b }); setNotice(''); }}>{p.label}</button>)}
      </div>
      {/* the three ratios again, right over the sliders, so that they stay in view while the counts move */}
      <p className={f.readout} style={{ fontWeight: 700 }}>
        比（B ÷ A）：通過率 {ratioText(ra.pass, rb.pass)}／真陽性率 {ratioText(ra.tpr, rb.tpr)}／偽陽性率 {ratioText(ra.fpr, rb.fpr)}
      </p>
      {notice && <p className={f.status} data-tone="warn" aria-live="polite">{notice}</p>}
      {wide ? <div className={f.pair}>{sliders('a')}{sliders('b')}</div> : <>
        <div className={f.row} role="tablist" aria-label="グループ">
          {(['a', 'b'] as const).map(s => <button key={s} type="button" role="tab" aria-selected={tab === s} className={f.button} aria-pressed={tab === s} onClick={() => setTab(s)}>{s.toUpperCase()}</button>)}
        </div>
        <div role="tabpanel">{sliders(tab)}</div>
      </>}
    </DemoCard>
  );
}

const pick: CSSProperties = { display: 'block', width: '100%', textAlign: 'left', minHeight: 44, padding: '.4rem .55rem', borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--line)',
  borderRadius: 8, background: 'var(--surface)', color: 'var(--text)', font: 'inherit', fontSize: '.88rem', cursor: 'pointer' };

function AttackMatch() {
  const [matched, setMatched] = useState<Record<string, string>>({});
  const [scene, setScene] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const used = new Set(Object.values(matched));
  const all = SCENES.every(s => matched[s.id]);

  const tryAttack = (id: string) => {
    if (!scene) return;
    const a = attackById(id);
    if (isMatch(scene, id)) {
      setMatched({ ...matched, [scene]: id });
      setMessage({ ok: true, text: `正解：${a.name}。狙う段階：${a.stage}。主な対策：${a.defense}` });
      setScene(null);
    } else setMessage({ ok: false, text: `違います。その攻撃は${a.aims}です。` });
  };
  const reset = () => { setMatched({}); setScene(null); setMessage(null); };

  return (
    <DemoCard title="攻撃の場面と攻撃名を組み合わせる">
      <p className={f.readout}>{scene ? '攻撃名をタップしてください。' : '左の場面をタップしてから、右の攻撃名をタップします。'}</p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '.5rem' }}>
        <div style={{ display: 'grid', gap: '.35rem', alignContent: 'start' }}>
          <small style={{ color: 'var(--muted)' }}>場面</small>
          {SCENES.map(s => {
            const done = matched[s.id];
            return <button key={s.id} type="button" disabled={!!done} aria-pressed={scene === s.id} onClick={() => setScene(scene === s.id ? null : s.id)}
              style={{ ...pick, borderColor: done ? 'var(--success)' : scene === s.id ? 'var(--accent)' : 'var(--line)', borderWidth: done || scene === s.id ? 2 : 1, cursor: done ? 'default' : 'pointer' }}>
              {s.text}{done && <><br /><b style={{ color: 'var(--success)' }}>✓ {attackById(done).name}</b></>}
            </button>;
          })}
        </div>
        <div style={{ display: 'grid', gap: '.35rem', alignContent: 'start' }}>
          <small style={{ color: 'var(--muted)' }}>攻撃名</small>
          {ATTACK_ORDER.map(attackById).map(a => <button key={a.id} type="button" disabled={used.has(a.id) || !scene} onClick={() => tryAttack(a.id)}
            style={{ ...pick, opacity: used.has(a.id) ? 0.45 : 1, cursor: used.has(a.id) || !scene ? 'default' : 'pointer' }}>{a.name}</button>)}
        </div>
      </div>
      <p className={f.status} data-tone={message ? (message.ok ? 'ok' : 'warn') : undefined} aria-live="polite">{message?.text}</p>
      {all && <div style={{ overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: '.85rem' }}>
          <thead><tr>{['学習時を狙う', '推論時を狙う'].map(h => <th key={h} style={{ textAlign: 'left', padding: '.3rem', borderBottom: '1px solid var(--line)' }}>{h}</th>)}</tr></thead>
          <tbody><tr>{(['学習時', '推論時'] as const).map(stage => <td key={stage} style={{ verticalAlign: 'top', padding: '.3rem' }}>
            {ATTACKS.filter(a => a.stage === stage).map(a => <div key={a.id} style={{ marginBottom: '.35rem' }}><b>{a.name}</b><br /><small style={{ color: 'var(--muted)' }}>対策：{a.defense}</small></div>)}
          </td>)}</tr></tbody>
        </table>
      </div>}
      <div className={f.row}><button type="button" className={f.button} onClick={reset}>やり直す</button></div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'parity-ratio': () => <ParityRatio />,
  'attack-match': () => <AttackMatch />,
};
