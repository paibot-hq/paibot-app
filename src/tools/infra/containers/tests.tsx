import PracticeTests from '../../../components/practice/tests';
import { CONTAINERS_BOOK } from './catalog';
import ContainersExams from './exams';
import { containersExamsData } from './problems';
import type { Route } from './+types/tests';

// /infra/containers/test: the full-length test (./exam/), then short ones for the whole book and per area (components/practice/tests.tsx).
export const handle = { noindex: true };
export const loader = () => containersExamsData();

export default function ContainersTests({ loaderData }: Route.ComponentProps) {
  return <PracticeTests book={CONTAINERS_BOOK} first={<ContainersExams {...loaderData} />} />;
}
