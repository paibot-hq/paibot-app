import PracticeItemPage from '../../../components/practice/item-page';
import { itemData } from '../../../lib/practice';
import CloudLabView from './lab/view';
import { CLOUD_BOOK } from './catalog';
import { getCloudLabs, getCloudLesson } from './lessons';
import { getPlayableCloudSets } from './problems';
import type { Route } from './+types/item';

// /infra/cloud/<unit>/<item>: the lesson, whose steps open labs (./lab/view.tsx) named "<unit>/<item>:<name>" in the item's labs, then a
// longer lab, then the practice sets.
export const loader = async ({ params }: Route.LoaderArgs) => {
  const [lesson, labs] = await Promise.all([getCloudLesson(params.unit, params.item), getCloudLabs(params.unit, params.item)]);
  return { ...itemData(CLOUD_BOOK, params, getPlayableCloudSets(), () => lesson), labs: lesson && labs };
};

export default function CloudItem({ loaderData: { labs, ...item } }: Route.ComponentProps) {
  const renderDemo = (id: string) => { const lab = labs?.demos[id.split(':')[1]]; return lab ? <CloudLabView lab={lab} /> : null; };
  const drill = labs?.drill && { label: '実技', node: <CloudLabView lab={labs.drill} mark={{ book: CLOUD_BOOK.messages, key: `${item.unit}/${item.item}/drill` }} /> };
  return <PracticeItemPage key={`${item.unit}/${item.item}`} book={CLOUD_BOOK} {...item} renderDemo={renderDemo} drill={drill || undefined} />;
}
