import PracticeSetPage from '../../../components/practice/set-page';
import { setData } from '../../../lib/practice';
import { NETWORK_BOOK } from './catalog';
import { getNetworkSet } from './problems';
import type { Route } from './+types/set';

// /infra/network/<unit>/<item>/<set>: a five-problem quiz (components/practice/set-page.tsx).
export const loader = ({ params }: Route.LoaderArgs) => setData(NETWORK_BOOK, params, getNetworkSet);

export default function NetworkSet({ loaderData }: Route.ComponentProps) {
  return <PracticeSetPage book={NETWORK_BOOK} {...loaderData} />;
}
