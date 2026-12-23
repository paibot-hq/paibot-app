import PracticeTests from '../../../components/practice/tests';
import { CLOUD_BOOK } from './catalog';
import CloudExams from './exam/list';
import type { Route } from './+types/tests';

// /infra/cloud/test: the full-length tests (./exam/), then short ones for the whole book and per area (components/practice/tests.tsx).
export const handle = { noindex: true };

export default function CloudTests(_: Route.ComponentProps) {
  return <PracticeTests book={CLOUD_BOOK} first={<CloudExams />} />;
}
