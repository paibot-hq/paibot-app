import { existsSync } from 'node:fs';
import { index, route, type RouteConfig } from '@react-router/dev/routes';
import { APP_CATALOG } from './lib/app-catalog';
import { HOME_SECTIONS } from './lib/home-sections';
import { publicPaths } from './lib/seo';

// A tool is a folder: src/tools/<slug>/route.tsx serves the catalog entry's
// href, so adding one needs no edit here. Tools whose page lives elsewhere
// (math's set pages, the diary) are routed explicitly below.
const toolRoutes = APP_CATALOG
  .filter(app => app.href && existsSync(new URL(`./tools/${app.slug}/route.tsx`, import.meta.url)))
  .map(app => route(app.href!.slice(1), `tools/${app.slug}/route.tsx`));
export default [
  index('routes/redirect.ts'),
  ...[...publicPaths.filter(path => path !== '').map(path => path.slice(1)), 'articles', 'diary', 'profile', 'legal/commerce', 'sign-in/*', 'sign-up/*']
    .map(path => route(path, 'routes/redirect.ts', { id: `locale-redirect/${path}` })),
  route('api/quiz', 'routes/api.quiz.ts'),
  route('api/govfaq/embed', 'routes/api.govfaq.embed.ts'),
  route('api/govfaq/answer', 'routes/api.govfaq.answer.ts'),
  route('api/ip', 'routes/api.ip.ts'),
  route('api/view', 'routes/api.view.ts'),
  route('sitemap.xml', 'routes/sitemap.ts'),
  route('robots.txt', 'routes/robots.ts'),
  route(':locale', 'routes/locale.tsx', [
    index('routes/home.tsx'),
    ...HOME_SECTIONS.map(section => route(section, 'routes/section-directory.tsx', { id: `sections/${section}` })),
    route('articles/search.json', 'routes/article-search.ts'),
    route('articles/*', 'routes/articles.tsx'),
    route('diary', 'routes/diary.tsx'),
    route('profile', 'routes/profile.tsx'),
    route('math', 'routes/math.tsx'),
    route('math/units', 'routes/math-redirect.ts', { id: 'math-redirect/units' }),
    route('math/level/:stage', 'routes/math-redirect.ts', { id: 'math-redirect/level' }),
    route('math/test', 'routes/math-tests.tsx'),
    route('math/test/placement', 'routes/math-placement.tsx'),
    route('math/test/:test', 'routes/math-test.tsx'),
    route('math/:unit', 'routes/math-unit.tsx'),
    route('math/:unit/:item', 'routes/math-item.tsx'),
    route('math/:unit/:item/:set', 'routes/math-quiz.tsx'),
    // AI and data science practice (src/tools/ai-ds/catalog.ts): its top page is the catalog entry's route; its other pages are here.
    route('ai-ds/test', 'tools/ai-ds/tests.tsx'),
    route('ai-ds/test/:test', 'tools/ai-ds/test.tsx'),
    route('ai-ds/:unit/:item', 'tools/ai-ds/item.tsx'),
    route('ai-ds/:unit/:item/:set', 'tools/ai-ds/set.tsx'),
    // Computer science practice, the same (src/tools/cs/catalog.ts).
    route('cs', 'tools/cs/route.tsx'),
    route('cs/:unit/:item', 'tools/cs/item.tsx'),
    route('cs/:unit/:item/:set', 'tools/cs/set.tsx'),
    // Linux (src/tools/infra/linux/catalog.ts), the same.
    route('infra/linux', 'tools/infra/linux/route.tsx'),
    route('infra/linux/test', 'tools/infra/linux/tests.tsx'),
    route('infra/linux/test/:test', 'tools/infra/linux/test.tsx'),
    route('infra/linux/:unit/:item', 'tools/infra/linux/item.tsx'),
    route('infra/linux/:unit/:item/:set', 'tools/infra/linux/set.tsx'),
    // Networks (src/tools/infra/network/catalog.ts), and a drill of subnet questions.
    route('infra/network', 'tools/infra/network/route.tsx'),
    route('infra/network/drill', 'tools/infra/network/drill.tsx'),
    route('infra/network/test', 'tools/infra/network/tests.tsx'),
    route('infra/network/test/:test', 'tools/infra/network/test.tsx'),
    route('infra/network/:unit/:item', 'tools/infra/network/item.tsx'),
    route('infra/network/:unit/:item/:set', 'tools/infra/network/set.tsx'),
    // The cloud (src/tools/infra/cloud/catalog.ts), the same.
    route('infra/cloud', 'tools/infra/cloud/route.tsx'),
    route('infra/cloud/test', 'tools/infra/cloud/tests.tsx'),
    route('infra/cloud/test/:test', 'tools/infra/cloud/test.tsx'),
    route('infra/cloud/exam/:exam', 'tools/infra/cloud/exam/exam.tsx'),
    route('infra/cloud/:unit/:item', 'tools/infra/cloud/item.tsx'),
    route('infra/cloud/:unit/:item/:set', 'tools/infra/cloud/set.tsx'),
    // Containers and Kubernetes (src/tools/infra/containers/catalog.ts), the same.
    route('infra/containers', 'tools/infra/containers/route.tsx'),
    route('infra/containers/test', 'tools/infra/containers/tests.tsx'),
    route('infra/containers/test/:test', 'tools/infra/containers/test.tsx'),
    route('infra/containers/exam/cka', 'tools/infra/containers/exam/cka.tsx'),
    route('infra/containers/exam/:exam', 'tools/infra/containers/exam/exam.tsx'),
    route('infra/containers/:unit/:item', 'tools/infra/containers/item.tsx'),
    route('infra/containers/:unit/:item/:set', 'tools/infra/containers/set.tsx'),
    // Workshops (src/tools/workshop/catalog.ts): a trial, not in the app catalog either.
    route('workshop', 'tools/workshop/home.tsx'),
    route('workshop/:workshop', 'tools/workshop/route.tsx'),
    route('workshop/:workshop/:session', 'tools/workshop/session.tsx'),
    route('favorites', 'routes/favorites.ts'),
    route('apps', 'routes/apps.tsx'),
    route('daily', 'routes/site-redirect.ts', { id: 'site-redirect/daily' }),
    route('game', 'routes/site-redirect.ts', { id: 'site-redirect/game' }),
    route('utility', 'routes/site-redirect.ts', { id: 'site-redirect/utility' }),
    route('study', 'routes/site-redirect.ts', { id: 'site-redirect/study' }),
    route('dev', 'routes/site-redirect.ts', { id: 'site-redirect/dev' }),
    route('network', 'routes/site-redirect.ts', { id: 'site-redirect/network' }),
    route('about', 'routes/about.tsx'),
    route('ranking', 'routes/ranking.tsx'),
    route('legal/terms', 'routes/legal-terms.tsx'),
    route('legal/privacy', 'routes/legal-privacy.tsx'),
    route('legal/commerce', 'routes/legal-commerce.tsx'),
    ...toolRoutes,
    route('sign-in/*', 'routes/sign-in.tsx'),
    route('sign-up/*', 'routes/sign-up.tsx'),
    route('*', 'routes/not-found.tsx'),
  ]),
] satisfies RouteConfig;
