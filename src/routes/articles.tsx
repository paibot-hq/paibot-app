import { useState } from 'react';
import { redirect, useFetcher } from 'react-router';
import PublicHead from '../components/public-head';
import { Link } from '../i18n/navigation';
import { articlesByLocale, summary } from '../articles/content.server';
import { categories, guides, resources } from '../articles/resources';
import { isArticleLocale, type ArticleLocale, type ArticleSummary } from '../articles/types';
import { ArticleBody, useSavedArticles } from '../articles/reader';
import type { SearchEntry } from '../articles/types';
import type { Route } from './+types/articles';
import 'katex/dist/katex.min.css';
import '../articles/articles.css';

type ArticleSection = 'guides' | 'about' | 'saved';

const text = {
  ja: {
    title: '技術記事', description: '開発、インフラ、コンピューター科学、AIの技術記事。',
    guides: '学習ガイド', resources: '公式資料', list: '記事一覧', about: '編集方針', saved: '保存した記事',
    search: '記事のタイトルや本文を検索', none: '表示する記事がありません。',
    save: '保存する', remove: '保存を解除', storageError: 'ブラウザに保存できませんでした。',
    sources: '参考資料', contents: '目次', minutes: '分', related: '関連記事',
    aboutText: '記事の作成には生成AIを使っています。参照した資料は記事末尾に掲載します。',
  },
  en: {
    title: 'Tech articles', description: 'Articles on software development, infrastructure, computer science, and AI.',
    guides: 'Learning guides', resources: 'Official documentation', list: 'Article list', about: 'Editorial policy', saved: 'Saved articles',
    search: 'Search article titles and text', none: 'No articles to display.',
    save: 'Save article', remove: 'Remove from saved', storageError: 'Could not save in this browser.',
    sources: 'References', contents: 'Contents', minutes: ' min', related: 'Related articles',
    aboutText: 'We use generative AI to help write the articles. References appear at the end of each article.',
  },
};

