import { data } from 'react-router';
import PracticeTest from '../../../components/practice/test';
import { testData } from '../../../lib/practice';
import { CONTAINERS_BOOK } from './catalog';
import { getContainersTestPool } from './problems';
import type { Route } from './+types/test';

// /infra/containers/test/<all|exam>: problems drawn anew on every visit (lib/practice.ts testData), so the page is never cached, nor indexed.
const noStore = { 'Cache-Control': 'private, no-store' };
export function headers() { return noStore; }
export const handle = { noindex: true };
export const loader = ({ params }: Route.LoaderArgs) => data(testData(CONTAINERS_BOOK, params, getContainersTestPool()), { headers: noStore });

export default function ContainersTest({ loaderData }: Route.ComponentProps) {
  return <PracticeTest book={CONTAINERS_BOOK} {...loaderData} />;
}
