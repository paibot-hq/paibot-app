import RainSounds from './rain-sounds-view';
import PublicHead from '../../components/public-head';
import { useLocale, useTranslations } from 'use-intl';

export default function Page() {
  const t = useTranslations('App');
  const locale = useLocale();
  return (
    <>
      <PublicHead
        locale={locale}
        path="/rain-sounds"
        title={`${t('rainSounds.title')} | PAIBOT.app`}
        description={t('rainSounds.description')}
      />
      <RainSounds />
    </>
  );
}
