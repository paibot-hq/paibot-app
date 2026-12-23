import { useLocale, useTranslations } from 'use-intl';
import ToolLayout from '../../components/tool-layout';
import styles from './cat-walk.module.css';

// The game itself is a page of its own (public/cat-walk/game.html, plain ES modules drawn with WebGL): it fills the whole
// screen, and none of it is downloaded until it is opened from here. How to add something to play is in
// public/cat-walk/js/modes.js.
export default function CatWalk() {
  const t = useTranslations('App.catWalk');
  const locale = useLocale();
  return (
    <ToolLayout title={t('title')}>
      <p className={styles.lead}>{t('intro')}</p>
      <a className={styles.stage} href={`/cat-walk/game.html?lang=${locale}`} data-cat-walk="open">
        <img src="/cat-walk/poster.webp" width={1280} height={720} alt={t('posterAlt')} />
        <span className={styles.start}>{t('open')}</span>
      </a>
      <p className={styles.note}>{t('size')}</p>
      <ul className={styles.howto}>
        <li>{t('howWalk')}</li>
        <li>{t('howJump')}</li>
        <li>{t('howRest')}</li>
      </ul>
    </ToolLayout>
  );
}
