import PracticeSetPage from '../../../components/practice/set-page';
import { setData } from '../../../lib/practice';
import { CLOUD_BOOK } from './catalog';
import { getCloudSet } from './problems';
import type { Route } from './+types/set';

// /infra/cloud/<unit>/<item>/<set>: a five-problem quiz (components/practice/set-page.tsx).
export const loader = ({ params }: Route.LoaderArgs) => setData(CLOUD_BOOK, params, getCloudSet);

export default function CloudSet({ loaderData }: Route.ComponentProps) {
  return <PracticeSetPage book={CLOUD_BOOK} {...loaderData} />;
}
