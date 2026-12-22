import { Suspense, lazy, type ComponentType } from 'react';
import type { WorkshopLab } from '../../workshop/labs';
// The demos' styles come with the page, not with the lab loaded later, so that the server's markup is styled from the start.
import '../../ai-ds/item-demos.module.css';
import '../../ai-ds/demos/figure.module.css';

// The demos of the statistics workshops, as the AI workshops' (../../workshop/labs/index.tsx): ./<workshop>.tsx exports `lab`,
// its numbers are in ./<workshop>-math.ts, which the tests check, and what these labs share is in ./parts.tsx and ./random.ts.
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

export function StatsDemo({ workshop, demo }: { workshop: string; demo: string }) {
  const Demo = lazyPart(workshop, demo);
  return Demo && <Suspense fallback={null}><Demo /></Suspense>;
}

export function StatsPreview({ workshop }: { workshop: string }) {
  const Preview = lazyPart(workshop, null);
  return Preview && <Suspense fallback={null}><Preview /></Suspense>;
}
