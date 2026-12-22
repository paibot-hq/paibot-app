import { Fragment } from 'react';
import MathText from '../../../components/math-text';
import { useBookT } from '../../../components/practice/use-book-t';
import { Link } from '../../../i18n/navigation';
import { AI_DS_BOOK } from '../catalog';
import CodeText from './code-text';
import type { MockBlock, MockProblem } from './catalog';
import styles from './mock.module.css';

function Block({ block }: { block: MockBlock }) {
  if (block.kind === 'text') return <p><MathText text={block.text} /></p>;
  if (block.kind === 'code') return <pre className={styles.code} tabIndex={0}><code><CodeText text={block.text} /></code></pre>;
  return <div className={styles.tableWrap}>
    <table className={styles.table}>
      {block.caption && <caption>{block.caption}</caption>}
      <thead><tr>{block.head.map((cell, at) => cell ? <th key={at} scope="col"><MathText text={cell} /></th> : <td key={at} />)}</tr></thead>
      <tbody>{block.rows.map((row, at) => <tr key={at}>{row.map((cell, column) => column === 0
        ? <th key={column} scope="row"><MathText text={cell} /></th> : <td key={column}><MathText text={cell} /></td>)}</tr>)}</tbody>
    </table>
  </div>;
}

// A problem with its choices. `onPick` is left out where it is only read again (the result); `revealed` marks the right choice.
export function MockQuestion({ problem, picked, revealed, onPick }: {
  problem: MockProblem; picked: number | null; revealed: boolean; onPick?: (choice: number) => void;
}) {
  return <>
    <div className={styles.body}>{problem.body.map((block, at) => <Block key={at} block={block} />)}</div>
    <div className={styles.choices} role="group" aria-label="選択肢">
      {problem.choices.map((choice, at) => {
        const state = !revealed ? undefined : at === problem.answerIndex ? 'right' : at === picked ? 'wrong' : undefined;
        return <button key={at} type="button" className={styles.choice} data-state={state} data-choice={at + 1} aria-pressed={picked === at}
          disabled={revealed || !onPick} onClick={() => onPick?.(at)}>
          <span className={styles.label}>{at + 1}</span>
          <span className={problem.kind === 'code' ? styles.codeChoice : undefined}>{problem.kind === 'code' ? <CodeText text={choice} /> : <MathText text={choice} />}</span>
        </button>;
      })}
    </div>
  </>;
}

// The verdict, how to think, the steps with nothing left out, a reason for each choice, and the lesson to go back to.
export function MockExplanation({ problem, picked }: { problem: MockProblem; picked: number | null }) {
  const tb = useBookT(AI_DS_BOOK);
  const { point, steps, why, note } = problem.explanation;
  const right = picked === problem.answerIndex;
  const [unit, item] = problem.lesson.split('/');
  return <div className={styles.explanation} data-mock-explanation>
    <p className={styles.verdict} data-state={right ? 'right' : 'wrong'}>{right ? '正解です。' : `${picked === null ? '答えていません。' : ''}正解は ${problem.answerIndex + 1} です。`}</p>
    <p className={styles.topic}>{problem.topic}</p>
    <p className={styles.point}><MathText text={point} /></p>
    <ol className={styles.steps}>{steps.map((step, at) => <li key={at}><MathText text={step} /></li>)}</ol>
    <h3 className={styles.whyTitle}>選択肢ごとの理由</h3>
    <dl className={styles.why}>{why.map((reason, at) => <Fragment key={at}>
      <dt data-right={at === problem.answerIndex || undefined} data-picked={at === picked || undefined}>{at + 1}</dt><dd><MathText text={reason} /></dd>
    </Fragment>)}</dl>
    {note && <p className={styles.note}><MathText text={note} /></p>}
    <p className={styles.lesson}><Link href={`${AI_DS_BOOK.base}/${problem.lesson}`}>授業「{tb(`units.${unit}.items.${item}.title`)}」で復習する →</Link></p>
  </div>;
}
