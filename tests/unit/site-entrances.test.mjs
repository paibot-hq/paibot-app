import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beaconEntrance, entrancePage, entranceSource } from '../../src/lib/site-entrances.ts';

test('an entrance is kept for every public page of the site, without a trailing slash', () => {
  const cases = {
    '/ja': '/ja', '/en/': '/en', '/ja/noise': '/ja/noise', '/ja/articles/llm-models/': '/ja/articles/llm-models',
    '/ja/math/linear-function/slope': '/ja/math/linear-function/slope', '/ja/learn': '/ja/learn',
    '/ja/workshop/rent/2': '/ja/workshop/rent/2', '/ja/programming/python/variables': '/ja/programming/python/variables', '/ja/ai-ds/stats/mean': '/ja/ai-ds/stats/mean', '/zh/about': '/zh/about',
  };
  for (const [path, page] of Object.entries(cases)) assert.equal(entrancePage(path), page, path);
});

test('files, the API, unknown pages, other languages and odd characters are no page', () => {
  for (const path of ['/', '/api/view', '/sitemap.xml', '/ja/noise.png', '/ja.data', '/ja/no-such-tool', '/fr/noise', '/ja/Noise', '/ja/math/a b', '/ja/a/b/c/d/e/f', '/ja/articles/<script>']) {
    assert.equal(entrancePage(path), null, path);
  }
});

test('the source is the search engine, social site or AI assistant the visit came from', () => {
  const cases = {
    '': 'direct', 'https://www.google.com/': 'google', 'https://www.google.co.jp/': 'google', 'https://gemini.google.com/app': 'ai:gemini',
    'https://search.yahoo.co.jp/search?p=x': 'yahoo', 'https://www.bing.com/': 'bing', 'https://t.co/abc': 'x', 'https://x.com/someone': 'x',
    'https://m.youtube.com/watch?v=1': 'youtube', 'https://chatgpt.com/': 'ai:chatgpt', 'https://qiita.com/a/items/1': 'qiita',
    'https://zenn.dev/a': 'zenn', 'https://b.hatena.ne.jp/entry/1': 'hatena', 'https://www.example.org/page': 'example.org',
  };
  for (const [referrer, source] of Object.entries(cases)) assert.equal(entranceSource(referrer), source, referrer);
});

test('a beacon counts at its entrance from outside the site, not on the pages a visit moves through', () => {
  const origin = 'https://paibot.app';
  assert.deepEqual(beaconEntrance('/ja/articles/llm-models', 'https://www.google.com/', origin), { page: '/ja/articles/llm-models', source: 'google' });
  assert.deepEqual(beaconEntrance('/ja', '', origin), { page: '/ja', source: 'direct' });
  assert.equal(beaconEntrance('/ja/math', 'https://paibot.app/ja/learn', origin), null);
  assert.equal(beaconEntrance('/ja/no-such-tool', '', origin), null);
  assert.equal(beaconEntrance(5, '', origin), null);
  assert.equal(beaconEntrance('/ja', 42, origin), null);
  assert.equal(beaconEntrance('/ja', 'not a url', origin), null);
  assert.equal(beaconEntrance(`/ja/${'a'.repeat(600)}`, '', origin), null);
});
