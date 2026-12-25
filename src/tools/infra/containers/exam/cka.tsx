import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { data, useNavigate, useNavigation } from 'react-router';
import { useLocale, useTranslations } from 'use-intl';
import PracticeBreadcrumb from '../../../../components/practice/breadcrumb';
import { useBookT } from '../../../../components/practice/use-book-t';
import ToolLayout from '../../../../components/tool-layout';
import { Link } from '../../../../i18n/navigation';
import { isPaper } from '../../exam/exams';
import type { Lab } from '../../lab-types';
import type { LabRun } from '../../lab';
import { Code, Terminal } from '../../terminal';
import { CONTAINERS_BOOK } from '../catalog';
import { areaOf, canDrawTasks, drawTasks, FULL, isFull, paperAfter, score, SLOTS, TASK_AREAS, TASK_EXAM, worth, type Marks, type Task } from './tasks';
import { getPublishedTasks } from './tasks-bank';
import { finishTasks, markTask, newTaskRun, NO_TASKS, readTasks, saveTasks, type TaskResult, type TaskRun, type TaskState } from './tasks-progress';
import type { Route } from './+types/cka';
import shared from '../../exam/exam.module.css';
import card from '../../terminal.module.css';
import styles from './cka.module.css';

// /infra/containers/exam/cka: tasks at a terminal against the clock (./tasks.ts), in the manner of the other full-length tests (../../exam/page.tsx):
// a start, the tasks of a paper, the result. Each task has a cluster of its own, which begins anew whenever its terminal is opened; it is marked as it
// stands when the learner goes elsewhere, ends or runs out of time. Only the marks are kept, in this browser. Answers are drawn once the test is over,
// or, when some tasks are done again, once the task has been marked. In Japanese, as the tasks are.
const noStore = { 'Cache-Control': 'private, no-store' };
export function headers() { return noStore; }
export const handle = { noindex: true };
export const loader = ({ request }: Route.LoaderArgs) => {
  const pool = getPublishedTasks(), open = canDrawTasks(pool), paper = new URL(request.url).searchParams.get('paper');
  return data(open && isPaper(paper) ? { open, paper, tasks: drawTasks(paper, pool) } : { open, paper: null, tasks: [] }, { headers: noStore });
};

type View = 'start' | 'run' | 'result';
const LIMIT = TASK_EXAM.minutes * 60;

