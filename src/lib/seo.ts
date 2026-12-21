import { locales, defaultLocale, isLocale, type Locale } from "../i18n/routing.ts";
import { APP_CATALOG, type AppData } from "./app-catalog.ts";
import { HOME_SECTIONS } from "./home-sections.ts";
import { MATH_CATALOG } from "./math-catalog.ts";
import { AI_DS_CATALOG } from "../tools/ai-ds/catalog.ts";
import { articleLocales } from "../articles/types.ts";

// Pure helpers only — no env access here. This module is reachable from
// client-rendered components (via PublicHead), so it must bundle safely for
// the browser. siteOrigin/isIndexable read Workers runtime env and live in
// seo.server.ts instead, which only the root loader may import (see there
// for why: importing "cloudflare:workers" from anything client-reachable
// breaks the client build).

// Every published, non-private app in the catalog is public, so a new tool
// needs no edit here; add only pages outside the catalog below.
// (/legal/commerce is not here: it is noindex, so it is not in the sitemap either.)
const sitePaths = ["", ...HOME_SECTIONS.map(section => `/${section}`), "/apps", "/about", "/ranking", "/legal/terms", "/legal/privacy"];
// The math drills' public pages: each published unit and each of its learning items (a coming-soon unit stays out;
// practice sets are not listed, they are reached from the item).
const mathSetPaths = MATH_CATALOG.filter(unit => unit.status === "published").flatMap(unit => [`/math/${unit.id}`, ...unit.items.map(item => `/math/${unit.id}/${item.id}`)]);
// The AI and data science book's learning items (Japanese only, see pathLocales; the tests are drawn anew and not listed).
const aiDsItemPaths = AI_DS_CATALOG.flatMap(unit => unit.items.map(item => `/ai-ds/${unit.id}/${item.id}`));
export const publicPaths: readonly string[] = [
  ...sitePaths,
  ...(APP_CATALOG as readonly AppData[]).filter(app => app.status === "published" && app.href && !app.private).map(app => app.href!),
  ...mathSetPaths,
  ...aiDsItemPaths,
];

export function localizedUrl(origin: string, locale: Locale, path: string) {
  return `${origin}/${locale}${path}`;
}

// For hreflang and the sitemap.
// The locales a public path is indexed in. A path not served in some locale 404s there, except the AI and data science book's,
// whose English and Chinese pages are served (a translated frame around Japanese text) but kept out of search results.
export const isAiDsPath = (path: string) => path === "/ai-ds" || path.startsWith("/ai-ds/");
export function pathLocales(path: string): readonly Locale[] {
  if (isAiDsPath(path)) return aiDsLocales;
  return path.startsWith("/articles/") ? articleLocales : locales;
}
// The AI and data science book's explanations and problems are in Japanese only (src/tools/ai-ds/catalog.ts).
const aiDsLocales: readonly Locale[] = ["ja"];
// Whether a page shared by several books (src/components/practice) is a public page in this locale, and so takes PublicHead.
export function isPublicPage(locale: string, path: string) {
  return publicPaths.includes(path) && (pathLocales(path) as readonly string[]).includes(locale);
}

// x-default is the Japanese page (or the first locale served), never the locale-less URL. The locale-less URL
// (routes/redirect.ts) sends visitors to their language with a 307, and while hreflang named it as x-default Google took
// it as the canonical page and left every /ja/ page out of the index as its duplicate ("Google chose a different
// canonical than the user", URL Inspection, 2026-12). Pointing x-default at /ja/ leaves one page for that content.
export function languageAlternates(origin: string, path: string): Partial<Record<Locale, string>> & { "x-default": string } {
  const available = pathLocales(path);
  return {
    ...Object.fromEntries(available.map(locale => [locale, localizedUrl(origin, locale, path)])),
    "x-default": localizedUrl(origin, available.includes(defaultLocale) ? defaultLocale : available[0], path),
  };
}

export const ogLocales: Record<Locale, string> = { ja: "ja_JP", en: "en_US", zh: "zh_CN" };

// Strips the /:locale prefix from a pathname to recover the path shape used
// by publicPaths/localizedUrl (e.g. "/ja/json" -> "/json", "/ja" -> "").
export function pathWithoutLocale(pathname: string): string {
  const parts = pathname.split("/");
  if (!isLocale(parts[1])) return pathname;
  const rest = parts.slice(2).join("/");
  return rest ? `/${rest}` : "";
}

// The facts of a tool as schema.org structured data (WebApplication), for search engines. Plain data, no env.
// Its applicationCategory comes from the app's tags: a game, something to learn with, a developer's tool, or otherwise a utility.
export function toolStructuredData(tool: { name: string; description: string; url: string; locale: Locale; tags: readonly string[]; siteName: string; siteUrl: string }) {
  const has = (...tags: string[]) => tags.some(tag => tool.tags.includes(tag));
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: tool.name,
    description: tool.description,
    url: tool.url,
    inLanguage: tool.locale,
    applicationCategory: has("game") ? "GameApplication" : has("learn", "math") ? "EducationalApplication" : has("dev", "network", "ai") ? "DeveloperApplication" : "UtilitiesApplication",
    operatingSystem: "Any",
    browserRequirements: "Requires JavaScript",
    isAccessibleForFree: true,
    isPartOf: { "@type": "WebSite", name: tool.siteName, url: tool.siteUrl },
  };
}
