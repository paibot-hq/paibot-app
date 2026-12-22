import { toolOf } from "./tool-ranking.ts";
import { HOME_SECTIONS } from "./home-sections.ts";

// Where visits come from: each entrance from outside the site (the page a browser opened from a search result, another
// site's link, a bookmark or a typed address), counted per day, page and source in D1 (site_entrances) by
// routes/api.view.ts from the same beacon as the tool ranking (lib/view-beacon.ts). Unlike tool_views it covers every
// public page (the top page, articles, lessons, the learn pages) and keeps where the visit came from, so that what was
// done to bring people in can be checked week by week (docs/plans/traffic.md). Only a page, a source and a number:
// nothing about who came. Pure functions, so they are tested without a Worker.

// The site's own pages outside the app catalog (an app's page is found by toolOf).
const SITE_SEGMENTS = new Set<string>([...HOME_SECTIONS, "apps", "about", "ranking", "articles", "math", "ai-ds", "cs", "workshop", "programming", "legal"]);
const PAGE = /^\/(ja|en|zh)((?:\/[a-z0-9][a-z0-9-]{0,63}){0,4})\/?$/;

// The page an entrance landed on, as its path without a trailing slash (/ja, /ja/articles/llm-models), or null when the
// path is not one of this site's public pages. Anyone can POST the endpoint junk, so only known first segments pass.
export function entrancePage(path: string): string | null {
  const m = PAGE.exec(path);
  if (!m) return null;
  const page = `/${m[1]}${m[2]}`;
  const first = m[2].split("/")[1];
  if (first === undefined) return page;
  return SITE_SEGMENTS.has(first) || toolOf(page) ? page : null;
}

// Search engines, social sites and AI assistants by the host of the referrer; the first rule a host matches wins, so
// Gemini comes before Google. A host none of them matches is kept as itself (www. dropped), a missing referrer is
// "direct" (a bookmark, a typed address, or an app that sends none).
const SOURCES: readonly [RegExp, string][] = [
  [/(^|\.)gemini\.google\.com$/, "ai:gemini"],
  [/(^|\.)(chatgpt\.com|chat\.openai\.com)$/, "ai:chatgpt"],
  [/(^|\.)claude\.ai$/, "ai:claude"],
  [/(^|\.)perplexity\.ai$/, "ai:perplexity"],
  [/(^|\.)copilot\.microsoft\.com$/, "ai:copilot"],
  [/(^|\.)google\.[a-z.]+$/, "google"],
  [/(^|\.)yahoo\.(co\.jp|com)$/, "yahoo"],
  [/(^|\.)bing\.com$/, "bing"],
  [/(^|\.)duckduckgo\.com$/, "duckduckgo"],
  [/(^|\.)(t\.co|x\.com|twitter\.com)$/, "x"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "youtube"],
  [/(^|\.)(facebook\.com|fb\.com)$/, "facebook"],
  [/(^|\.)instagram\.com$/, "instagram"],
  [/(^|\.)threads\.(net|com)$/, "threads"],
  [/(^|\.)qiita\.com$/, "qiita"],
  [/(^|\.)zenn\.dev$/, "zenn"],
  [/(^|\.)note\.com$/, "note"],
  [/(^|\.)hatena\.ne\.jp$/, "hatena"],
  [/(^|\.)github\.com$/, "github"],
];

export function entranceSource(referrer: string): string {
  if (!referrer) return "direct";
  let host: string;
  try { host = new URL(referrer).hostname.toLowerCase(); } catch { return "other"; }
  for (const [pattern, source] of SOURCES) if (pattern.test(host)) return source;
  const bare = host.replace(/^www\./, "");
  return /^[a-z0-9.-]{1,64}$/.test(bare) ? bare : "other";
}

// The entrance a beacon reports, or null when it is a move between our own pages or junk. The caller has already
// checked that the beacon came from a browser on this site.
export function beaconEntrance(path: unknown, referrer: unknown, origin: string): { page: string; source: string } | null {
  if (typeof path !== "string" || path.length > 512) return null;
  if (typeof referrer !== "string" || referrer.length > 4096) return null;
  if (referrer) {
    try { if (new URL(referrer).origin === origin) return null; } catch { return null; }
  }
  const page = entrancePage(path);
  return page ? { page, source: entranceSource(referrer) } : null;
}
