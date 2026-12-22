import PracticeHome from '../../../components/practice/home';
import { homeData } from '../../../lib/practice';
import { LINUX_BOOK } from './catalog';
import { getPlayableLinuxSets } from './problems';
import type { Route } from './+types/route';

// /infra/linux: every learning item by unit (components/practice/home.tsx). Not in the app catalog: noindex (see catalog.ts).
export const loader = ({ request }: Route.LoaderArgs) => homeData(LINUX_BOOK, request, getPlayableLinuxSets());

export default function Linux({ loaderData }: Route.ComponentProps) {
  return <PracticeHome book={LINUX_BOOK} {...loaderData} />;
}
