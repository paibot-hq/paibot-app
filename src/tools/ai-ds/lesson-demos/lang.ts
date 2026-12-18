import { useLocale } from 'use-intl';

// The language of a demo's text: the page's, as the lessons (../i18n.server.ts); math's demos do the same. A demo keeps its text
// as { ja, en, zh } and reads it with useLang(); a text helper outside a component takes the Lang as an argument ('ja' by default).
export type Lang = 'ja' | 'en' | 'zh';
export const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
