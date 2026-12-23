import PracticeHome from '../../../components/practice/home';
import { homeData } from '../../../lib/practice';
import { CONTAINERS_BOOK } from './catalog';
import ContainersExams from './exams';
import { getPlayableContainersSets } from './problems';
import type { Route } from './+types/route';

// /infra/containers: the exams it covers (exams.tsx), then every learning item by unit (components/practice/home.tsx). Not in the app catalog:
// noindex (../linux/catalog.ts).
export const loader = ({ request }: Route.LoaderArgs) => homeData(CONTAINERS_BOOK, request, getPlayableContainersSets());

export default function Containers({ loaderData }: Route.ComponentProps) {
  return <PracticeHome book={CONTAINERS_BOOK} {...loaderData}><ContainersExams ready={new Set(loaderData.playable.map(key => key.split('/').slice(0, 2).join('/'))).size} /></PracticeHome>;
}
