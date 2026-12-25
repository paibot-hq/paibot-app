import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useNavigation } from 'react-router';
import { useLocale } from 'use-intl';
import MathText from '../../../components/math-text';
import PracticeBlocks from '../../../components/practice/blocks';
import PracticeBreadcrumb from '../../../components/practice/breadcrumb';
import { useBookT } from '../../../components/practice/use-book-t';
import ToolLayout from '../../../components/tool-layout';
import { Link } from '../../../i18n/navigation';
import type { PracticeBook } from '../../../lib/practice';
import { examSize, newPaper, type Exam, type ExamBook, type ExamProblem } from './exams';
import { EMPTY_STATE, finishRun, newRun, readState, saveState, type ExamMode, type ExamResult, type ExamRun, type ExamState } from './progress';
import styles from './exam.module.css';

// The page of a full-length test, for the books that have them (../cloud/exam/exam.tsx, ../containers/exam/exam.tsx: the loader, and what is said of
// the real exam). It starts with how to do it: against the clock with the answers at the end, or problem by problem with each explanation at
// once. Starting draws a paper (exams.ts), whose name goes in the address; the run is kept in this browser (progress.ts), so it can be
// left and gone on with. In Japanese, as the problems are.
interface Words {
  // The book's name in Japanese, for the page's title.
  bookTitle: string;
  // What the test is, how it differs from the real exam (list items), and what the result says of passing.
  intro: ReactNode; differences: ReactNode; passing: string;
}

type View = 'start' | 'run' | 'result';
// `closed`: what stands in place of the test while the book has too few problems for it.
export default function ExamPage({ of: { book, storage }, exam, paper, problems, closed, bookTitle, ...words }: {
  of: ExamBook; exam: Exam; paper: string | null; problems: ExamProblem[]; closed?: ReactNode;
} & Words) {
  const size = examSize(exam);
  const key = `${storage}:${exam.id}`;
  const locale = useLocale();
  const navigate = useNavigate();
  const busy = useNavigation().state !== 'idle';
  const [state, setState] = useState<ExamState>(EMPTY_STATE);
  const [loaded, setLoaded] = useState(false);
  // What to show, and of which paper: until its problems are here, the start stays.
  const [wanted, setWanted] = useState<{ view: View; paper: string | null }>({ view: 'start', paper: null });
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { setState(readState(key, size)); setLoaded(true); }, [key, size]);
  useEffect(() => { if (loaded) saveState(key, state); }, [key, loaded, state]);

  const show = (view: View, of: string | null) => {
    setWanted({ view, paper: of });
    if (of && of !== paper) void navigate(`?paper=${of}`, { replace: true, preventScrollReset: true });
    top.current?.scrollIntoView({ block: 'start' });
  };
  const start = (mode: ExamMode) => { const of = newPaper(); setState(old => ({ ...old, run: newRun(of, mode, size) })); show('run', of); };
  const again = (order: number[]) => { if (!state.result) return; const of = state.result.paper; setState(old => ({ ...old, run: newRun(of, 'study', size, order) })); show('run', of); };
  const setRun = (change: (run: ExamRun) => ExamRun) => setState(old => old.run ? { ...old, run: change(old.run) } : old);
  const finish = () => {
    if (!state.run) return;
    const next = finishRun(state);
    setState(next);
    show(next.result ? 'result' : 'start', next.result?.paper ?? null);
  };

  const ready = paper !== null && wanted.paper === paper && problems.length === size;
  const { run, result } = state;
  const view = wanted.view === 'run' && ready && run?.paper === paper ? 'run' : wanted.view === 'result' && ready && result?.paper === paper ? 'result' : 'start';
  const title = `${exam.code} の範囲のテスト`;
  const crumbs = [{ label: 'テスト', href: `${book.base}/test` }, { label: exam.code }];
  return <>
    <title>{`${title} | ${bookTitle} | PAIBOT.app`}</title>
    <ToolLayout title={title} about={false} compact aboveTitle={<PracticeBreadcrumb book={book} crumbs={crumbs} />}>
      <div lang="ja" className={styles.page} ref={top} data-exam-view={view}>
        {closed}
        {!closed && view === 'start' && <>
          {locale !== 'ja' && <p>This test is in Japanese only.</p>}
          <Start words={words} exam={exam} state={state} busy={!loaded || busy} onStart={start} onResume={() => run && show('run', run.paper)} onResult={() => result && show('result', result.paper)} />
        </>}
        {!closed && view === 'run' && run && <Run book={book} key={`${run.paper}:${run.order.join()}`} exam={exam} problems={problems} run={run} setRun={setRun} onFinish={finish} onLeave={() => show('start', null)} />}
        {!closed && view === 'result' && result && <Result book={book} words={words} exam={exam} problems={problems} result={result} onRetry={again} onAgain={() => show('start', null)} />}
      </div>
    </ToolLayout>
  </>;
}

