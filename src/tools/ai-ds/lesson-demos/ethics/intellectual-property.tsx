import { useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  LEARNING_START, OUTPUT_START, learningVerdicts, outputVerdict,
  type InData, type LearningChoice, type OutputChoice, type Similarity, type Verdict,
} from './intellectual-property-math';
import { useLang, type Lang } from '../lang';

// ethics/intellectual-property's stage-check (step 3): choose the stage (learning, or publishing and selling what was
// generated) and its conditions; the conclusion and its ground follow the rules of ./intellectual-property-math.ts.

const TONE_COLOR = { ok: 'var(--success)', warn: 'var(--error)', check: 'var(--accent)' } as const;
const TONE_MARK = { ok: '○', warn: '×', check: '△' } as const;
const groupStyle: CSSProperties = { display: 'grid', gap: '.3rem' };

const JA = {
  ground: '根拠：',
  noMatter: '（この似方では結論に関係しません）',
  enjoyNoMatter: '（享受目的なので結論に関係しません）',
  title: '段階と条件を選んで、結論を見る',
  stage: '段階', learn: '学習する', sell: '生成物を公開・販売する',
  analysis: '目的は情報解析（享受しない）',
  mimic: '特定のクリエイターの作品だけで追加学習し、その表現をそのまま出させる狙いがある',
  database: '情報解析用に販売されているデータベースを無断で複製する',
  similarity: '既存の作品との似方',
  expression: '表現の本質的な特徴が似ている', style: '画風・作風だけが似ている', none: '似ていない',
  knew: '利用者はその作品を知っていた', inData: 'その作品は学習データに含まれていた',
  yes: 'はい', no: 'いいえ', unknown: '分からない',
  verdict: '結論',
  sellNote: '売る段階の侵害は、類似性と依拠性の両方がそろうかで判断されます。学習に第30条の4が使えても、ここは別に考えます。',
};
const T: Record<Lang, typeof JA> = {
  ja: JA,
  en: {
    ground: 'Ground: ',
    noMatter: ' (doesn\'t affect the conclusion with this kind of resemblance)',
    enjoyNoMatter: ' (doesn\'t affect the conclusion, since the purpose is enjoyment)',
    title: 'Choose the stage and the conditions, and see the conclusion',
    stage: 'Stage', learn: 'Training', sell: 'Publishing or selling the output',
    analysis: 'The purpose is data analysis (not enjoyment)',
    mimic: 'Additional training only on a particular creator\'s works, aiming to have it output their expression as is',
    database: 'Copying without permission a database sold for data analysis',
    similarity: 'How it resembles an existing work',
    expression: 'The essential features of the expression are similar', style: 'Only the style or manner of painting is similar', none: 'Not similar',
    knew: 'The user knew that work', inData: 'That work was in the training data',
    yes: 'Yes', no: 'No', unknown: 'Don\'t know',
    verdict: 'Conclusion',
    sellNote: 'Infringement at the selling stage is judged by whether both similarity and reliance are present. Even if Article 30-4 can be used for training, this is considered separately.',
  },
  zh: {
    ground: '依据：',
    noMatter: '（在这种相似方式下与结论无关）',
    enjoyNoMatter: '（因为是享受目的，与结论无关）',
    title: '选择阶段和条件，看看结论',
    stage: '阶段', learn: '训练', sell: '公开、销售生成物',
    analysis: '目的是信息解析（不享受）',
    mimic: '只用某位创作者的作品做追加训练，目的是让模型原样输出其表达',
    database: '未经许可复制专门为信息解析而出售的数据库',
    similarity: '与已有作品的相似方式',
    expression: '表达的本质特征相似', style: '只是画风、作风相似', none: '不相似',
    knew: '使用者知道那部作品', inData: '那部作品包含在训练数据中',
    yes: '是', no: '否', unknown: '不知道',
    verdict: '结论',
    sellNote: '销售阶段是否侵权，要看类似性和依据性是否都具备。即使训练时能适用第30条之4，这里也要另行考虑。',
  },
};

