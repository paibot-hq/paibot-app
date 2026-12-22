import { data } from 'react-router';
import PracticeTest from '../../../components/practice/test';
import { testData } from '../../../lib/practice';
import { NETWORK_BOOK } from './catalog';
import { getNetworkTestPool } from './problems';
import type { Route } from './+types/test';

// /infra/network/test/<all|exam>: problems drawn anew on every visit (lib/practice.ts testData), so the page is never cached, nor indexed.
const noStore = { 'Cache-Control': 'private, no-store' };
export function headers() { return noStore; }
export const handle = { noindex: true };
export const loader = ({ params }: Route.LoaderArgs) => data(testData(NETWORK_BOOK, params, getNetworkTestPool()), { headers: noStore });

export default function NetworkTest({ loaderData }: Route.ComponentProps) {
  return <PracticeTest book={NETWORK_BOOK} {...loaderData} />;
}
