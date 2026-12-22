import { unpublishedPath } from '../../lib/practice';

// Apart from ./problems.ts, as workshop/paths.ts: root.tsx and the response headers check a path without bundling the questions.
// A trial (試作中), so the page that lists them all stays out of search results.
export const isUnpublishedKakomonPath = unpublishedPath('kakomon');
