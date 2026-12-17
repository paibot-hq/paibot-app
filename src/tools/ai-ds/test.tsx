import { data } from 'react-router';
import PracticeTest from '../../components/practice/test';
import { testData } from '../../lib/practice';
import { AI_DS_BOOK } from './catalog';
import { getAiDsTestPool } from './problems';
import type { Route } from './+types/test';

// /ai-ds/test/<all|exam>: problems drawn anew on every visit (lib/practice.ts testData), so the page is never cached, nor indexed.
const noStore = { 'Cache-Control': 'private, no-store' };
export function headers() { return noStore; }
export const handle = { noindex: true };
export const loader = ({ params }: Route.LoaderArgs) => data(testData(AI_DS_BOOK, params, getAiDsTestPool()), { headers: noStore });

export default function AiDsTest({ loaderData }: Route.ComponentProps) {
  return <PracticeTest book={AI_DS_BOOK} {...loaderData} />;
}
