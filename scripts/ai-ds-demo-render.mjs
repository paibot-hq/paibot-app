// Renders every demo of the AI・DS lessons (src/tools/ai-ds/lessons.json, steps[].demo.id) to HTML in a language, as the
// page would on first load, and reports text left in Japanese: any kana or kanji in English, any kana in Chinese.
//
//   node scripts/ai-ds-demo-render.mjs <en|zh|ja> [unit] [--show]
//
// It checks the first render only (not what a click or a slider shows), so a demo's text helpers also need their tests.
// Builds a throwaway bundle with esbuild under node_modules/.cache; changes nothing in the repository.
import { build } from 'esbuild';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [locale = 'en', unitArg] = process.argv.slice(2).filter(Boolean);
const unit = unitArg?.startsWith('--') ? undefined : unitArg;
const show = process.argv.includes('--show');

const lessons = JSON.parse(readFileSync(join(root, 'src/tools/ai-ds/lessons.json'), 'utf8'));
const ids = [...new Set(Object.entries(lessons)
  .filter(([key]) => !unit || key.startsWith(`${unit}/`))
  .flatMap(([, lesson]) => lesson.steps.map(step => step.demo?.id).filter(Boolean)))];

const files = new Map();
for (const id of ids) {
  const m = /^([a-z0-9-]+)\/([a-z0-9-]+):([a-z0-9:-]+)$/.exec(id);
  if (m) files.set(`./lesson-demos/${m[1]}/${m[2]}.tsx`, true);
}
const fileList = [...files.keys()];
const entry = `
import { renderToString } from 'react-dom/server';
import { createElement } from 'react';
import { IntlProvider } from 'use-intl';
import { renderSiteDemo } from './item-demos';
import { DemoLangContext } from './demos/shared';
${fileList.map((file, i) => `import * as m${i} from '${file.replace('.tsx', '')}';`).join('\n')}
const modules = { ${fileList.map((file, i) => `'${file}': m${i}`).join(', ')} };
export function render(locale, messages, id) {
  let node;
  if (id.startsWith('site:')) node = renderSiteDemo(id.slice(5));
  else {
    const m = /^([a-z0-9-]+)\\/([a-z0-9-]+):([a-z0-9:-]+)$/.exec(id);
    const Demo = modules['./lesson-demos/' + m[1] + '/' + m[2] + '.tsx']?.demos?.[m[3]];
    if (!Demo) return null;
    node = createElement(Demo, { id });
  }
  return renderToString(createElement(IntlProvider, { locale, messages, timeZone: 'Asia/Tokyo', onError: () => {} },
    createElement(DemoLangContext.Provider, { value: locale }, node)));
}`;
// Inside node_modules so that the bundle's bare imports (react, use-intl, …) resolve to the repository's packages.
const dir = join(root, 'node_modules/.cache', `aids-demo-render-${process.pid}`);
try {
  const entryPath = join(root, 'src/tools/ai-ds', `.render-entry-${process.pid}.tsx`);
  writeFileSync(entryPath, entry);
  try {
    await build({
      entryPoints: [entryPath], bundle: true, platform: 'node', format: 'esm', outdir: dir, jsx: 'automatic',
      loader: { '.css': 'local-css', '.svg': 'dataurl', '.png': 'dataurl' }, logLevel: 'error',
      define: { 'import.meta.env.DEV': 'false', 'import.meta.env.SSR': 'true' },
      external: ['react', 'react-dom', 'use-intl', 'katex'], nodePaths: [join(root, 'node_modules')],
    });
  } finally { rmSync(entryPath, { force: true }); }
  const out = join(dir, `.render-entry-${process.pid}.js`);
  const mod = await import(pathToFileURL(out).href);
  const messages = JSON.parse(readFileSync(join(root, `messages/${locale}.json`), 'utf8'));
  const bad = locale === 'en' ? /[\u3040-\u30ff\u3400-\u9fff\uff01-\uff5e]+/g : locale === 'zh' ? /[\u3040-\u30ff]+/g : null;
  let problems = 0;
  const dump = {};
  for (const id of ids) {
    let html;
    try { html = mod.render(locale, messages, id); }
    catch (error) { problems++; console.log(`ERROR ${id}: render failed: ${error.message.split('\n')[0]}`); continue; }
    if (html === null) { console.log(`skip  ${id}: no such demo`); continue; }
    dump[id] = html;
    const text = html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ');
    const attrs = [...html.matchAll(/(?:aria-label|title|alt|placeholder)="([^"]*)"/g)].map(m => m[1]).join(' ');
    const found = bad ? [...new Set([...(text + ' ' + attrs).matchAll(bad)].map(m => m[0]))] : [];
    if (found.length) { problems++; console.log(`JA    ${id}: ${found.slice(0, 12).join(' | ')}${found.length > 12 ? ` … (+${found.length - 12})` : ''}`); }
    else if (show) console.log(`ok    ${id}`);
  }
  // AIDS_DUMP=<file> writes every demo's HTML, to compare two versions' renders.
  if (process.env.AIDS_DUMP) writeFileSync(process.env.AIDS_DUMP, JSON.stringify(dump));
  console.log(`${locale}${unit ? `/${unit}` : ''}: ${ids.length} demos, ${problems} with problems`);
  process.exitCode = problems ? 1 : 0;
} finally { rmSync(dir, { recursive: true, force: true }); }
