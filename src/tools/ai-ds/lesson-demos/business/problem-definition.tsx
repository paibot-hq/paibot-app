import { useState, type CSSProperties } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { type Lang, useLang } from '../lang';
import {
  KPI_INITIAL, KPI_RANGE, MEMBERS, SEGMENTATIONS, classify, memberText, needed, sales, salesMan, trim, type Kpi, type KpiKey,
} from './problem-definition-math';

// business/problem-definition's demos. mece-check (step 1): twelve members split four ways; answer whether the split is MECE,
// then see them in their boxes (in two or more: red, in every one; in none: grey). kpi-tree (step 3): sales as visitors ×
// purchase rate × order value, with a target and what each element would need to reach it.

const chip = (tone: 'none' | 'ng' | 'mute'): CSSProperties => ({
  display: 'inline-block', padding: '.2rem .45rem', borderRadius: 6, fontSize: '.84rem', lineHeight: 1.5,
  border: `2px solid ${tone === 'ng' ? 'var(--error)' : 'var(--line)'}`, color: tone === 'mute' ? 'var(--muted)' : 'var(--text)',
  background: 'var(--surface)', opacity: tone === 'mute' ? 0.75 : 1,
});
const boxStyle: CSSProperties = { border: '1px dashed var(--line)', borderRadius: 10, padding: '.45rem', display: 'grid', gap: '.35rem' };

const MECE_JA = {
  title: '切り口を選んで、MECE かどうかを確かめる',
  ways: '切り口',
  question: (label: string) => `「${label}」：この分け方は MECE？`,
  mece: 'MECE',
  notMece: 'MECEではない',
  members: '会員12人',
  right: '○ 正解',
  wrong: '× 違います',
  summary: (o: number, l: number, verdict: string) => `：重複 ${o}人、漏れ ${l}人、判定 ${verdict}`,
  overlap: '重複',
  overlapNote: (o: number) => `：${o}人（赤い枠。入る箱すべてに出しています）`,
  leak: '漏れ',
  leakNote: (l: number) => `：${l}人（灰色。どこにも入らない）`,
  verdict: '判定',
  colon: '：',
  box: (label: string, n: number) => `${label}（${n}人）`,
  dup: '（重複）',
  emptyBox: '（だれも入らない）',
  nowhere: (l: number) => `どこにも入らない（${l}人）`,
  none: '（なし）',
  again: '答え直す',
};
const T_MECE: Record<Lang, typeof MECE_JA> = {
  ja: MECE_JA,
  en: {
    title: "Pick a way to split, and check whether it's MECE",
    ways: 'Ways to split',
    question: (label: string) => `"${label}": is this split MECE?`,
    mece: 'MECE',
    notMece: 'Not MECE',
    members: '12 members',
    right: '○ Correct',
    wrong: '× Not quite',
    summary: (o: number, l: number, verdict: string) => `: overlaps ${o}, gaps ${l}, verdict ${verdict}`,
    overlap: 'Overlaps',
    overlapNote: (o: number) => `: ${o} ${o === 1 ? 'member' : 'members'} (red border, shown in every box they fall in)`,
    leak: 'Gaps',
    leakNote: (l: number) => `: ${l} ${l === 1 ? 'member' : 'members'} (grey, in no box)`,
    verdict: 'Verdict',
    colon: ': ',
    box: (label: string, n: number) => `${label} (${n})`,
    dup: ' (overlap)',
    emptyBox: '(nobody)',
    nowhere: (l: number) => `In no box (${l})`,
    none: '(none)',
    again: 'Answer again',
  },
  zh: {
    title: '选择划分角度，确认是否 MECE',
    ways: '划分角度',
    question: (label: string) => `“${label}”：这种分法是 MECE 吗？`,
    mece: 'MECE',
    notMece: '不是 MECE',
    members: '12 名会员',
    right: '○ 正确',
    wrong: '× 不对',
    summary: (o: number, l: number, verdict: string) => `：重复 ${o} 人，遗漏 ${l} 人，判定 ${verdict}`,
    overlap: '重复',
    overlapNote: (o: number) => `：${o} 人（红框。在其所属的每个箱子里都显示）`,
    leak: '遗漏',
    leakNote: (l: number) => `：${l} 人（灰色。不属于任何箱子）`,
    verdict: '判定',
    colon: '：',
    box: (label: string, n: number) => `${label}（${n} 人）`,
    dup: '（重复）',
    emptyBox: '（没有人）',
    nowhere: (l: number) => `不属于任何箱子（${l} 人）`,
    none: '（无）',
    again: '重新作答',
  },
};

