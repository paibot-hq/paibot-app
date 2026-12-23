import PracticeHome from '../../../components/practice/home';
import { homeData } from '../../../lib/practice';
import { CLOUD_BOOK } from './catalog';
import CloudExams from './exam/list';
import { getPlayableCloudSets } from './problems';
import type { Route } from './+types/route';

// /infra/cloud: the exams it covers (exam/list.tsx), then every learning item by unit (components/practice/home.tsx). Not in the app catalog: noindex (../linux/catalog.ts).
export const loader = ({ request }: Route.LoaderArgs) => homeData(CLOUD_BOOK, request, getPlayableCloudSets());

export default function Cloud({ loaderData }: Route.ComponentProps) {
  return <PracticeHome book={CLOUD_BOOK} {...loaderData}><CloudExams /></PracticeHome>;
}
