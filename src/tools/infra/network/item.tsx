import PracticeItemPage from '../../../components/practice/item-page';
import { itemData } from '../../../lib/practice';
import NetConsole from '../net/console';
import SubnetDrill from '../net/drill-view';
import { NETWORK_BOOK } from './catalog';
import { getNetworkLabs, getNetworkLesson } from './lessons';
import { getPlayableNetworkSets } from './problems';
import type { Route } from './+types/item';

// /infra/network/<unit>/<item>: the lesson, whose steps open labs on the practice network (../net/console.tsx) or drills
// (../net/drill-view.tsx) named "<unit>/<item>:<name>" in the item's labs, then a longer lab, then the practice sets.
export const loader = async ({ params }: Route.LoaderArgs) => {
  const [lesson, labs] = await Promise.all([getNetworkLesson(params.unit, params.item), getNetworkLabs(params.unit, params.item)]);
  return { ...itemData(NETWORK_BOOK, params, getPlayableNetworkSets(), () => lesson), labs: lesson && labs };
};

export default function NetworkItem({ loaderData: { labs, ...item } }: Route.ComponentProps) {
  const renderDemo = (id: string) => {
    const name = id.split(':')[1], lab = labs?.demos[name], kinds = labs?.drills?.[name];
    return lab ? <NetConsole lab={lab} topologies={labs?.topologies} /> : kinds ? <SubnetDrill kinds={kinds} /> : null;
  };
  const drill = labs?.drill && { label: '実技', node: <NetConsole lab={labs.drill} topologies={labs.topologies} mark={{ book: NETWORK_BOOK.messages, key: `${item.unit}/${item.item}/drill` }} /> };
  return <PracticeItemPage key={`${item.unit}/${item.item}`} book={NETWORK_BOOK} {...item} renderDemo={renderDemo} drill={drill || undefined} />;
}
