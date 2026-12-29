import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { useTranslations } from 'use-intl';
import MathText from '../math-text';
import PracticeBlocks from './blocks';
import { MathTex } from '../math-tex';
import { judgeAnswer } from '../../lib/practice-answer';
import { lessonMarker, type PracticeLesson, type PracticeLessonExample, type PracticeLessonFigure, type PracticeLessonFormal, type PracticeLessonQuick } from '../../lib/practice';
import styles from './lesson.module.css';

// The lesson of an item page (lib/practice.ts, PracticeLesson), in two layers. つかむ: the hook, then numbered steps, each with
// its figures and demo (after the first paragraph, drawn by the book's renderFigure and renderDemo) and a quick check.
// きっちり: the precise definitions, derivations and what goes further folded away, then the worked examples (one step at a
// time) and the summary. The text is in `lang` (the books' lessons are Japanese, math's are in the page's language); the
// labels around it come from App.practice.lesson.
export default function PracticeLessonView({ lesson, lang = 'ja', renderDemo, renderFigure }: {
  lesson: PracticeLesson;
  lang?: string;
  renderDemo?: (id: string) => ReactNode;
  renderFigure?: (figure: PracticeLessonFigure) => ReactNode;
}) {
  const t = useTranslations('App.practice.lesson');
  const ti = useTranslations('App.practice.itemPage');
  const figures = (list?: PracticeLessonFigure[]) => renderFigure && list?.map((figure, at) => <div key={at} className={styles.figure}>{renderFigure(figure)}</div>);
  return <div className={styles.lesson} lang={lang}>
    <section id="explanation" className={styles.hook}>
      <p className={styles.layer}>{t('grasp')}</p>
      <h2 className={styles.hookTitle}><MathText text={lesson.hook.title} /></h2>
      {lesson.hook.lead.map((paragraph, at) => <p key={at}><MathText text={paragraph} /></p>)}
    </section>
    <ol className={styles.steps}>
      {lesson.steps.map((step, index) => <li key={index} id={`step-${index + 1}`} className={styles.step}>
        <h3 className={styles.stepHeading}>
          <span className={styles.stepNumber}>{index + 1}</span>
          <span><MathText text={step.heading} /></span>
        </h3>
        {step.paragraphs.map((paragraph, at) => <div key={at} className={styles.paragraph}>
          <p><MathText text={paragraph} /></p>
          {at === 0 && <PracticeBlocks blocks={step.blocks} />}
          {at === 0 && figures(step.figures)}
          {at === 0 && step.demo && renderDemo && <div className={styles.demo}>{renderDemo(step.demo.id)}</div>}
        </div>)}
        <QuickCheck quick={step.quick} />
      </li>)}
    </ol>
    <section id="formal" className={styles.formalHead}>
      <p className={styles.layer}>{t('formal')}</p>
      <h2>{t('formalTitle')}</h2>
      <p>{t('formalIntro')}</p>
    </section>
    {lesson.formal.map((section, index) => <FormalSection key={index} section={section} figures={figures(section.figures)} />)}
    {lesson.examples.length > 0 && <section id="examples" className={styles.examples}>
      <h2>{ti('examples')}</h2>
      {lesson.examples.map((example, index) => <Example key={index} number={index + 1} example={example}
        figure={example.figure && figures([example.figure])} />)}
    </section>}
    <section className={styles.summary}>
      <h2>{t('summary')}</h2>
      <ul>{lesson.summary.map((line, at) => <li key={at}><MathText text={line} /></li>)}</ul>
    </section>
  </div>;
}

// A paragraph of the きっちり layer. One that starts with the mark of a common mistake ("取り違えやすい点：", "Common mistake:",
// "易错点：", lib/practice.ts lessonMarker) is set off as such; in `after`, one marked as a derivation ("導出を見る：") or as
// going further ("発展：") is folded away. The labels shown are the messages'.
function FormalParagraph({ text, back, fold }: { text: string; back?: boolean; fold?: boolean }) {
  const t = useTranslations('App.practice.lesson');
  const marker = lessonMarker(text);
  if (marker?.kind === 'trap') return <p className={styles.trap}><span className={styles.trapLabel}>{t('trap')}</span><MathText text={marker.rest} /></p>;
  if (marker && fold) return <details className={styles.more}><summary>{t(marker.kind)}</summary><p><MathText text={marker.rest} /></p></details>;
  return <p className={back ? styles.back : undefined}><MathText text={text} /></p>;
}

