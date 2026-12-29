import MathText from '../math-text';
import type { PracticeBlock } from '../../lib/practice';
import styles from './blocks.module.css';

// The programs and tables of a problem or a lesson (lib/practice.ts PracticeBlock). A program is monospaced, and has line numbers when it is pseudocode or longer than a few lines, so that the text can
// say "7行目". A line longer than the column wraps on a phone when it is numbered; otherwise the program scrolls sideways. A blank to fill in, ［ a ］, is boxed.
export default function PracticeBlocks({ blocks }: { blocks?: PracticeBlock[] }) {
  return blocks?.map((block, index) => 'code' in block ? <Code key={index} block={block} /> : <Table key={index} block={block} />);
}

const Caption = ({ text }: { text?: string }) => text ? <figcaption className={styles.caption}><MathText text={text} /></figcaption> : null;

// On a phone a numbered line that is too long goes on below itself, a little right of where it starts.
const hang = (line: string) => { const at = `${line.length - line.trimStart().length + 2}ch`; return { paddingLeft: at, textIndent: `-${at}` }; };

function Code({ block }: { block: Extract<PracticeBlock, { code: string }> }) {
  const lines = block.code.split('\n');
  const numbered = lines.length > 1 && (block.lang === 'pseudo' || lines.length > 4) && block.lang !== 'text';
  return <figure className={styles.block}>
    <Caption text={block.caption} />
    <pre className={styles.code} data-numbered={numbered || undefined} tabIndex={0}><code>
      {lines.map((line, at) => <span key={at} className={styles.line}>
        {numbered && <span className={styles.number} aria-hidden="true">{at + 1}</span>}
        <span className={styles.text} style={numbered ? hang(line) : undefined}>{line.split(/(［[^［］]{1,5}］)/).map((part, i) => i % 2 ? <b key={i} className={styles.blank}>{part.slice(1, -1).trim()}</b> : part)}{'\n'}</span>
      </span>)}
    </code></pre>
  </figure>;
}

// A cell of a few letters or a number stays on one line; a longer one wraps, but not to a column one letter wide (the table scrolls).
// The width is in half-width letters, with a formula counted roughly by the symbols it draws. A word of a middle length wraps on a phone only.
const shown = (cell: string) => cell.replace(/\$([^$]*)\$/g, (_, tex: string) => tex.replace(/\\(?:overline|mathrm|text|mathrel|frac|sqrt)\b/g, '').replace(/\\[a-z]+/gi, 'x').replace(/[\s{}\\]/g, ''));
const lengthOf = (cell: string) => {
  const width = [...shown(cell)].reduce((sum, c) => sum + (c.charCodeAt(0) > 0x2fff ? 2 : 1), 0);
  return width > 10 ? 'long' : width > 6 && /[^\x20-\x7e−＋]|\$/.test(cell) ? 'middle' : undefined;
};

function Table({ block }: { block: Extract<PracticeBlock, { table: string[][] }> }) {
  const head = block.head === false ? null : block.table[0];
  const rows = head ? block.table.slice(1) : block.table;
  return <figure className={styles.block}>
    <Caption text={block.caption} />
    <div className={styles.scroll} tabIndex={0}><table className={styles.table}>
      {head && <thead><tr>{head.map((cell, at) => <th key={at} scope="col" data-length={lengthOf(cell)}><MathText text={cell} /></th>)}</tr></thead>}
      <tbody>{rows.map((row, at) => <tr key={at}>{row.map((cell, i) => <td key={i} data-length={lengthOf(cell)}><MathText text={cell} /></td>)}</tr>)}</tbody>
    </table></div>
  </figure>;
}
