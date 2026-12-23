import PracticeSetPage from '../../../components/practice/set-page';
import { setData } from '../../../lib/practice';
import { CONTAINERS_BOOK } from './catalog';
import { getContainersSet } from './problems';
import type { Route } from './+types/set';

// /infra/containers/<unit>/<item>/<set>: a five-problem quiz (components/practice/set-page.tsx).
export const loader = ({ params }: Route.LoaderArgs) => setData(CONTAINERS_BOOK, params, getContainersSet);

export default function ContainersSet({ loaderData }: Route.ComponentProps) {
  return <PracticeSetPage book={CONTAINERS_BOOK} {...loaderData} />;
}
