import { env } from 'cloudflare:workers';
import type { MiddlewareFunction } from 'react-router';
import { isComingSoonMathPath } from './math-catalog';
import { isUnpublishedAiDsPath } from '../tools/ai-ds/catalog';
import { isUnpublishedCsPath } from '../tools/cs/catalog';
import { isUnpublishedWorkshopPath } from '../tools/workshop/paths';
import { locales } from '../i18n/routing';
import { isIndexable } from './seo.server';
import { buildContentSecurityPolicy } from './security-headers.server';

// What every response from the app gets on its way out: the headers that keep it out of shared caches and search
// results, and the security headers. It runs as the first middleware of the root route (src/root.tsx), so it wraps
// every page, the data the client router fetches (.data) and every resource route. Static files under build/client
// are served by Workers Assets before the Worker runs, as they were before. The tool view count, which used to live
// here, is written by routes/api.view.ts from the page's beacon, so that crawlers that never run scripts stay out.

// Pages kept out of search results: the signed-in ones, and the notice under the Specified Commercial Transactions Act
// (it names the seller; it stays reachable by its link and from the footer).
const AUTH_PATH = new RegExp(`^/(${locales.join('|')})/(sign-in|sign-up|diary|profile|legal/commerce)(/|\\.data$|$)`);
const PRIVATE_PATH = new RegExp(`^/(${locales.join('|')})/(sign-in|sign-up|diary|clock|profile|life-calendar)(?:\\.data|/|$)`);
const csp = buildContentSecurityPolicy();

export function secureResponse(request: Request, response: Response): Response {
  const url = new URL(request.url);
  const secured = new Response(response.body, response);
  if (!isIndexable || response.status >= 400 || AUTH_PATH.test(url.pathname) || isComingSoonMathPath(url.pathname) || isUnpublishedAiDsPath(url.pathname) || isUnpublishedCsPath(url.pathname) || isUnpublishedWorkshopPath(url.pathname)) {
    secured.headers.set('X-Robots-Tag', 'noindex');
  }
  const isSignedOut = response.headers.get('x-clerk-auth-status') === 'signed-out';
  const hasSetCookie = secured.headers.has('Set-Cookie');
  const type = response.headers.get('Content-Type') ?? '';
  const isHtmlOrData = type.startsWith('text/html') || url.pathname.endsWith('.data');

  // Always-private routes (user data or auth screens).
  if (PRIVATE_PATH.test(url.pathname)) {
    secured.headers.set('Cache-Control', 'private, no-store');
  } else if (!secured.headers.has('Cache-Control') && isHtmlOrData) {
    if (isSignedOut && !hasSetCookie && type.startsWith('text/html')) {
      // Signed-out public HTML has no user-specific data, but still carries a per-request CSP nonce.
      // Revalidate on every request instead of sending `private, no-store` so external crawlers/fetchers can read it.
      secured.headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
      if (!(secured.headers.get('Vary') ?? '').toLowerCase().includes('cookie')) {
        secured.headers.append('Vary', 'Cookie');
      }
    } else {
      // Signed-in pages and `.data` responses carry user state (favourites, theme, math scores), so never cache them.
      secured.headers.set('Cache-Control', 'private, no-store');
    }
  }
  // Lets CI tell when a deploy has reached the edge (scripts/wait-for-deploy.mjs).
  secured.headers.set('X-App-Version', env.APP_VERSION);
  secured.headers.set('X-Content-Type-Options', 'nosniff');
  secured.headers.set('X-Frame-Options', 'DENY');
  secured.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  secured.headers.set('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  if (url.protocol === 'https:') {
    secured.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  // A page has its own, with the nonce of its scripts (src/entry.server.tsx); everything else gets this one.
  if (!secured.headers.has('Content-Security-Policy')) secured.headers.set('Content-Security-Policy', csp);
  return secured;
}

export const responseHeadersMiddleware: MiddlewareFunction<Response> = async ({ request }, next) => {
  let response: Response;
  try {
    response = await next();
  } catch (error) {
    // A thrown Response (a redirect, a 404 from a loader) is still the answer, and gets the same headers.
    if (error instanceof Response) response = error;
    else {
      console.error(error);
      response = new Response('Internal Server Error', { status: 500, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
  }
  return secureResponse(request, response);
};
