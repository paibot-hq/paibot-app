import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import katex from 'katex';
import { isUnpublishedInfraPath } from './linux/catalog.ts';
import { CLOUD_AREAS, CLOUD_CATALOG, findCloudItem } from './cloud/catalog.ts';
import { CLOUD_EXAM_BOOK, CLOUD_EXAMS } from './cloud/exam/exams.ts';
import { run } from './cloud/lab/capacity.ts';
import { costHolds, total } from './cloud/lab/cost.ts';
import { decide } from './cloud/lab/policy.ts';
import { flow } from './cloud/lab/queue.ts';
import { trace } from './cloud/lab/vpc.ts';
import { canDraw, drawExam, examItems, examPath, examSize, isPaper, newPaper } from './exam/exams.ts';
import { EMPTY_STATE, finishRun, newRun, parseState } from './exam/progress.ts';

// The cloud book's models, and its names, lessons, labs and problems as the pages use them. Wording is checked by
// scripts/verify_infra.py, the labs and calculations by scripts/infra/cloud/verify.mjs.
const read = path => { const url = new URL(path, import.meta.url); return existsSync(url) ? JSON.parse(readFileSync(url, 'utf8')) : null; };
const messages = Object.fromEntries(['ja', 'en', 'zh'].map(locale => [locale, read(`../../../messages/${locale}.json`).App.infraCloud]));
const items = CLOUD_CATALOG.flatMap(unit => unit.items.map(item => ({ unit: unit.id, item, key: `${unit.id}/${item.id}` })));
const banks = Object.fromEntries(readdirSync(new URL('./cloud/data/', import.meta.url)).map(name => [name.slice(0, -5), read(`./cloud/data/${name}`).problems]));

test('policies are weighed as in one account: a deny wins, an SCP only limits, a boundary limits, silence refuses', () => {
  const allow = (Action, Resource = '*', Condition) => ({ Effect: 'Allow', Action, Resource, ...(Condition && { Condition }) });
  const ask = (policies, request = {}, people = { a: { groups: ['g'] }, root: { root: true } }) => decide({ people, policies, requests: [] }, { who: 'a', action: 's3:GetObject', resource: 'arn:aws:s3:::b/x', text: '', ...request }).verdict;
  assert.equal(ask({}), 'none');
  assert.equal(ask({ p: { to: 'g', statements: [allow('s3:Get*', 'arn:aws:s3:::b/*')] } }), 'allow');
  assert.equal(ask({ p: { to: 'a', statements: [allow('S3:getobject')] } }), 'allow', 'actions are not case sensitive');
  assert.equal(ask({ p: { to: 'a', statements: [allow('s3:*', 'arn:aws:s3:::other/*')] } }), 'none');
  assert.equal(ask({ p: { to: 'b', statements: [allow('*')] } }), 'none');
  assert.equal(ask({ p: { to: 'a', statements: [allow('*')] }, d: { to: 'resource', statements: [{ Effect: 'Deny', Action: '*', Resource: '*' }] } }), 'deny');
  assert.equal(ask({ s: { to: 'org', statements: [allow('*')] } }), 'none', 'an SCP gives nothing');
  assert.equal(ask({ p: { to: 'a', statements: [allow('*')] }, s: { to: 'org', statements: [allow('ec2:*')] } }), 'none');
  assert.equal(ask({ s: { to: 'org', statements: [allow('*'), { Effect: 'Deny', Action: 's3:*', Resource: '*' }] } }, { who: 'root' }), 'deny', 'an SCP binds a member account\'s root user');
  assert.equal(ask({ p: { to: 'root', statements: [{ Effect: 'Deny', Action: '*', Resource: '*' }] } }, { who: 'root' }), 'allow', 'no policy can be attached to the root user');
  assert.equal(ask({ p: { to: 'a', statements: [allow('*')] }, b: { to: 'boundary:a', statements: [allow('ec2:*')] } }), 'none');
  assert.equal(ask({ r: { to: 'resource', principal: ['a'], statements: [allow('s3:GetObject')] } }), 'allow');
  assert.equal(ask({ r: { to: 'resource', principal: ['c'], statements: [allow('s3:GetObject')] } }), 'none');
  const mfa = { Bool: { 'aws:MultiFactorAuthPresent': 'true' } };
  assert.equal(ask({ p: { to: 'a', statements: [allow('*', '*', mfa)] } }), 'none');
  assert.equal(ask({ p: { to: 'a', statements: [allow('*', '*', mfa)] } }, { context: { 'aws:MultiFactorAuthPresent': 'true' } }), 'allow');
  const outside = { p: { to: 'a', statements: [allow('*'), { Effect: 'Deny', Action: '*', Resource: '*', Condition: { NotIpAddress: { 'aws:SourceIp': ['203.0.113.0/24', '198.51.100.0/24'] } } }] } };
  assert.equal(ask(outside, { context: { 'aws:SourceIp': '198.51.100.7' } }), 'allow');
  assert.equal(ask(outside, { context: { 'aws:SourceIp': '192.0.2.7' } }), 'deny');
  assert.equal(ask({ p: { to: 'a', statements: [allow('*', '*', { StringNotEquals: { 'aws:RequestedRegion': 'us-east-1' } })] } }, { context: { 'aws:RequestedRegion': 'us-east-1' } }), 'none');
});

