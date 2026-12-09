export const articleLocales = ['ja', 'en'] as const;
export type ArticleLocale = typeof articleLocales[number];
export function isArticleLocale(value: string | undefined): value is ArticleLocale {
  return value === 'ja' || value === 'en';
}
export interface ArticleSummary {
  id: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  minutes: number;
  type: string;
  order: number;
}
export interface Article extends ArticleSummary {
  html: string;
  headings: { id: string; text: string }[];
  text: string;
  sources?: { title: string; url: string }[];
}

export interface SearchEntry {
  id: string;
  title: string;
  category: string;
  text: string;
}
