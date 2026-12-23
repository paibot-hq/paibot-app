import PracticeItemPage from '../../../components/practice/item-page';
import { itemData } from '../../../lib/practice';
import LabTerminal from '../terminal';
import { CONTAINERS_BOOK } from './catalog';
import { getContainersLabs, getContainersLesson } from './lessons';
import { getPlayableContainersSets } from './problems';
import type { Route } from './+types/item';

// /infra/containers/<unit>/<item>: the lesson, whose steps open terminals (../terminal.tsx) named "<unit>/<item>:<name>" in the item's
// labs, then a longer lab to do with one's own hands, then the practice sets.
export const loader = async ({ params }: Route.LoaderArgs) => {
  const [lesson, labs] = await Promise.all([getContainersLesson(params.unit, params.item), getContainersLabs(params.unit, params.item)]);
  return { ...itemData(CONTAINERS_BOOK, params, getPlayableContainersSets(), () => lesson), labs: lesson && labs };
};

export default function ContainersItem({ loaderData: { labs, ...item } }: Route.ComponentProps) {
  const renderDemo = (id: string) => { const lab = labs?.demos[id.split(':')[1]]; return lab ? <LabTerminal lab={lab} /> : null; };
  const drill = labs?.drill && { label: '実技', node: <LabTerminal lab={labs.drill} mark={{ book: CONTAINERS_BOOK.messages, key: `${item.unit}/${item.item}/drill` }} /> };
  return <PracticeItemPage key={`${item.unit}/${item.item}`} book={CONTAINERS_BOOK} {...item} renderDemo={renderDemo} drill={drill || undefined} />;
}