test('another account needs both sides, a key or role its own policy, and every level of SCPs must allow', () => {
  const allow = (Action, Condition) => ({ Effect: 'Allow', Action, Resource: '*', ...(Condition && { Condition }) }), people = { a: { account: '1', levels: ['org', 'org:dev'] } };
  const ask = (policies, request) => decide({ people, policies, requests: [] }, { who: 'a', action: 'sts:AssumeRole', resource: 'arn:aws:iam::2:role/r', text: '', account: '2', ...request }).verdict;
  const own = { to: 'a', statements: [allow('sts:AssumeRole')] }, trust = { to: 'resource', principal: ['a'], statements: [allow('sts:AssumeRole', { StringEquals: { 'sts:ExternalId': 'x1' } })] };
  assert.equal(ask({ own }), 'none');
  assert.equal(ask({ trust }, { context: { 'sts:ExternalId': 'x1' } }), 'none');
  assert.equal(ask({ own, trust }, { context: { 'sts:ExternalId': 'x1' } }), 'allow');
  assert.equal(ask({ own, trust }, { context: { 'sts:ExternalId': 'x2' } }), 'none');
  assert.equal(ask({ own, trust, edge: { to: 'boundary:a', statements: [allow('s3:*')] } }, { context: { 'sts:ExternalId': 'x1' } }), 'none');
  const key = { action: 'kms:Decrypt', resource: 'key', account: '1', mustAllow: true }, wide = { to: 'a', statements: [allow('kms:*')] };
  assert.equal(ask({ wide }, key), 'none');
  assert.equal(ask({ wide, k: { to: 'resource', resource: 'other', statements: [allow('kms:*')] } }, key), 'none', 'another key\'s policy');
  assert.equal(ask({ wide, k: { to: 'resource', resource: 'key', statements: [allow('kms:*')] } }, key), 'allow');
  const s3 = { action: 's3:GetObject', resource: 'b', account: '1' }, mine = { to: 'a', statements: [allow('*')] }, full = { to: 'org', statements: [allow('*')] };
  assert.equal(ask({ mine, full, dev: { to: 'org:dev', statements: [allow('ec2:*')] } }, s3), 'none');
  assert.equal(ask({ mine, full, dev: { to: 'org:dev', statements: [allow('*')] } }, s3), 'allow');
  assert.equal(ask({ mine, full, prod: { to: 'org:prod', statements: [allow('ec2:*')] } }, s3), 'allow', 'an SCP of another OU');
});

test('a queue: backlog, work done twice, broken messages', () => {
  const q = { arrivals: [60, 0, 0], labels: ['1', '2', '3'], auto: false, workers: 2, seconds: 6, timeout: 30 };
  assert.deepEqual([flow(q).waitMax, flow(q).left, flow(q).twice], [40, 0, false]);
  assert.deepEqual([flow({ ...q, timeout: 3 }).left, flow({ ...q, timeout: 3 }).twice], [30, true]);
  assert.equal(flow({ ...q, auto: true, min: 1, max: 4, per: 10 }).waitMax, 20);
  assert.ok(flow({ ...q, broken: 5 }).stuck === 5 && flow({ ...q, broken: 5, deadLetter: true, tries: 2 }).stuck === 0);
});

