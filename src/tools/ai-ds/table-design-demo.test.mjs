import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COLUMN_NAMES, DEPENDENCIES, INSERTS, MEMBERS, SLIP, SLIP_COLUMNS, cellText, columnName, dependencyText, insertSql, joinBack, rowsToFix, schema, tableName,
  tryInsert,
} from './lesson-demos/dataeng/table-design-math.ts';

// Checked against SQLite (python3 sqlite3): SELECT DISTINCT projections, NATURAL JOIN back, and each INSERT on the DDL.

test('normalize: 1 → 3 → 4 tables, the rows to fix, and the join back', () => {
  assert.deepEqual([0, 1, 2].map(s => schema(s).map(r => `${r.name}(${r.columns.join(',')})`)), [
    ['伝票(oid,odate,cid,cname,code,pname,qty)'],
    ['注文(oid,odate,cid,cname)', '商品(code,pname)', '明細(oid,code,qty)'],
    ['注文(oid,odate,cid)', '顧客(cid,cname)', '商品(code,pname)', '明細(oid,code,qty)'],
  ]);
  assert.deepEqual([0, 1, 2].map(s => rowsToFix(schema(s), 'cname', 'cid', 'C1')), [3, 2, 1]);
  assert.deepEqual([0, 1, 2].map(s => rowsToFix(schema(s), 'pname', 'code', 'P1')), [2, 1, 1]);
  assert.deepEqual(schema(1)[0].rows.filter(r => r.cid === 'C1').map(r => r.oid), [1, 3]);
  for (const s of [0, 1, 2]) assert.deepEqual(joinBack(schema(s)), SLIP, `stage ${s} joins back to the 4 rows`);
});

test('insert-tester: four refused, three in', () => {
  const out = INSERTS.map(i => tryInsert(i));
  assert.deepEqual(out.map(o => (o.ok ? 'ok' : o.constraint)), ['ok', 'PRIMARY KEY', 'NOT NULL', 'UNIQUE', 'CHECK', 'ok', 'ok']);
  assert.equal(out[2].message, 'NOT NULL 制約に違反：email に NULL は入れられません');
  assert.equal(out[5].row.age, null);
  assert.equal(out[6].row.plan, 'free', 'DEFAULT');
  assert.equal(insertSql(INSERTS[6]), "INSERT INTO members (id, email, age) VALUES (7, 'endo@example.com', 28);");
  assert.ok(INSERTS.every(i => i.values.id !== null), 'no NULL primary key');
});

test('normalize: the arrows as listed (cid → cname is direct; oid → cid → cname is the transitive one)', () => {
  assert.equal(DEPENDENCIES.length, 4, 'the four arrows of the spec');
  const texts = DEPENDENCIES.map(d => dependencyText(d));
  assert.deepEqual(texts.map(t => t.arrow), ['oid → odate, cid', 'cid → cname', 'code → pname', '(oid, code) → qty']);
  const cname = texts[1].what;
  assert.ok(cname.includes('oid → cid → cname が推移的関数従属'), cname);
  assert.ok(!/^推移的関数従属/.test(cname), 'cid → cname itself is not called transitive');
  assert.ok(texts[0].what.startsWith('部分関数従属') && texts[2].what.startsWith('部分関数従属'));
  assert.equal(texts[3].what, '主キー全体で決まる');
  assert.deepEqual(SLIP_COLUMNS.map(c => COLUMN_NAMES[c]), ['注文番号', '注文日', '顧客番号', '顧客名', '商品コード', '商品名', '数量']);
  assert.ok(SLIP.every(r => String(r.odate).startsWith('2026-')), 'odate is shown as month-day: every date is in 2026');
});

test('table-design texts in English and Chinese: no Japanese left, the numbers and SQL kept', () => {
  const kana = /[\u3040-\u30ff]/, cjk = /[\u3040-\u30ff\u3400-\u9fff]/;
  for (const lang of ['en', 'zh']) {
    const bad = lang === 'en' ? cjk : kana;
    const texts = [
      ...[0, 1, 2].flatMap(s => schema(s).flatMap(r => [tableName(r.name, lang), ...r.fks.map(k => tableName(k.to, lang))])),
      ...SLIP.flatMap(r => SLIP_COLUMNS.map(c => String(cellText(r[c], lang)))),
      ...SLIP_COLUMNS.map(c => columnName(c, lang)),
      ...DEPENDENCIES.map(d => dependencyText(d, lang).what),
      ...INSERTS.flatMap(i => { const o = tryInsert(i, MEMBERS, lang); return [i.label[lang], o.ok ? o.note ?? '' : o.message]; }),
    ];
    for (const t of texts) assert.ok(!bad.test(t), `${lang}: ${t}`);
    assert.ok(dependencyText(DEPENDENCIES[1], lang).what.includes('oid → cid → cname'));
    assert.match(tryInsert(INSERTS[4], MEMBERS, lang).message, /age >= 0.*−3/);
    assert.match(tryInsert(INSERTS[1], MEMBERS, lang).message, /id 1/);
    assert.equal(cellText(3, lang), 3, 'numbers stay');
  }
  assert.equal(tableName('顧客', 'en'), 'customers');
  assert.equal(cellText('ペン', 'en'), 'pen');
  assert.equal(columnName('qty'), COLUMN_NAMES.qty, 'Japanese by default');
  assert.equal(dependencyText(DEPENDENCIES[3]).what, dependencyText(DEPENDENCIES[3], 'ja').what);
  assert.deepEqual(INSERTS.map(i => tryInsert(i, MEMBERS, 'zh').ok), INSERTS.map(i => tryInsert(i).ok), 'the language changes only the text');
});
