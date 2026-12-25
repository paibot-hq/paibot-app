import PracticeHome from '../../../components/practice/home';
import { homeData } from '../../../lib/practice';
import { CONTAINERS_BOOK } from './catalog';
import ContainersExams from './exams';
import { containersExamsData, getPlayableContainersSets } from './problems';
import type { Route } from './+types/route';

// /infra/containers: the exams it covers (exams.tsx), then every learning item by unit (components/practice/home.tsx). Not in the app catalog:
// noindex (../linux/catalog.ts).
export const loader = ({ request }: Route.LoaderArgs) => ({ ...homeData(CONTAINERS_BOOK, request, getPlayableContainersSets()), exams: containersExamsData() });

export default function Containers({ loaderData: { exams, ...home } }: Route.ComponentProps) {
  return <PracticeHome book={CONTAINERS_BOOK} {...home}><ContainersExams {...exams} /></PracticeHome>;
}
