import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { seededOrder } from '../ethics/privacy-law-math';
import { LEVEL_CARDS, LEVEL_SEED, QUESTIONS, SPAM_ONLY, firstMismatch, levelOf, rightLevel, type Answers } from './what-is-ai-math';

// history/what-is-ai's level-sorter (step 2): "AI" products answered through three yes/no questions into the four levels;
// then the answers are checked, with the first question that went wrong and why the card belongs where it does.

const LEVELS = [
  { n: 1, name: { ja: 'レベル1', en: 'Level 1', zh: '等级 1' }, note: { ja: '単純な制御', en: 'Simple control', zh: '简单控制' } },
  { n: 2, name: { ja: 'レベル2', en: 'Level 2', zh: '等级 2' }, note: { ja: '古典的な人工知能', en: 'Classical AI', zh: '经典人工智能' } },
  { n: 3, name: { ja: 'レベル3', en: 'Level 3', zh: '等级 3' }, note: { ja: '機械学習', en: 'Machine learning', zh: '机器学习' } },
  { n: 4, name: { ja: 'レベル4', en: 'Level 4', zh: '等级 4' }, note: { ja: 'ディープラーニング', en: 'Deep learning', zh: '深度学习' } },
] as const satisfies readonly { n: number; name: Record<Lang, string>; note: Record<Lang, string> }[];

const JA = {
  title: '「AI 搭載」製品を4つのレベルに振り分ける', set: 'カードの組', all: '8枚すべて', spam: '迷惑メール3種だけ', yes: 'はい', no: 'いいえ',
  cancel: 'やめる', tapHint: 'カードをタップすると質問が出ます。', tag: 'AI 搭載', back: 'タップで戻す',
  placed: (title: string, checked: boolean, ok: boolean) => `${title}（タップで戻す）${checked ? (ok ? '。正しい' : '。違う') : ''}`,
  result: (n: number, right: number) => `${n} 枚中 ${right} 枚が正しい箱です。`, allIn: '全部入りました。答え合わせができます。',
  left: (n: number) => `あと ${n} 枚`, check: '答え合わせ', again: 'やり直す',
};
const T: Record<Lang, typeof JA> = {
  ja: JA,
  en: {
    title: 'Sort "AI-powered" products into the 4 levels', set: 'Card set', all: 'All 8 cards', spam: 'Only the 3 spam filters', yes: 'Yes', no: 'No',
    cancel: 'Cancel', tapHint: 'Tap a card to see the questions.', tag: 'AI-powered', back: 'Tap to put back',
    placed: (title: string, checked: boolean, ok: boolean) => `${title} (tap to put back)${checked ? (ok ? '. Correct' : '. Wrong') : ''}`,
    result: (n: number, right: number) => `${right} of ${n} cards are in the right box.`, allIn: 'All cards are placed. You can check the answers.',
    left: (n: number) => `${n} left`, check: 'Check answers', again: 'Start over',
  },
  zh: {
    title: '把“搭载 AI”的产品分到 4 个等级', set: '卡片组', all: '全部 8 张', spam: '只看 3 种垃圾邮件判断', yes: '是', no: '否',
    cancel: '取消', tapHint: '点击卡片就会出现问题。', tag: '搭载 AI', back: '点击放回',
    placed: (title: string, checked: boolean, ok: boolean) => `${title}（点击放回）${checked ? (ok ? '。正确' : '。错误') : ''}`,
    result: (n: number, right: number) => `${n} 张中有 ${right} 张放在了正确的框里。`, allIn: '全部放好了，可以核对答案了。',
    left: (n: number) => `还剩 ${n} 张`, check: '核对答案', again: '重新开始',
  },
};
const tag: CSSProperties = { display: 'inline-block', fontSize: '.72rem', fontWeight: 700, padding: '0 .35rem', borderRadius: 4,
  border: '1px solid var(--accent)', color: 'var(--accent)', marginRight: '.35rem' };
const cardButton: CSSProperties = { display: 'block', width: '100%', textAlign: 'left', minHeight: 44, padding: '.4rem .55rem',
  borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--line)', borderRadius: 8, background: 'var(--surface)', color: 'var(--text)', font: 'inherit', fontSize: '.9rem', cursor: 'pointer' };

