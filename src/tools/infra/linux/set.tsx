import PracticeSetPage from '../../../components/practice/set-page';
import { setData } from '../../../lib/practice';
import { LINUX_BOOK } from './catalog';
import { getLinuxSet } from './problems';
import type { Route } from './+types/set';

// /infra/linux/<unit>/<item>/<set>: a five-problem quiz (components/practice/set-page.tsx).
export const loader = ({ params }: Route.LoaderArgs) => setData(LINUX_BOOK, params, getLinuxSet);

export default function LinuxSet({ loaderData }: Route.ComponentProps) {
  return <PracticeSetPage book={LINUX_BOOK} {...loaderData} />;
}
