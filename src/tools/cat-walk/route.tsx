import CatWalk from './cat-walk';
import PublicHead from '../../components/public-head';
import { useLocale, useTranslations } from 'use-intl';

export default function Page() {
  const t = useTranslations('App');
  const locale = useLocale();
  return <><PublicHead locale={locale} path="/cat-walk" title={`${t('catWalk.title')} | PAIBOT.app`} description={t('catWalk.description')} /><CatWalk /></>;
}
