import { Suspense, lazy, type ComponentType } from 'react';
// The demos' styles come with the page, not with the lab loaded later, so that the server's markup is styled from the start.
import '../../ai-ds/item-demos.module.css';
import '../../ai-ds/demos/figure.module.css';

// The demos of the workshops. Each workshop has a lab, ./<workshop>.tsx, which exports `lab`: its demos by the name a step
// gives (data/<workshop>.json, steps[].demo) and a still picture of what it builds, for its card and page. A lab is loaded
// with the page that needs it; its numbers are in ./<workshop>-math.ts, which the tests check, and what labs share in
// ./parts.tsx. Adding a workshop's lab is writing that file, with nothing to register here.
export interface WorkshopLab { demos: Record<string, ComponentType>; Preview: ComponentType }

const files = import.meta.glob<{ lab: WorkshopLab }>(['./*.tsx', '!./index.tsx', '!./parts.tsx']);
const Nothing = () => null;
const loaded = new Map<string, ComponentType>();

// `demo` null: the still picture.
function lazyPart(workshop: string, demo: string | null) {
  const load = files[`./${workshop}.tsx`];
  if (!load) return null;
  const key = `${workshop}:${demo ?? ''}`;
  let part = loaded.get(key);
  if (!part) {
    part = lazy(() => load().then(({ lab }) => ({ default: demo === null ? lab.Preview : lab.demos[demo] ?? Nothing })));
    loaded.set(key, part);
  }
  return part;
}

export function WorkshopDemo({ workshop, demo }: { workshop: string; demo: string }) {
  const Demo = lazyPart(workshop, demo);
  return Demo && <Suspense fallback={null}><Demo /></Suspense>;
}

export function WorkshopPreview({ workshop }: { workshop: string }) {
  const Preview = lazyPart(workshop, null);
  return Preview && <Suspense fallback={null}><Preview /></Suspense>;
}