function MeceCheck() {
  const lang = useLang();
  const t = T_MECE[lang];
  const [segId, setSegId] = useState('job');
  const [answer, setAnswer] = useState<boolean | null>(null);
  const seg = SEGMENTATIONS.find(s => s.id === segId)!;
  const c = classify(seg);
  const answered = answer !== null;
  const right = answer === c.mece;
  const pickSeg = (id: string) => { setSegId(id); setAnswer(null); };

  return (
    <DemoCard title={t.title}>
      <div className={f.row} role="group" aria-label={t.ways}>
        {SEGMENTATIONS.map(s => <button key={s.id} type="button" className={f.button} aria-pressed={s.id === segId} onClick={() => pickSeg(s.id)}>{s.label[lang]}</button>)}
      </div>
      {!answered ? <>
        <p className={f.status}>{t.question(seg.label[lang])}</p>
        <div className={f.row}>
          <button type="button" className={f.button} onClick={() => setAnswer(true)}>{t.mece}</button>
          <button type="button" className={f.button} onClick={() => setAnswer(false)}>{t.notMece}</button>
        </div>
        <div style={boxStyle} aria-label={t.members}>
          <span className={f.readout}>{t.members}</span>
          <div className={f.row} style={{ gap: '.3rem' }}>{MEMBERS.map((m, i) => <span key={i} style={chip('none')}>{memberText(m, lang)}</span>)}</div>
        </div>
      </> : <>
        <p className={f.status} data-tone={right ? 'ok' : 'warn'} aria-live="polite">
          {right ? t.right : t.wrong}{t.summary(c.overlap, c.leak, c.mece ? t.mece : t.notMece)}
        </p>
        <div className={f.readout}>
          <div><b>{t.overlap}</b>{t.overlapNote(c.overlap)}</div>
          <div><b>{t.leak}</b>{t.leakNote(c.leak)}</div>
          <div><b>{t.verdict}</b>{t.colon}{c.mece ? t.mece : t.notMece}</div>
        </div>
        {seg.boxes.map((box, k) => {
          const inside = MEMBERS.map((m, i) => ({ m, i })).filter(({ i }) => c.boxesOf[i].includes(k));
          return <div key={box.label.ja} style={boxStyle}>
            <b style={{ fontSize: '.9rem' }}>{t.box(box.label[lang], inside.length)}</b>
            <div className={f.row} style={{ gap: '.3rem' }}>
              {inside.length ? inside.map(({ m, i }) => <span key={i} style={chip(c.boxesOf[i].length > 1 ? 'ng' : 'none')}>
                {memberText(m, lang)}{c.boxesOf[i].length > 1 ? t.dup : ''}</span>) : <span className={f.readout}>{t.emptyBox}</span>}
            </div>
          </div>;
        })}
        <div style={{ ...boxStyle, borderStyle: 'solid' }}>
          <b style={{ fontSize: '.9rem', color: 'var(--muted)' }}>{t.nowhere(c.leak)}</b>
          <div className={f.row} style={{ gap: '.3rem' }}>
            {c.leak ? MEMBERS.map((m, i) => ({ m, i })).filter(({ i }) => c.boxesOf[i].length === 0)
              .map(({ m, i }) => <span key={i} style={chip('mute')}>{memberText(m, lang)}</span>) : <span className={f.readout}>{t.none}</span>}
          </div>
        </div>
        <div className={f.row}><button type="button" className={f.button} onClick={() => setAnswer(null)}>{t.again}</button></div>
      </>}
    </DemoCard>
  );
}

