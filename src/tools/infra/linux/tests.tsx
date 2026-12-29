import PracticeTests from '../../../components/practice/tests';
import { LINUX_BOOK } from './catalog';
import type { Route } from './+types/tests';

// /infra/linux/test: the tests, one for the whole book and one per exam (components/practice/tests.tsx).
export const handle = { noindex: true };

export default function LinuxTests(_: Route.ComponentProps) {
  return <PracticeTests book={LINUX_BOOK} />;
}
