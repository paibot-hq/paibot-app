import { Fragment } from 'react';
import MathText from '../../components/math-text';
import styles from './programming.module.css';

// Running text of a lesson: `code`, **bold** and $...$ TeX.
export default function Inline({ text }: { text: string }) {
  return <>{text.split(/(`[^`]+`|\*\*[^*]+\*\*)/).map((part, at) => part.startsWith('`') && part.length > 2 ? <code key={at} className={styles.code}>{part.slice(1, -1)}</code>
    : part.startsWith('**') && part.length > 4 ? <strong key={at}><MathText text={part.slice(2, -2)} /></strong>
      : <Fragment key={at}><MathText text={part} /></Fragment>)}</>;
}
