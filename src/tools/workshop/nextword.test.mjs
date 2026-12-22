import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkAnswers, close, readWorkshop } from './checks.mjs';
import { CORPUS, PHRASES, attend, countNext, nextWord, pick, softmax } from './labs/nextword-math.ts';

const model = JSON.parse(readFileSync(new URL('./labs/nextword-model.json', import.meta.url), 'utf8'));
const chance = (options, word) => options.find(o => o.word === word)?.p ?? 0;

test('counting the ten sentences', () => {
  assert.equal(CORPUS.length, 10);
  for (const word of new Set(CORPUS.flatMap(s => s.split(' ')))) if (word !== '。') assert.ok(close(countNext(word).reduce((s, o) => s + o.p, 0), 1), word);
  assert.deepEqual(countNext('を').map(o => [o.word, o.count]), [['食べる', 5], ['飲む', 3], ['読む', 1]]);
  assert.equal(countNext('は').reduce((s, o) => s + o.count, 0), 10);
});

test('softmax, temperature and drawing', () => {
  const p = softmax([2, 1, 0]);
  assert.ok(close(p[0], 0.665, 0.0005) && close(p[1], 0.245, 0.0005) && close(p[2], 0.090, 0.0005));
  assert.ok(softmax([12, 11, 10]).every((v, i) => close(v, p[i])), 'only the differences matter');
  assert.ok(close(softmax([1.5, 0])[0], 1 / (1 + Math.exp(-1.5))), 'two choices: the sigmoid of the difference');
  const sky = [3, 2, 1, -1];
  assert.ok(softmax(sky, 0.2)[0] > 0.99);
  assert.ok(softmax(sky, 3)[3] > 0.08, 'at T = 3 even おいしい has a chance');
  assert.ok(softmax(sky, 1)[3] < 0.02);
  assert.deepEqual([0, 0.66, 0.67, 0.9, 0.92, 0.9999999].map(r => pick(p, r)), [0, 0, 1, 1, 2, 2]);
});

test('はし leans to eating after ごはん and to roads after 川', () => {
  const eat = attend(PHRASES[0], 'はし'), road = attend(PHRASES[1], 'はし');
  assert.deepEqual(eat.scores, [3, 0, 2, 0]);
  assert.ok(close(eat.weights[0], 0.68, 0.005) && close(eat.weights[2], 0.25, 0.005));
  assert.ok(close(eat.mixed[0], 2.30, 0.005) && close(eat.mixed[1], 0.25, 0.005));
  assert.ok(close(road.mixed[0], eat.mixed[1]) && close(road.mixed[1], eat.mixed[0]));
});

test('the small model finishes the sentences kept back, looking at the noun; counting does not', () => {
  assert.equal(model.sentences.length, 62);
  assert.equal([model.embed, model.place, model.query, model.key, model.value, model.out].flat(2).length + model.bias.length, 847);
  const verbs = { 食べる: ['パン', 'カレー', '魚', 'りんご'], 飲む: ['コーヒー', 'お茶', '水', '牛乳'], 読む: ['本', '新聞', '手紙'], 聞く: ['音楽', 'ラジオ'] };
  const all = ['朝', '昼', '夜', '猫', '私', '兄'].flatMap(who => Object.entries(verbs).flatMap(([verb, nouns]) => nouns.map(noun => [who, 'は', noun, 'を', verb, '。'])));
  const kept = all.filter(words => !model.sentences.includes(words.join(' ')));
  assert.equal(kept.length, 16);
  assert.ok(kept.some(words => words.join(' ') === '夜 は 本 を 読む 。') && kept.some(words => words.join(' ') === '猫 は 新聞 を 読む 。'));
  for (const words of kept) {
    const { options, looks } = nextWord(model, words.slice(0, 4));
    assert.equal(options[0].word, words[4], words.join(' '));
    assert.ok(options[0].p > 0.9);
    assert.equal(looks.indexOf(Math.max(...looks)), 3, 'it looks at the noun');
  }
  const counted = countNext('を', model.sentences);
  assert.equal(counted[0].word, '食べる');
  assert.ok(chance(counted, '読む') < 0.3);
});

test('the quick checks give what the sums give', () => {
  checkAnswers(readWorkshop('nextword'), {
    '1-2': countNext('は').find(o => o.word === 'パン').p, '2-1': 6 / (6 + 3 + 1), '2-2': softmax([5, 5, 5, 5])[0],
    '3-2': (3 - 2) / 0.5, '4-1': 1 * 3 + 1 * 0, '4-2': 0.5 * 3 + 0.5 * 1,
  });
});
