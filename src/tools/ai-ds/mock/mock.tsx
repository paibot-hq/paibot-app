import { useEffect, useRef, useState } from 'react';
import { useLocale } from 'use-intl';
import ToolLayout from '../../../components/tool-layout';
import PracticeBreadcrumb from '../../../components/practice/breadcrumb';
import { Link } from '../../../i18n/navigation';
import { AI_DS_BOOK } from '../catalog';
import { formatTime, MOCKS_NAME, MOCK_AREAS, MOCK_IDS, MOCK_KINDS, MOCK_MINUTES, mockPath, mockTitle, type MockArea, type MockKind, type MockProblem } from './catalog';
import { getMock } from './problems';
import { EMPTY_STATE, newRun, readState, saveState, type MockMode, type MockResult, type MockRun, type MockState } from './progress';
import { MockExplanation, MockQuestion } from './question';
import type { Route } from './+types/mock';
import styles from './mock.module.css';

// /ai-ds/mock/<1-3>: a round. It starts with how to do it: against the clock with the answers at the end, or problem by problem with
// each explanation at once. The run is kept in this browser (progress.ts), so it can be left and gone on with.
export const handle = { noindex: true };
export const loader = ({ params }: Route.LoaderArgs) => {
  const mock = getMock(params.mock);
  if (!mock) throw new Response('Not Found', { status: 404 });
  return mock;
};

export default function MockRound({ loaderData: { id, problems } }: Route.ComponentProps) {
  // Another round is another page: nothing of the last one's state stays.
  return <Round key={id} id={id} problems={problems} />;
}

function Round({ id, problems }: { id: string; problems: MockProblem[] }) {
  const locale = useLocale();
  const [state, setState] = useState<MockState>(EMPTY_STATE);
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<'start' | 'run' | 'result'>('start');
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { setState(readState(id)); setLoaded(true); }, [id]);
  useEffect(() => { if (loaded) saveState(id, state); }, [id, loaded, state]);
  const show = (next: typeof view) => { setView(next); top.current?.scrollIntoView({ block: 'start' }); };

  const setRun = (change: (run: MockRun) => MockRun) => setState(old => old.run ? { ...old, run: change(old.run) } : old);
  const start = (mode: MockMode, order = problems.map((_, at) => at)) => { setState(old => ({ ...old, run: newRun(mode, order) })); show('run'); };
  // Only a whole round makes a result: doing the wrong ones again leaves the score of the round as it was.
  const finish = () => {
    setState(old => old.run && old.run.order.length === problems.length
      ? { run: null, result: { mode: old.run.mode, answers: old.run.answers, seconds: old.run.seconds } } : { ...old, run: null });
    show('result');
  };

  const crumbs = [{ label: 'テスト', href: `${AI_DS_BOOK.base}/test` }, { label: MOCKS_NAME, href: `${AI_DS_BOOK.base}/mock` }, { label: mockTitle(id) }];
  return <>
    <title>{`${mockTitle(id)} | ${MOCKS_NAME} | PAIBOT.app`}</title>
    <ToolLayout title={`${MOCKS_NAME} ${mockTitle(id)}`} about={false} compact aboveTitle={<PracticeBreadcrumb book={AI_DS_BOOK} crumbs={crumbs} />}>
      <div lang="ja" className={styles.page} ref={top}>
        {view === 'start' && <>
          {locale !== 'ja' && <p>This mock exam is in Japanese only.</p>}
          <Start problems={problems} state={state} onStart={start} onResume={() => show('run')} onResult={() => show('result')} />
        </>}
        {view === 'run' && state.run && <Run key={state.run.order.join()} problems={problems} run={state.run} setRun={setRun} onFinish={finish} onLeave={() => show('start')} />}
        {view === 'result' && (state.result
          ? <Result id={id} problems={problems} result={state.result} onRetry={order => start('study', order)} onAgain={() => show('start')} />
          : <button type="button" className={styles.primary} onClick={() => show('start')}>はじめの画面へ</button>)}
      </div>
    </ToolLayout>
  </>;
}

