declare module 'virtual:technical-articles' {
  const articles: Record<import('./types').ArticleLocale, import('./types').Article[]>;
  export default articles;
}
