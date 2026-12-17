import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { seededOrder } from '../ethics/privacy-law-math';
import { LEVEL_CARDS, LEVEL_SEED, QUESTIONS, SPAM_ONLY, firstMismatch, levelOf, rightLevel, type Answers } from './what-is-ai-math';

// history/what-is-ai's level-sorter (step 2): "AI" products answered through three yes/no questions into the four levels;
// then the answers are checked, with the first question that went wrong and why the card belongs where it does.

const LEVELS = [
  { n: 1, name: 'レベル1', note: '単純な制御' },
  { n: 2, name: 'レベル2', note: '古典的な人工知能' },
  { n: 3, name: 'レベル3', note: '機械学習' },
  { n: 4, name: 'レベル4', note: 'ディープラーニング' },
] as const;
const tag: CSSProperties = { display: 'inline-block', fontSize: '.72rem', fontWeight: 700, padding: '0 .35rem', borderRadius: 4,
  border: '1px solid var(--accent)', color: 'var(--accent)', marginRight: '.35rem' };
const cardButton: CSSProperties = { display: 'block', width: '100%', textAlign: 'left', minHeight: 44, padding: '.4rem .55rem',
  borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--line)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text)', font: 'inherit', fontSize: '.9rem', cursor: 'pointer' };

function LevelSorter() {
  const [subset, setSubset] = useState<'all' | 'spam'>('all');
  const [placed, setPlaced] = useState<Record<string, Answers>>({});
  const [picking, setPicking] = useState<{ id: string; learns?: boolean } | null>(null);
  const [checked, setChecked] = useState(false);
  const [round, setRound] = useState(LEVEL_SEED);
  const askRef = useRef<HTMLDivElement>(null);
  // the question opens above the cards: bring it into view when a card lower down was tapped
  useEffect(() => { if (picking) askRef.current?.scrollIntoView({ block: 'nearest' }); }, [picking?.id]);
  const cards = seededOrder(LEVEL_CARDS, round).filter(c => subset === 'all' || (SPAM_ONLY as readonly string[]).includes(c.id));
  const waiting = cards.filter(c => !placed[c.id]);
  const allIn = waiting.length === 0;
  const current = picking ? LEVEL_CARDS.find(c => c.id === picking.id)! : null;

  const reset = (next: 'all' | 'spam', reshuffle = false) => { setSubset(next); setPlaced({}); setPicking(null); setChecked(false); if (reshuffle) setRound(round + 1); };
  const put = (answers: Answers) => { setPlaced({ ...placed, [picking!.id]: answers }); setPicking(null); };
  const takeBack = (id: string) => { const next = { ...placed }; delete next[id]; setPlaced(next); setChecked(false); };
  const right = cards.filter(c => placed[c.id] && levelOf(placed[c.id]) === rightLevel(c)).length;

  const yesNo = (onAnswer: (yes: boolean) => void) => <div className={f.row}>
    <button type="button" className={f.button} onClick={() => onAnswer(true)}>はい</button>
    <button type="button" className={f.button} onClick={() => onAnswer(false)}>いいえ</button>
  </div>;

  return (
    <DemoCard title="「AI 搭載」製品を4つのレベルに振り分ける">
      <div className={f.row} role="group" aria-label="カードの組">
        <button type="button" className={f.button} aria-pressed={subset === 'all'} onClick={() => reset('all')}>8枚すべて</button>
        <button type="button" className={f.button} aria-pressed={subset === 'spam'} onClick={() => reset('spam')}>迷惑メール3種だけ</button>
      </div>
      {current && <div ref={askRef} style={{ border: '2px solid var(--accent)', borderRadius: 8, padding: '.5rem .6rem', display: 'grid', gap: '.35rem' }} aria-live="polite">
        <div><b>{current.title}</b>：{current.text}</div>
        {picking!.learns === undefined && <><div>{QUESTIONS.learns}</div>{yesNo(yes => yes ? setPicking({ ...picking!, learns: true }) : setPicking({ ...picking!, learns: false }))}</>}
        {picking!.learns === false && <><div>{QUESTIONS.rules}</div>{yesNo(yes => put({ learns: false, rules: yes }))}</>}
        {picking!.learns === true && <><div>{QUESTIONS.features}</div>{yesNo(yes => put({ learns: true, features: yes }))}</>}
        <div className={f.row}><button type="button" className={f.button} onClick={() => setPicking(null)}>やめる</button></div>
      </div>}
      {waiting.length > 0 && <>
        <p className={f.readout}>カードをタップすると質問が出ます。</p>
        <div style={{ display: 'grid', gap: '.35rem', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
          {waiting.map(c => <button key={c.id} type="button" style={{ ...cardButton, borderColor: picking?.id === c.id ? 'var(--accent)' : 'var(--line)', borderWidth: picking?.id === c.id ? 2 : 1 }}
            aria-pressed={picking?.id === c.id} onClick={() => setPicking({ id: c.id })}>
            <span style={tag}>AI 搭載</span><b>{c.title}</b><br /><span style={{ color: 'var(--muted)' }}>{c.text}</span>
          </button>)}
        </div>
      </>}
      <div style={{ display: 'grid', gap: '.4rem', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
        {LEVELS.map(level => {
          const inBox = cards.filter(c => placed[c.id] && levelOf(placed[c.id]) === level.n);
          return <div key={level.n} style={{ border: '1px dashed var(--line)', borderRadius: 8, padding: '.4rem', minHeight: 60 }}>
            <div style={{ fontWeight: 700 }}>{level.name} <small style={{ color: 'var(--muted)', fontWeight: 400 }}>{level.note}</small></div>
            {inBox.map(c => {
              const ok = levelOf(placed[c.id]) === rightLevel(c);
              const tone = checked ? (ok ? 'var(--success)' : 'var(--error)') : 'var(--line)';
              return <div key={c.id} style={{ marginTop: '.3rem' }}>
                <button type="button" style={{ ...cardButton, borderColor: tone, borderWidth: checked ? 2 : 1 }} onClick={() => takeBack(c.id)}
                  aria-label={`${c.title}（タップで戻す）${checked ? (ok ? '。正しい' : '。違う') : ''}`}>
                  <b>{c.title}</b>{checked && <span style={{ color: tone, marginLeft: '.3rem' }}>{ok ? '✓' : '✗'}</span>}
                  <br /><small style={{ color: 'var(--muted)' }}>タップで戻す</small>
                </button>
                {checked && !ok && <div style={{ fontSize: '.85rem', marginTop: '.2rem' }}>
                  <div style={{ color: 'var(--error)' }}>{firstMismatch(c, placed[c.id])}</div>
                  <div>{c.reason}</div>
                </div>}
              </div>;
            })}
          </div>;
        })}
      </div>
      <p className={f.status} data-tone={checked ? (right === cards.length ? 'ok' : 'warn') : undefined} aria-live="polite">
        {checked ? `${cards.length} 枚中 ${right} 枚が正しい箱です。` : allIn ? '全部入りました。答え合わせができます。' : `あと ${waiting.length} 枚`}
      </p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={!allIn || checked} onClick={() => setChecked(true)}>答え合わせ</button>
        <button type="button" className={f.button} onClick={() => reset('all', true)}>やり直す</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'level-sorter': () => <LevelSorter />,
};
