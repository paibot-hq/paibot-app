import { Fragment } from 'react';
import { MathTex } from './math-tex';
import styles from './math-text.module.css';

// Running text in which $...$ marks inline TeX ("$f$ is injective") and `...` code (a command, a file name; a $ inside it is
// itself): the rest is plain text, each marked part is drawn as math or in a fixed-width face. A lone $ (an unmatched one) stays
// as written.
export default function MathText({ text }: { text: string }) {
  if (text.includes('`')) return <>{text.split(/`([^`]+)`/).map((part, index) => index % 2 === 1 ? <code key={index} className={styles.code}>{part}</code> : <MathText key={index} text={part} />)}</>;
  const parts = text.split(/\$([^$]+)\$/);
  return <>{parts.map((part, index) => index % 2 === 1 ? <MathTex key={index} tex={part} /> : <Fragment key={index}>{part}</Fragment>)}</>;
}
