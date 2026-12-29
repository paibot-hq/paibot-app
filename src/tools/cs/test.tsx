import { data } from 'react-router';
import PracticeTest from '../../components/practice/test';
import { testData } from '../../lib/practice';
import { CS_BOOK } from './catalog';
import { getCsTestPool } from './problems';
import type { Route } from './+types/test';

// /cs/test/<all|exam>: problems drawn anew on every visit (lib/practice.ts testData), so the page is never cached, nor indexed.
const noStore = { 'Cache-Control': 'private, no-store' };
export function headers() { return noStore; }
export const handle = { noindex: true };
export const loader = ({ params }: Route.LoaderArgs) => data(testData(CS_BOOK, params, getCsTestPool()), { headers: noStore });

export default function CsTest({ loaderData }: Route.ComponentProps) {
  return <PracticeTest book={CS_BOOK} {...loaderData} />;
}