function Start({ problems, state: { run, result }, onStart, onResume, onResult }: {
  problems: MockProblem[]; state: MockState; onStart: (mode: MockMode) => void; onResume: () => void; onResult: () => void;
}) {
  const count = (kind: MockKind) => problems.filter(problem => problem.kind === kind).length;
  return <>
    <p>全{problems.length}問（計算{count('calc')}問、コード{count('code')}問）です。紙とペンを用意してください。電卓は使わずに解けます。途中でやめても、このブラウザでは続きから始められます。</p>
    {run && <div className={styles.resume}>
      <p>途中の回があります（{run.order.length}問中{run.order.filter(at => run.answers[at] !== null).length}問に答えました）。</p>
      <button type="button" className={styles.primary} onClick={onResume} data-mock-resume>続きから解く</button>
    </div>}
    {result && <button type="button" className={styles.secondary} onClick={onResult}>前回の結果と解説を見る</button>}
    <h2 className={styles.heading}>{run || result ? 'はじめから解く' : '解き方を選ぶ'}</h2>
    <div className={styles.modes}>
      <button type="button" className={styles.mode} onClick={() => onStart('exam')} data-mock-start="exam">
        <strong>時間を計って通しで解く</strong><span>目安は{MOCK_MINUTES}分です。答え合わせは最後にまとめてします。</span>
      </button>
      <button type="button" className={styles.mode} onClick={() => onStart('study')} data-mock-start="study">
        <strong>1問ずつ答え合わせしながら解く</strong><span>答えるたびに解説が出ます。はじめての人向きです。</span>
      </button>
    </div>
  </>;
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

function Run({ problems, run, setRun, onFinish, onLeave }: {
  problems: MockProblem[]; run: MockRun; setRun: (change: (run: MockRun) => MockRun) => void; onFinish: () => void; onLeave: () => void;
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
  const over = run.seconds >= MOCK_MINUTES * 60;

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
      <h2 ref={number} tabIndex={-1} className={styles.number} data-mock-number={run.at + 1}>{run.at + 1}<small> / {run.order.length}</small></h2>
      <span className={styles.kind}>{MOCK_KINDS[problem.kind]}</span>
      {!study && <span className={styles.clock} data-over={over || undefined}>{over ? `${MOCK_MINUTES}分を過ぎました` : `残り ${clock(MOCK_MINUTES * 60 - run.seconds)}`}</span>}
      <button type="button" className={styles.leave} onClick={onLeave}>中断する</button>
    </div>
    <article className={styles.question} data-mock-problem={problem.id}>
      <MockQuestion problem={problem} picked={picked} revealed={revealed} onPick={pick} />
      <div aria-live="polite">{revealed && <MockExplanation problem={problem} picked={picked} />}</div>
    </article>
    <div className={styles.actions}>
      <button type="button" className={styles.secondary} disabled={run.at === 0} onClick={() => go(run.at - 1)}>← 前へ</button>
      {last ? <button type="button" className={styles.primary} onClick={() => left ? setConfirming(true) : onFinish()} data-mock-finish>{study ? '結果を見る' : '採点する'}</button>
        : <button type="button" className={picked === null ? styles.secondary : styles.primary} onClick={() => go(run.at + 1)} data-mock-next>{picked === null ? '飛ばして次へ →' : '次へ →'}</button>}
    </div>
    {confirming && <div className={styles.resume} role="alert">
      <p>まだ答えていない問題が{left}問あります。このまま終わりますか？</p>
      <div className={styles.actions}>
        <button type="button" className={styles.secondary} onClick={() => go(run.order.findIndex(at => run.answers[at] === null))}>答えていない問題へ</button>
        <button type="button" className={styles.primary} onClick={onFinish} data-mock-finish-anyway>このまま終わる</button>
      </div>
    </div>}
    {!study && <button type="button" className={styles.flag} aria-pressed={run.flags.includes(place)} onClick={flag}>{run.flags.includes(place) ? '★ あとで見直す（印をつけました）' : '☆ あとで見直す'}</button>}
    <details className={styles.palette}>
      <summary>問題の一覧{left > 0 && `（残り${left}問）`}</summary>
      <ol>{run.order.map((entry, at) => {
        const answer = run.answers[entry];
        const state = answer === null ? undefined : !study ? 'answered' : answer === problems[entry].answerIndex ? 'right' : 'wrong';
        return <li key={entry}><button type="button" aria-current={at === run.at ? 'step' : undefined} data-state={state} onClick={() => go(at)}
          aria-label={`${at + 1}問目${answer === null ? '、まだ' : ''}${run.flags.includes(entry) ? '、あとで見直す' : ''}`}>{at + 1}{run.flags.includes(entry) && <span aria-hidden="true">★</span>}</button></li>;
      })}</ol>
      {!last && !study && <button type="button" className={styles.secondary} onClick={() => left ? go(run.order.length - 1) : onFinish()}>{left ? '最後の問題へ' : '採点する'}</button>}
    </details>
  </>;
}

function Result({ id, problems, result, onRetry, onAgain }: {
  id: string; problems: MockProblem[]; result: MockResult; onRetry: (order: number[]) => void; onAgain: () => void;
}) {
  const right = (at: number) => result.answers[at] === problems[at].answerIndex;
  const all = problems.map((_, at) => at);
  const wrong = all.filter(at => !right(at));
  const [onlyWrong, setOnlyWrong] = useState(wrong.length > 0);
  const next = MOCK_IDS[MOCK_IDS.indexOf(id as typeof MOCK_IDS[number]) + 1];
  const rows: { name: string; places: number[] }[] = [
    ...(Object.keys(MOCK_KINDS) as MockKind[]).map(kind => ({ name: MOCK_KINDS[kind], places: all.filter(at => problems[at].kind === kind) })),
    ...(Object.keys(MOCK_AREAS) as MockArea[]).map(area => ({ name: MOCK_AREAS[area], places: all.filter(at => problems[at].area === area) })),
  ].filter(row => row.places.length > 0);
  return <>
    <p className={styles.score} data-mock-score><strong>{problems.length - wrong.length}</strong> / {problems.length}問 正解</p>
    <p className={styles.time}>かかった時間：{formatTime(result.seconds)}</p>
    <table className={styles.bars}>
      <caption>種類と分野ごとの正解</caption>
      <tbody>{rows.map(({ name, places }) => {
        const good = places.filter(right).length;
        return <tr key={name}><th scope="row">{name}</th><td className={styles.barCell} aria-hidden="true"><span style={{ width: `${good / places.length * 100}%` }} /></td><td>{good} / {places.length}</td></tr>;
      })}</tbody>
    </table>
    <p>問題の数が少ないので、本番の合否の見込みにはなりません。間違えた問題の解説と授業で、弱い所を直すのに使ってください。</p>
    <div className={styles.actions}>
      {wrong.length > 0 && <button type="button" className={styles.primary} onClick={() => onRetry(wrong)} data-mock-retry>間違えた{wrong.length}問を解き直す</button>}
      {next && <Link href={mockPath(next)} className={wrong.length > 0 ? styles.secondary : styles.primary}>{mockTitle(next)}へ</Link>}
      <button type="button" className={styles.secondary} onClick={onAgain}>はじめの画面へ</button>
    </div>
    <h2 className={styles.heading}>解説</h2>
    {wrong.length > 0 && wrong.length < all.length && <label className={styles.filter}>
      <input type="checkbox" checked={onlyWrong} onChange={event => setOnlyWrong(event.target.checked)} />間違えた問題だけを出す
    </label>}
    <ol className={styles.review}>{(onlyWrong ? wrong : all).map(at => <li key={at}>
      <details>
        <summary><span className={styles.mark} data-right={right(at) || undefined} aria-label={right(at) ? '正解' : '不正解'}>{right(at) ? '○' : '×'}</span>{at + 1}. {problems[at].topic}<small>{MOCK_KINDS[problems[at].kind]}</small></summary>
        <MockQuestion problem={problems[at]} picked={result.answers[at]} revealed />
        <MockExplanation problem={problems[at]} picked={result.answers[at]} />
      </details>
    </li>)}</ol>
  </>;
}
