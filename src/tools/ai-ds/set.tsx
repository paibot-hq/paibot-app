import PracticeSetPage from '../../components/practice/set-page';
import { setData } from '../../lib/practice';
import { AI_DS_BOOK } from './catalog';
import { localizeAiDsSet } from './i18n.server';
import { getAiDsSet } from './problems';
import type { Route } from './+types/set';

// /ai-ds/<unit>/<item>/<set>: a five-problem quiz (components/practice/set-page.tsx), in the page's language where translated.
export async function loader({ params }: Route.LoaderArgs) {
  const set = setData(AI_DS_BOOK, params, getAiDsSet);
  return { ...set, questions: await localizeAiDsSet(params.locale, set.unit, set.questions) };
}

export default function AiDsSet({ loaderData }: Route.ComponentProps) {
  return <PracticeSetPage book={AI_DS_BOOK} {...loaderData} />;
}
