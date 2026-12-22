import assert from 'node:assert/strict';
import test from 'node:test';
import { backwardSteps, clampV, forward, graphLayout, inputGrads, num, placeLabels } from './lesson-demos/nn/backpropagation-math.ts';

const v = { x: 1, y: 2, z: -3 };
const merged = steps => Object.assign({}, ...steps.map(s => s.grads));

test('graph-walker: L = (x + y) × z', () => {
  const f = forward('basic', v);
  assert.equal(f.L, -9); assert.equal(f.values.a, 3);
  const steps = backwardSteps('basic', v);
  assert.equal(steps.length, 3);
  assert.deepEqual(steps[1].grads, { a: -3, z: 3 });
  assert.deepEqual(merged(steps), { L: 1, a: -3, z: 3, x: -3, y: -3 });
  assert.deepEqual(inputGrads('basic', v), { dx: -3, dy: -3, dz: 3 });
});

test('graph-walker: with the branch, L = (x + y) × z + x × z', () => {
  assert.equal(forward('branch', v).L, -12);
  const g = merged(backwardSteps('branch', v));
  assert.equal(g.x1 + g.x2, -6);
  assert.equal(g.z1 + g.z2, 4);
  assert.deepEqual(inputGrads('branch', v), { dx: -6, dy: -3, dz: 4 });
  // The sums agree with a numerical derivative.
  const L = (x, y, z) => forward('branch', { x, y, z }).L, h = 1e-6;
  for (const [x, y, z] of [[1, 2, -3], [-2.5, 0.5, 4], [0, 0, 0]]) {
    const d = inputGrads('branch', { x, y, z });
    assert.ok(Math.abs((L(x + h, y, z) - L(x - h, y, z)) / (2 * h) - d.dx) < 1e-6);
    assert.ok(Math.abs((L(x, y, z + h) - L(x, y, z - h)) / (2 * h) - d.dz) < 1e-6);
  }
});

test('graph-walker: shown numbers', () => {
  assert.equal(num(-3), '−3'); assert.equal(num(-0), '0'); assert.equal(num(0.1 + 0.2), '0.3');
  assert.equal(clampV(7), 5); assert.equal(clampV(Number.NaN), 0);
  assert.match(backwardSteps('branch', v).at(-1).rule, /∂L\/∂x = −3 \+ \(−3\) = −6、∂L\/∂z = 3 \+ 1 = 4/);
});

test('graph-walker: no edge label touches a node, an edge or another label', () => {
  const r = 15;
  const touches = (p, q, b) => {
    for (let i = 0; i <= 100; i++) {
      const x = p.x + (q.x - p.x) * i / 100, y = p.y + (q.y - p.y) * i / 100;
      if (x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1) return true;
    }
    return false;
  };
  for (const mode of ['basic', 'branch']) for (const w of [300, 360, 450, 560]) for (const x of [-5, 1, 5]) for (const y of [-5, 2, 5]) for (const z of [-5, -3, 5]) {
    const v = { x, y, z };
    const { nodes, edges, h } = graphLayout(mode, w);
    const at = id => nodes.find(n => n.id === id).at;
    const fwd = forward(mode, v);
    const grads = Object.assign({}, ...backwardSteps(mode, v).map(s => s.grads));
    const texts = {
      value: Object.fromEntries(edges.map(e => [e.id, `${e.name} = ${num(fwd.values[e.id])}`])),
      grad: Object.fromEntries(edges.map(e => [e.id, num(grads[e.id])])),
    };
    const spots = placeLabels(nodes, edges, texts, r);
    const boxes = [];
    for (const kind of ['value', 'grad']) for (const e of edges) {
      const c = spots[kind][e.id], hw = texts[kind][e.id].length * 7.5 / 2;
      const b = { x0: c.x - hw, x1: c.x + hw, y0: c.y - 6, y1: c.y + 6 };
      const where = `${mode} w=${w} (${x}, ${y}, ${z}) ${kind} ${e.id}`;
      assert.ok(b.x0 >= 0 && b.x1 <= w && b.y0 >= 0 && b.y1 <= h, `${where}: inside the figure`);
      for (const n of nodes) {
        const px = Math.max(b.x0, Math.min(b.x1, n.at.x)), py = Math.max(b.y0, Math.min(b.y1, n.at.y));
        assert.ok(Math.hypot(px - n.at.x, py - n.at.y) >= r, `${where}: clear of node ${n.id}`);
      }
      for (const f of edges) assert.ok(!touches(at(f.from), at(f.to), b), `${where}: clear of edge ${f.id}`);
      for (const o of boxes) assert.ok(!(b.x0 < o.x1 && o.x0 < b.x1 && b.y0 < o.y1 && o.y0 < b.y1), `${where}: clear of the other labels`);
      boxes.push(b);
    }
  }
});

test('graph-walker: the rules in English and Chinese have no Japanese and keep the numbers and gradients', () => {
  const kana = /[\u3040-\u30ff]/, cjk = /[\u3040-\u30ff\u3400-\u9fff]/;
  const nums = s => (s.match(/[−\d.]+/g) ?? []).join(' ');
  for (const mode of ['basic', 'branch']) for (const lang of ['en', 'zh']) {
    const ja = backwardSteps(mode, v), tr = backwardSteps(mode, v, lang);
    assert.equal(tr.length, ja.length);
    tr.forEach((s, i) => {
      assert.ok(!(lang === 'en' ? cjk : kana).test(s.rule), `${lang}: ${s.rule}`);
      assert.deepEqual(s.grads, ja[i].grads);
      assert.equal(nums(s.rule), nums(ja[i].rule), `${lang}: ${s.rule}`);
    });
  }
  assert.match(backwardSteps('branch', v, 'en').at(-1).rule, /∂L\/∂x = −3 \+ \(−3\) = −6, ∂L\/∂z = 3 \+ 1 = 4/);
});
