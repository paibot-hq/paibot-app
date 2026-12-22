import { Fragment } from 'react';
import styles from './mock.module.css';

// Python as the mocks show it: comments muted, keywords and strings told apart, the blank 【あ】 as a box. Not a full tokenizer: only what
// the problems' short pieces use.
const TOKEN = /(【あ】)|(#[^\n]*)|("[^"\n]*")|\b(import|from|as|class|def|return|if|else|for|in|with|not|yield|lambda|None|True|False)\b/g;

function Tokens({ text }: { text: string }) {
  const out = [];
  let from = 0;
  for (const match of text.matchAll(TOKEN)) {
    if (match.index > from) out.push(<Fragment key={from}>{text.slice(from, match.index)}</Fragment>);
    const [token, blank, comment, string] = match;
    // A comment can point at the blank ("【あ】 # ..."), never the other way round, so a token is of one kind.
    out.push(<span key={match.index} className={blank ? styles.blank : comment ? styles.comment : string ? styles.string : styles.keyword}>{blank ? 'あ' : token}</span>);
    from = match.index + token.length;
  }
  out.push(<Fragment key="rest">{text.slice(from)}</Fragment>);
  return <>{out}</>;
}

// One line of code per block: a line too long for the screen goes on under itself, a little further in than it began.
export default function CodeText({ text }: { text: string }) {
  return <>{text.split('\n').map((line, at) => {
    const indent = line.length - line.trimStart().length + 2;
    return <span key={at} className={styles.line} style={{ paddingLeft: `${indent}ch`, textIndent: `-${indent}ch` }}>{line ? <Tokens text={line} /> : '\u200b'}</span>;
  })}</>;
}