test('a connection in a VPC needs a way, both guards and a way back', () => {
  const all = { port: 'all', cidr: '0.0.0.0/0' };
  const vpc = change => { const state = {
    cidr: '10.0.0.0/16', igw: true, outside: { home: '203.0.113.10', S3: '198.51.100.1', office: '192.168.1.5' },
    subnets: { pub: { cidr: '10.0.1.0/24', routes: [{ to: '0.0.0.0/0', via: 'igw' }] }, priv: { cidr: '10.0.2.0/24', routes: [] } },
    hosts: { web: { subnet: 'pub', ip: '10.0.1.10', publicIp: '192.0.2.5', groups: ['web'] }, db: { subnet: 'priv', ip: '10.0.2.20', groups: ['db'], listens: [3306] } },
    groups: { web: { in: [{ port: 443, cidr: '0.0.0.0/0' }] }, db: { in: [{ port: 3306, cidr: 'web' }] } }, tests: [] }; change?.(state); return state; };
  const ok = (from, to, port, change) => trace(vpc(change), { from, to, port }).ok;
  assert.ok(ok('home', 'web', 443));
  assert.ok(!ok('home', 'web', 80), 'no rule');
  assert.ok(!ok('home', 'web', 443, s => { s.igw = false; }));
  assert.ok(!ok('home', 'web', 443, s => { s.hosts.web.publicIp = null; }));
  assert.ok(!ok('home', 'web', 443, s => { s.subnets.pub.routes = []; }));
  assert.ok(ok('web', 'db', 3306), 'a group as the source');
  assert.ok(!ok('home', 'db', 3306) && !ok('db', 'web', 3306));
  assert.ok(!ok('db', 'home', 443), 'a private subnet has no way out');
  const nat = s => { s.subnets.priv.routes = [{ to: '0.0.0.0/0', via: 'nat:pub' }]; };
  assert.ok(ok('db', 'home', 443, nat), 'through a NAT gateway, out');
  assert.ok(!ok('home', 'db', 3306, nat), 'but not in');
  assert.ok(!ok('db', 'home', 443, s => { s.subnets.priv.routes = [{ to: '0.0.0.0/0', via: 'nat:priv' }]; }), 'a NAT gateway needs a public subnet');
  assert.ok(ok('db', 'S3', 443, s => { s.subnets.priv.routes = [{ to: 'S3', via: 'endpoint' }]; s.igw = false; }), 'a gateway endpoint');
  assert.ok(ok('office', 'db', 3306, s => { s.subnets.priv.routes = [{ to: '192.168.0.0/16', via: 'vgw' }]; s.groups.db.in.push({ port: 3306, cidr: '192.168.0.0/16' }); }));
  const acl = (inn, out) => s => { s.subnets.pub.acl = { in: inn, out }; };
  const yes = (n, port, cidr = '0.0.0.0/0') => ({ n, port, cidr, allow: true });
  assert.ok(!ok('home', 'web', 443, acl([yes(100, 443)], [yes(100, 443)])), 'the answer goes back to a high port, which a stateless ACL must allow');
  assert.ok(ok('home', 'web', 443, acl([yes(100, 443)], [yes(100, '1024-65535')])));
  assert.ok(!ok('home', 'web', 443, acl([{ n: 90, port: 'all', cidr: '203.0.113.0/24', allow: false }, yes(100, 'all')], [yes(100, 'all')])), 'the smallest number first');
  assert.ok(ok('home', 'web', 443, acl([{ n: 110, port: 'all', cidr: '203.0.113.0/24', allow: false }, yes(100, 'all')], [yes(100, 'all')])));
  assert.ok(!ok('web', 'home', 443, s => { s.groups.web.out = []; }) && ok('web', 'home', 443, s => { s.groups.web.out = [all]; }));
});

