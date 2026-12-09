import assert from 'node:assert/strict';
import { hasAdFreeAccess } from '../../src/lib/ad-free.ts';

const now = 1_800_000_000_000;
assert.equal(hasAdFreeAccess('user_1', now / 1000 + 1, now), true);
for (const expiry of [undefined, null, false, '1800000001', NaN, Infinity, now / 1000, now / 1000 - 1]) {
  assert.equal(hasAdFreeAccess('user_1', expiry, now), false);
}
assert.equal(hasAdFreeAccess(null, now / 1000 + 1, now), false);
