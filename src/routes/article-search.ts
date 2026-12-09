import { isArticleLocale } from '../articles/types';
import { searchIndex } from '../articles/content.server';
import type { Route } from './+types/article-search';

export function loader({ params }: Route.LoaderArgs) {
  if (!isArticleLocale(params.locale)) throw new Response('Not found', { status: 404 });
  return Response.json(searchIndex(params.locale), { headers: { 'X-Robots-Tag': 'noindex' } });
}