test('bills and servers against demand add up', () => {
  const bill = { months: 12, lines: { a: { label: 'a', qty: 730, unit: '時間', price: 0.1 }, b: null }, traits: { stop: { label: '止まってよいか', value: 'いいえ' } } };
  assert.equal(total(bill), 876);
  assert.ok(costHolds(bill, { max: 876, traits: { stop: 'いいえ' } }) && !costHolds(bill, { max: 875 }) && !costHolds(bill, { traits: { stop: ['はい'] } }));
  assert.equal(total({ factors: { hours: 100, servers: 3 }, lines: { a: { label: 'a', qty: 'hours * servers', unit: '時間', price: 0.5 } } }), 150);
  assert.throws(() => total({ lines: { a: { label: 'a', qty: 'days', unit: '', price: 1 } } }));
  const day = { demand: [10, 100, 40], labels: ['朝', '昼', '夜'], unit: '人', each: 20, hours: 8, count: 2, zones: 2, price: 0.5 };
  assert.deepEqual([run({ ...day, auto: false }).short, run({ ...day, auto: false }).serverHours], [1, 48]);
  const auto = run({ ...day, auto: true, min: 2, max: 10 });
  assert.deepEqual([auto.short, auto.serverHours, auto.cost, auto.stretches.map(s => s.servers).join()], [0, 72, 36, '2,5,2']);
  assert.equal(run({ ...day, auto: false, count: 5, fail: true }).stretches[0].alive, 2, 'the zone with the most of them fails');
  assert.equal(run({ ...day, auto: false, count: 5, zones: 1, fail: true }).stretches[0].alive, 0);
});

test('every unit and item has a unique id, an area and its names in all three languages', () => {
  assert.equal(new Set(items.map(entry => entry.key)).size, items.length);
  for (const { unit, item, key } of items) {
    assert.ok(item.exams.length > 0 && item.exams.every(exam => CLOUD_AREAS.includes(exam)), `${key}: areas`);
    for (const [locale, m] of Object.entries(messages)) assert.ok(m.units[unit]?.title && m.units[unit].items[item.id]?.title && m.units[unit].items[item.id]?.topics, `${locale}: ${key}`);
  }
  for (const [locale, m] of Object.entries(messages)) {
    assert.deepEqual(Object.entries(m.units).flatMap(([unit, { items: names }]) => Object.keys(names).map(item => `${unit}/${item}`)).sort(), items.map(entry => entry.key).sort(), `${locale}: no extra items`);
    assert.doesNotMatch(m.title, /AWS|Amazon/, `${locale}: a trademark is not part of the title`);
  }
});

test('every item has five problems, a reviewed lesson and its labs', () => {
  assert.deepEqual(Object.keys(banks).sort(), CLOUD_CATALOG.map(unit => unit.id).sort());
  for (const [unit, problems] of Object.entries(banks)) {
    assert.equal(new Set(problems.map(p => p.id)).size, problems.length, `${unit}: duplicate ids`);
    for (const p of problems) {
      assert.ok(findCloudItem(unit, p.item)?.sets.some(set => set.id === p.setId), `${p.id}: no set ${p.item}/${p.setId}`);
      assert.ok(p.published && /^\d{4}-\d{2}-\d{2}$/.test(p.reviewedAt ?? ''), `${p.id}: only reviewed problems are kept`);
    }
  }
  for (const { unit, item, key } of items) {
    const mine = banks[unit].filter(p => p.item === item.id), lesson = read(`./cloud/lessons/${key}.json`), labs = read(`./cloud/labs/${key}.json`);
    assert.deepEqual(mine.map(p => p.position), [1, 2, 3, 4, 5], `${key}: problems`);
    assert.match(lesson?.reviewedAt ?? '', /^\d{4}-\d{2}-\d{2}$/, `${key}: a reviewed lesson`);
    assert.equal(lesson.summary.length, 3, key);
    if (item.check !== 'knowledge') assert.ok(mine.filter(p => p.check).length >= 3, `${key}: at least three problems carry a check`);
    assert.ok(labs?.drill, `${key}: a drill`);
    assert.deepEqual(lesson.steps.map(step => step.demo?.id).filter(Boolean).sort(), Object.keys(labs.demos).map(name => `${key}:${name}`).sort(), `${key}: the lesson's labs`);
  }
});

test('the answers are spread over the four places', () => {
  const places = [0, 0, 0, 0];
  for (const p of Object.values(banks).flat()) places[p.answerIndex]++;
  const all = places.reduce((a, b) => a + b, 0);
  assert.ok(places.every(n => n > all * 0.15 && n < all * 0.35), places.join());
});

test('the name of a certification stays out of lessons, labs and problems', () => {
  const NAMES = /CLF-C|SAA-C|プラクティショナー|アソシエイト|認定試験/;
  for (const { key } of items) for (const part of ['lessons', 'labs']) assert.doesNotMatch(JSON.stringify(read(`./cloud/${part}/${key}.json`) ?? {}), NAMES, `${part}/${key}`);
  assert.doesNotMatch(JSON.stringify(banks), NAMES);
});