function LevelSorter() {
  const lang = useLang(), t = T[lang], q = QUESTIONS[lang];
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
    <button type="button" className={f.button} onClick={() => onAnswer(true)}>{t.yes}</button>
    <button type="button" className={f.button} onClick={() => onAnswer(false)}>{t.no}</button>
  </div>;

  return (
    <DemoCard title={t.title}>
      <div className={f.row} role="group" aria-label={t.set}>
        <button type="button" className={f.button} aria-pressed={subset === 'all'} onClick={() => reset('all')}>{t.all}</button>
        <button type="button" className={f.button} aria-pressed={subset === 'spam'} onClick={() => reset('spam')}>{t.spam}</button>
      </div>
      {current && <div ref={askRef} style={{ border: '2px solid var(--accent)', borderRadius: 8, padding: '.5rem .6rem', display: 'grid', gap: '.35rem' }} aria-live="polite">
        <div><b>{current.title[lang]}</b>{lang === 'en' ? ': ' : '：'}{current.text[lang]}</div>
        {picking!.learns === undefined && <><div>{q.learns}</div>{yesNo(yes => yes ? setPicking({ ...picking!, learns: true }) : setPicking({ ...picking!, learns: false }))}</>}
        {picking!.learns === false && <><div>{q.rules}</div>{yesNo(yes => put({ learns: false, rules: yes }))}</>}
        {picking!.learns === true && <><div>{q.features}</div>{yesNo(yes => put({ learns: true, features: yes }))}</>}
        <div className={f.row}><button type="button" className={f.button} onClick={() => setPicking(null)}>{t.cancel}</button></div>
      </div>}
      {waiting.length > 0 && <>
        <p className={f.readout}>{t.tapHint}</p>
        <div style={{ display: 'grid', gap: '.35rem', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
          {waiting.map(c => <button key={c.id} type="button" style={{ ...cardButton, borderColor: picking?.id === c.id ? 'var(--accent)' : 'var(--line)', borderWidth: picking?.id === c.id ? 2 : 1 }}
            aria-pressed={picking?.id === c.id} onClick={() => setPicking({ id: c.id })}>
            <span style={tag}>{t.tag}</span><b>{c.title[lang]}</b><br /><span style={{ color: 'var(--muted)' }}>{c.text[lang]}</span>
          </button>)}
        </div>
      </>}
      <div style={{ display: 'grid', gap: '.4rem', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
        {LEVELS.map(level => {
          const inBox = cards.filter(c => placed[c.id] && levelOf(placed[c.id]) === level.n);
          return <div key={level.n} style={{ border: '1px dashed var(--line)', borderRadius: 8, padding: '.4rem', minHeight: 60 }}>
            <div style={{ fontWeight: 700 }}>{level.name[lang]} <small style={{ color: 'var(--muted)', fontWeight: 400 }}>{level.note[lang]}</small></div>
            {inBox.map(c => {
              const ok = levelOf(placed[c.id]) === rightLevel(c);
              const tone = checked ? (ok ? 'var(--success)' : 'var(--error)') : 'var(--line)';
              return <div key={c.id} style={{ marginTop: '.3rem' }}>
                <button type="button" style={{ ...cardButton, borderColor: tone, borderWidth: checked ? 2 : 1 }} onClick={() => takeBack(c.id)}
                  aria-label={t.placed(c.title[lang], checked, ok)}>
                  <b>{c.title[lang]}</b>{checked && <span style={{ color: tone, marginLeft: '.3rem' }}>{ok ? '✓' : '✗'}</span>}
                  <br /><small style={{ color: 'var(--muted)' }}>{t.back}</small>
                </button>
                {checked && !ok && <div style={{ fontSize: '.85rem', marginTop: '.2rem' }}>
                  <div style={{ color: 'var(--error)' }}>{firstMismatch(c, placed[c.id], lang)}</div>
                  <div>{c.reason[lang]}</div>
                </div>}
              </div>;
            })}
          </div>;
        })}
      </div>
      <p className={f.status} data-tone={checked ? (right === cards.length ? 'ok' : 'warn') : undefined} aria-live="polite">
        {checked ? t.result(cards.length, right) : allIn ? t.allIn : t.left(waiting.length)}
      </p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={!allIn || checked} onClick={() => setChecked(true)}>{t.check}</button>
        <button type="button" className={f.button} onClick={() => reset('all', true)}>{t.again}</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'level-sorter': () => <LevelSorter />,
};