const KEYS: readonly KpiKey[] = ['visitors', 'rate', 'price'];
const KPI_JA = {
  names: { visitors: '訪問者数', rate: '購入率', price: '客単価' } as Record<KpiKey, string>,
  // In the tree's boxes, which are narrow on a phone.
  short: { visitors: '訪問者数', rate: '購入率', price: '客単価' } as Record<KpiKey, string>,
  people: (n: string) => `${n}人`,
  yen: (n: string) => `${n}円`,
  locale: 'ja-JP',
  sales: '売上',
  salesTimes: (r: string) => `（×${r}）`,
  salesMan: (x: string) => `${x}万円`,
  aria: (x: string) => `売上 ${x}万円 = 訪問者数 × 購入率 × 客単価 の木`,
  title: '3つの要素を動かして、売上の目標に届く道を探す',
  one: (name: string, r: string, s: string) => `${name}が ${r} 倍 → 売上も ${s} 倍`,
  part: (name: string, r: string) => `${name}が ${r} 倍`,
  sep: '、',
  many: (parts: string, s: string) => `${parts} → 売上は ${s} 倍（掛け算）`,
  hint: '要素を動かすと、初期値からの倍率が出ます。',
  target: '目標売上',
  targetUnit: '万円',
  times: 'あと何倍か（目標÷現在）：',
  timesValue: (x: string) => `${x} 倍`,
  over: '（すでに目標を超えています）',
  reach: 'ほかの2つを今のままにしたとき、目標に届く値：',
  indent: '　',
  colon: '：',
  outside: (v: string) => `スライダーの範囲外（必要な値：${v}）`,
  enterTarget: '目標売上を 0 より大きい数で入れてください。',
  reset: '初期値に戻す',
};
const T_KPI: Record<Lang, typeof KPI_JA> = {
  ja: KPI_JA,
  en: {
    names: { visitors: 'Visitors', rate: 'Purchase rate', price: 'Average spend per customer' },
    short: { visitors: 'Visitors', rate: 'Purchase rate', price: 'Avg. spend' },
    people: (n: string) => `${n} people`,
    yen: (n: string) => `¥${n}`,
    locale: 'en-US',
    sales: 'Sales',
    salesTimes: (r: string) => ` (×${r})`,
    salesMan: (x: string) => `¥${Math.round(Number(x) * 10000).toLocaleString('en-US')}`,
    aria: (x: string) => `Tree: sales ¥${Math.round(Number(x) * 10000).toLocaleString('en-US')} = visitors × purchase rate × average spend per customer`,
    title: 'Move the 3 elements and find a way to reach the sales target',
    one: (name: string, r: string, s: string) => `${name} × ${r} → sales also × ${s}`,
    part: (name: string, r: string) => `${name} × ${r}`,
    sep: ', ',
    many: (parts: string, s: string) => `${parts} → sales × ${s} (they multiply)`,
    hint: 'Move an element to see its multiple of the starting value.',
    target: 'Target sales',
    targetUnit: '× ¥10,000',
    times: 'How many times more (target ÷ now): ',
    timesValue: (x: string) => `${x} times`,
    over: ' (already above the target)',
    reach: 'The value that reaches the target, with the other 2 as they are:',
    indent: '\u00a0\u00a0',
    colon: ': ',
    outside: (v: string) => `Outside the slider's range (needed: ${v})`,
    enterTarget: 'Enter a target sales figure greater than 0.',
    reset: 'Reset',
  },
  zh: {
    names: { visitors: '访客数', rate: '购买率', price: '客单价' },
    short: { visitors: '访客数', rate: '购买率', price: '客单价' },
    people: (n: string) => `${n} 人`,
    yen: (n: string) => `${n} 日元`,
    locale: 'en-US',
    sales: '销售额',
    salesTimes: (r: string) => `（×${r}）`,
    salesMan: (x: string) => `${x} 万日元`,
    aria: (x: string) => `销售额 ${x} 万日元 = 访客数 × 购买率 × 客单价 的树`,
    title: '调整 3 个要素，找出达到销售额目标的途径',
    one: (name: string, r: string, s: string) => `${name}变为 ${r} 倍 → 销售额也变为 ${s} 倍`,
    part: (name: string, r: string) => `${name}变为 ${r} 倍`,
    sep: '，',
    many: (parts: string, s: string) => `${parts} → 销售额变为 ${s} 倍（相乘）`,
    hint: '调整要素后，会显示相对初始值的倍率。',
    target: '目标销售额',
    targetUnit: '万日元',
    times: '还差几倍（目标 ÷ 当前）：',
    timesValue: (x: string) => `${x} 倍`,
    over: '（已经超过目标）',
    reach: '其他 2 个保持不变时，达到目标所需的值：',
    indent: '　',
    colon: '：',
    outside: (v: string) => `超出滑块的范围（所需值：${v}）`,
    enterTarget: '请输入大于 0 的目标销售额。',
    reset: '恢复初始值',
  },
};

