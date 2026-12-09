import type { ArticleLocale } from './types';
type Localized = Record<ArticleLocale, string>;
export const categories: { id: string; icon: string; short: string; name: Localized }[];
export const guides: { icon: string; title: Localized; description: Localized; ids: string[] }[];
export const resources: { name: string; mark: string; url: string; label: Localized; description: Localized }[];
