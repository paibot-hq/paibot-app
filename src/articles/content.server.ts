import articles from 'virtual:technical-articles';
import { categories } from './resources';
import type { Article, ArticleLocale, ArticleSummary } from './types';

export const articlesByLocale = articles;

export function summary({ id, title, description, category, tags, minutes, type, order }: Article): ArticleSummary {
  return { id, title, description, category, tags, minutes, type, order };
}

export const indexableArticlePaths = [
  '/articles/', '/articles/guides/', '/articles/about/',
  ...categories.map(category => `/articles/category/${category.id}/`),
  ...articles.ja.map(article => `/articles/${article.id}/`),
];

export function searchIndex(locale: ArticleLocale) {
  return articles[locale].map(article => ({
    id: article.id,
    title: article.title,
    category: categories.find(category => category.id === article.category)?.short ?? article.category,
    text: [
      article.title, article.description, ...article.tags,
      categories.find(category => category.id === article.category)?.name[locale], article.text,
    ].join(' ').normalize('NFKC').toLowerCase(),
  }));
}