export default function ContainersTasksPage({ loaderData: { open, paper, tasks } }: Route.ComponentProps) {
  const t = useTranslations('App.infraContainers.exam');
  const locale = useLocale();
  const navigate = useNavigate();
  const busy = useNavigation().state !== 'idle';
  const [state, setState] = useState<TaskState>(NO_TASKS);
  const [loaded, setLoaded] = useState(false);
  const [wanted, setWanted] = useState<{ view: View; paper: string | null; fresh?: TaskRun['mode'] }>({ view: 'start', paper: null });
  const [changed, setChanged] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { setState(readTasks()); setLoaded(true); }, []);
  useEffect(() => { if (loaded) saveTasks(state); }, [loaded, state]);

  const known = useMemo(() => new Map(tasks.map(task => [task.id, task])), [tasks]);
  const here = paper !== null && wanted.paper === paper;
  const whole = (part: { paper: string; ids: string[] } | null) => part !== null && part.paper === paper && part.ids.every(id => known.has(id));
  // A new paper's run begins when its tasks are here. One whose tasks have changed since cannot be gone on with.
  useEffect(() => {
    if (!here || wanted.view === 'start') return;
    if (wanted.fresh) { setState(old => ({ ...old, run: newTaskRun(paper, 'exam', tasks.map(task => task.id)) })); setWanted({ view: 'run', paper }); return; }
    const part = wanted.view === 'run' ? state.run : state.result;
    if (part && part.paper === paper && !whole(part)) { setState(old => wanted.view === 'run' ? { ...old, run: null } : { ...old, result: null }); setChanged(true); setWanted({ view: 'start', paper: null }); }
  }, [here, wanted, state]);

  const show = (view: View, of: string | null, fresh?: TaskRun['mode']) => {
    setChanged(false);
    setWanted({ view, paper: of, fresh });
    if (of && of !== paper) void navigate(`?paper=${of}`, { replace: true, preventScrollReset: true });
    top.current?.scrollIntoView({ block: 'start' });
  };
  const start = () => show('run', paperAfter(state.run?.paper ?? state.result?.paper), 'exam');
  const again = (ids: string[]) => { if (!state.result) return; const of = state.result.paper; setState(old => ({ ...old, run: newTaskRun(of, 'again', ids) })); show('run', of); };
  const setRun = useCallback((change: (run: TaskRun) => TaskRun) => setState(old => old.run ? { ...old, run: change(old.run) } : old), []);
  const finish = () => {
    if (!state.run) return;
    const of = state.run.mode === 'exam' || state.result?.paper === state.run.paper ? state.run.paper : null;
    setState(finishTasks);
    show(of ? 'result' : 'start', of);
  };

  const { run, result } = state;
  const view = here && !wanted.fresh && wanted.view === 'run' && whole(run) ? 'run' : here && wanted.view === 'result' && whole(result) ? 'result' : 'start';
  const title = `${TASK_EXAM.code} の範囲の実技`;
  return <>
    <title>{`${title} | コンテナ問題集 | PAIBOT.app`}</title>
    <ToolLayout title={title} about={false} compact aboveTitle={<PracticeBreadcrumb book={CONTAINERS_BOOK} crumbs={[{ label: 'テスト', href: `${CONTAINERS_BOOK.base}/test` }, { label: TASK_EXAM.code }]} />}>
      <div lang="ja" className={shared.page} ref={top} data-exam-view={view}>
        {!open && <p lang={locale} data-exam-preparing>{t('preparingTasks')}</p>}
        {open && view === 'start' && <>
          {locale !== 'ja' && <p>This test is in Japanese only.</p>}
          {changed && <p role="status">題が入れかわったため、その回の続きや結果は開けなくなりました。新しく始めてください。</p>}
          <Start state={state} busy={!loaded || busy} onStart={start} onResume={() => run && show('run', run.paper)} onResult={() => result && show('result', result.paper)} />
        </>}
        {open && view === 'run' && run && <Run key={`${run.paper}:${run.mode}:${run.ids.join()}`} tasks={run.ids.map(id => known.get(id)!)} run={run} setRun={setRun} onFinish={finish} onLeave={() => show('start', null)} />}
        {open && view === 'result' && result && <Result tasks={result.ids.map(id => known.get(id)!)} result={result} onAgain={again} onNew={() => show('start', null)} />}
      </div>
    </ToolLayout>
  </>;
}

