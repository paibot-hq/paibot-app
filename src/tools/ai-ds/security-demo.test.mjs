import assert from 'node:assert/strict';
import test from 'node:test';
import { encryptWith, holders, keyLabel, signWith } from './lesson-demos/dataeng/security-math.ts';

test('key-picker: who can decrypt what A encrypted', () => {
  assert.deepEqual(holders('Bpub'), ['A', 'B', 'C']);
  assert.deepEqual(holders('Bpriv'), ['B']);
  const b = encryptWith('Bpub');
  assert.deepEqual([b.readers, b.tone], [['B'], 'ok'], 'only B: as intended');
  const a = encryptWith('Apub');
  assert.deepEqual([a.readers, a.tone], [['A'], 'ng'], 'only A: B cannot read it');
  const priv = encryptWith('Apriv');
  assert.deepEqual([priv.readers, priv.tone], [['A', 'B', 'C'], 'ng'], 'anyone, C too, with A\'s public key');
  assert.equal(encryptWith('Bpriv').usable, false, 'A does not hold B\'s private key');
});

test('key-picker-sign: A\'s private key, checked with A\'s public key', () => {
  assert.equal(signWith('Apriv', 'Apub', false).result, 'ok');
  for (const v of ['Apriv', 'Bpub', 'Bpriv']) assert.equal(signWith('Apriv', v, false).result, 'fail', v);
  assert.equal(signWith('Apub', 'Apub', false).result, 'not-signature');
  assert.equal(signWith('Bpub', 'Bpriv', false).result, 'not-signature');
  assert.equal(signWith('Bpriv', 'Bpub', false).result, 'unusable');
  assert.equal(signWith('Apriv', 'Apub', true).result, 'fail', 'one character changed after signing');
});

test('key-picker texts in English and Chinese: no Japanese left, the people and keys kept', () => {
  const kana = /[\u3040-\u30ff]/, cjk = /[\u3040-\u30ff\u3400-\u9fff]/;
  const ids = ['Apub', 'Apriv', 'Bpub', 'Bpriv'];
  for (const lang of ['en', 'zh']) {
    const texts = [
      ...ids.map(k => encryptWith(k, lang).text),
      ...ids.flatMap(s => ids.map(v => signWith(s, v, false, lang).text)),
      signWith('Apriv', 'Apub', true, lang).text,
      keyLabel('Bpub', lang),
    ];
    for (const t of texts) assert.ok(!(lang === 'en' ? cjk : kana).test(t), `${lang}: ${t}`);
    assert.match(encryptWith('Bpub', lang).text, /B/);
    assert.match(signWith('Apriv', 'Bpub', false, lang).text, /B.*A|A.*B/);
  }
  assert.equal(encryptWith('Bpub').text, encryptWith('Bpub', 'ja').text, 'Japanese by default');
  assert.equal(signWith('Apriv', 'Apub', false, 'en').result, 'ok', 'the language changes only the text');
});
