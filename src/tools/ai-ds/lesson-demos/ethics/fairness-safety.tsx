import { useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  ATTACKS, ATTACK_ORDER, GROUP_KEYS, PARITY_PRESETS, SCENES, START, attackById, attackText, closeness, isMatch, keyNames, presetLabel, range,
  rateFractions, rates, ratio, ratioWords, sceneText, setCount, type Fraction, type Group, type GroupKey,
} from './fairness-safety-math';
import { useLang, type Lang } from '../lang';

// ethics/fairness-safety's demos. parity-ratio (step 2): two groups' counts → pass rates (demographic parity), true
// positive rates (equal opportunity) and false positive rates, each with B ÷ A. attack-match (step 6): attacks on AI
// matched with what they do, then the stage they aim at and the main defences.

const JA = {
  undefinedFull: '定義できない（分母が0）',
  undefinedShort: '定義できない',
  rateUndefined: (side: string, undef: string) => `${side} の率は${undef}`,
  ratioLabel: '比（B ÷ A）＝ ', wordsGap: '　', diffLabel: '差（A − B）＝ ',
  fraction: (num: number, den: number) => `（${num}/${den}）`,
  cutNotice: (side: string, cuts: { name: string; from: number; to: number }[]) =>
    `${side} の${cuts.map(c => `${c.name}を ${c.from} → ${c.to}`).join('、')}に切り詰めました（範囲の外に出たため）。`,
  countName: (side: string, key: string) => `${side} の${key}`,
  count: (name: string) => `${name}：`, people: (n: number) => `${n}人`, range: (lo: number, hi: number) => `（${lo}〜${hi}）`,
  dec: (name: string) => `${name}を 1 減らす`, inc: (name: string) => `${name}を 1 増やす`,
  parityTitle: '2つのグループの人数を動かして、率と比を見る',
  pass: '通過率', passNote: '通過者 ÷ 応募者（人口統計的パリティ）',
  tpr: '真陽性率', tprNote: '適した人のうちの通過者 ÷ 適した人数（機会均等）',
  fpr: '偽陽性率', fprNote: '（通過者 − 適した人のうちの通過者）÷（応募者 − 適した人数）',
  formula: '比の算出式：比 ＝ B の率 ÷ A の率（1 に近いほど、そろっている）',
  presets: 'プリセット',
  ratios: (p: string, t: string, fp: string) => `比（B ÷ A）：通過率 ${p}／真陽性率 ${t}／偽陽性率 ${fp}`,
  groups: 'グループ',
  correct: (name: string, stage: string, defense: string) => `正解：${name}。狙う段階：${stage}。主な対策：${defense}`,
  wrong: (aims: string) => `違います。その攻撃は${aims}です。`,
  matchTitle: '攻撃の場面と攻撃名を組み合わせる',
  tapName: '攻撃名をタップしてください。', tapScene: '左の場面をタップしてから、右の攻撃名をタップします。',
  scenes: '場面', names: '攻撃名', training: '学習時を狙う', inference: '推論時を狙う', defense: '対策：',
  retry: 'やり直す',
  plus: '＋',
};
const T: Record<Lang, typeof JA> = {
  ja: JA,
  en: {
    undefinedFull: 'undefined (denominator is 0)',
    undefinedShort: 'undefined',
    rateUndefined: (side: string, undef: string) => `${side}'s rate is ${undef}`,
    ratioLabel: 'Ratio (B ÷ A) = ', wordsGap: ' ', diffLabel: 'Difference (A − B) = ',
    fraction: (num: number, den: number) => ` (${num}/${den})`,
    cutNotice: (side: string, cuts: { name: string; from: number; to: number }[]) =>
      `Cut ${cuts.map(c => `${side}'s ${c.name} from ${c.from} to ${c.to}`).join(', ')} (it went out of range).`,
    countName: (side: string, key: string) => `${side}: ${key}`,
    count: (name: string) => `${name}: `, people: (n: number) => `${n}`, range: (lo: number, hi: number) => ` (${lo}–${hi})`,
    dec: (name: string) => `${name}: decrease by 1`, inc: (name: string) => `${name}: increase by 1`,
    parityTitle: 'Change the numbers of people in the 2 groups and see the rates and ratios',
    pass: 'Pass rate', passNote: 'passed ÷ applicants (demographic parity)',
    tpr: 'True positive rate', tprNote: 'suited people who passed ÷ suited people (equal opportunity)',
    fpr: 'False positive rate', fprNote: '(passed − suited people who passed) ÷ (applicants − suited people)',
    formula: 'How the ratio is computed: ratio = B\'s rate ÷ A\'s rate (the closer to 1, the more equal)',
    presets: 'Presets',
    ratios: (p: string, t: string, fp: string) => `Ratio (B ÷ A): pass rate ${p} / true positive rate ${t} / false positive rate ${fp}`,
    groups: 'Group',
    correct: (name: string, stage: string, defense: string) => `Correct: ${name}. Stage it targets: ${stage}. Main countermeasures: ${defense}`,
    wrong: (aims: string) => `Not quite. That attack is ${aims}.`,
    matchTitle: 'Match each attack scene with the attack\'s name',
    tapName: 'Tap an attack name.', tapScene: 'Tap a scene on the left, then an attack name on the right.',
    scenes: 'Scene', names: 'Attack name', training: 'Targets training', inference: 'Targets inference', defense: 'Countermeasures: ',
    retry: 'Try again',
    plus: '+',
  },
  zh: {
    undefinedFull: '无法定义（分母为0）',
    undefinedShort: '无法定义',
    rateUndefined: (side: string, undef: string) => `${side} 的比率${undef}`,
    ratioLabel: '比值（B ÷ A）＝ ', wordsGap: '　', diffLabel: '差值（A − B）＝ ',
    fraction: (num: number, den: number) => `（${num}/${den}）`,
    cutNotice: (side: string, cuts: { name: string; from: number; to: number }[]) =>
      `已把 ${side} 的${cuts.map(c => `${c.name}从 ${c.from} 截到 ${c.to}`).join('、')}（因为超出了范围）。`,
    countName: (side: string, key: string) => `${side} 的${key}`,
    count: (name: string) => `${name}：`, people: (n: number) => `${n}人`, range: (lo: number, hi: number) => `（${lo}～${hi}）`,
    dec: (name: string) => `${name}减少 1`, inc: (name: string) => `${name}增加 1`,
    parityTitle: '调整2个群体的人数，看比率和比值',
    pass: '通过率', passNote: '通过人数 ÷ 应聘人数（人口统计均等）',
    tpr: '真阳性率', tprNote: '适合者中的通过人数 ÷ 适合的人数（机会均等）',
    fpr: '假阳性率', fprNote: '（通过人数 − 适合者中的通过人数）÷（应聘人数 − 适合的人数）',
    formula: '比值的算法：比值 ＝ B 的比率 ÷ A 的比率（越接近 1，越一致）',
    presets: '预设',
    ratios: (p: string, t: string, fp: string) => `比值（B ÷ A）：通过率 ${p}／真阳性率 ${t}／假阳性率 ${fp}`,
    groups: '群体',
    correct: (name: string, stage: string, defense: string) => `正确：${name}。针对的阶段：${stage}。主要对策：${defense}`,
    wrong: (aims: string) => `不对。这种攻击是${aims}。`,
    matchTitle: '把攻击场景和攻击名称配对',
    tapName: '请点击攻击名称。', tapScene: '先点击左边的场景，再点击右边的攻击名称。',
    scenes: '场景', names: '攻击名称', training: '针对训练时', inference: '针对推理时', defense: '对策：',
    retry: '重来',
    plus: '＋',
  },
};
// Green near 1, red far from it (fully red at 0.5 or 2), from the theme's own colours.
const ratioColor = (r: number) => {
  const green = Math.round(Math.min(1, Math.max(0, (closeness(r) - 0.5) / 0.5)) * 100);
  return `color-mix(in srgb, var(--success) ${green}%, var(--error))`;
};