export function loader({ params, request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const slug = (params['*'] || '').replace(/\/$/, '');
  const path = slug ? `/articles/${slug}/` : '/articles/';
  const locale = params.locale === 'zh' ? 'ja' : params.locale;
  if (!isArticleLocale(locale)) throw new Response('Not found', { status: 404 });
  if (slug === 'tools') return redirect(`/${locale}/tools${url.search}`, 301);
  const items = articlesByLocale[locale];
  const category = categories.find(item => slug === `category/${item.id}`);
  const article = items.find(item => item.id === slug);
  const section: ArticleSection | null = slug === 'guides' || slug === 'about' || slug === 'saved' ? slug : null;
  if (slug && !section && !category && !article) throw new Response('Not found', { status: 404 });
  if (params.locale === 'zh') return redirect(`/${locale}${path}${url.search}`, 302);
  if (article) {
    const related = items.filter(item => item.id !== article.id);
    related.sort((a, b) => Number(b.category === article.category) - Number(a.category === article.category));
    return { kind: 'article' as const, locale, path, article, related: related.slice(0, 2).map(summary) };
  }
  return {
    kind: 'section' as const, locale, path, section, category: category?.id ?? null,
    pageIndexable: section !== 'saved',
    items: (category ? items.filter(item => item.category === category.id) : items).map(summary),
  };
}

function ArticleList({ locale, items }: { locale: ArticleLocale; items: ArticleSummary[] }) {
  if (items.length === 0) return <p role="status">{text[locale].none}</p>;
  return <ul className="article-list">
    {items.map(item => <li key={item.id}>
      <Link href={`/articles/${item.id}/`}>
        <strong>{item.title}</strong>
        <span>{item.description}</span>
        <small>{categories.find(category => category.id === item.category)?.name[locale]} · {item.minutes}{text[locale].minutes}</small>
      </Link>
    </li>)}
  </ul>;
}

function ArticleFeed({ locale, items }: { locale: ArticleLocale; items: ArticleSummary[] }) {
  const words = text[locale];
  const [query, setQuery] = useState('');
  const search = useFetcher<SearchEntry[]>();
  const terms = query.normalize('NFKC').toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matchedIds = new Set(search.data?.filter(item => terms.every(term => item.text.includes(term))).map(item => item.id));
  const filtered = terms.length ? items.filter(item => matchedIds.has(item.id)
    || terms.every(term => [item.title, item.description, ...item.tags].join(' ').normalize('NFKC').toLowerCase().includes(term))) : items;
  return <>
    <label className="article-search">
      {words.search}
      <input type="search" value={query} onChange={event => {
        setQuery(event.currentTarget.value);
        if (event.currentTarget.value.trim() && !search.data && search.state === 'idle') {
          void search.load(`/${locale}/articles/search.json`);
        }
      }} />
    </label>
    <ArticleList locale={locale} items={filtered} />
  </>;
}

function SavedArticles({ locale, items }: { locale: ArticleLocale; items: ArticleSummary[] }) {
  const { saved, ready, storageError } = useSavedArticles();
  return <>
    {storageError && <p role="status">{text[locale].storageError}</p>}
    {ready && <ArticleList locale={locale} items={items.filter(item => saved.includes(item.id))} />}
  </>;
}

function SaveArticle({ locale, id }: { locale: ArticleLocale; id: string }) {
  const words = text[locale];
  const { saved, ready, storageError, toggle } = useSavedArticles();
  return <>
    <button type="button" disabled={!ready} aria-pressed={saved.includes(id)} onClick={() => toggle(id)}>
      {saved.includes(id) ? words.remove : words.save}
    </button>
    {storageError && <span role="status">{words.storageError}</span>}
  </>;
}

export default function Articles({ loaderData }: Route.ComponentProps) {
  const { locale, path } = loaderData;
  const words = text[locale];
  const title = loaderData.kind === 'article' ? loaderData.article.title
    : loaderData.section ? words[loaderData.section as ArticleSection] : categories.find(item => item.id === loaderData.category)?.name[locale] ?? words.title;
  const description = loaderData.kind === 'article' ? loaderData.article.description : words.description;

  return <main className="section technical-articles">
    <PublicHead locale={locale} path={path} title={`${title} | PAIBOT.app`} description={description} />
    {loaderData.kind === 'section' && <>
      <h1>{title}</h1>
      <nav aria-label={words.title} className="article-nav">
        {path !== '/articles/' && <Link href="/articles/">{words.list}</Link>}
        {(['guides', 'saved', 'about'] as const).filter(section => !path.endsWith(`/${section}/`)).map(section =>
          <Link key={section} href={`/articles/${section}/`} aria-current={path.endsWith(`/${section}/`) ? 'page' : undefined}>{words[section]}</Link>)}
      </nav>
    </>}
    {loaderData.kind === 'article' ? <article className="article-reader">
      <Link className="article-back" href="/articles/">{words.list}</Link>
      <header>
        <h1>{title}</h1>
        <div className="article-byline">
          <span>{loaderData.article.type} · {loaderData.article.minutes}{words.minutes}</span>
          <SaveArticle key={loaderData.article.id} id={loaderData.article.id} locale={locale} />
        </div>
      </header>
      {loaderData.article.headings.length > 0 && <details className="article-contents">
        <summary>{words.contents}</summary>
        <ol>{loaderData.article.headings.map(heading => <li key={heading.id}><a href={`#${heading.id}`}>{heading.text}</a></li>)}</ol>
      </details>}
      <ArticleBody html={loaderData.article.html} locale={locale} />
      {!!loaderData.article.sources?.length && <section><h2>{words.sources}</h2><ul>
        {loaderData.article.sources.map(source => <li key={source.url}><a href={source.url}>{source.title}</a></li>)}
      </ul></section>}
      <section><h2>{words.related}</h2><ArticleList locale={locale} items={loaderData.related} /></section>
    </article> : <>
      {loaderData.section === 'about' ? <p>{words.aboutText}</p>
        : loaderData.section === 'guides' ? <>
          {guides.map(guide => <section key={guide.title[locale]}>
            <h2>{guide.title[locale]}</h2><p>{guide.description[locale]}</p>
            <ArticleList locale={locale} items={guide.ids.flatMap(id => loaderData.items.filter(item => item.id === id))} />
          </section>)}
          <section>
            <h2>{words.resources}</h2>
            <ul className="article-list">{resources.map(resource => <li key={resource.url}><a href={resource.url}><strong>{resource.name}</strong><span>{resource.description[locale]}</span></a></li>)}</ul>
          </section>
        </>
        : loaderData.section === 'saved' ? <SavedArticles locale={locale} items={loaderData.items} />
        : <>
          <nav aria-label={locale === 'ja' ? 'カテゴリ' : 'Article categories'} className="article-nav article-categories">
            {categories.map(category => <Link key={category.id} href={`/articles/category/${category.id}/`} aria-current={loaderData.category === category.id ? 'page' : undefined}>{category.name[locale]}</Link>)}
          </nav>
          <ArticleFeed key={locale} locale={locale} items={loaderData.items} />
        </>}
    </>}
  </main>;
}
