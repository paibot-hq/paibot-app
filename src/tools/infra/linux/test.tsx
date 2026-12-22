import { data } from 'react-router';
import PracticeTest from '../../../components/practice/test';
import { testData } from '../../../lib/practice';
import { LINUX_BOOK } from './catalog';
import { getLinuxTestPool } from './problems';
import type { Route } from './+types/test';

// /infra/linux/test/<all|exam>: problems drawn anew on every visit (lib/practice.ts testData), so the page is never cached, nor indexed.
const noStore = { 'Cache-Control': 'private, no-store' };
export function headers() { return noStore; }
export const handle = { noindex: true };
export const loader = ({ params }: Route.LoaderArgs) => data(testData(LINUX_BOOK, params, getLinuxTestPool()), { headers: noStore });

export default function LinuxTest({ loaderData }: Route.ComponentProps) {
  return <PracticeTest book={LINUX_BOOK} {...loaderData} />;
}
