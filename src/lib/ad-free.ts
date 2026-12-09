// Called only with claims from Clerk's verified session. The value is an
// expiry in Unix seconds, so a grant ends even if a billing update is delayed.
export function hasAdFreeAccess(userId: string | null, expiresAt: unknown, now = Date.now()) {
  return Boolean(userId) && typeof expiresAt === 'number'
    && Number.isSafeInteger(expiresAt) && expiresAt * 1000 > now;
}
