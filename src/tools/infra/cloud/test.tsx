import { data } from 'react-router';
import PracticeTest from '../../../components/practice/test';
import { testData } from '../../../lib/practice';
import { CLOUD_BOOK } from './catalog';
import { getCloudTestPool } from './problems';
import type { Route } from './+types/test';

// /infra/cloud/test/<all|exam>: problems drawn anew on every visit (lib/practice.ts testData), so the page is never cached, nor indexed.
const noStore = { 'Cache-Control': 'private, no-store' };
export function headers() { return noStore; }
export const handle = { noindex: true };
export const loader = ({ params }: Route.LoaderArgs) => data(testData(CLOUD_BOOK, params, getCloudTestPool()), { headers: noStore });

export default function CloudTest({ loaderData }: Route.ComponentProps) {
  return <PracticeTest book={CLOUD_BOOK} {...loaderData} />;
}