function Start({ state: { run, result }, busy, onStart, onResume, onResult }: { state: TaskState; busy: boolean; onStart: () => void; onResume: () => void; onResult: () => void }) {
  return <>
    <p><span lang="en">{TASK_EXAM.certification}</span>（{TASK_EXAM.code}）の公開されている出題範囲から、{TASK_EXAM.size}題を、同じ分野の割合で出します。端末でクラスタを直したり作ったりして、できあがった状態で採点します。題は自作です。</p>
    <ul className={shared.facts}>
      <li>制限時間は{TASK_EXAM.minutes}分、{FULL}点満点です。1つの題の中にも、部分点があります。</li>
      <li>題ごとに、まっさらな練習用のクラスタが1つずつあります。どの題からでも始められます。</li>
      <li>別の題へ移ったとき、終えたとき、時間が来たときに、その題のクラスタを見て採点します。少し時間を進めてから見るので、Pod が動きだすのを待たずに移ってもかまいません。正解かどうかは、最後にまとめて出ます。</li>
      <li>一度離れた題をもう一度開くと、クラスタは始めの状態に戻ります。前に取った点が下がることはありません。</li>
    </ul>
    <p>時計と採点の結果は、このブラウザに残り、途中でやめても続きから始められます。<strong>端末の中身は残りません。</strong>解いている途中でページを閉じたり読みこみ直したりすると、その題は始めからになります。休むときは「中断する」を押してください。いまの題をその場で採点して、時計を止めます。続きから解くときは、その題のクラスタも始めの状態に戻っています。</p>
    {run && <div className={shared.resume}>
      <p>{run.mode === 'exam' ? `途中の実技があります（${run.ids.length}題中${run.marks.filter(Boolean).length}題を採点しました。残り ${clock(LIMIT - run.seconds)}）。` : `やり直しの途中です（${run.ids.length}題中${run.marks.filter(Boolean).length}題を採点しました）。`}</p>
      <button type="button" className={shared.primary} disabled={busy} onClick={onResume} data-exam-resume>続きから解く</button>
    </div>}
    <div className={shared.actions}>
      <button type="button" className={run ? shared.secondary : shared.primary} disabled={busy} onClick={onStart} data-exam-start="exam">{run ? '新しく始める（途中の分は消えます）' : result ? '別の題で始める' : '時計を動かして始める'}</button>
      {result && <button type="button" className={shared.secondary} disabled={busy} onClick={onResult} data-exam-result>前回の結果と解説を見る</button>}
    </div>
    <h2 className={shared.heading}>本番とちがう所</h2>
    <ul className={shared.facts}>
      <li>本番は、本物のクラスタにつないで操作する実技です。ここで動くのは、ページの中で動きをまねた小さな模型です。使えないコマンドがあり、表示や時間のかかり方も本物と同じではありません。</li>
      <li>本番の題の数は、公式の案内で15〜20題です。この実技は{TASK_EXAM.size}題にしています。</li>
      <li>本番の合格は{TASK_EXAM.passPercent}%以上です。題ごとの点の割りふりは本サイトが決めたもので、ここでの点は合否の見込みにはなりません。</li>
      <li>ここでは、題を離れるとそのクラスタは始めの状態に戻ります。途中の作業を残して別の題へ行くことはできません。</li>
      <li>ここの時計は、「中断する」を押したあとと、ページを見ていないあいだは止まります。本番のつもりで解くなら、続けて解いてください。</li>
      <li>この実技は非公式です。The Linux Foundation や CNCF とは関係がなく、実際の試験問題は使っていません。</li>
    </ul>
  </>;
}

const clock = (seconds: number) => { const left = Math.max(0, Math.floor(seconds)); return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; };

