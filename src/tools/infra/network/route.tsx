import { useTranslations } from 'use-intl';
import PracticeHome from '../../../components/practice/home';
import { Link } from '../../../i18n/navigation';
import { homeData } from '../../../lib/practice';
import { NETWORK_BOOK } from './catalog';
import { getPlayableNetworkSets } from './problems';
import type { Route } from './+types/route';

// /infra/network: every learning item by unit (components/practice/home.tsx). Not in the app catalog: noindex (../linux/catalog.ts).
export const loader = ({ request }: Route.LoaderArgs) => homeData(NETWORK_BOOK, request, getPlayableNetworkSets());

export default function Network({ loaderData }: Route.ComponentProps) {
  const t = useTranslations('App.infraNetwork');
  return <PracticeHome book={NETWORK_BOOK} {...loaderData}><p><Link href="/infra/network/drill">{t('drill')}</Link></p></PracticeHome>;
}