test('every formula renders', () => {
  const inline = (where, value) => {
    if (typeof value === 'string') for (const [, tex] of value.replace(/`[^`]+`/g, '').matchAll(/\$([^$]+)\$/g)) assert.doesNotThrow(() => katex.renderToString(tex, { throwOnError: true, strict: 'ignore' }), `${where}: ${tex}`);
    else if (value && typeof value === 'object') for (const [name, part] of Object.entries(value)) if (!['code', 'check', 'answerIndex'].includes(name)) { inline(`${where}.${name}`, part); if (name === 'formulas') for (const tex of part) assert.doesNotThrow(() => katex.renderToString(tex, { throwOnError: true, strict: 'ignore' }), `${where}: ${tex}`); }
  };
  for (const { key } of items) inline(key, read(`./cloud/lessons/${key}.json`));
  for (const problems of Object.values(banks)) for (const p of problems) inline(p.id, p);
});

test('a full-length test has 65 different problems in the shares of its exam, the same for the same paper', () => {
  const pool = Object.entries(banks).flatMap(([unit, problems]) => problems.map(p => ({ unit, item: p.item, question: p })));
  const share = { c1: 24, c2: 30, c3: 34, c4: 12, s1: 30, s2: 26, s3: 24, s4: 20 };
  // The addresses, and where the runs are kept in the browser: another name would lose the tests under way.
  assert.deepEqual([CLOUD_EXAM_BOOK.storage, ...CLOUD_EXAMS.map(exam => examPath(CLOUD_EXAM_BOOK, exam.id))], ['cloud-exam:v1', '/infra/cloud/exam/clf', '/infra/cloud/exam/saa']);
  for (const exam of CLOUD_EXAMS) {
    assert.equal(examSize(exam), 65);
    assert.ok(canDraw(exam, CLOUD_CATALOG, pool));
    for (const [area, count] of Object.entries(exam.areas)) assert.ok(Math.abs(count - 65 * share[area] / 100) < 1, `${exam.id}: ${area}`);
    assert.equal(examItems(CLOUD_EXAM_BOOK, exam).length, 40);
    const orders = new Set();
    for (let i = 0; i < 200; i++) {
      const paper = newPaper();
      assert.ok(isPaper(paper), paper);
      const drawn = drawExam(exam, paper, CLOUD_CATALOG, pool);
      assert.equal(new Set(drawn.map(p => p.question.id)).size, 65, `${exam.id} ${paper}`);
      for (const [area, count] of Object.entries(exam.areas)) assert.equal(drawn.filter(p => p.area === area).length, count, `${exam.id} ${paper}: ${area}`);
      for (const p of drawn) assert.ok(findCloudItem(p.unit, p.item).exams.includes(p.area), p.question.id);
      assert.deepEqual(drawExam(exam, paper, CLOUD_CATALOG, [...pool].reverse()), drawn);
      orders.add(drawn.map(p => p.question.id).join());
    }
    assert.equal(orders.size, 200, 'each paper is another one');
  }
});

test('a stored test comes back as it was, anything else is dropped, and only a whole one leaves a result', () => {
  const run = { ...newRun('abc123', 'exam', 65), at: 2, seconds: 61, flags: [4] };
  run.answers[4] = 3;
  assert.deepEqual(parseState(JSON.stringify({ run, result: null }), 65), { run, result: null });
  for (const text of [null, '', '{', '[]', '"x"', '{"run":1}']) assert.deepEqual(parseState(text, 65), EMPTY_STATE, String(text));
  for (const wrong of [{ at: 65 }, { answers: [9] }, { paper: '../x' }, { order: [1, 1] }, { seconds: -1 }]) assert.equal(parseState(JSON.stringify({ run: { ...run, ...wrong }, result: null }), 65).run, null, JSON.stringify(wrong));
  const { result } = finishRun({ run, result: null });
  assert.deepEqual([result.paper, result.answers[4], result.seconds], ['abc123', 3, 61]);
  assert.deepEqual(finishRun({ run: newRun('abc123', 'study', 65, [0, 4]), result }), { run: null, result });
});

test('the pages stay out of search results until they are published', () => {
  for (const path of ['/ja/infra/cloud', '/en/infra/cloud/security/iam/1', '/ja/infra/cloud/exam/clf', '/zh/infra/cloud.data']) assert.ok(isUnpublishedInfraPath(path), path);
});
