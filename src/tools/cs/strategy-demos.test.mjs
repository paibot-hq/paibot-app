import assert from 'node:assert/strict';
import test from 'node:test';
import { DEALS, MAX_DEALS, MOVES, OPENING, SHOP, apply, assetsOf, blocked, booksAfter, breakEvenCups, claimsOf, dealOf, profitAt, shopWith } from './lesson-demos/strategy/accounting-math.ts';
import { BUSINESSES, PROPOSALS, WEIGHTS, quadrant, run, winners } from './lesson-demos/strategy/business-strategy-math.ts';
import { ACTS, CONTRACTS, MISS, PARTS, RIGHTS, VERDICTS, commander } from './lesson-demos/strategy/law-math.ts';
import { ITEMS, SLOTS, done, feed, kinds, lean, spare } from './lesson-demos/strategy/ethics-math.ts';

test('accounting: the coffee stand\'s numbers are the lesson\'s', () => {
  assert.equal(breakEvenCups(SHOP), 1200);
  assert.equal(profitAt(SHOP, 1000), -70_000);
  for (const move of MOVES) assert.ok(profitAt(shopWith([move.id]), 1000) < 0, 'one move is not enough');
  for (const a of MOVES) for (const b of MOVES) if (a !== b) assert.ok(profitAt(shopWith([a.id, b.id]), 1000) > 0, 'any two are');
  assert.ok(profitAt(shopWith(['price', 'rent']), 900) < 0, 'and losing a tenth of the customers undoes the raise');
  for (const s of [SHOP, shopWith(['price', 'beans', 'rent'])]) {
    assert.ok(profitAt(s, breakEvenCups(s)) >= 0 && profitAt(s, breakEvenCups(s) - 1) < 0);
  }
});

test('accounting: the books always balance, and a shop in profit can run out of cash', () => {
  assert.equal(assetsOf(OPENING), claimsOf(OPENING));
  // Every run of deals the buttons allow, by what it reaches.
  let states = new Map([[JSON.stringify(OPENING), OPENING]]);
  for (let n = 0; n < MAX_DEALS; n++) {
    const next = new Map(states);
    for (const b of states.values()) for (const deal of DEALS) {
      if (blocked(b, deal)) continue;
      const after = apply(b, deal);
      assert.equal(assetsOf(after), claimsOf(after), deal.id);
      assert.ok(after.capital + after.profit > 0, 'the equity stays something to draw');
      for (const key of ['cash', 'receivable', 'stock', 'machine', 'loan']) assert.ok(after[key] >= 0);
      next.set(JSON.stringify(after), after);
    }
    states = next;
  }
  const stuck = booksAfter(['credit-sale', 'buy-stock', 'machine']);
  assert.ok(stuck.profit > 0 && blocked(stuck, dealOf('rent')) === 'cash');
});

test('business-strategy: where the money goes decides what the businesses become', () => {
  const quadrants = businesses => businesses.map(quadrant);
  assert.deepEqual(quadrants(BUSINESSES), ['金のなる木', '花形', '問題児', '負け犬']);
  const total = targets => run(targets).at(-1).total;
  assert.deepEqual(quadrants(run(['cafe', 'online']).at(-1).businesses), ['金のなる木', '金のなる木', '金のなる木', '負け犬']);
  assert.deepEqual(quadrants(run([]).at(-1).businesses), ['金のなる木', '負け犬', '負け犬', '負け犬']);
  // Of every pair, the star and the question mark leave the most; the bread and the cake hardly more than nothing at all.
  const pairs = BUSINESSES.flatMap((a, i) => BUSINESSES.slice(i + 1).map(b => [a.id, b.id]));
  assert.deepEqual(pairs.sort((a, b) => total(b) - total(a))[0], ['cafe', 'online']);
  assert.ok(total(['bread', 'cake']) < total([]) * 1.2 && total(['cafe', 'online']) > total([]) * 2);
  for (const pair of pairs) for (const y of run(pair)) assert.ok(y.total > 0 && y.businesses.every(b => b.share >= 0.2 && b.share <= 4 && b.growth <= 20));
});

test('business-strategy: the weights choose the winner, and the must-have can throw it out', () => {
  const by = label => WEIGHTS.find(w => w.label === label).weights;
  assert.deepEqual(winners(by('安さ重視'), false), ['A社']);
  assert.deepEqual(winners(by('機能重視'), false), ['B社']);
  assert.deepEqual(winners(by('どれも同じ'), false), ['C社']);
  assert.notDeepEqual(winners(by('安さ重視'), true), ['A社']);
  assert.equal(PROPOSALS.filter(p => !p.must).length, 1);
});

test('law: each part of the app has its own protection, and orders follow the employer but for a dispatch', () => {
  assert.deepEqual(PARTS.map(p => p.answer).sort(), RIGHTS.map(r => r.id).sort());
  for (const right of RIGHTS) assert.ok(MISS[right.id]);
  for (const contract of CONTRACTS) {
    for (const act of ACTS) assert.match(VERDICTS[contract.id][act.id].why, /[^。]$/, 'the page adds the full stop');
    // Who may order the work is the one the diagram's arrow comes from.
    assert.equal(VERDICTS[contract.id].order.verdict === 'ok', commander(contract.id) === 'client');
  }
  assert.equal(VERDICTS.work.fix.verdict, 'ok');
  assert.notEqual(VERDICTS.mandate.fix.verdict, 'ok');
});

test('ethics: four items are enough for the app, and nothing smaller is', () => {
  const ids = ITEMS.map(i => i.id), sets = Array.from({ length: 2 ** ids.length }, (_, n) => ids.filter((_, i) => n >> i & 1));
  const enough = sets.filter(done);
  assert.equal(Math.min(...enough.map(s => s.length)), 4);
  const leanest = sets.filter(lean);
  assert.deepEqual(leanest.map(s => s.join()).sort(), ['name,address,mail,adult', 'name,address,phone,adult'].sort());
  // Whatever works and is not lean yet says what to do next: something can go, or the birthday can become a yes or no.
  for (const s of enough) if (!lean(s)) assert.ok(spare(s).length > 0 || s.includes('birth'));
});

test('ethics: pressing one topic four times leaves only it, unless others are mixed in', () => {
  const counts = mix => [0, 1, 2, 3, 4].map(n => kinds(feed(Array(n).fill(0), mix)));
  assert.deepEqual(counts(false), [6, 5, 3, 2, 1]);
  assert.ok(Math.min(...counts(true)) >= 3);
  // Any presses the feed allows: always six places, and with the mix at least three topics.
  const walk = (presses, mix) => {
    const shown = feed(presses, mix);
    assert.equal(shown.length, SLOTS);
    if (mix) assert.ok(kinds(shown) >= 3);
    if (presses.length < 5) for (const t of new Set(shown)) walk([...presses, t], mix);
  };
  walk([], false); walk([], true);
});
