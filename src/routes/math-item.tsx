import { redirect } from 'react-router';
import { useLocale, useTranslations } from 'use-intl';
import { useMathQuestions } from '../components/math-questions';
import LearnConnections from '../components/learn-connections';
import KakomonCheck from '../tools/kakomon/check';
import { kakomonFor } from '../tools/kakomon/problems';
import WorkshopLinks from '../tools/workshop/links';
import MathText from '../components/math-text';
import LessonFigureView from '../components/math-lesson-figure';
import MathLessonDemo from '../components/math-lesson-demos';
import PracticeLessonView from '../components/practice/lesson';
import { MathTex } from '../components/math-tex';
import PublicHead from '../components/public-head';
import MathBreadcrumb from '../components/math-breadcrumb';
import ToolLayout from '../components/tool-layout';
import { Link } from '../i18n/navigation';
import { GRADIENT_DESCENT_PATH } from '../lib/app-catalog';
import type { DynamicT } from '../lib/apps';
import { learnNodeId } from '../lib/learn-roadmaps';
import { getSetRecords } from '../lib/math-attempts.server';
import { useDoneSets } from '../lib/math-local-done';
import { findUnit } from '../lib/math-catalog';
import { jpGrade } from '../lib/math-curriculum-jp';
import { getPlayableSets, getSetTiers, getWorkedExample } from '../lib/math-problems.server';
import { keyPoints } from '../lib/math-key-points';
import { stepRows, type FormulaStyle } from '../lib/math-formula';
import { lesson as itemLesson, type LessonFigureText, type Localized } from '../lib/math-lessons';
import { lessonV2 } from '../lib/math-lessons-v2.server';
import type { PracticeLessonFigure } from '../lib/practice';
import { catalogEntry } from '../lib/math-routes.server';
import styles from './math-item.module.css';
import type { Route } from './+types/math-item';

// Set pages used to live at /math/<unit>/<set id>; the id was usually
// "<item>-<letter>" (a, b, ... are now sets 1, 2, ...), except for these
// published before items had their own names.
const LEGACY_SETS: Record<string, string> = { 'arith/order-a': 'order-of-operations/1', 'arith/order-b': 'order-of-operations/1', 'arith/word-a': 'simple-word-problems/1', 'arith/word-b': 'word-problems/1', 'factorization/squares-a': 'difference-of-squares/1', 'signed/four-ops-a': 'four-operations/1' };

// A learning item: what it covers and its practice sets (1, 2, ...), with a
// signed-in user's latest and best score on each.
export async function loader(args: Route.LoaderArgs) {
  const { params } = args;
  const lettered = /^(.+)-([a-z])$/.exec(params.item);
  const legacy = LEGACY_SETS[`${params.unit}/${params.item}`]?.split('/')
    ?? (lettered ? [lettered[1], String(lettered[2].charCodeAt(0) - 96)] : undefined);
  const unit = findUnit(params.unit);
  if (legacy && unit?.items.some(item => item.id === legacy[0] && item.sets.some(set => set.id === legacy[1]))) {
    throw redirect(`/${params.locale}/math/${params.unit}/${legacy[0]}/${legacy[1]}`, 301);
  }
  const entry = catalogEntry(params);
  // The two-layer lesson in the page's language if there is one (lib/math-lessons-v2.server.ts), else the first lesson.
  // An item with a lesson shows the lesson's worked examples in place of one from its problems.
  const twoLayer = await lessonV2(params.locale, entry.unit.id, entry.item.id);
  const lesson = twoLayer ? null : itemLesson(entry.unit.id, entry.item.id);
  const [playable, records, tiers, example] = await Promise.all([getPlayableSets(), getSetRecords(args, entry.unit.id, entry.item.id), getSetTiers(entry.unit.id, entry.item.id), entry.unit.kind && !lesson && !twoLayer ? getWorkedExample(entry.unit.id, entry.item.id) : null]);
  return {
    neighbors: { previous: entry.unit.items[entry.unit.items.indexOf(entry.item) - 1]?.id ?? null, next: entry.unit.items[entry.unit.items.indexOf(entry.item) + 1]?.id ?? null },
    kind: entry.unit.kind, example, twoLayer, lesson: lesson ? { sections: lesson.sections, examples: lesson.examples } : null, points: twoLayer || lesson?.sections.length ? [] : keyPoints(entry.unit.id, entry.item.id), unitId: entry.unit.id, itemId: entry.item.id, published: entry.unit.status === 'published', grade: jpGrade(entry.unit.id, entry.item.id),
    kakomon: kakomonFor(params.locale, `/math/${entry.unit.id}/${entry.item.id}`),
    sets: entry.item.sets.map(set => ({ id: set.id, playable: playable.includes(`${entry.unit.id}/${entry.item.id}/${set.id}`), record: records[set.id], tiers: tiers[set.id] })),
  };
}

