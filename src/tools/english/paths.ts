import { unpublishedPath } from '../../lib/practice';

// A trial (試作中): every /english page is kept out of search results (root.tsx, response-headers.server.ts) until it is published.
export const isUnpublishedEnglishPath = unpublishedPath('english');
