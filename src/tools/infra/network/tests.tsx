import PracticeTests from '../../../components/practice/tests';
import { NETWORK_BOOK } from './catalog';
import type { Route } from './+types/tests';

// /infra/network/test: the tests, one for the whole book and one per exam (components/practice/tests.tsx).
export const handle = { noindex: true };

export default function NetworkTests(_: Route.ComponentProps) {
  return <PracticeTests book={NETWORK_BOOK} />;
}
