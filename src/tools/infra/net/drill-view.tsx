import { useEffect, useId, useRef, useState } from 'react';
import { DRILL_NAMES, judge, makeQuestion, type DrillKind, type DrillQuestion } from './drill';
import styles from './drill.module.css';

// Subnet questions one after another (./drill.ts makes them). The first is made in the browser, so that every visit differs.
export default function SubnetDrill({ kinds, choose }: { kinds: DrillKind[]; choose?: boolean }) {
  const [chosen, setChosen] = useState<DrillKind[]>(kinds);
  const [question, setQuestion] = useState<DrillQuestion | null>(null);
  const [typed, setTyped] = useState('');
  const [result, setResult] = useState<'right' | 'wrong' | 'shown' | null>(null);
  const [score, setScore] = useState({ right: 0, all: 0 });
  const input = useRef<HTMLInputElement>(null);
  const label = useId();
  const deal = (from: DrillKind[]) => { setQuestion(makeQuestion(from[Math.floor(Math.random() * from.length)])); setTyped(''); setResult(null); };
  useEffect(() => { deal(kinds); }, [kinds]);
  const answer = (text: string | null) => {
    if (!question || result) return;
    const right = text !== null && judge(question, text);
    setResult(text === null ? 'shown' : right ? 'right' : 'wrong');
    setScore(now => ({ right: now.right + (right ? 1 : 0), all: now.all + 1 }));
  };
  const next = () => { deal(chosen); input.current?.focus({ preventScroll: true }); };
  const toggle = (kind: DrillKind) => { const list = chosen.includes(kind) ? chosen.filter(k => k !== kind) : kinds.filter(k => k === kind || chosen.includes(k)); if (!list.length) return; setChosen(list); deal(list); };
  return <section className={styles.card} aria-label="サブネット計算ドリル" data-drill>
    <header className={styles.head}><span className={styles.badge}>ドリル</span><p className={styles.score} aria-live="polite">{score.all > 0 && `${score.all}問中 ${score.right}問正解`}</p></header>
    {choose && <fieldset className={styles.kinds}><legend>出す問題</legend>{kinds.map(kind => <label key={kind}><input type="checkbox" checked={chosen.includes(kind)} onChange={() => toggle(kind)} />{DRILL_NAMES[kind]}</label>)}</fieldset>}
    {question && <>
      <p className={styles.question} id={label}>{question.text}</p>
      {question.choices
        ? <div className={styles.row} role="group" aria-labelledby={label}>{question.choices.map(choice => <button key={choice} type="button" disabled={result !== null} onClick={() => answer(choice)}>{choice}</button>)}</div>
        : <form className={styles.row} onSubmit={event => { event.preventDefault(); if (result) next(); else if (typed.trim()) answer(typed); }}>
          <input ref={input} type="text" inputMode={question.as === 'ip6' ? 'text' : question.as === 'number' ? 'numeric' : 'text'} aria-labelledby={label} placeholder={question.hint} value={typed} readOnly={result !== null} onChange={event => setTyped(event.target.value)} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          <button type="submit" disabled={!result && !typed.trim()}>{result ? '次の問題' : '答え合わせ'}</button>
        </form>}
      <div aria-live="polite">{result && <div className={styles.result} data-right={result === 'right' || undefined}>
        <p><b>{result === 'right' ? '正解です。' : result === 'wrong' ? 'ちがいます。' : ''}</b> 答えは <code>{question.answer}</code> です。</p>
        {question.why.map(line => <p key={line}>{line}</p>)}
      </div>}</div>
      <div className={styles.row}>
        {!result && <button type="button" onClick={() => answer(null)}>答えを見る</button>}
        {result && question.choices && <button type="button" onClick={next}>次の問題</button>}
      </div>
    </>}
  </section>;
}
