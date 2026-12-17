import { useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  LEARNING_START, OUTPUT_START, learningVerdicts, outputVerdict,
  type InData, type LearningChoice, type OutputChoice, type Similarity, type Verdict,
} from './intellectual-property-math';

// ethics/intellectual-property's stage-check (step 3): choose the stage (learning, or publishing and selling what was
// generated) and its conditions; the conclusion and its ground follow the rules of ./intellectual-property-math.ts.

const TONE_COLOR = { ok: 'var(--success)', warn: 'var(--error)', check: 'var(--accent)' } as const;
const TONE_MARK = { ok: '○', warn: '×', check: '△' } as const;
const groupStyle: CSSProperties = { display: 'grid', gap: '.3rem' };

function VerdictBox({ v }: { v: Verdict }) {
  return <div style={{ border: `2px solid ${TONE_COLOR[v.tone]}`, borderRadius: 8, padding: '.5rem .65rem', display: 'grid', gap: '.25rem' }}>
    <b style={{ color: TONE_COLOR[v.tone] }}>{TONE_MARK[v.tone]} {v.text}</b>
    <small style={{ color: 'var(--muted)' }}>根拠：{v.ground}</small>
  </div>;
}

function Segments<T extends string | boolean>({ label, value, opts, onChange, dim }: {
  label: string; value: T; opts: { value: T; label: string }[]; onChange: (v: T) => void; dim?: boolean;
}) {
  return <div role="group" aria-label={label} style={{ ...groupStyle, opacity: dim ? 0.45 : 1 }}>
    <span style={{ fontSize: '.9rem' }}>{label}{dim && <small style={{ color: 'var(--muted)' }}>（この似方では結論に関係しません）</small>}</span>
    <div className={f.row}>
      {opts.map(o => <button key={String(o.value)} type="button" className={f.button} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>{o.label}</button>)}
    </div>
  </div>;
}

function StageCheck() {
  const [stage, setStage] = useState<'learn' | 'sell'>('learn');
  const [learn, setLearn] = useState<LearningChoice>(LEARNING_START);
  const [out, setOut] = useState<OutputChoice>(OUTPUT_START);
  const verdicts = stage === 'learn' ? learningVerdicts(learn) : [outputVerdict(out)];
  const dim = out.similarity !== 'expression';
  // With the first box off (enjoyment), the other two do not change the conclusion: shown faded, with why.
  const box = (key: keyof LearningChoice, text: string, dimmed = false) => <label style={{ display: 'flex', gap: '.5rem', alignItems: 'flex-start', minHeight: 44, fontSize: '.92rem', opacity: dimmed ? 0.45 : 1 }}>
    <input type="checkbox" checked={learn[key]} onChange={() => setLearn({ ...learn, [key]: !learn[key] })} style={{ width: 22, height: 22, marginTop: 2, accentColor: 'var(--accent)', flex: '0 0 auto' }} />
    <span>{text}{dimmed && <small style={{ color: 'var(--muted)' }}>（享受目的なので結論に関係しません）</small>}</span>
  </label>;

  return (
    <DemoCard title="段階と条件を選んで、結論を見る">
      <div className={f.row} role="group" aria-label="段階">
        <button type="button" className={f.button} aria-pressed={stage === 'learn'} onClick={() => setStage('learn')}>学習する</button>
        <button type="button" className={f.button} aria-pressed={stage === 'sell'} onClick={() => setStage('sell')}>生成物を公開・販売する</button>
      </div>
      {stage === 'learn' ? <div style={groupStyle}>
        {box('analysis', '目的は情報解析（享受しない）')}
        {box('mimic', '特定のクリエイターの作品だけで追加学習し、その表現をそのまま出させる狙いがある', !learn.analysis)}
        {box('database', '情報解析用に販売されているデータベースを無断で複製する', !learn.analysis)}
      </div> : <div style={{ display: 'grid', gap: '.6rem' }}>
        <Segments<Similarity> label="既存の作品との似方" value={out.similarity} onChange={v => setOut({ ...out, similarity: v })}
          opts={[{ value: 'expression', label: '表現の本質的な特徴が似ている' }, { value: 'style', label: '画風・作風だけが似ている' }, { value: 'none', label: '似ていない' }]} />
        <Segments<boolean> label="利用者はその作品を知っていた" value={out.knew} dim={dim} onChange={v => setOut({ ...out, knew: v })}
          opts={[{ value: true, label: 'はい' }, { value: false, label: 'いいえ' }]} />
        <Segments<InData> label="その作品は学習データに含まれていた" value={out.inData} dim={dim} onChange={v => setOut({ ...out, inData: v })}
          opts={[{ value: 'yes', label: 'はい' }, { value: 'no', label: 'いいえ' }, { value: 'unknown', label: '分からない' }]} />
      </div>}
      <div className={f.readout}><b>結論</b></div>
      <div style={{ display: 'grid', gap: '.4rem' }} aria-live="polite">{verdicts.map(v => <VerdictBox key={v.rule} v={v} />)}</div>
      {stage === 'sell' && <p className={f.readout}>売る段階の侵害は、類似性と依拠性の両方がそろうかで判断されます。学習に第30条の4が使えても、ここは別に考えます。</p>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'stage-check': () => <StageCheck />,
};
