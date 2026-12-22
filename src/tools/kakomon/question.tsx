import { Fragment, useId, useState } from 'react';
import MathText from '../../components/math-text';
import { Link } from '../../i18n/navigation';
import KakomonFigure from './figures';
import { KAKOMON_LABELS, type KakomonBlock, type KakomonView } from './problems';
import styles from './kakomon.module.css';

// Text with $...$ TeX, and __...__ for what the paper underlines.
function Text({ text }: { text: string }) {
  return <>{text.split(/__(.+?)__/).map((part, at) => at % 2 === 1 ? <u key={at}>{part}</u> : <MathText key={at} text={part} />)}</>;
}

function Block({ block }: { block: KakomonBlock }) {
  if (block.kind === 'text') return <p><Text text={block.text} /></p>;
  if (block.kind === 'code') return <pre className={styles.code}>{block.text}</pre>;
  if (block.kind === 'figure') return <KakomonFigure id={block.figure} />;
  const side = (column: number) => block.right?.includes(column) || undefined;
  return <div className={styles.tableWrap}>
    <table className={styles.table}>
      {block.caption && <caption>{block.caption}</caption>}
      <thead><tr>{block.head.map((cell, at) => <th key={at} scope="col">{cell}</th>)}</tr></thead>
      <tbody>{block.rows.map((row, at) => <tr key={at}>{row.map((cell, column) => <td key={column} data-number={side(column)}>{cell}</td>)}</tr>)}</tbody>
    </table>
  </div>;
}

// One past question: tap a choice (ア to エ), then the verdict, this site's explanation and the lesson it goes with. The source is
// always in view, written as IPA asks. `lessonTitle` is left out on the lesson's own page.
export default function KakomonQuestion({ view: { problem, source, questions }, lessonTitle }: { view: KakomonView; lessonTitle?: string }) {
  const id = useId();
  const [picked, setPicked] = useState<number | null>(null);
  const answer = KAKOMON_LABELS.indexOf(problem.answer);
  const revealed = picked !== null;
  const { point, steps, after, why } = problem.explanation;
  return <article className={styles.question} id={problem.id} aria-labelledby={`${id}-source`} data-kakomon={problem.id}>
    <div className={styles.body}>{problem.body.map((block, at) => <Block key={at} block={block} />)}</div>
    <div className={styles.choices} role="group" aria-label="選択肢">
      {problem.choices.map((choice, at) => {
        const state = !revealed ? undefined : at === answer ? 'right' : at === picked ? 'wrong' : undefined;
        return <button key={at} type="button" className={styles.choice} data-state={state} aria-pressed={picked === at} disabled={revealed} onClick={() => setPicked(at)}>
          <span className={styles.label}>{KAKOMON_LABELS[at]}</span>
          <span className={problem.codeChoices ? styles.codeChoice : undefined}><Text text={choice} /></span>
        </button>;
      })}
    </div>
    <div aria-live="polite">
      {revealed && <div className={styles.explanation}>
        <p className={styles.verdict} data-state={picked === answer ? 'right' : 'wrong'}>{picked === answer ? '正解です。' : `正解は「${problem.answer}」です。`}</p>
        <p><Text text={point} /></p>
        {steps && <ol className={styles.steps}>{steps.map((step, at) => <li key={at}><Text text={step} /></li>)}</ol>}
        {after && <p><Text text={after} /></p>}
        {why && <dl className={styles.why}>{why.map((reason, at) => <Fragment key={at}>
          <dt data-right={at === answer || undefined}>{KAKOMON_LABELS[at]}</dt><dd><Text text={reason} /></dd>
        </Fragment>)}</dl>}
        <div className={styles.actions}>
          {lessonTitle && <Link href={problem.lesson} className={styles.lessonLink}>授業「{lessonTitle}」へ →</Link>}
          <button type="button" className={styles.again} onClick={() => setPicked(null)}>もう一度解く</button>
        </div>
      </div>}
    </div>
    <p id={`${id}-source`} className={styles.source}>
      出典：<a href={questions} target="_blank" rel="noopener noreferrer">{source}</a>
      {problem.changes && <span>（{problem.changes}）</span>}
    </p>
  </article>;
}