function KpiTree() {
  const t = T_KPI[useLang()];
  const NAMES = t.names;
  const showValue = (key: KpiKey, v: number) => key === 'visitors' ? t.people(Math.ceil(v - 1e-6).toLocaleString(t.locale))
    : key === 'rate' ? `${trim(v, 2)}%` : t.yen(Math.ceil(v - 1e-6).toLocaleString(t.locale));
  const showNow = (key: KpiKey, v: number) => key === 'rate' ? `${v.toFixed(1)}%` : showValue(key, v);
  const [k, setK] = useState<Kpi>({ ...KPI_INITIAL });
  const [targetText, setTargetText] = useState('750');
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const target = Number(targetText);
  const need = targetText.trim() !== '' && Number.isFinite(target) ? needed(k, target) : null;
  const ratio = (key: KpiKey) => k[key] / KPI_INITIAL[key];
  const changed = KEYS.filter(key => Math.abs(ratio(key) - 1) > 1e-9);
  const salesRatio = sales(k) / sales(KPI_INITIAL);

  const w = Math.max(280, Math.min(width, 520)), h = 170, gap = 8, cw = (w - 4 * gap) / 3, ch = 70;
  const rootW = Math.min(200, w - 40), rootX = (w - rootW) / 2;
  const kidX = (i: number) => gap + i * (cw + gap);
  let story = '';
  if (changed.length === 1) story = t.one(NAMES[changed[0]], trim(ratio(changed[0]), 3), trim(salesRatio, 3));
  else if (changed.length > 1) story = t.many(changed.map(key => t.part(NAMES[key], trim(ratio(key), 3))).join(t.sep), trim(salesRatio, 3));

  return (
    <DemoCard title={t.title}>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.aria(salesMan(k).toFixed(1))}>
          {KEYS.map((key, i) => <line key={key} x1={w / 2} y1={58} x2={kidX(i) + cw / 2} y2={h - ch - 4} className={f.sMuted} />)}
          <rect x={rootX} y={4} width={rootW} height={54} rx={8} className={changed.length ? f.fSoft : undefined} fill={changed.length ? undefined : 'var(--surface)'} />
          <rect x={rootX} y={4} width={rootW} height={54} rx={8} className={changed.length ? f.sAccent : f.sMuted} strokeWidth={changed.length ? 2.5 : 1.2} />
          <text x={w / 2} y={24} textAnchor="middle" className={f.tMuted}>{t.sales}{changed.length ? t.salesTimes(trim(salesRatio, 3)) : ''}</text>
          <text x={w / 2} y={47} textAnchor="middle" className={f.tText} style={{ fontSize: 18, fontWeight: 700 }}>{t.salesMan(salesMan(k).toFixed(1))}</text>
          {KEYS.map((key, i) => {
            const on = changed.includes(key);
            return <g key={key}>
              <rect x={kidX(i)} y={h - ch - 4} width={cw} height={ch} rx={8} className={on ? f.fSoft : undefined} fill={on ? undefined : 'var(--surface)'} />
              <rect x={kidX(i)} y={h - ch - 4} width={cw} height={ch} rx={8} className={on ? f.sAccent : f.sMuted} strokeWidth={on ? 2.5 : 1.2} />
              <text x={kidX(i) + cw / 2} y={h - ch + 14} textAnchor="middle" className={f.tMuted}>{t.short[key]}</text>
              <text x={kidX(i) + cw / 2} y={h - ch + 36} textAnchor="middle" className={on ? f.tAccent : f.tText}>{showNow(key, k[key])}</text>
              {on && <text x={kidX(i) + cw / 2} y={h - ch + 56} textAnchor="middle" className={f.tAccent}>×{trim(ratio(key), 3)}</text>}
            </g>;
          })}
          {[1, 2].map(i => <text key={i} x={kidX(i) - gap / 2} y={h - ch / 2} textAnchor="middle" className={f.tMuted}>×</text>)}
        </svg>
      </div>
      <p className={f.status} aria-live="polite">{story || t.hint}</p>
      <DemoStepper label={NAMES.visitors} valueText={t.people(k.visitors.toLocaleString(t.locale))} min={KPI_RANGE.visitors[0]} max={KPI_RANGE.visitors[1]} step={1000}
        value={k.visitors} onChange={v => setK({ ...k, visitors: v })} />
      <DemoStepper label={NAMES.rate} valueText={`${k.rate.toFixed(1)}%`} min={KPI_RANGE.rate[0]} max={KPI_RANGE.rate[1]} step={0.1}
        value={k.rate} onChange={v => setK({ ...k, rate: Math.round(v * 10) / 10 })} />
      <DemoStepper label={NAMES.price} valueText={t.yen(k.price.toLocaleString(t.locale))} min={KPI_RANGE.price[0]} max={KPI_RANGE.price[1]} step={500}
        value={k.price} onChange={v => setK({ ...k, price: v })} />
      <label style={{ display: 'flex', alignItems: 'center', gap: '.4rem', fontSize: '.92rem' }}>{t.target}
        <input type="number" min={0} step={10} inputMode="decimal" value={targetText} onChange={e => setTargetText(e.target.value)}
          style={{ width: '6em', minHeight: 44, font: 'inherit', fontSize: '1rem', padding: '0 .4rem', borderRadius: 8, border: '1px solid var(--line)', background: 'var(--bg)', color: 'var(--text)' }} />{t.targetUnit}
      </label>
      <div className={f.readout}>
        {need ? <>
          <div>{t.times}<b>{t.timesValue(need.times.toFixed(3))}</b>{need.times < 1 ? t.over : ''}</div>
          <div>{t.reach}</div>
          {KEYS.map(key => <div key={key}>{t.indent}{NAMES[key]}{t.colon}{need.inRange[key] ? <b>{showValue(key, need.value[key])}</b>
            : <span style={{ color: 'var(--error)' }}>{t.outside(showValue(key, need.value[key]))}</span>}</div>)}
        </> : <div>{t.enterTarget}</div>}
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} onClick={() => { setK({ ...KPI_INITIAL }); setTargetText('750'); }}>{t.reset}</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'mece-check': () => <MeceCheck />,
  'kpi-tree': () => <KpiTree />,
};
