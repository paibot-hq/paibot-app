import PracticeItemPage from '../../../components/practice/item-page';
import { itemData } from '../../../lib/practice';
import LabTerminal from '../terminal';
import { LINUX_BOOK } from './catalog';
import { getLinuxLabs, getLinuxLesson } from './lessons';
import { getPlayableLinuxSets } from './problems';
import type { Route } from './+types/item';

// /infra/linux/<unit>/<item>: the lesson, whose steps open terminals (../terminal.tsx) named "<unit>/<item>:<name>" in the item's
// labs, then a longer lab to do with one's own hands, then the practice sets.
export const loader = async ({ params }: Route.LoaderArgs) => {
  const [lesson, labs] = await Promise.all([getLinuxLesson(params.unit, params.item), getLinuxLabs(params.unit, params.item)]);
  return { ...itemData(LINUX_BOOK, params, getPlayableLinuxSets(), () => lesson), labs: lesson && labs };
};

export default function LinuxItem({ loaderData: { labs, ...item } }: Route.ComponentProps) {
  const renderDemo = (id: string) => { const lab = labs?.demos[id.split(':')[1]]; return lab ? <LabTerminal lab={lab} /> : null; };
  const drill = labs?.drill && { label: '実技', node: <LabTerminal lab={labs.drill} mark={{ book: LINUX_BOOK.messages, key: `${item.unit}/${item.item}/drill` }} /> };
  return <PracticeItemPage key={`${item.unit}/${item.item}`} book={LINUX_BOOK} {...item} renderDemo={renderDemo} drill={drill || undefined} />;
}