function VerdictBox({ v }: { v: Verdict }) {
  const t = T[useLang()];
  return <div style={{ border: `2px solid ${TONE_COLOR[v.tone]}`, borderRadius: 8, padding: '.5rem .65rem', display: 'grid', gap: '.25rem' }}>
    <b style={{ color: TONE_COLOR[v.tone] }}>{TONE_MARK[v.tone]} {v.text}</b>
    <small style={{ color: 'var(--muted)' }}>{t.ground}{v.ground}</small>
  </div>;
}

function Segments<T extends string | boolean>({ label, value, opts, onChange, dim }: {
  label: string; value: T; opts: { value: T; label: string }[]; onChange: (v: T) => void; dim?: boolean;
}) {
  const t = T[useLang()];
  return <div role="group" aria-label={label} style={{ ...groupStyle, opacity: dim ? 0.45 : 1 }}>
    <span style={{ fontSize: '.9rem' }}>{label}{dim && <small style={{ color: 'var(--muted)' }}>{t.noMatter}</small>}</span>
    <div className={f.row}>
      {opts.map(o => <button key={String(o.value)} type="button" className={f.button} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>{o.label}</button>)}
    </div>
  </div>;
}

function StageCheck() {
  const lang = useLang(), t = T[lang];
  const [stage, setStage] = useState<'learn' | 'sell'>('learn');
  const [learn, setLearn] = useState<LearningChoice>(LEARNING_START);
  const [out, setOut] = useState<OutputChoice>(OUTPUT_START);
  const verdicts = stage === 'learn' ? learningVerdicts(learn, lang) : [outputVerdict(out, lang)];
  const dim = out.similarity !== 'expression';
  // With the first box off (enjoyment), the other two do not change the conclusion: shown faded, with why.
  const box = (key: keyof LearningChoice, text: string, dimmed = false) => <label style={{ display: 'flex', gap: '.5rem', alignItems: 'flex-start', minHeight: 44, fontSize: '.92rem', opacity: dimmed ? 0.45 : 1 }}>
    <input type="checkbox" checked={learn[key]} onChange={() => setLearn({ ...learn, [key]: !learn[key] })} style={{ width: 22, height: 22, marginTop: 2, accentColor: 'var(--accent)', flex: '0 0 auto' }} />
    <span>{text}{dimmed && <small style={{ color: 'var(--muted)' }}>{t.enjoyNoMatter}</small>}</span>
  </label>;

  return (
    <DemoCard title={t.title}>
      <div className={f.row} role="group" aria-label={t.stage}>
        <button type="button" className={f.button} aria-pressed={stage === 'learn'} onClick={() => setStage('learn')}>{t.learn}</button>
        <button type="button" className={f.button} aria-pressed={stage === 'sell'} onClick={() => setStage('sell')}>{t.sell}</button>
      </div>
      {stage === 'learn' ? <div style={groupStyle}>
        {box('analysis', t.analysis)}
        {box('mimic', t.mimic, !learn.analysis)}
        {box('database', t.database, !learn.analysis)}
      </div> : <div style={{ display: 'grid', gap: '.6rem' }}>
        <Segments<Similarity> label={t.similarity} value={out.similarity} onChange={v => setOut({ ...out, similarity: v })}
          opts={[{ value: 'expression', label: t.expression }, { value: 'style', label: t.style }, { value: 'none', label: t.none }]} />
        <Segments<boolean> label={t.knew} value={out.knew} dim={dim} onChange={v => setOut({ ...out, knew: v })}
          opts={[{ value: true, label: t.yes }, { value: false, label: t.no }]} />
        <Segments<InData> label={t.inData} value={out.inData} dim={dim} onChange={v => setOut({ ...out, inData: v })}
          opts={[{ value: 'yes', label: t.yes }, { value: 'no', label: t.no }, { value: 'unknown', label: t.unknown }]} />
      </div>}
      <div className={f.readout}><b>{t.verdict}</b></div>
      <div style={{ display: 'grid', gap: '.4rem' }} aria-live="polite">{verdicts.map(v => <VerdictBox key={v.rule} v={v} />)}</div>
      {stage === 'sell' && <p className={f.readout}>{t.sellNote}</p>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'stage-check': () => <StageCheck />,
};