function Start({ words, exam, state: { run, result }, busy, onStart, onResume, onResult }: {
  words: Omit<Words, 'bookTitle'>; exam: Exam; state: ExamState; busy: boolean; onStart: (mode: ExamMode) => void; onResume: () => void; onResult: () => void;
}) {
  return <>
    {words.intro}
    <p>途中でやめても、このブラウザでは続きから始められます。</p>
    {run && <div className={styles.resume}>
      <p>途中のテストがあります（{run.order.length}問中{run.order.filter(at => run.answers[at] !== null).length}問に答えました）。</p>
      <button type="button" className={styles.primary} disabled={busy} onClick={onResume} data-exam-resume>続きから解く</button>
    </div>}
    {result && <button type="button" className={styles.secondary} disabled={busy} onClick={onResult}>前回の結果と解説を見る</button>}
    <h2 className={styles.heading}>{run ? '新しいテストを始める（途中のテストは消えます）' : '解き方を選ぶ'}</h2>
    <div className={styles.modes}>
      <button type="button" className={styles.mode} disabled={busy} onClick={() => onStart('exam')} data-exam-start="exam">
        <strong>時間を計って通しで解く</strong><span>本番と同じ{exam.minutes}分です。答え合わせは最後にまとめてします。</span>
      </button>
      <button type="button" className={styles.mode} disabled={busy} onClick={() => onStart('study')} data-exam-start="study">
        <strong>1問ずつ答え合わせしながら解く</strong><span>答えるたびに解説が出ます。時間は計りません。</span>
      </button>
    </div>
    <h2 className={styles.heading}>本番とちがう所</h2>
    <ul className={styles.facts}>{words.differences}</ul>
  </>;
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

function Run({ book, exam, problems, run, setRun, onFinish, onLeave }: {
  book: PracticeBook; exam: Exam; problems: ExamProblem[]; run: ExamRun; setRun: (change: (run: ExamRun) => ExamRun) => void; onFinish: () => void; onLeave: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const number = useRef<HTMLHeadingElement>(null);
  const place = run.order[run.at];
  const problem = problems[place];
  const picked = run.answers[place];
  const study = run.mode === 'study';
  const revealed = study && picked !== null;
  const last = run.at === run.order.length - 1;
  const left = run.order.filter(at => run.answers[at] === null).length;
  const over = run.seconds >= exam.minutes * 60;

  // The clock runs only while the page is in view.
  useEffect(() => {
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') setRun(old => ({ ...old, seconds: old.seconds + 1 })); }, 1000);
    return () => window.clearInterval(timer);
  }, []);
  const pick = (choice: number) => {
    if (revealed) return;
    setRun(old => ({ ...old, answers: old.answers.map((answer, at) => at === place ? choice : answer) }));
  };
  const go = (at: number) => {
    setConfirming(false);
    setRun(old => ({ ...old, at }));
    number.current?.focus({ preventScroll: true });
    number.current?.scrollIntoView({ block: 'start' });
  };
  const end = () => left ? setConfirming(true) : onFinish();
  const flag = () => setRun(old => ({ ...old, flags: old.flags.includes(place) ? old.flags.filter(at => at !== place) : [...old.flags, place] }));
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const choice = Number(event.key) - 1;
      if (choice >= 0 && choice < 4) pick(choice);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return <>
    <div className={styles.bar}>
      <h2 ref={number} tabIndex={-1} className={styles.number} data-exam-number={run.at + 1}>{run.at + 1}<small> / {run.order.length}</small></h2>
      {!study && <span className={styles.clock} data-over={over || undefined}>{over ? `${exam.minutes}分を過ぎました` : `残り ${clock(exam.minutes * 60 - run.seconds)}`}</span>}
      <button type="button" className={styles.leave} onClick={onLeave}>中断する</button>
    </div>
    <article className={styles.question} data-exam-problem={problem.question.id}>
      <Question problem={problem} picked={picked} revealed={revealed} onPick={pick} />
      <div aria-live="polite">{revealed && <Explanation book={book} problem={problem} picked={picked} />}</div>
    </article>
    <div className={styles.actions}>
      <button type="button" className={styles.secondary} disabled={run.at === 0} onClick={() => go(run.at - 1)}>← 前へ</button>
      {last ? <button type="button" className={styles.primary} onClick={end} data-exam-finish>{study ? '結果を見る' : '採点する'}</button>
        : <button type="button" className={picked === null ? styles.secondary : styles.primary} onClick={() => go(run.at + 1)} data-exam-next>{picked === null ? '飛ばして次へ →' : '次へ →'}</button>}
    </div>
    {!study && <button type="button" className={styles.flag} aria-pressed={run.flags.includes(place)} onClick={flag}>{run.flags.includes(place) ? '★ あとで見直す（印をつけました）' : '☆ あとで見直す'}</button>}
    <details className={styles.palette}>
      <summary>問題の一覧{left > 0 && `（残り${left}問）`}</summary>
      <ol>{run.order.map((entry, at) => {
        const answer = run.answers[entry];
        const mark = answer === null ? undefined : !study ? 'answered' : answer === problems[entry].question.answerIndex ? 'right' : 'wrong';
        return <li key={entry}><button type="button" aria-current={at === run.at ? 'step' : undefined} data-state={mark} onClick={() => go(at)}
          aria-label={`${at + 1}問目${answer === null ? '、まだ' : ''}${run.flags.includes(entry) ? '、あとで見直す' : ''}`}>{at + 1}{run.flags.includes(entry) && <span aria-hidden="true">★</span>}</button></li>;
      })}</ol>
      {!last && <button type="button" className={styles.secondary} onClick={end} data-exam-end>{study ? '終わって結果を見る' : '終わって採点する'}</button>}
    </details>
    {confirming && <div className={styles.resume} role="alert">
      <p>まだ答えていない問題が{left}問あります。このまま終わりますか？ 答えていない問題は不正解になります。</p>
      <div className={styles.actions}>
        <button type="button" className={styles.secondary} onClick={() => go(run.order.findIndex(at => run.answers[at] === null))}>答えていない問題へ</button>
        <button type="button" className={styles.primary} onClick={onFinish} data-exam-finish-anyway>このまま終わる</button>
      </div>
    </div>}
  </>;
}

// A problem with its choices. `onPick` is left out where it is only read again (the result); `revealed` marks the right choice.
function Question({ problem: { question }, picked, revealed, onPick }: { problem: ExamProblem; picked: number | null; revealed: boolean; onPick?: (choice: number) => void }) {
  return <>
    <p className={styles.body}><MathText text={question.question} /></p>
    <PracticeBlocks blocks={question.blocks} />
    <div className={styles.choices} role="group" aria-label="選択肢">
      {question.choices.map((choice, at) => <button key={at} type="button" className={styles.choice} data-choice={at + 1} aria-pressed={picked === at} disabled={revealed || !onPick}
        data-state={!revealed ? undefined : at === question.answerIndex ? 'right' : at === picked ? 'wrong' : undefined} onClick={() => onPick?.(at)}>
        <span className={styles.label}>{at + 1}</span><span><MathText text={choice} /></span>
      </button>)}
    </div>
  </>;
}

function Explanation({ book, problem: { unit, item, question }, picked }: { book: PracticeBook; problem: ExamProblem; picked: number | null }) {
  const t = useBookT(book);
  const right = picked === question.answerIndex;
  return <div className={styles.explanation}>
    <p className={styles.verdict} data-state={right ? 'right' : 'wrong'}>{right ? '正解です。' : `${picked === null ? '答えていません。' : ''}正解は ${question.answerIndex + 1} です。`}</p>
    <p><MathText text={question.explanation} /></p>
    <p className={styles.lesson}><Link href={`${book.base}/${unit}/${item}`} target="_blank">授業「{t(`units.${unit}.items.${item}.title`)}」で復習する（別のタブ）</Link></p>
  </div>;
}

function Result({ book, words, exam, problems, result, onRetry, onAgain }: {
  book: PracticeBook; words: Omit<Words, 'bookTitle'>; exam: Exam; problems: ExamProblem[]; result: ExamResult; onRetry: (order: number[]) => void; onAgain: () => void;
}) {
  const t = useBookT(book);
  const right = (at: number) => result.answers[at] === problems[at].question.answerIndex;
  const all = problems.map((_, at) => at);
  const wrong = all.filter(at => !right(at));
  const [onlyWrong, setOnlyWrong] = useState(wrong.length > 0);
  const good = problems.length - wrong.length, percent = Math.round(good / problems.length * 100);
  return <>
    <p className={styles.score} data-exam-score>{exam.passPercent === undefined
      ? <><strong>{good}</strong> / {problems.length}問 正解（{percent}%）</>
      : <><strong>{percent}%</strong>（{problems.length}問中{good}問 正解）</>}</p>
    {result.mode === 'exam' && <p className={styles.time}>かかった時間：{Math.floor(result.seconds / 60)}分{String(Math.floor(result.seconds % 60)).padStart(2, '0')}秒（本番は{exam.minutes}分）</p>}
    <table className={styles.bars}>
      <caption>分野ごとの正解</caption>
      <tbody>{Object.keys(exam.areas).map(area => {
        const places = all.filter(at => problems[at].area === area), ok = places.filter(right).length;
        return <tr key={area}><th scope="row">{t(`exams.${area}`)}</th><td className={styles.barCell} aria-hidden="true"><span style={{ width: `${ok / places.length * 100}%` }} /></td><td>{ok} / {places.length}</td></tr>;
      })}</tbody>
    </table>
    <p>{words.passing}正解の少ない分野から、授業に戻って直すのに使ってください。</p>
    <div className={styles.actions}>
      {wrong.length > 0 && <button type="button" className={styles.primary} onClick={() => onRetry(wrong)} data-exam-retry>間違えた{wrong.length}問を解き直す</button>}
      <button type="button" className={wrong.length > 0 ? styles.secondary : styles.primary} onClick={onAgain}>別の問題でもう一度</button>
    </div>
    <h2 className={styles.heading}>解説</h2>
    {wrong.length > 0 && wrong.length < all.length && <label className={styles.filter}>
      <input type="checkbox" checked={onlyWrong} onChange={event => setOnlyWrong(event.target.checked)} />間違えた問題だけを出す
    </label>}
    <ol className={styles.review}>{(onlyWrong ? wrong : all).map(at => <li key={at}>
      <details>
        <summary><span className={styles.mark} data-right={right(at) || undefined} aria-label={right(at) ? '正解' : '不正解'}>{right(at) ? '○' : '×'}</span><span>{at + 1}. {t(`units.${problems[at].unit}.items.${problems[at].item}.title`)}</span></summary>
        <Question problem={problems[at]} picked={result.answers[at]} revealed />
        <Explanation book={book} problem={problems[at]} picked={result.answers[at]} />
      </details>
    </li>)}</ol>
  </>;
}
