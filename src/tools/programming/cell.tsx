import { useEffect, useRef, useState } from 'react';
import CodeEditor, { typeInto } from '../../components/code-editor';
import CodeOutput, { ResultTable } from '../../components/code-output';
import playground from '../../components/code-playground.module.css';
import type { CheckItem, CheckValue, OutputItem, RunResult } from '../../lib/code-runner';
import { markPracticeDone } from '../../lib/practice-progress';
import { PROGRAMMING_PROGRESS, type CourseId } from './catalog';
import { explainError } from './explain-error';
import Inline from './inline';
import PageView from './page-view';
import { useSession } from './session';
import type { Exercise } from './types';
import styles from './programming.module.css';

// What the editor needs to know of each language before its engine is loaded; `keys` are buttons for the characters that are far away
// on a phone's keyboard.
const EDITOR: Record<CourseId, { name: string; indent: string; opensBlock: RegExp; keys: string[] }> = {
  python: { name: 'Python', indent: '    ', opensBlock: /:$/, keys: ['(', ')', '[', ']', '{', '}', '"', ':', '=', '_', '#'] },
  javascript: { name: 'JavaScript', indent: '  ', opensBlock: /[{[(]$|=>$/, keys: ['(', ')', '{', '}', '[', ']', '=', '>', '"', '`', '$', ';', ':', '.'] },
  typescript: { name: 'TypeScript', indent: '  ', opensBlock: /[{[(]$|=>$/, keys: ['(', ')', '{', '}', '[', ']', '<', '>', '=', ':', '|', '?', '"', '`', '$', ';', '.'] },
  rust: { name: 'Rust', indent: '    ', opensBlock: /[{[(]$|=>$/, keys: ['(', ')', '{', '}', '&', '!', '"', ';', ':', '=', '<', '>', '|', '[', ']', '_', '.', '?', "'", '*'] },
  sql: { name: 'SQL', indent: '  ', opensBlock: /\($/, keys: ['*', ',', "'", '(', ')', '=', '<', '>', '.', '_', ';'] },
};
// Nothing printed by a program that ended, and one that did not end.
const WORDS: Record<CourseId, { nothing: string; endless: string }> = (() => {
  const program = { nothing: '（画面には何も出ていません）', endless: 'くり返しが終わっていないようです。くり返しの中で、いつか条件が変わるようになっているか見てください。' };
  return { python: program, javascript: { nothing: '（console.log で表示したものはありません）', endless: 'くり返しが終わっていないようです。くり返しの中で、いつか条件が変わるようになっているか、setInterval を止めているか見てください。' },
    rust: { ...program, nothing: '（println! で表示したものはありません）' }, typescript: { ...program, nothing: '（console.log で表示したものはありません）' }, sql: { nothing: '（結果の表はありません）', endless: '終わらない問い合わせになっているようです。表のつなぎ方を見直してください。' } };
})();
// What is loaded before the first run where that is a lot: said first, and loaded only once the learner asks for a run.
export const HEAVY: Partial<Record<CourseId, string>> = { rust: 'はじめて実行するときだけ、Rust を動かす部品（約45MB）を読み込みます。Wi-Fi につないでおくと安心です。2回目からは、読み込んだものを使います。' };
const storageKey = (id: string) => `programming:v1:${id}`;
const read = (id: string) => { try { return localStorage.getItem(storageKey(id)); } catch { return null; } };
const write = (id: string, code: string | null) => { try { if (code === null) localStorage.removeItem(storageKey(id)); else localStorage.setItem(storageKey(id), code); } catch { /* storage blocked */ } };

// Code on the page that runs: a sample to try and change, or an exercise (`exercise`), whose code is then compared with the answer's
// results. What is written is kept in this browser. `id` is "<course>/<lesson>/<cell>"; `page` is the HTML the code works on.
export default function CodeCell({ id, start, exercise, page, onSolved }: { id: string; start: string; exercise?: Exercise; page?: string; onSolved?: () => void }) {
  const session = useSession();
  const { name, indent, opensBlock, keys } = EDITOR[session.course];
  const [code, setCode] = useState(start);
  const [output, setOutput] = useState<OutputItem[] | null>(null);
  const [result, setResult] = useState<RunResult | 'failed' | 'stopped' | null>(null);
  const [hints, setHints] = useState(0);
  const [shown, setShown] = useState<Extract<OutputItem, { kind: 'page' }> | null>(null);
  const live = useRef<Extract<OutputItem, { kind: 'page' }>['page'] | null>(null);
  const editor = useRef<HTMLTextAreaElement | null>(null);
  const stopped = useRef(false);
  const mine = session.running === id;

  // The page of the last run answers until the next one, or until the learner leaves.
  const closePage = () => { live.current?.close(); live.current = null; setShown(null); };
  useEffect(() => () => { live.current?.close(); live.current = null; }, [id]);
  useEffect(() => {
    setCode(read(id) ?? start);
    setOutput(null); setResult(null); setHints(0);
  }, [id, start]);

  const edit = (value: string) => { setCode(value); write(id, value === start ? null : value); };
  async function run() {
    if (session.running) return;
    stopped.current = false;
    closePage();
    setOutput([]);
    setResult(null);
    const outcome = await session.run(id, code, { exercise, page }, item => {
      if (item.kind === 'page') { live.current = item.page; setShown(item); } else setOutput(list => [...(list ?? []), item]);
    });
    setResult(stopped.current ? 'stopped' : outcome ?? 'failed');
    if (outcome?.check?.ok) { markPracticeDone(PROGRAMMING_PROGRESS, id); onSolved?.(); }
  }
  const reset = () => { edit(start); closePage(); setOutput(null); setResult(null); };
  const insert = (text: string) => {
    const element = editor.current;
    if (!element) return;
    element.focus();
    typeInto(element, text, edit);
  };

  const outcome = result && typeof result === 'object' ? result : null;
  const error = output?.find(item => item.kind === 'error');
  const words = error && 'text' in error ? explainError(session.course, error.text) : null;
  const report = outcome?.check;
  return <div className={styles.cell} data-cell={id} data-state={report ? (report.ok ? 'right' : 'wrong') : undefined}>
    <CodeEditor value={code} onChange={edit} onRun={run} onFocus={HEAVY[session.course] ? undefined : session.prepare} indent={indent} opensBlock={opensBlock}
      errorLine={outcome?.line ?? null} label={exercise ? `${exercise.title}のコード` : 'コード'} rows={code.split('\n').length + 1} inputRef={editor} />
    <div className={styles.keys} aria-label="記号を入れる" role="group">
      <button type="button" onClick={() => insert(indent)}>字下げ</button>
      {keys.map(key => <button key={key} type="button" onClick={() => insert(key)}>{key}</button>)}
    </div>
    <div className={styles.bar}>
      {mine ? <button type="button" className={playground.run} onClick={() => { stopped.current = true; session.stop(); }}>■ 停止</button>
        : <button type="button" className={playground.run} onClick={run} disabled={session.running !== null}>▶ {exercise ? '実行して答え合わせ' : '実行'}</button>}
      {code !== start && !mine && <button type="button" className={playground.secondary} onClick={reset}>最初のコードに戻す</button>}
      <span className={styles.status} role="status" data-programming="status">
        {mine ? (session.loading === 'loading' ? `${name} を準備しています…（最初だけ${HEAVY[session.course] ? '、通信に時間がかかります' : '少しかかります'}）` : '実行中…')
          : result === 'failed' ? `${name} を読み込めませんでした。通信を確かめて、もう一度押してください。`
            : result === 'stopped' ? '停止しました'
              : outcome?.timedOut ? '終わらないので止めました' : ''}
      </span>
    </div>
    {page !== undefined && <PageView html={page} shown={shown} running={mine} />}
    {output && (output.length > 0 || (outcome && page === undefined)) && <div className={`${playground.result} ${styles.output}`} data-programming="output" data-course={session.course} aria-label="実行結果" role="region">
      <CodeOutput items={output} />
      {output.length === 0 && <p className={playground.empty}>{outcome?.ok ? WORDS[session.course].nothing : '（ここまでの出力はありません）'}</p>}
    </div>}
    {outcome?.timedOut && <p className={styles.help}>{WORDS[session.course].endless}</p>}
    {words && <p className={styles.help}><span className={styles.helpLabel}>エラーの意味</span>{words}</p>}
    {report && exercise && <Report ok={report.ok} items={report.items} note={report.note} explain={exercise.explain} />}
    {exercise && <div className={styles.aids}>
      {hints > 0 && <ul>{exercise.hints.slice(0, hints).map((hint, at) => <li key={at}><Inline text={hint} /></li>)}</ul>}
      {hints < exercise.hints.length && <button type="button" className={styles.link} onClick={() => setHints(hints + 1)}>ヒントを見る（{hints + 1}/{exercise.hints.length}）</button>}
      <details>
        <summary>答えの例を見る</summary>
        <pre className={styles.answer}>{exercise.answer}</pre>
        <p><Inline text={exercise.explain} /></p>
        <p className={styles.small}>同じ結果になれば、違う書き方でも正解です。</p>
      </details>
    </div>}
  </div>;
}

function Report({ ok, items, note, explain }: { ok: boolean; items: CheckItem[]; note?: string | null; explain: string }) {
  const wrong = items.filter(item => !item.ok);
  return <div className={styles.report} data-ok={ok || undefined} aria-live="polite" data-programming="report">
    <p className={styles.verdict}>{ok ? '正解です' : 'あと少しです'}</p>
    {ok ? <p><Inline text={explain} /></p> : <>
      {note && <p>{note}</p>}
      {wrong.slice(0, 2).map((item, at) => <div key={at} className={styles.compare}>
        <p className={styles.compareLabel}>{item.label}</p>
        <div><span>正しい結果</span><Value value={item.want} /></div>
        <div><span>あなたの結果</span><Value value={item.got} /></div>
      </div>)}
    </>}
    {items.length > 1 && <p className={styles.small}>{items.length}つの確認のうち{items.length - wrong.length}つが合っています。</p>}
  </div>;
}

const Value = ({ value }: { value: CheckValue }) => 'text' in value ? <pre>{value.text}</pre> : <ResultTable item={value} />;
