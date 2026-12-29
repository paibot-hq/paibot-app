import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ATTACK, CLASSES, MANY, SCENES, allows, judge, lookup } from './lesson-demos/programming/oop-math.ts';

const lesson = JSON.parse(readFileSync(new URL('./lessons/programming/oop.json', import.meta.url), 'utf8'));

test('oop: a method is looked for from the object\'s own class, also when an inherited method calls self', () => {
  // The same classes in JavaScript, which looks methods up the same way.
  class Monster { attack() { return ATTACK.Monster; } introduce() { return `攻撃力${this.attack()}`; } }
  class Slime extends Monster {}
  class Dragon extends Monster { attack() { return ATTACK.Dragon; } }
  class FireDragon extends Dragon { breath() { return this.attack() * 2; } }
  const real = { Monster, Slime, Dragon, FireDragon };
  for (const [name, cls] of Object.entries(real)) {
    assert.deepEqual(Object.getOwnPropertyNames(cls.prototype).filter(m => m !== 'constructor').sort(), [...CLASSES[name].methods].sort());
    for (const method of ['attack', 'introduce', 'breath']) {
      const states = lookup(name, method), object = new cls();
      assert.equal(states.at(-1).result, object[method] ? `${object[method]()}` : 'エラー', `${name}.${method}`);
      assert.ok(states.slice(0, -1).every(s => s.result === null));
      assert.equal(states[1].at, name, 'the search starts at the object\'s own class');
    }
  }
  assert.equal(lookup('FireDragon', 'introduce').at(-1).result, lesson.steps[4].quick.answer);
});

test('oop: what the multiplicities allow', () => {
  const ok = (customer, order) => SCENES.map(scene => { const v = judge(scene, customer, order); return v.badCustomer < 0 && v.badOrder < 0; });
  assert.deepEqual(ok('1', '0..*'), [true, true, false, false]);
  assert.deepEqual(ok('0..*', '1..*'), [false, true, true, true]);
  assert.deepEqual(ok('0..1', '1'), [false, false, true, false]);
  assert.deepEqual(ok('0..*', '0..*'), [true, true, true, true]);
  assert.deepEqual([0, 1, 2, 9].map(n => MANY.map(many => allows(many, n))), [[false, true, true, false], [true, true, true, true], [false, false, true, true], [false, false, true, true]]);
});
