import PracticeItemPage from '../../../components/practice/item-page';
import { itemData } from '../../../lib/practice';
import CloudLabView from '../cloud/lab/view';
import LabTerminal from '../terminal';
import { CONTAINERS_BOOK } from './catalog';
import { getContainersLabs, getContainersLesson, type ContainersLab } from './lessons';
import { getPlayableContainersSets } from './problems';
import type { Route } from './+types/item';

// /infra/containers/<unit>/<item>: the lesson, whose steps open terminals (../terminal.tsx) named "<unit>/<item>:<name>" in the item's
// labs, then a longer lab to do with one's own hands, then the practice sets.
export const loader = async ({ params }: Route.LoaderArgs) => {
  const [lesson, labs] = await Promise.all([getContainersLesson(params.unit, params.item), getContainersLabs(params.unit, params.item)]);
  return { ...itemData(CONTAINERS_BOOK, params, getPlayableContainersSets(), () => lesson), labs: lesson && labs };
};

// A terminal, or the cloud book's sorting game where there is nothing to type.
const show = (lab: ContainersLab, mark?: { book: string; key: string }) => 'kind' in lab ? <CloudLabView lab={lab} mark={mark} /> : <LabTerminal lab={lab} mark={mark} />;

export default function ContainersItem({ loaderData: { labs, ...item } }: Route.ComponentProps) {
  const renderDemo = (id: string) => { const lab = labs?.demos[id.split(':')[1]]; return lab ? show(lab) : null; };
  const drill = labs?.drill && { label: '実技', node: show(labs.drill, { book: CONTAINERS_BOOK.messages, key: `${item.unit}/${item.item}/drill` }) };
  return <PracticeItemPage key={`${item.unit}/${item.item}`} book={CONTAINERS_BOOK} {...item} renderDemo={renderDemo} drill={drill || undefined} />;
}
