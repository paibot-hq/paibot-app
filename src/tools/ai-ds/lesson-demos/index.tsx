import { Suspense, lazy, type ComponentType } from 'react';
import { DemoLangContext } from '../demos/shared';
import { renderSiteDemo } from '../item-demos';
import { useLang } from './lang';
import { lessonDemoFile } from './ids';

// The demos of the lessons' steps (lessons.json, steps[].demo.id). "site:<unit>/<item>" is the demo the item page had before
// (../item-demos.tsx). "<unit>/<item>:<name>" is the lesson's own: `demos[name]` of ./<unit>/<item>.tsx, one file per item,
// loaded with the page that needs it. A file or a name that is not there yet draws nothing (the step reads without it), so a
// demo is added by writing that file (`export const demos: LessonDemos = { name: Component }`, ./linalg/eigen.tsx for one),
// with nothing else to register; ../lesson-demos.test.mjs checks that its names are ids of the item's lesson.

export interface LessonDemoProps { id: string }
// What ./<unit>/<item>.tsx exports as `demos`: the part of the id after "<unit>/<item>:" → the component.
export type LessonDemos = Record<string, ComponentType<LessonDemoProps>>;

const files = import.meta.glob<{ demos: LessonDemos }>('./*/*.tsx');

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

// The demos' shared parts (../demos/shared.tsx: the card's badge, the stepper) speak the page's language, as their own text does.
export default function AiDsLessonDemo({ id }: { id: string }) {
  return <DemoLangContext.Provider value={useLang()}><LessonDemo id={id} /></DemoLangContext.Provider>;
}

function LessonDemo({ id }: { id: string }) {
  if (id.startsWith('site:')) return renderSiteDemo(id.slice('site:'.length));
  const at = lessonDemoFile(id);
  if (!at || !files[at.file]) return null;
  const Demo = lazyDemo(id, at.file, at.name);
  return <Suspense fallback={null}><Demo id={id} /></Suspense>;
}