function RateRow({ title, a, b, fa, fb, note, big }: { title: string; a: number | null; b: number | null; fa: Fraction; fb: Fraction; note: string; big?: boolean }) {
  const lang = useLang(), t = T[lang];
  const r = ratio(a, b);
  const color = r === null ? 'var(--muted)' : ratioColor(r);
  // the rate with the counts it comes from, so that the ratio can be checked from the people: "0.03（2/60）"
  const bar = (name: string, v: number | null, [num, den]: Fraction) => <div style={{ display: 'grid', gridTemplateColumns: '1.4em 1fr auto', gap: '.4rem', alignItems: 'center' }}>
    <b>{name}</b>
    <div style={{ height: 14, background: 'color-mix(in srgb, var(--line) 50%, transparent)', borderRadius: 4, overflow: 'hidden' }}>
      {v !== null && <div style={{ width: `${v * 100}%`, height: '100%', background: color }} />}
    </div>
    <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{v === null ? '—' : <>{fmt(v)}<small style={{ color: 'var(--muted)' }}>{t.fraction(num, den)}</small></>}</span>
  </div>;
  return <div style={{ borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--line)', borderRadius: 8, padding: '.45rem .6rem', display: 'grid', gap: '.25rem' }}>
    <div style={{ fontSize: '.9rem' }}><b>{title}</b> <small style={{ color: 'var(--muted)' }}>{note}</small></div>
    {bar('A', a, fa)}{bar('B', b, fb)}
    {(a === null || b === null) && <small style={{ color: 'var(--error)' }}>{t.rateUndefined(a === null ? 'A' : 'B', t.undefinedFull)}</small>}
    <div style={{ fontSize: big ? '1.15rem' : '.95rem', fontWeight: 700 }}>
      {t.ratioLabel}<span style={{ color }}>{r === null ? t.undefinedFull : fmt(r)}</span>
      {r !== null && <small style={{ fontWeight: 400, color: 'var(--muted)' }}>{t.wordsGap}{ratioWords(r, lang)}</small>}
    </div>
    {big && a !== null && b !== null && <div style={{ fontSize: '1.05rem', fontWeight: 700 }}>{t.diffLabel}{fmt(a - b)}</div>}
  </div>;
}

function ParityRatio() {
  const lang = useLang(), t = T[lang], KEY_NAME = keyNames(lang);
  const [groups, setGroups] = useState<{ a: Group; b: Group }>(START);
  const [tab, setTab] = useState<'a' | 'b'>('a');
  const [notice, setNotice] = useState('');
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const wide = width >= 560;
  const ra = rates(groups.a), rb = rates(groups.b);
  const fa = rateFractions(groups.a), fb = rateFractions(groups.b);
  const ratioText = (x: number | null, y: number | null) => { const r = ratio(x, y); return r === null ? t.undefinedShort : fmt(r); };

  const change = (side: 'a' | 'b', key: GroupKey, value: number) => {
    const { group, cut } = setCount(groups[side], key, value);
    setGroups({ ...groups, [side]: group });
    setNotice(cut.length ? t.cutNotice(side.toUpperCase(), cut.map(c => ({ name: KEY_NAME[c.key], from: c.from, to: c.to }))) : '');
  };
  const sliders = (side: 'a' | 'b') => <div style={{ display: 'grid', gap: '.35rem' }}>
    {GROUP_KEYS.map(key => {
      const g = groups[side], [lo, hi] = range(g, key), name = t.countName(side.toUpperCase(), KEY_NAME[key]);
      return <div key={key} style={{ display: 'grid', gap: '.1rem' }}>
        <span style={{ fontSize: '.9rem' }}>{t.count(name)}<b>{t.people(g[key])}</b> <small style={{ color: 'var(--muted)' }}>{t.range(lo, hi)}</small></span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '.35rem' }}>
          <button type="button" className={f.button} aria-label={t.dec(name)} disabled={g[key] <= lo} onClick={() => change(side, key, g[key] - 1)}>−</button>
          <input type="range" aria-label={name} min={lo} max={Math.max(lo, hi)} step={1} value={g[key]} disabled={lo === hi}
            onChange={event => change(side, key, Number(event.target.value))} style={{ flex: '1 1 auto', minWidth: 0, height: 44, margin: 0, accentColor: 'var(--accent)' }} />
          <button type="button" className={f.button} aria-label={t.inc(name)} disabled={g[key] >= hi} onClick={() => change(side, key, g[key] + 1)}>{t.plus}</button>
        </div>
      </div>;
    })}
  </div>;
  const samePreset = (p: { a: Group; b: Group }) => GROUP_KEYS.every(k => p.a[k] === groups.a[k] && p.b[k] === groups.b[k]);

  return (
    <DemoCard title={t.parityTitle}>
      <div ref={wrapRef} style={{ display: 'grid', gap: '.45rem' }} aria-live="polite">
        <RateRow title={t.pass} note={t.passNote} a={ra.pass} b={rb.pass} fa={fa.pass} fb={fb.pass} big />
        <RateRow title={t.tpr} note={t.tprNote} a={ra.tpr} b={rb.tpr} fa={fa.tpr} fb={fb.tpr} />
        <RateRow title={t.fpr} note={t.fprNote} a={ra.fpr} b={rb.fpr} fa={fa.fpr} fb={fb.fpr} />
      </div>
      <p className={f.readout}>{t.formula}</p>
      <div className={`${f.row} ${f.strip}`} role="group" aria-label={t.presets}>
        {PARITY_PRESETS.map((p, i) => <button key={p.label} type="button" className={f.button} aria-pressed={samePreset(p)} onClick={() => { setGroups({ a: p.a, b: p.b }); setNotice(''); }}>{presetLabel(i, lang)}</button>)}
      </div>
      {/* the three ratios again, right over the sliders, so that they stay in view while the counts move */}
      <p className={f.readout} style={{ fontWeight: 700 }}>
        {t.ratios(ratioText(ra.pass, rb.pass), ratioText(ra.tpr, rb.tpr), ratioText(ra.fpr, rb.fpr))}
      </p>
      {notice && <p className={f.status} data-tone="warn" aria-live="polite">{notice}</p>}
      {wide ? <div className={f.pair}>{sliders('a')}{sliders('b')}</div> : <>
        <div className={f.row} role="tablist" aria-label={t.groups}>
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
  const lang = useLang(), t = T[lang];
  const [matched, setMatched] = useState<Record<string, string>>({});
  const [scene, setScene] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const used = new Set(Object.values(matched));
  const all = SCENES.every(s => matched[s.id]);

  const tryAttack = (id: string) => {
    if (!scene) return;
    const a = attackText(id, lang);
    if (isMatch(scene, id)) {
      setMatched({ ...matched, [scene]: id });
      setMessage({ ok: true, text: t.correct(a.name, a.stage, a.defense) });
      setScene(null);
    } else setMessage({ ok: false, text: t.wrong(a.aims) });
  };
  const reset = () => { setMatched({}); setScene(null); setMessage(null); };

  return (
    <DemoCard title={t.matchTitle}>
      <p className={f.readout}>{scene ? t.tapName : t.tapScene}</p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '.5rem' }}>
        <div style={{ display: 'grid', gap: '.35rem', alignContent: 'start' }}>
          <small style={{ color: 'var(--muted)' }}>{t.scenes}</small>
          {SCENES.map(s => {
            const done = matched[s.id];
            return <button key={s.id} type="button" disabled={!!done} aria-pressed={scene === s.id} onClick={() => setScene(scene === s.id ? null : s.id)}
              style={{ ...pick, borderColor: done ? 'var(--success)' : scene === s.id ? 'var(--accent)' : 'var(--line)', borderWidth: done || scene === s.id ? 2 : 1, cursor: done ? 'default' : 'pointer' }}>
              {sceneText(s.id, lang)}{done && <><br /><b style={{ color: 'var(--success)' }}>✓ {attackText(done, lang).name}</b></>}
            </button>;
          })}
        </div>
        <div style={{ display: 'grid', gap: '.35rem', alignContent: 'start' }}>
          <small style={{ color: 'var(--muted)' }}>{t.names}</small>
          {ATTACK_ORDER.map(attackById).map(a => <button key={a.id} type="button" disabled={used.has(a.id) || !scene} onClick={() => tryAttack(a.id)}
            style={{ ...pick, opacity: used.has(a.id) ? 0.45 : 1, cursor: used.has(a.id) || !scene ? 'default' : 'pointer' }}>{attackText(a.id, lang).name}</button>)}
        </div>
      </div>
      <p className={f.status} data-tone={message ? (message.ok ? 'ok' : 'warn') : undefined} aria-live="polite">{message?.text}</p>
      {all && <div style={{ overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: '.85rem' }}>
          <thead><tr>{[t.training, t.inference].map(h => <th key={h} style={{ textAlign: 'left', padding: '.3rem', borderBottom: '1px solid var(--line)' }}>{h}</th>)}</tr></thead>
          <tbody><tr>{(['学習時', '推論時'] as const).map(stage => <td key={stage} style={{ verticalAlign: 'top', padding: '.3rem' }}>
            {ATTACKS.filter(a => a.stage === stage).map(a => <div key={a.id} style={{ marginBottom: '.35rem' }}><b>{attackText(a.id, lang).name}</b><br /><small style={{ color: 'var(--muted)' }}>{t.defense}{attackText(a.id, lang).defense}</small></div>)}
          </td>)}</tr></tbody>
        </table>
      </div>}
      <div className={f.row}><button type="button" className={f.button} onClick={reset}>{t.retry}</button></div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'parity-ratio': () => <ParityRatio />,
  'attack-match': () => <AttackMatch />,
};
