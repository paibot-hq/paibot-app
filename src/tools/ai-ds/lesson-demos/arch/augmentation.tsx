import { useId, useState } from 'react';
import { DemoCard, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { MARK_MEANING, TASKS, TRANSFORMS, VERDICTS, verdict, type Mark, type TaskKey, type TransformKey } from './augmentation-math';

// arch/augmentation's demos. label-check (step 1): pick a task (dogs and cats, handwritten digits, traffic signs) and a
// transform; the original and the transformed picture (simple icons) side by side, the verdict ○ / △ / × and one sentence
// why. "まとめを見る" (Show the summary) lists every pair, one task per column (one column on a phone).

const TRANSFORM_SVG: Record<TransformKey, string | undefined> = {
  flipH: 'translate(100 0) scale(-1 1)',
  flipV: 'translate(0 100) scale(1 -1)',
  rot180: 'rotate(180 50 50)',
  rot10: 'rotate(10 50 50)',
  bright: undefined,
  crop: 'translate(50 50) scale(1.45) translate(-58 -48)',
};
const T = {
  ja: {
    title: '作業と変換を選んで、ラベルが保たれるか確かめる', task: '作業', transform: '変換', original: '元の画像',
    after: (label: string) => `変換後（${label}）`, colon: '：', open: 'まとめを見る', close: 'まとめを閉じる',
  },
  en: {
    title: 'Pick a task and a transformation, and check whether the label is kept', task: 'Task', transform: 'Transformation',
    original: 'Original image', after: (label: string) => `Transformed (${label})`, colon: ': ', open: 'Show the summary', close: 'Hide the summary',
  },
  zh: {
    title: '选择任务和变换，确认标签是否保持不变', task: '任务', transform: '变换', original: '原图',
    after: (label: string) => `变换后（${label}）`, colon: '：', open: '查看汇总', close: '收起汇总',
  },
} satisfies Record<Lang, { title: string; task: string; transform: string; original: string; after: (label: string) => string; colon: string; open: string; close: string }>;

const markTone = (m: Mark) => (m === '○' ? 'var(--success)' : m === '△' ? 'var(--muted)' : 'var(--error)');

// A dog seen from the side (facing right, on the ground), a handwritten 6, a no-right-turn sign.
function Subject({ task }: { task: TaskKey }) {
  if (task === 'pets') return <g>
    <line x1={8} y1={84} x2={92} y2={84} className={f.sMuted} strokeWidth={2} />
    <path d="M22 52 Q10 44 14 30" className={f.sText} strokeWidth={4} strokeLinecap="round" />
    <ellipse cx={45} cy={56} rx={25} ry={14} className={f.fText} />
    {[28, 37, 53, 62].map(x => <rect key={x} x={x} y={62} width={6} height={22} rx={2} className={f.fText} />)}
    <circle cx={74} cy={40} r={12} className={f.fText} />
    <ellipse cx={88} cy={45} rx={8} ry={5} className={f.fText} />
    <ellipse cx={68} cy={36} rx={5} ry={10} transform="rotate(20 68 36)" className={f.fMuted} />
    <circle cx={78} cy={36} r={2.2} style={{ fill: 'var(--bg)' }} />
  </g>;
  if (task === 'digits') return <path d="M62 20 Q38 22 34 52 Q32 80 52 80 Q68 80 68 64 Q68 48 52 48 Q40 48 35 58"
    className={f.sText} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />;
  return <g>
    <circle cx={50} cy={50} r={40} style={{ fill: 'var(--bg)', stroke: 'var(--error)', strokeWidth: 7 }} />
    <path d="M42 74 V48 Q42 40 50 40 H60" className={f.sText} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    <polygon points="72,40 58,30 58,50" className={f.fText} />
    <line x1={24} y1={24} x2={76} y2={76} style={{ stroke: 'var(--error)', strokeWidth: 7, strokeLinecap: 'round' }} />
  </g>;
}

function Picture({ task, transform, label }: { task: TaskKey; transform: TransformKey | null; label: string }) {
  const clip = `aug${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return <figure style={{ margin: 0, display: 'grid', gap: 4, justifyItems: 'center' }}>
    <svg width={110} height={110} viewBox="-5 -5 110 110" role="img" aria-label={label}>
      <defs><clipPath id={clip}><rect x={0} y={0} width={100} height={100} /></clipPath></defs>
      <rect x={0} y={0} width={100} height={100} rx={4} className={f.sLine} strokeWidth={1.5} />
      <g clipPath={`url(#${clip})`}>
        <g transform={transform ? TRANSFORM_SVG[transform] : undefined} opacity={transform === 'bright' ? 0.4 : undefined}>
          <Subject task={task} />
        </g>
      </g>
    </svg>
    <figcaption className={f.readout} style={{ textAlign: 'center' }}>{label}</figcaption>
  </figure>;
}

function LabelCheck() {
  const [task, setTask] = useState<TaskKey>('pets');
  const [transform, setTransform] = useState<TransformKey>('flipH');
  const [summary, setSummary] = useState(false);
  const lang = useLang(), t = T[lang], meaning = MARK_MEANING[lang];
  const [mark, why] = verdict(task, transform, lang);
  const tLabel = TRANSFORMS.find(tr => tr.key === transform)!.label[lang];
  return (
    <DemoCard title={t.title}>
      <div className={f.row} role="group" aria-label={t.task}>
        {TASKS.map(k => <button key={k.key} type="button" className={f.button} aria-pressed={task === k.key} onClick={() => setTask(k.key)}>{k.label[lang]}</button>)}
      </div>
      <div className={f.row} role="group" aria-label={t.transform}>
        {TRANSFORMS.map(tr => <button key={tr.key} type="button" className={f.button} aria-pressed={transform === tr.key} onClick={() => setTransform(tr.key)}>{tr.label[lang]}</button>)}
      </div>
      <div className={f.row} style={{ justifyContent: 'center', alignItems: 'center', gap: '.6rem' }}>
        <Picture task={task} transform={null} label={t.original} />
        <span aria-hidden="true" style={{ fontSize: '1.4rem', color: 'var(--muted)' }}>→</span>
        <Picture task={task} transform={transform} label={t.after(tLabel)} />
      </div>
      <p className={f.status} aria-live="polite" style={{ fontWeight: 400 }}>
        <b style={{ color: markTone(mark), fontSize: '1.3rem', marginRight: '.4rem' }}>{mark}</b>
        <b>{meaning[mark]}</b>{t.colon}{why}
      </p>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={summary} onClick={() => setSummary(!summary)}>{summary ? t.close : t.open}</button>
      </div>
      {summary && <>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '.8rem' }}>
          {TASKS.map(k => <table key={k.key} style={{ borderCollapse: 'collapse', fontSize: '.85rem', width: '100%' }}>
            <caption style={{ textAlign: 'left', fontWeight: 700, padding: '0 0 4px' }}>{k.label[lang]}</caption>
            <tbody>{TRANSFORMS.map(tr => {
              const m = VERDICTS[k.key][tr.key][0], on = k.key === task && tr.key === transform;
              return <tr key={tr.key} style={on ? { background: 'color-mix(in srgb, var(--accent) 14%, transparent)' } : undefined}>
                <td style={{ padding: '3px 6px', borderBottom: '1px solid var(--line)' }}>{tr.label[lang]}</td>
                <td style={{ padding: '3px 6px', borderBottom: '1px solid var(--line)', textAlign: 'center', fontWeight: 700, color: markTone(m) }}>{m}</td>
              </tr>;
            })}</tbody>
          </table>)}
        </div>
        <p className={f.readout}>{(['○', '△', '×'] as const).map(m => <span key={m} className={f.line}><b style={{ color: markTone(m) }}>{m}</b>{t.colon}{meaning[m]}</span>)}</p>
      </>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'label-check': () => <LabelCheck />,
};
