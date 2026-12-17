import { unpublishedPath } from '../../lib/practice';

// Kept apart from ./catalog.ts (which holds the lessons) so that root.tsx and the response headers can check a path without
// bundling them: a workshop is a trial (試作中) and stays out of search results.
export const isUnpublishedWorkshopPath = unpublishedPath('workshop');
