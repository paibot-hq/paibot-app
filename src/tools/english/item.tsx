import { useLoaderData, type LoaderFunctionArgs } from 'react-router';
import ToolLayout from '../../components/tool-layout';
import { QuickCheck } from '../../components/practice/lesson';
import lessonStyles from '../../components/practice/lesson.module.css';
import { Link } from '../../i18n/navigation';
import { usePracticeDone } from '../../lib/practice-progress';
import { ENGLISH_NAME, ENGLISH_PROGRESS, englishPath, findItem, findStep } from './catalog';
import { getEnglishItem, readyItems } from './content.server';
import { Compare, EnglishBreadcrumb, Marked, Passage } from './parts';
import { SpeakButton, useSpeech, type Speech } from './speech';
import type { EnglishWord, EnglishWriting } from './types';
import own from './english.module.css';

// /english/<step>/<item>: the short lesson. A scene, then a few steps (each: a thought, the same thing said in other ways, a quick
// check), the words or the text of the item if it has them, three lines to keep; then on to the drill and the quiz.
export function loader({ params }: LoaderFunctionArgs) {
  const item = findItem(params.step, params.item);
  const content = item && getEnglishItem(params.step!, item.id);
  if (!content) throw new Response('Not Found', { status: 404 });
  const { hook, steps, words, passage, writing, summary, drill, quiz } = content;
  const open = readyItems(params.step!).map(entry => entry.id);
  const at = open.indexOf(item.id);
  return { step: params.step!, item: item.id, content: { hook, steps, words, passage, writing, summary }, counts: { drill: drill.length, quiz: quiz.length },
    previous: open[at - 1] ?? null, next: open[at + 1] ?? null };
}

export default function EnglishItemPage() {
  const { step: stepId, item: itemId, content, counts, previous, next } = useLoaderData<typeof loader>();
  const step = findStep(stepId)!;
  const item = findItem(stepId, itemId)!;
  const speech = useSpeech();
  const done = usePracticeDone(ENGLISH_PROGRESS);
  const isDone = (page: 'drill' | 'quiz') => done.includes(`${stepId}/${itemId}/${page}`);
  return <>
    <title>{`${item.title} | ${ENGLISH_NAME} ステップ${step.n} | PAIBOT.app`}</title>
    <ToolLayout key={`${stepId}/${itemId}`} title={item.title} about={false}
      aboveTitle={<EnglishBreadcrumb crumbs={[{ label: `ステップ${step.n}`, href: englishPath(stepId) }, { label: item.title }]} />}>
      <div className={`${lessonStyles.lesson} ${own.lesson}`} lang="ja">
        <p className={own.tagLine}>{item.tag}</p>
        <section className={own.hook}>
          {content.hook.pic && <p className={own.hookPic} aria-hidden="true">{content.hook.pic}</p>}
          <h2 className={lessonStyles.hookTitle}><Marked text={content.hook.title} /></h2>
          {content.hook.lead.map((paragraph, at) => <p key={at}><Marked text={paragraph} /></p>)}
        </section>
        {content.passage && <Passage passage={content.passage} speech={speech} />}
        <ol className={lessonStyles.steps}>
          {content.steps.map((entry, index) => <li key={index} id={`step-${index + 1}`} className={lessonStyles.step}>
            <h3 className={lessonStyles.stepHeading}><span className={lessonStyles.stepNumber}>{index + 1}</span><span><Marked text={entry.heading} /></span></h3>
            {entry.paragraphs.map((paragraph, at) => <p key={at}><Marked text={paragraph} /></p>)}
            {entry.compare && <Compare lead={entry.compare.lead} variants={entry.compare.variants} speech={speech} />}
            <QuickCheck quick={entry.quick} />
          </li>)}
        </ol>
        {content.words && <Words words={content.words} speech={speech} />}
        {content.writing && <Writing writing={content.writing} speech={speech} />}
        <section className={lessonStyles.summary}>
          <h2>これだけ持って帰る</h2>
          <ul>{content.summary.map((line, at) => <li key={at}><Marked text={line} /></li>)}</ul>
        </section>
        <section className={own.goOn} aria-labelledby="go-on">
          <h2 id="go-on">口に出してみる</h2>
          <Link href={englishPath(stepId, itemId, 'drill')} className={own.primary}>すぐ英語で言う（{counts.drill}枚）{isDone('drill') && ' ✓'}</Link>
          <Link href={englishPath(stepId, itemId, 'quiz')} className={own.secondary}>クイズ（{counts.quiz}問）{isDone('quiz') && ' ✓'}</Link>
        </section>
        <nav className={own.neighbors} aria-label="前後の授業">
          {previous ? <Link href={englishPath(stepId, previous)} rel="prev"><small>← 前の授業</small>{findItem(stepId, previous)!.title}</Link> : <span />}
          {next ? <Link href={englishPath(stepId, next)} rel="next"><small>次の授業 →</small>{findItem(stepId, next)!.title}</Link> : <span />}
        </nav>
      </div>
    </ToolLayout>
  </>;
}

// The words of a word lesson: English, Japanese, an example with its translation.
function Words({ words, speech }: { words: EnglishWord[]; speech: Speech }) {
  return <section className={own.words} aria-labelledby="words">
    <h2 id="words">ことば {words.length}</h2>
    <ul>
      {words.map(word => <li key={word.en}>
        <p className={own.wordHead}>{word.pic && <span className={own.pic} aria-hidden="true">{word.pic}</span>}<b lang="en">{word.en}</b><SpeakButton speech={speech} text={[word.en, word.ex]} /></p>
        <p>{word.ja}</p>
        <p className={own.wordEx}><span lang="en"><Marked text={word.ex} /></span><small>{word.exJa}</small></p>
      </li>)}
    </ul>
  </section>;
}

// A piece to write on paper or in a memo: the task, sentences to start from, a model to open afterwards and things to look for.
function Writing({ writing, speech }: { writing: EnglishWriting; speech: Speech }) {
  const lines = (list: { en: string; ja: string }[]) => <ul className={own.pairs}>{list.map((line, at) => <li key={at}><span lang="en"><Marked text={line.en} /></span><small>{line.ja}</small></li>)}</ul>;
  return <section className={own.writing} aria-labelledby="writing">
    <h2 id="writing">書いてみる</h2>
    <p>{writing.task}</p>
    {writing.prompt && lines(writing.prompt)}
    <h3>書き出しに使える形</h3>
    {lines(writing.frame)}
    <p>紙やメモに書いてから、下の例と比べてみてください。例と同じでなくて大丈夫です。</p>
    <details>
      <summary>書いた例を見る</summary>
      {lines(writing.model)}
      <SpeakButton speech={speech} text={writing.model.map(line => line.en)} label="例を聞く" />
    </details>
    <h3>自分の文を見なおす</h3>
    <ul className={own.checks}>{writing.checks.map(check => <li key={check}><label><input type="checkbox" /> <span>{check}</span></label></li>)}</ul>
  </section>;
}
