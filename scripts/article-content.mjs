import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import matter from 'gray-matter';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkRehype from 'remark-rehype';
import rehypeRaw from 'rehype-raw';
import rehypeKatex from 'rehype-katex';
import rehypeSlug from 'rehype-slug';
import rehypeStringify from 'rehype-stringify';
import { codeBlock, wrapTables } from './article-markdown.mjs';

const moduleId = 'virtual:technical-articles';
const resolvedId = '\0' + moduleId;
const reservedIds = new Set(['about', 'guides', 'tools', 'saved', 'category']);

function articleHeadings() {
  const text = node => node.type === 'text' ? node.value : (node.children ?? []).map(text).join('');
  return (tree, file) => {
    file.data.headings = tree.children
      .filter(node => node.type === 'element' && node.tagName === 'h2' && node.properties.id)
      .map(node => ({ id: node.properties.id, text: text(node) }));
  };
}

export function articleContent() {
  let root;
  const processor = unified().use(remarkParse).use(remarkGfm).use(remarkMath).use(codeBlock)
    .use(remarkRehype, { allowDangerousHtml: true }).use(rehypeRaw)
    .use(rehypeSlug).use(articleHeadings).use(rehypeKatex).use(wrapTables).use(rehypeStringify);
  return {
    name: 'technical-articles',
    configResolved(config) { root = config.root; },
    resolveId(id) { return id === moduleId ? resolvedId : undefined; },
    async load(id) {
      if (id !== resolvedId) return;
      const result = {};
      for (const locale of ['ja', 'en']) {
        const dir = join(root, 'src/articles/content', locale);
        this.addWatchFile(dir);
        const items = [];
        for (const name of readdirSync(dir).filter(name => name.endsWith('.md')).sort()) {
          const slug = name.slice(0, -3);
          if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || reservedIds.has(slug)) {
            throw new Error(`Invalid technical article slug: ${locale}/${slug}`);
          }
          const file = join(dir, name);
          this.addWatchFile(file);
          const { data, content } = matter(readFileSync(file, 'utf8'));
          if (typeof data.publishedOn !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data.publishedOn)) {
            throw new Error(`Specify the publication date as YYYY-MM-DD for ${locale}/${slug}`);
          }
          const rendered = await processor.process({ path: file, value: content });
          items.push({
            ...data,
            id: slug,
            html: String(rendered),
            headings: rendered.data.headings,
            text: content.replace(/\\(.)/g, '$1'),
          });
        }
        result[locale] = items.sort((a, b) => b.publishedOn.localeCompare(a.publishedOn) || b.order - a.order);
      }
      const english = new Set(result.en.map(item => item.id));
      if (result.ja.length !== english.size || result.ja.some(item => !english.has(item.id))) {
        throw new Error('Technical articles must be published in both Japanese and English.');
      }
      return `export default ${JSON.stringify(result)};`;
    },
  };
}
