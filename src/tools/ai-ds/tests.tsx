import PracticeTests from '../../components/practice/tests';
import { AI_DS_BOOK } from './catalog';
import type { Route } from './+types/tests';

// /ai-ds/test: the tests, one for the whole book and one per exam (components/practice/tests.tsx).
export const handle = { noindex: true };

export default function AiDsTests(_: Route.ComponentProps) {
  return <PracticeTests book={AI_DS_BOOK} />;
}
