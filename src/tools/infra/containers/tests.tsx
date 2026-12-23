import PracticeTests from '../../../components/practice/tests';
import { CONTAINERS_BOOK } from './catalog';
import type { Route } from './+types/tests';

// /infra/containers/test: the tests, one for the whole book and one per exam (components/practice/tests.tsx).
export const handle = { noindex: true };

export default function ContainersTests(_: Route.ComponentProps) {
  return <PracticeTests book={CONTAINERS_BOOK} />;
}
