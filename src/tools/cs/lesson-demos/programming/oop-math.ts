// The runs of the oop demos (./oop.tsx): where a method is looked for, class by class (lookup), and what a class diagram's
// multiplicities allow (multiplicity).

export type ClassName = 'Monster' | 'Slime' | 'Dragon' | 'FireDragon';
export type Method = 'introduce' | 'attack' | 'breath';
export const CLASSES: Record<ClassName, { parent: ClassName | null; methods: readonly Method[] }> = {
  Monster: { parent: null, methods: ['introduce', 'attack'] },
  Slime: { parent: 'Monster', methods: [] },
  Dragon: { parent: 'Monster', methods: ['attack'] },
  FireDragon: { parent: 'Dragon', methods: ['breath'] },
};
export const ATTACK: Partial<Record<ClassName, number>> = { Monster: 5, Dragon: 30 };
export const BODY: Record<Method, string> = { introduce: '"攻撃力" + str(self.attack())', attack: '数を返す', breath: 'self.attack() * 2' };

export interface LookState { at: ClassName | null; method: Method; found: boolean; self: ClassName; result: string | null; say: string }

// Looks for the method from the class of the object itself, up through the parents; self.attack() inside starts again from the bottom.
export function lookup(self: ClassName, method: Method): LookState[] {
  const states: LookState[] = [{ at: null, method, found: false, self, result: null, say: `${self} のインスタンスに ${method}() を頼みます。どのクラスの ${method} が動くでしょう。` }];
  const search = (name: Method): ClassName | null => {
    let at: ClassName | null = self;
    while (at) {
      const has = CLASSES[at].methods.includes(name), parent: ClassName | null = CLASSES[at].parent;
      states.push({ at, method: name, found: has, self, result: null, say: has ? `${at} に ${name} がありました。これを実行します。` : parent ? `${at} に ${name} は書かれていません。親の ${parent} を探します。` : `${at} にもありません。もう親がいないので、エラーになります。` });
      if (has) return at;
      at = parent;
    }
    return null;
  };
  const end = (at: ClassName, result: string, say: string) => states.push({ at, method, found: true, self, result, say });
  const where = search(method);
  if (where === null) { states[states.length - 1].result = 'エラー'; return states; }
  if (method === 'attack') { end(where, `${ATTACK[where]}`, `${where} の attack が ${ATTACK[where]} を返しました。`); return states; }
  states.push({ at: where, method, found: true, self, result: null, say: `${where} の ${method} の中で self.attack() を呼びます。self は ${self} のインスタンスなので、また ${self} から探します。` });
  const inner = search('attack')!, power = ATTACK[inner]!;
  const result = method === 'introduce' ? `攻撃力${power}` : `${power * 2}`;
  end(where, result, `${inner} の attack が ${power} を返したので、${method} の結果は「${result}」です。`);
  return states;
}

export type Many = '1' | '0..1' | '0..*' | '1..*';
export const MANY: readonly Many[] = ['1', '0..1', '0..*', '1..*'];
export function range(many: Many): [number, number] {
  const [low, high = low] = many.split('..');
  return [Number(low), high === '*' ? Infinity : Number(high)];
}
export const allows = (many: Many, count: number) => { const [low, high] = range(many); return low <= count && count <= high; };

export interface Scene { name: string; customers: number; orders: number; links: readonly (readonly [number, number])[] }
export const SCENES: readonly Scene[] = [
  { name: '注文のない客', customers: 1, orders: 0, links: [] },
  { name: '3件頼んだ客', customers: 1, orders: 3, links: [[0, 0], [0, 1], [0, 2]] },
  { name: '客のない注文', customers: 0, orders: 1, links: [] },
  { name: '2人で1件', customers: 2, orders: 1, links: [[0, 0], [1, 0]] },
];
// `customer` is written at the customers' end: how many customers one order has; `order` at the orders' end.
export function judge(scene: Scene, customer: Many, order: Many) {
  const ordersOf = Array.from({ length: scene.customers }, (_, c) => scene.links.filter(([x]) => x === c).length);
  const customersOf = Array.from({ length: scene.orders }, (_, o) => scene.links.filter(([, y]) => y === o).length);
  return { ordersOf, customersOf, badCustomer: ordersOf.findIndex(n => !allows(order, n)), badOrder: customersOf.findIndex(n => !allows(customer, n)) };
}
export const inWords = (many: Many, unit: string) => ({ 1: `ちょうど1${unit}`, '0..1': `0か1${unit}`, '0..*': `0${unit}以上、何${unit}でも`, '1..*': `1${unit}以上` })[many];