function FormalSection({ section, figures }: { section: PracticeLessonFormal; figures?: ReactNode }) {
  const t = useTranslations('App.practice.lesson');
  const body = <>
    {/* The first sentence ties the section to the つかむ layer ("さっきの…は、正確には…"); a translated lesson marks it `back`. */}
    {section.paragraphs.map((paragraph, at) => <FormalParagraph key={at} text={paragraph}
      back={at === 0 && (section.back ?? paragraph.startsWith('さっき'))} />)}
    {section.formulas?.map(formula => <div key={formula} className={styles.formula}><MathTex tex={formula} block /></div>)}
    <PracticeBlocks blocks={section.blocks} />
    {figures}
    {section.after?.map((paragraph, at) => <FormalParagraph key={at} text={paragraph} fold />)}
  </>;
  if (section.fold) return <details className={styles.formalFolded}>
    <summary><span className={styles.foldLabel}>{t(section.fold)}</span><MathText text={section.heading} /></summary>
    {body}
  </details>;
  return <section className={styles.formal}>
    <h3><MathText text={section.heading} /></h3>
    {body}
  </section>;
}

// A quick check: tap a choice, or type a short answer; then whether it is right, the answer and why. The answer can also be
// opened without trying.
export function QuickCheck({ quick }: { quick: PracticeLessonQuick }) {
  const t = useTranslations('App.practice.lesson');
  const id = useId();
  const [picked, setPicked] = useState<number | null>(null);
  const [typed, setTyped] = useState('');
  const [result, setResult] = useState<'right' | 'wrong' | 'not-a-number' | null>(null);
  const [open, setOpen] = useState(false);
  const pick = (index: number) => {
    setPicked(index);
    setResult(quick.choices?.[index] === quick.answer ? 'right' : 'wrong');
    setOpen(true);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!typed.trim()) return;
    const verdict = judgeAnswer(typed, quick.answer);
    setResult(verdict);
    if (verdict !== 'not-a-number') setOpen(true);
  };
  const verdict = result === 'right' ? t('correct')
    : result === 'wrong' ? t(quick.choices ? 'incorrect' : 'incorrectInput')
      : result === 'not-a-number' ? t('notANumber') : '';
  return <div className={styles.quick} role="group" aria-labelledby={`${id}-q`}>
    <p id={`${id}-q`} className={styles.quickQ}><span className={styles.quickLabel}>{t('quick')}</span><MathText text={quick.q} /></p>
    {quick.choices ? <div className={styles.choices}>
      {quick.choices.map((choice, index) => {
        const state = picked === null ? undefined
          : choice === quick.answer ? 'right' : picked === index ? 'wrong' : undefined;
        return <button key={index} type="button" className={styles.choice} data-state={state} aria-pressed={picked === index}
          onClick={() => pick(index)}><MathText text={choice} /></button>;
      })}
    </div> : <form className={styles.answerForm} onSubmit={submit}>
      {/* A phone's decimal keypad has no minus sign: a negative answer gets the full keyboard. */}
      <input type="text" inputMode={quick.answer.trim().startsWith('-') ? 'text' : 'decimal'} autoComplete="off"
        aria-label={t('yourAnswer')} value={typed} onChange={event => { setTyped(event.target.value); setResult(null); }} />
      <button type="submit" className={styles.choice}>{t('check')}</button>
    </form>}
    <p className={styles.verdict} data-state={result ?? undefined} aria-live="polite">{verdict}</p>
    <details className={styles.quickAnswer} open={open} onToggle={event => setOpen(event.currentTarget.open)}>
      <summary>{t('showAnswer')}</summary>
      <p><MathText text={t('answerIs', { answer: quick.answer })} /> <MathText text={quick.why} /></p>
    </details>
  </div>;
}

// A worked example: the question, then its steps one at a time (or all at once), the answer after the last. Every step is in
// the page from the start, hidden until shown.
function Example({ number, example, figure }: { number: number; example: PracticeLessonExample; figure?: ReactNode }) {
  const t = useTranslations('App.practice.lesson');
  const ti = useTranslations('App.practice.itemPage');
  const [shown, setShown] = useState(0);
  const total = example.steps.length;
  return <div className={styles.example}>
    <h3>{ti('exampleNumber', { number })}</h3>
    <p><MathText text={example.prompt} /></p>
    <PracticeBlocks blocks={example.blocks} />
    {figure}
    <p className={styles.exampleHeading}>{ti('steps')}</p>
    <ol className={styles.exampleSteps}>
      {example.steps.map((step, at) => <li key={at} hidden={at >= shown}><MathText text={step} /></li>)}
    </ol>
    {shown < total && <div className={styles.exampleButtons}>
      <button type="button" className={styles.choice} onClick={() => setShown(shown + 1)}>{t('nextStep')} {shown + 1}/{total}</button>
      <button type="button" className={styles.choice} onClick={() => setShown(total)}>{t('allSteps')}</button>
    </div>}
    <p className={styles.exampleAnswer} hidden={shown < total}><span className={styles.answerLabel}>{ti('answer')}</span><MathText text={example.answer} /></p>
  </div>;
}
