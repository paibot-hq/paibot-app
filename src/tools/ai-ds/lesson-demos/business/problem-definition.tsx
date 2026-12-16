import { useState, type CSSProperties } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  KPI_INITIAL, KPI_RANGE, MEMBERS, SEGMENTATIONS, classify, needed, sales, salesMan, trim, type Kpi, type KpiKey, type Member,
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
const memberText = (m: Member) => `${m.age}歳 ${m.job} ${m.pref}`;

function MeceCheck() {
  const [segId, setSegId] = useState('job');
  const [answer, setAnswer] = useState<boolean | null>(null);
  const seg = SEGMENTATIONS.find(s => s.id === segId)!;
  const c = classify(seg);
  const answered = answer !== null;
  const right = answer === c.mece;
  const pickSeg = (id: string) => { setSegId(id); setAnswer(null); };

  return (
    <DemoCard title="切り口を選んで、MECE かどうかを確かめる">
      <div className={f.row} role="group" aria-label="切り口">
        {SEGMENTATIONS.map(s => <button key={s.id} type="button" className={f.button} aria-pressed={s.id === segId} onClick={() => pickSeg(s.id)}>{s.label}</button>)}
      </div>
      {!answered ? <>
        <p className={f.status}>「{seg.label}」：この分け方は MECE？</p>
        <div className={f.row}>
          <button type="button" className={f.button} onClick={() => setAnswer(true)}>MECE</button>
          <button type="button" className={f.button} onClick={() => setAnswer(false)}>MECEではない</button>
        </div>
        <div style={boxStyle} aria-label="会員12人">
          <span className={f.readout}>会員12人</span>
          <div className={f.row} style={{ gap: '.3rem' }}>{MEMBERS.map((m, i) => <span key={i} style={chip('none')}>{memberText(m)}</span>)}</div>
        </div>
      </> : <>
        <p className={f.status} data-tone={right ? 'ok' : 'warn'} aria-live="polite">
          {right ? '○ 正解' : '× 違います'}：重複 {c.overlap}人、漏れ {c.leak}人、判定 {c.mece ? 'MECE' : 'MECEではない'}
        </p>
        <div className={f.readout}>
          <div><b>重複</b>：{c.overlap}人（赤い枠。入る箱すべてに出しています）</div>
          <div><b>漏れ</b>：{c.leak}人（灰色。どこにも入らない）</div>
          <div><b>判定</b>：{c.mece ? 'MECE' : 'MECEではない'}</div>
        </div>
        {seg.boxes.map((box, k) => {
          const inside = MEMBERS.map((m, i) => ({ m, i })).filter(({ i }) => c.boxesOf[i].includes(k));
          return <div key={box.label} style={boxStyle}>
            <b style={{ fontSize: '.9rem' }}>{box.label}（{inside.length}人）</b>
            <div className={f.row} style={{ gap: '.3rem' }}>
              {inside.length ? inside.map(({ m, i }) => <span key={i} style={chip(c.boxesOf[i].length > 1 ? 'ng' : 'none')}>
                {memberText(m)}{c.boxesOf[i].length > 1 ? '（重複）' : ''}</span>) : <span className={f.readout}>（だれも入らない）</span>}
            </div>
          </div>;
        })}
        <div style={{ ...boxStyle, borderStyle: 'solid' }}>
          <b style={{ fontSize: '.9rem', color: 'var(--muted)' }}>どこにも入らない（{c.leak}人）</b>
          <div className={f.row} style={{ gap: '.3rem' }}>
            {c.leak ? MEMBERS.map((m, i) => ({ m, i })).filter(({ i }) => c.boxesOf[i].length === 0)
              .map(({ m, i }) => <span key={i} style={chip('mute')}>{memberText(m)}</span>) : <span className={f.readout}>（なし）</span>}
          </div>
        </div>
        <div className={f.row}><button type="button" className={f.button} onClick={() => setAnswer(null)}>答え直す</button></div>
      </>}
    </DemoCard>
  );
}

const NAMES: Record<KpiKey, string> = { visitors: '訪問者数', rate: '購入率', price: '客単価' };
const KEYS: readonly KpiKey[] = ['visitors', 'rate', 'price'];
const showValue = (key: KpiKey, v: number) => key === 'visitors' ? `${Math.ceil(v - 1e-6).toLocaleString('ja-JP')}人`
  : key === 'rate' ? `${trim(v, 2)}%` : `${Math.ceil(v - 1e-6).toLocaleString('ja-JP')}円`;
const showNow = (key: KpiKey, v: number) => key === 'rate' ? `${v.toFixed(1)}%` : showValue(key, v);

