import PracticeItemPage from '../../components/practice/item-page';
import { itemData } from '../../lib/practice';
import { CS_BOOK } from './catalog';
import CsLessonDemo from './lesson-demos';
import { getCsLesson } from './lessons';
import { getPlayableCsSets } from './problems';
import type { Route } from './+types/item';

const renderDemo = (id: string) => <CsLessonDemo id={id} />;

// /cs/<unit>/<item>: the item's lesson and practice sets (components/practice/item-page.tsx); the lesson's steps draw their
// demos (./lesson-demos).
export const loader = async ({ params }: Route.LoaderArgs) => {
  const lesson = await getCsLesson(params.unit, params.item);
  return itemData(CS_BOOK, params, getPlayableCsSets(), () => lesson);
};

export default function CsItem({ loaderData }: Route.ComponentProps) {
  return <PracticeItemPage book={CS_BOOK} {...loaderData} renderDemo={renderDemo} />;
}