function Run({ tasks, run, setRun, onFinish, onLeave }: { tasks: Task[]; run: TaskRun; setRun: (change: (run: TaskRun) => TaskRun) => void; onFinish: () => void; onLeave: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [marking, setMarking] = useState(false);
  const [failed, setFailed] = useState(false);
  // Done again: how the task stood when it was last marked, which opens its answer.
  const [seen, setSeen] = useState<Marks>(null);
  const live = useRef<LabRun | null>(null);
  const lock = useRef(false);
  const number = useRef<HTMLHeadingElement>(null);
  const task = tasks[run.at];
  const exam = run.mode === 'exam', last = run.at === tasks.length - 1;
  const unopened = run.marks.filter((marks, at) => marks === null && at !== run.at).length + (run.marks[run.at] === null && !live.current ? 1 : 0);

  const over = exam && run.seconds >= LIMIT;
  // Looks at the task's cluster as it stands, if its terminal is open, and then goes on.
  const mark = async (then?: (marks: Marks) => void) => {
    if (lock.current) return;
    lock.current = true;
    let marks: Marks = null;
    if (live.current) {
      setMarking(true);
      const { world } = live.current;
      // The page draws what it says before the clusters are copied.
      await new Promise(resolve => setTimeout(resolve, 50));
      try { marks = await (await import('./tasks-grade')).gradeTask(world, task.checks); } catch (error) {
        console.error(error);
        // The marking did not load: said once, and the same press again (or the end of the time) goes on without it.
        if (!failed && !over) { setFailed(true); setMarking(false); lock.current = false; return; }
      }
      setFailed(false);
      setRun(old => markTask(old, task, marks));
      setMarking(false);
    }
    lock.current = false;
    then?.(marks);
  };
  const go = (at: number) => {
    if (at === run.at) return;
    void mark(() => {
      live.current = null;
      setConfirming(false); setSeen(null);
      setRun(old => ({ ...old, at }));
      number.current?.focus({ preventScroll: true });
      number.current?.scrollIntoView({ block: 'start' });
    });
  };
  const end = () => exam && !confirming ? setConfirming(true) : void mark(onFinish);
  const flag = () => setRun(old => ({ ...old, flags: old.flags.includes(old.at) ? old.flags.filter(at => at !== old.at) : [...old.flags, old.at] }));

  // The clock runs only while the page is in view.
  useEffect(() => {
    if (!exam) return;
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') setRun(old => ({ ...old, seconds: Math.min(LIMIT, old.seconds + 1) })); }, 1000);
    return () => window.clearInterval(timer);
  }, [exam, setRun]);
  useEffect(() => { if (over && !marking) void mark(onFinish); }, [over, marking]);

  return <>
    <div className={shared.bar}>
      <h2 ref={number} tabIndex={-1} className={shared.number} data-exam-number={run.at + 1}>{run.at + 1}<small> / {tasks.length}</small></h2>
      {exam && <span className={shared.clock} data-over={LIMIT - run.seconds <= 300 || undefined} data-exam-clock>残り {clock(LIMIT - run.seconds)}</span>}
      <button type="button" className={shared.leave} disabled={marking} onClick={() => void mark(onLeave)} data-exam-leave>中断する</button>
    </div>
    <article className={shared.question} data-exam-task={task.id}>
      <Request task={task} />
    </article>
    <Desk key={task.id} task={task} marked={run.marks[run.at] !== null} exam={exam} onRun={value => { live.current = value; }} />
    {marking && <p role="status" className={styles.marking}>この題を採点しています…</p>}
    {failed && !marking && <p role="alert" className={styles.marking}>採点できませんでした。通信を確かめて、もう一度押してください。それでもできないときは、この題を採点しないまま進みます。</p>}
    {!exam && <>
      <div className={shared.actions}><button type="button" className={shared.primary} disabled={marking} onClick={() => void mark(marks => setSeen(marks ?? task.checks.map(() => false)))} data-exam-check>いまの状態を採点して、答えを見る</button></div>
      <div aria-live="polite">{seen && <Explanation task={task} marks={seen} />}</div>
    </>}
    <div className={shared.actions}>
      <button type="button" className={shared.secondary} disabled={run.at === 0 || marking} onClick={() => go(run.at - 1)}>← 前の題</button>
      {last ? <button type="button" className={shared.primary} disabled={marking} onClick={end} data-exam-finish>{exam ? '終わって採点する' : 'やり直しを終える'}</button>
        : <button type="button" className={exam ? shared.primary : shared.secondary} disabled={marking} onClick={() => go(run.at + 1)} data-exam-next>次の題 →</button>}
    </div>
    {exam && <button type="button" className={shared.flag} aria-pressed={run.flags.includes(run.at)} onClick={flag}>{run.flags.includes(run.at) ? '★ あとで見直す（印をつけました）' : '☆ あとで見直す'}</button>}
    <details className={shared.palette}>
      <summary>題の一覧</summary>
      <ol className={styles.list}>{tasks.map((entry, at) => {
        const marks = run.marks[at];
        const state = marks === null ? undefined : exam ? 'answered' : isFull(entry, marks) ? 'right' : 'wrong';
        return <li key={entry.id}><button type="button" disabled={marking} aria-current={at === run.at ? 'step' : undefined} data-state={state} onClick={() => go(at)}>
          {at + 1}. {entry.title}（{worth(entry)}点）{state === 'answered' && '・採点済み'}{run.flags.includes(at) && ' ★'}
        </button></li>;
      })}</ol>
      {!last && <button type="button" className={shared.secondary} disabled={marking} onClick={end} data-exam-end>{exam ? '終わって採点する' : 'やり直しを終える'}</button>}
    </details>
    {confirming && <div className={shared.resume} role="alert">
      <p>{unopened > 0 && `まだ端末を開いていない題が${unopened}題あります。`}いま終わると、この題のクラスタを採点して、結果と解説を出します。終わりますか？</p>
      <div className={shared.actions}>
        <button type="button" className={shared.secondary} onClick={() => setConfirming(false)}>続ける</button>
        <button type="button" className={shared.primary} disabled={marking} onClick={end} data-exam-finish-anyway>終わる</button>
      </div>
    </div>}
  </>;
}

const PLACES = {
  plain: '`kubectl` が使えるクラスタ（ノード3台）です。',
  nodes: 'ノードの `cp01`・`node01`・`node02` には `ssh cp01` のように入れて、`sudo` も使えます。',
  old: 'v1.36 のクラスタです。ノードの `cp01`・`node01`・`node02` には `ssh cp01` のように入れて、`sudo` も使えます。',
  bare: 'Kubernetes を入れていない3台です。`ssh cp01` のように入れて、`sudo` も使えます。',
};
function Request({ task }: { task: Task }) {
  return <>
    <p className={styles.title}><strong>{task.title}</strong><span>{worth(task)}点</span></p>
    <p><Code text={task.ask} /></p>
    <ul className={styles.needs}>{task.needs.map((need, at) => <li key={at}><Code text={need} /></li>)}</ul>
    <p className={styles.place}><Code text={PLACES[task.cluster === true ? 'plain' : task.cluster]} /></p>
  </>;
}

// The task's terminal, on a cluster made when it is opened.
function Desk({ task, marked, exam, onRun }: { task: Task; marked: boolean; exam: boolean; onRun: (run: LabRun | null) => void }) {
  const [phase, setPhase] = useState<'closed' | 'open' | 'ended' | 'failed'>('closed');
  const [round, setRound] = useState(0);
  const lab = useMemo<Lab>(() => ({ title: task.title, cluster: task.cluster, setup: task.setup, tasks: [] }), [task]);
  const start = () => { onRun(null); setPhase('open'); setRound(n => n + 1); };
  const open = phase === 'open' || phase === 'ended';
  return <section className={`${card.card} ${styles.desk}`} aria-label="この題の端末" data-lab>
    {!open && <>
      {marked && <p>この題は、前に離れたときの状態で採点を済ませてあります。もう一度開くと、クラスタは始めの状態からになります。{exam && '前の点が下がることはありません。'}</p>}
      <button type="button" className={card.open} onClick={start} data-exam-open><span aria-hidden="true" className={card.mark}>$ _</span>{phase === 'failed' || marked ? 'もう一度開く' : 'この題の端末を開く'}</button>
    </>}
    {phase === 'failed' && <p role="alert" className={card.note}>端末を読み込めませんでした。通信を確かめて、もう一度開いてください。</p>}
    {open && <Terminal key={round} lab={lab} onTask={() => {}} onOpen={onRun} onEnd={() => setPhase('ended')} onFail={() => { onRun(null); setPhase('failed'); }} onReset={start} ended={phase === 'ended'} />}
  </section>;
}

const typed = (answer: Task['answer']) => answer.map(line => typeof line === 'string' ? line : [line.run, ...(line.type ?? []).map(text => `  ${text}`)].join('\n')).join('\n');
function Explanation({ task, marks }: { task: Task; marks: Marks }) {
  const t = useBookT(CONTAINERS_BOOK);
  const [unit, item] = task.item.split('/');
  return <div className={shared.explanation} data-exam-explained={task.id}>
    <p className={shared.verdict} data-state={isFull(task, marks) ? 'right' : 'wrong'}>{score(task, marks)} / {worth(task)}点{marks === null && '（端末を開いていません）'}</p>
    <ul className={styles.checks}>{task.checks.map((check, at) => <li key={at}>
      <span className={shared.mark} data-right={marks?.[at] || undefined} aria-label={marks?.[at] ? 'できた' : 'できていない'}>{marks?.[at] ? '○' : '×'}</span>
      <span><Code text={check.what} /></span><span className={styles.points}>{check.points}点</span>
    </li>)}</ul>
    <p className={styles.label}>打ち方の例（結果が同じなら、ほかの打ち方でも満点です）</p>
    <pre className={styles.answer} tabIndex={0}>{typed(task.answer)}</pre>
    <p><Code text={task.why} /></p>
    <p className={shared.lesson}><Link href={`${CONTAINERS_BOOK.base}/${task.item}`} target="_blank">項目「{t(`units.${unit}.items.${item}.title`)}」で復習する（別のタブ）</Link></p>
  </div>;
}

function Result({ tasks, result, onAgain, onNew }: { tasks: Task[]; result: TaskResult; onAgain: (ids: string[]) => void; onNew: () => void }) {
  const t = useBookT(CONTAINERS_BOOK);
  const got = tasks.map((task, at) => score(task, result.marks[at]));
  const total = got.reduce((sum, points) => sum + points, 0), full = tasks.reduce((sum, task) => sum + worth(task), 0);
  const all = tasks.map((_, at) => at), missed = all.filter(at => !isFull(tasks[at], result.marks[at]));
  const [onlyMissed, setOnlyMissed] = useState(missed.length > 0);
  return <>
    <p className={shared.score} data-exam-score><strong>{total}</strong> / {full}点</p>
    <p className={shared.time}>{result.seconds >= LIMIT ? '時間が来たので、そこで終わりにして採点しました。' : `かかった時間：${Math.floor(result.seconds / 60)}分${String(Math.floor(result.seconds % 60)).padStart(2, '0')}秒（本番は${TASK_EXAM.minutes}分）`}</p>
    <table className={shared.bars}>
      <caption>分野ごとの点</caption>
      <tbody>{TASK_AREAS.map(area => {
        const mine = all.filter(at => areaOf(tasks[at]) === area), of = SLOTS.filter(slot => slot.area === area).reduce((sum, slot) => sum + slot.points, 0), points = mine.reduce((sum, at) => sum + got[at], 0);
        return <tr key={area}><th scope="row">{t(`exams.${area}`)}</th><td className={shared.barCell} aria-hidden="true"><span style={{ width: `${points / of * 100}%` }} /></td><td>{points} / {of}</td></tr>;
      })}</tbody>
    </table>
    <p>本番の合格は{TASK_EXAM.passPercent}%以上です。ただし、題も点の割りふりも本サイトのものなので、ここで{TASK_EXAM.passPercent}点を取れても、合格の見込みとは言えません。点の少ない分野から、もとの項目に戻って直すのに使ってください。</p>
    <div className={shared.actions}>
      {missed.length > 0 && <button type="button" className={shared.primary} onClick={() => onAgain(missed.map(at => tasks[at].id))} data-exam-retry>満点でなかった{missed.length}題をもう一度</button>}
      <button type="button" className={missed.length > 0 ? shared.secondary : shared.primary} onClick={onNew}>別の題で受ける</button>
    </div>
    <h2 className={shared.heading}>解説</h2>
    {missed.length > 0 && missed.length < all.length && <label className={shared.filter}>
      <input type="checkbox" checked={onlyMissed} onChange={event => setOnlyMissed(event.target.checked)} />満点でなかった題だけを出す
    </label>}
    <ol className={shared.review}>{(onlyMissed ? missed : all).map(at => <li key={tasks[at].id}>
      <details>
        <summary><span className={shared.mark} data-right={isFull(tasks[at], result.marks[at]) || undefined} aria-label={isFull(tasks[at], result.marks[at]) ? '満点' : '満点ではない'}>{isFull(tasks[at], result.marks[at]) ? '○' : got[at] ? '△' : '×'}</span><span>{at + 1}. {tasks[at].title}（{got[at]} / {worth(tasks[at])}点）</span></summary>
        <Request task={tasks[at]} />
        <Explanation task={tasks[at]} marks={result.marks[at]} />
      </details>
    </li>)}</ol>
  </>;
}