function KpiTree() {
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
  if (changed.length === 1) story = `${NAMES[changed[0]]}が ${trim(ratio(changed[0]), 3)} 倍 → 売上も ${trim(salesRatio, 3)} 倍`;
  else if (changed.length > 1) story = `${changed.map(key => `${NAMES[key]}が ${trim(ratio(key), 3)} 倍`).join('、')} → 売上は ${trim(salesRatio, 3)} 倍（掛け算）`;

  return (
    <DemoCard title="3つの要素を動かして、売上の目標に届く道を探す">
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`売上 ${salesMan(k).toFixed(1)}万円 = 訪問者数 × 購入率 × 客単価 の木`}>
          {KEYS.map((key, i) => <line key={key} x1={w / 2} y1={58} x2={kidX(i) + cw / 2} y2={h - ch - 4} className={f.sMuted} />)}
          <rect x={rootX} y={4} width={rootW} height={54} rx={8} className={changed.length ? f.fSoft : undefined} fill={changed.length ? undefined : 'var(--surface)'} />
          <rect x={rootX} y={4} width={rootW} height={54} rx={8} className={changed.length ? f.sAccent : f.sMuted} strokeWidth={changed.length ? 2.5 : 1.2} />
          <text x={w / 2} y={24} textAnchor="middle" className={f.tMuted}>売上{changed.length ? `（×${trim(salesRatio, 3)}）` : ''}</text>
          <text x={w / 2} y={47} textAnchor="middle" className={f.tText} style={{ fontSize: 18, fontWeight: 700 }}>{salesMan(k).toFixed(1)}万円</text>
          {KEYS.map((key, i) => {
            const on = changed.includes(key);
            return <g key={key}>
              <rect x={kidX(i)} y={h - ch - 4} width={cw} height={ch} rx={8} className={on ? f.fSoft : undefined} fill={on ? undefined : 'var(--surface)'} />
              <rect x={kidX(i)} y={h - ch - 4} width={cw} height={ch} rx={8} className={on ? f.sAccent : f.sMuted} strokeWidth={on ? 2.5 : 1.2} />
              <text x={kidX(i) + cw / 2} y={h - ch + 14} textAnchor="middle" className={f.tMuted}>{NAMES[key]}</text>
              <text x={kidX(i) + cw / 2} y={h - ch + 36} textAnchor="middle" className={on ? f.tAccent : f.tText}>{showNow(key, k[key])}</text>
              {on && <text x={kidX(i) + cw / 2} y={h - ch + 56} textAnchor="middle" className={f.tAccent}>×{trim(ratio(key), 3)}</text>}
            </g>;
          })}
          {[1, 2].map(i => <text key={i} x={kidX(i) - gap / 2} y={h - ch / 2} textAnchor="middle" className={f.tMuted}>×</text>)}
        </svg>
      </div>
      <p className={f.status} aria-live="polite">{story || '要素を動かすと、初期値からの倍率が出ます。'}</p>
      <DemoStepper label="訪問者数" valueText={`${k.visitors.toLocaleString('ja-JP')}人`} min={KPI_RANGE.visitors[0]} max={KPI_RANGE.visitors[1]} step={1000}
        value={k.visitors} onChange={v => setK({ ...k, visitors: v })} />
      <DemoStepper label="購入率" valueText={`${k.rate.toFixed(1)}%`} min={KPI_RANGE.rate[0]} max={KPI_RANGE.rate[1]} step={0.1}
        value={k.rate} onChange={v => setK({ ...k, rate: Math.round(v * 10) / 10 })} />
      <DemoStepper label="客単価" valueText={`${k.price.toLocaleString('ja-JP')}円`} min={KPI_RANGE.price[0]} max={KPI_RANGE.price[1]} step={500}
        value={k.price} onChange={v => setK({ ...k, price: v })} />
      <label style={{ display: 'flex', alignItems: 'center', gap: '.4rem', fontSize: '.92rem' }}>目標売上
        <input type="number" min={0} step={10} inputMode="decimal" value={targetText} onChange={e => setTargetText(e.target.value)}
          style={{ width: '6em', minHeight: 44, font: 'inherit', fontSize: '1rem', padding: '0 .4rem', borderRadius: 8, border: '1px solid var(--line)', background: 'var(--bg)', color: 'var(--text)' }} />万円
      </label>
      <div className={f.readout}>
        {need ? <>
          <div>あと何倍か（目標÷現在）：<b>{need.times.toFixed(3)} 倍</b>{need.times < 1 ? '（すでに目標を超えています）' : ''}</div>
          <div>ほかの2つを今のままにしたとき、目標に届く値：</div>
          {KEYS.map(key => <div key={key}>　{NAMES[key]}：{need.inRange[key] ? <b>{showValue(key, need.value[key])}</b>
            : <span style={{ color: 'var(--error)' }}>スライダーの範囲外（必要な値：{showValue(key, need.value[key])}）</span>}</div>)}
        </> : <div>目標売上を 0 より大きい数で入れてください。</div>}
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} onClick={() => { setK({ ...KPI_INITIAL }); setTargetText('750'); }}>初期値に戻す</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'mece-check': () => <MeceCheck />,
  'kpi-tree': () => <KpiTree />,
};
