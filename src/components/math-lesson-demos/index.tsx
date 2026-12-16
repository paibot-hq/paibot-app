import { Suspense, lazy, type ComponentType } from 'react';
import { useLocale } from 'use-intl';
import { DemoLangContext, type DemoLang } from '../../tools/ai-ds/demos/shared';
import { mathLessonDemoId } from './ids';
import styles from './index.module.css';

// The demos of the math lessons' steps (./ids.ts says the ids). Math's own are `demos[name]` of ./<unit>/<item>.tsx, one
// file per item, loaded with the page that needs it; a file or a name that is not there yet draws nothing (the step reads
// without it), so a demo is added by writing that file (`export const demos: LessonDemos = { name: Component }`), with
// nothing else to register. An ai-ds demo is the ai-ds book's, loaded only when a lesson has one; its words are Japanese,
// so it is marked as such on an en or zh page.

export interface LessonDemoProps { id: string }
export type LessonDemos = Record<string, ComponentType<LessonDemoProps>>;

const files = import.meta.glob<{ demos: LessonDemos }>('./*/*.tsx');
const AiDsLessonDemo = lazy(() => import('../../tools/ai-ds/lesson-demos'));

const Nothing = () => null;
const loaded = new Map<string, ComponentType<LessonDemoProps>>();
function lazyDemo(id: string, file: string, name: string) {
  let demo = loaded.get(id);
  if (!demo) {
    demo = lazy(() => files[file]().then(module => ({ default: module.demos[name] ?? Nothing })));
    loaded.set(id, demo);
  }
  return demo;
}

export default function MathLessonDemo({ id }: { id: string }) {
  const locale = useLocale() as DemoLang;
  const at = mathLessonDemoId(id);
  if (at?.kind === 'ai-ds') return <div className={styles.borrowed} lang="ja"><Suspense fallback={null}><AiDsLessonDemo id={at.id} /></Suspense></div>;
  if (at?.kind !== 'math' || !files[at.file]) return null;
  const Demo = lazyDemo(id, at.file, at.name);
  // Math's own demos speak the page's language, the shared card and stepper included.
  return <DemoLangContext.Provider value={locale}><Suspense fallback={null}><Demo id={id} /></Suspense></DemoLangContext.Provider>;
}
