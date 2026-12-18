import { data } from 'react-router';
import PracticeTest from '../../components/practice/test';
import { testData } from '../../lib/practice';
import { AI_DS_BOOK } from './catalog';
import { localizeAiDsTest } from './i18n.server';
import { getAiDsTestPool } from './problems';
import type { Route } from './+types/test';

// /ai-ds/test/<all|exam>: problems drawn anew on every visit (lib/practice.ts testData), so the page is never cached, nor indexed.
const noStore = { 'Cache-Control': 'private, no-store' };
export function headers() { return noStore; }
export const handle = { noindex: true };
export async function loader({ params }: Route.LoaderArgs) {
  const test = testData(AI_DS_BOOK, params, getAiDsTestPool());
  return data({ ...test, problems: await localizeAiDsTest(params.locale, test.problems) }, { headers: noStore });
}

export default function AiDsTest({ loaderData }: Route.ComponentProps) {
  return <PracticeTest book={AI_DS_BOOK} {...loaderData} />;
}