const renderDemo = (id: string) => <MathLessonDemo id={id} />;
const renderFigure = (figure: PracticeLessonFigure) => <LessonFigureView figure={figure as unknown as LessonFigureText} />;

export default function MathItem({ loaderData: { unitId, itemId, published, grade, sets, kind, example, twoLayer, lesson, points, neighbors, kakomon } }: Route.ComponentProps) {
  const locale = useLocale();
  const t = useTranslations('App.math') as unknown as DynamicT;
  const tq = useTranslations('App.math.quiz');
  const ti = useTranslations('App.math.itemPage');
  const tl = useTranslations('App.practice.lesson');
  const descent = useTranslations('App.gradientDescent');
  const exampleQuestion = useMathQuestions(kind, example ? [example] : [])[0];
  const has = (key: string) => (t as unknown as { has: (key: string) => boolean }).has(key);
  const unitTitle = t(`units.${unitId}.title`);
  const itemKey = `units.${unitId}.items.${itemId}`;
  const title = t(`${itemKey}.title`);
  const description = has(`${itemKey}.description`) ? t(`${itemKey}.description`) : t(`units.${unitId}.summary`);
  const head = `${unitTitle} - ${title} | PAIBOT.app`;
  // "Start practice" goes straight into the first playable set not yet finished (or the first one), so that a phone need not scroll down to the cards.
  // A set is finished (green) when the signed-in visitor has a record of it, or it was finished in this browser.
  const local = useDoneSets([]);
  const isDone = (set: (typeof sets)[number]) => Boolean(set.record) || local.includes(`${unitId}/${itemId}/${set.id}`);
  const start = sets.find(set => set.playable && !isDone(set)) ?? sets.find(set => set.playable);
  const text = (localized: Localized) => localized[locale as keyof Localized] ?? localized.en;
  // Elementary school always writes the multiplication sign: 4(1/4) would read as the mixed number 4 1/4.
  const shown = (style?: FormulaStyle) => style ?? (grade?.startsWith('e') ? 'times' : undefined);
  return <>
    {published ? <PublicHead locale={locale} path={`/math/${unitId}/${itemId}`} title={head} description={description} /> : <title>{head}</title>}
    <ToolLayout title={title} aboveTitle={<MathBreadcrumb crumbs={[{ label: unitTitle, href: `/math/${unitId}` }, { label: title }]} />}>
      <p className={styles.unit}><Link href={`/math/${unitId}`}>{unitTitle}</Link></p>
      {grade && <p className={styles.grade}>{t('gradeLabel', { grade: t(`grades.${grade}`) })}</p>}
      <h2 className={styles.about}>{ti('about')}</h2>
      <p className={styles.description}>{description}</p>
      <nav className={styles.lessonNav} aria-label={ti('pageNavigation')}>
        {twoLayer ? <>
          <a href="#explanation">{tl('grasp')}</a>
          <a href="#formal">{tl('formal')}</a>
        </> : (lesson?.sections.length || points.length > 0) ? <a href="#explanation">{ti('explanation')}</a> : null}
        {(exampleQuestion || (lesson?.examples.length ?? 0) > 0 || (twoLayer?.examples.length ?? 0) > 0) && <a href="#examples">{ti('examples')}</a>}
        <a href="#practice">{ti('practice')}</a>
        {unitId === 'derivative' && <Link href={GRADIENT_DESCENT_PATH}>{descent('title')} →</Link>}
      </nav>
      {start && <Link href={`/math/${unitId}/${itemId}/${start.id}`} className={styles.start} data-math-start>
        {ti('start')}{sets.length > 1 && <span className={styles.startSet}>{tq('practice', { number: start.id })}</span>}
      </Link>}
      <LearnConnections nodeId={learnNodeId('math', unitId, itemId)} />
      <WorkshopLinks href={`/math/${unitId}/${itemId}`} />
      {twoLayer && <PracticeLessonView lesson={twoLayer} lang={locale} renderDemo={renderDemo} renderFigure={renderFigure} />}
      {lesson?.sections.map((section, index) => <section key={index} id={index === 0 ? 'explanation' : undefined} className={styles.lesson}>
        <h2 className={styles.lessonHeading}>{text(section.heading)}</h2>
        {section.paragraphs.map((paragraph, at) => <p key={at}><MathText text={text(paragraph)} /></p>)}
        {section.formulas?.map(formula => <div key={formula} className={styles.formula}><MathTex tex={formula} block /></div>)}
        {section.figures?.map((figure, at) => <LessonFigureView key={at} figure={figure} />)}
        {section.after?.map((paragraph, at) => <p key={at}><MathText text={text(paragraph)} /></p>)}
      </section>)}
      {points.length > 0 && <details id="explanation" className={styles.section} open>
        <summary>{ti('points')}</summary>
        <div className={styles.points}>{points.map((point, index) => <div key={index} className={styles.point}>
          <p className={styles.pointNote}><MathText text={point[locale as 'ja' | 'en' | 'zh'] ?? point.en} /></p>
          {point.tex && <MathTex tex={point.tex} block />}
        </div>)}</div>
      </details>}
      {exampleQuestion && <details id="examples" className={styles.section} open>
        <summary>{ti('example')}</summary>
        <div className={styles.example}>
          <div className={styles.exampleQuestion}>{exampleQuestion.prompt}</div>
          <div className={styles.exampleSolution}>{exampleQuestion.explanation}</div>
        </div>
      </details>}
      {lesson && lesson.examples.length > 0 && <section id="examples" className={styles.lesson}>
        <h2 className={styles.lessonHeading}>{ti('examples')}</h2>
        {lesson.examples.map((item, index) => <div key={index} className={styles.lessonExample}>
          <p className={styles.exampleLabel}>{ti('exampleNumber', { number: index + 1 })}</p>
          {item.prompt && <p className={styles.exampleNote}><MathText text={text(item.prompt)} /></p>}
          {item.kind !== 'reason' && <div className={styles.exampleQuestion}>{lineTex(item.question, shown(item.style)).map(tex => <MathTex key={tex} tex={tex} block />)}</div>}
          {item.figure && <LessonFigureView figure={item.figure} />}
          {item.kind === 'reason'
            ? <ol>{item.reasoning.map((step, at) => <li key={at}><MathText text={text(step)} /></li>)}</ol>
            : <Steps lines={item.steps} style={shown(item.style)} />}
          <p className={styles.exampleNote}><span className={styles.noteLabel}>{ti('explanation')}</span><MathText text={text(item.note)} /></p>
        </div>)}
      </section>}
      <KakomonCheck views={kakomon} />
      <h2 id="practice" className={styles.choose}>{tq('chooseSet')}</h2>
      <ul className={styles.sets}>
        {sets.map(set => { const { id, playable, record, tiers } = set; const done = isDone(set); return (
          <li key={id}>
            <Link href={`/math/${unitId}/${itemId}/${id}`} className={styles.card} data-playable={playable || undefined} data-done={done || undefined}>
              <span className={styles.cardTitle}>
                {tq('practice', { number: id })}
                {!playable && <span className={styles.badge}>{t('comingSoon')}</span>}
                {done && <span className={styles.done}>{tq('done')}</span>}
              </span>
              {has(`${itemKey}.sets.${id}`) && <span className={styles.note}>{t(`${itemKey}.sets.${id}`)}</span>}
              {tiers && <span className={styles.tiers}>{Object.entries(tiers).map(([tier, n]) => tq('tierCount', { tier: t(`tiers.${tier}`), count: n })).join(tq('tierSeparator'))}</span>}
              {record && <span className={styles.record}>{tq('record', { last: record.last, best: record.best, total: record.total })}</span>}
            </Link>
          </li>
        ); })}
      </ul>
      {(neighbors.previous || neighbors.next) && <nav className={styles.neighbors} aria-label={ti('neighbors')}>
        {neighbors.previous ? <Link href={`/math/${unitId}/${neighbors.previous}`} rel="prev" className={styles.neighbor}>
          <span className={styles.neighborLabel}>← {ti('previous')}</span>
          <span>{t(`units.${unitId}.items.${neighbors.previous}.title`)}</span>
        </Link> : <span />}
        {neighbors.next ? <Link href={`/math/${unitId}/${neighbors.next}`} rel="next" className={`${styles.neighbor} ${styles.next}`}>
          <span className={styles.neighborLabel}>{ti('next')} →</span>
          <span>{t(`units.${unitId}.items.${neighbors.next}.title`)}</span>
        </Link> : <span />}
      </nav>}
    </ToolLayout>
  </>;
}

// Worked steps, each row of TeX pieces wrapping between pieces when too wide (as under a quiz answer).
function Steps({ lines, style }: { lines: string[]; style?: FormulaStyle }) {
  return <div className={styles.steps}>{lines.flatMap(line => stepRows(line, style)).map((row, index) => <div key={index} className={styles.row}>
    {row.map((piece, at) => <MathTex key={at} tex={`{{}${piece}}`} />)}
  </div>)}</div>;
}

// A question as TeX, one line per equation of a system.
const lineTex = (line: string, style?: FormulaStyle) => stepRows(line, style).map(row => row.join(' ').replace(/^= /, ''));
