import { Suspense, lazy, type ComponentType } from 'react';
import { lessonDemoFile } from '../../ai-ds/lesson-demos/ids';

// The demos of the lessons' steps (../lessons/<unit>/<item>.json, steps[].demo.id), as in ai-ds: "<unit>/<item>:<name>" is
// `demos[name]` of ./<unit>/<item>.tsx, one file per item, loaded with the page that needs it, with nothing to register. A name that
// is not there draws nothing. What the demos share is in ./kit.tsx; ../lessons.test.mjs checks that names and lessons agree.

export type LessonDemos = Record<string, ComponentType>;

const files = import.meta.glob<{ demos: LessonDemos }>('./*/*.tsx');

const Nothing = () => null;
const loaded = new Map<string, ComponentType>();
function lazyDemo(id: string, file: string, name: string) {
  let demo = loaded.get(id);
  if (!demo) {
    demo = lazy(() => files[file]().then(module => ({ default: module.demos[name] ?? Nothing })));
    loaded.set(id, demo);
  }
  return demo;
}

export default function CsLessonDemo({ id }: { id: string }) {
  const at = lessonDemoFile(id);
  if (!at || !files[at.file]) return null;
  const Demo = lazyDemo(id, at.file, at.name);
  return <Suspense fallback={null}><Demo /></Suspense>;
}
