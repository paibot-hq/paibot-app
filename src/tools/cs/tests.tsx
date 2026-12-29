import PracticeTests from '../../components/practice/tests';
import { CS_BOOK } from './catalog';
import type { Route } from './+types/tests';

// /cs/test: the tests, one for the whole book and one per exam (components/practice/tests.tsx).
export const handle = { noindex: true };

export default function CsTests(_: Route.ComponentProps) {
  return <PracticeTests book={CS_BOOK} />;
}
