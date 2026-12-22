import type { Lesson } from '../../types';

export default {
  make: '名前・値段・在庫を持ち、自分で合計を計算できる「商品」',
  lead: [
    '商品には、名前と値段と在庫があります。ばらばらの変数にすると、どれがどの商品のものか分からなくなります。',
    '`struct`（構造体）を使うと、名前をつけてひとまとめにできます。さらに、その値にできること（メソッド）もいっしょに書けます。',
  ],
  steps: [
    {
      heading: 'struct で、ひとまとめにする',
      blocks: [
        { code: `struct Item {
    name: String,
    price: i32,
    stock: i32,
}

fn main() {
    let item = Item { name: String::from("ノート"), price: 180, stock: 25 };
    println!("{}は{}円", item.name, item.price);
}`, prints: 'ノートは180円' },
        '`struct` は設計図です。`Item { … }` で、設計図どおりの実物を作ります。中の値は `.` で取り出します。',
        '全部の項目に値を入れないと、作れません。入れ忘れは、動かす前に見つかります。',
        '中身を変えたいときは、変数のほうに `mut` をつけます。',
        { code: `struct Item {
    name: String,
    stock: i32,
}

fn main() {
    let mut item = Item { name: String::from("ノート"), stock: 25 };
    item.stock -= 5;
    println!("{}は残り{}", item.name, item.stock);
}`, prints: 'ノートは残り20' },
        '`{:?}` で丸ごと表示したいときは、`struct` の上に `#[derive(Debug)]` と書きます。「表示のしかたは、おまかせで作って」という意味です。',
        { code: `#[derive(Debug)]
struct Item {
    name: String,
    price: i32,
}

fn main() {
    let item = Item { name: String::from("ペン"), price: 120 };
    println!("{item:?}");
}`, prints: 'Item { name: "ペン", price: 120 }' },
      ],
      exercise: {
        id: 'book', title: '本の設計図',
        task: ['題名 `title`（`String`）とページ数 `pages`（`i32`）を持つ `Book` を作ってください。`{:?}` で表示できるようにもします。', '`main` は変えません。'],
        start: `// ここに struct Book を書く

fn main() {
    let book = Book { title: String::from("Rust入門"), pages: 320 };
    println!("{}ページ", book.pages);
    println!("{book:?}");
}
`,
        answer: `#[derive(Debug)]
struct Book {
    title: String,
    pages: i32,
}

fn main() {
    let book = Book { title: String::from("Rust入門"), pages: 320 };
    println!("{}ページ", book.pages);
    println!("{book:?}");
}`,
        explain: '`#[derive(Debug)]` は、`struct` のすぐ上に書きます。自分で作った型は、これがないと `{:?}` で表示できません。',
        hints: ['`struct Book { title: String, pages: i32, }` です。', 'その上に `#[derive(Debug)]` をつけます。'],
        check: { out: true, tests: ['Book { title: String::from("あ"), pages: 1 }'] },
        wrong: [`struct Book {
    title: String,
    pages: i32,
}
fn main() {
    let book = Book { title: String::from("Rust入門"), pages: 320 };
    println!("{}ページ", book.pages);
}`],
      },
    },
    {
      heading: 'impl で、できることを足す',
      blocks: [
        '`impl 名前 { … }` の中に関数を書くと、その型の値から `.` で呼べます。これを**メソッド**といいます。',
        { code: `struct Item {
    price: i32,
    stock: i32,
}

impl Item {
    fn total(&self) -> i32 {
        self.price * self.stock
    }

    fn sell(&mut self, count: i32) {
        self.stock -= count;
    }
}

fn main() {
    let mut item = Item { price: 180, stock: 25 };
    println!("{}", item.total());
    item.sell(5);
    println!("{}", item.total());
}`, prints: '4500\n3600' },
        '`self` は「この値自身」です。所有権の章で習った3つの渡し方が、そのまま出てきます。',
        { table: { head: ['1つ目の引数', '意味', '呼んだあと'], rows: [
          ['`&self`', '借りて読む', '使える'],
          ['`&mut self`', '借りて書きかえる', '使える'],
          ['`self`', '持ち主ごともらう', 'もう使えない'],
        ] } },
        '呼ぶ側では `item.total()` と書くだけです。`&` は、Rust が自動でつけてくれます。',
      ],
      exercise: {
        id: 'account', title: '口座を作る',
        task: ['`Account` に、2つのメソッドを足してください。', '`deposit(&mut self, amount: i32)` は、残高を `amount` 円増やします。', '`is_rich(&self) -> bool` は、残高が 10000円以上なら `true` を返します。'],
        start: `struct Account {
    balance: i32,
}

impl Account {

}

fn main() {
    let mut account = Account { balance: 8000 };
    println!("{}", account.is_rich());
    account.deposit(3000);
    println!("{} {}", account.balance, account.is_rich());
}
`,
        answer: `struct Account {
    balance: i32,
}

impl Account {
    fn deposit(&mut self, amount: i32) {
        self.balance += amount;
    }

    fn is_rich(&self) -> bool {
        self.balance >= 10000
    }
}

fn main() {
    let mut account = Account { balance: 8000 };
    println!("{}", account.is_rich());
    account.deposit(3000);
    println!("{} {}", account.balance, account.is_rich());
}`,
        explain: '書きかえるほうだけが `&mut self` です。メソッドの1行目を見れば、残高が変わるかどうかが分かります。',
        hints: ['中の値は `self.balance` です。', '増やすのは `self.balance += amount;` です。'],
        check: { out: true, tests: ['{ let mut a = Account { balance: 9999 }; a.deposit(1); (a.balance, a.is_rich()) } // 9999円に1円を入金'] },
        wrong: [`struct Account {
    balance: i32,
}
impl Account {
    fn deposit(&mut self, amount: i32) {
        self.balance = amount;
    }
    fn is_rich(&self) -> bool {
        self.balance >= 10000
    }
}
fn main() {
    let mut account = Account { balance: 8000 };
    println!("{}", account.is_rich());
    account.deposit(11000);
    println!("{} {}", account.balance, account.is_rich());
}`],
      },
    },
    {
      heading: 'new で作りやすくする',
      blocks: [
        '毎回 `String::from` と全部の項目を書くのは大変です。作るための関数を `new` という名前で用意しておくのが、Rust のならわしです。',
        { code: `struct Item {
    name: String,
    price: i32,
    stock: i32,
}

impl Item {
    fn new(name: &str, price: i32) -> Item {
        Item { name: name.to_string(), price, stock: 0 }
    }
}

fn main() {
    let item = Item::new("ノート", 180);
    println!("{} {} {}", item.name, item.price, item.stock);
}`, prints: 'ノート 180 0' },
        '`self` のない関数は、`Item::new( )` のように `::` で呼びます。`String::from` や `Vec::new` も、実はこれと同じ仕組みです。',
        '`price: price` のように同じ名前になるときは、`price` とだけ書けます。',
        { guess: '`struct` も、別の名前に渡すと持ち主が移るでしょうか。', code: `struct Item { price: i32 }

fn main() {
    let a = Item { price: 100 };
    let b = a;
    println!("{}", a.price + b.price);
}`, choices: ['200', '100', 'エラーになる'], answer: 'エラーになる', why: '自分で作った型は、中身が数だけでも、ふつうは移ります。複製したいなら `#[derive(Clone)]` をつけて `.clone()`、数のように自動でコピーしたいなら `#[derive(Clone, Copy)]` をつけます（`Copy` をつけられるのは、中身が全部、数のような自動でコピーされる型のときだけです）。' },
      ],
      exercise: {
        id: 'player', title: 'ゲームのキャラクター',
        task: ['`Player` に、名前だけを受け取って作る `new` を足してください。はじめの体力 `hp` は 100 です。', '`damage(&mut self, amount: i32)` も足します。体力を減らしますが、0 より小さくはしません。'],
        start: `struct Player {
    name: String,
    hp: i32,
}

impl Player {

}

fn main() {
    let mut player = Player::new("ゆうしゃ");
    player.damage(30);
    println!("{} {}", player.name, player.hp);
    player.damage(500);
    println!("{} {}", player.name, player.hp);
}
`,
        answer: `struct Player {
    name: String,
    hp: i32,
}

impl Player {
    fn new(name: &str) -> Player {
        Player { name: name.to_string(), hp: 100 }
    }

    fn damage(&mut self, amount: i32) {
        self.hp = (self.hp - amount).max(0);
    }
}

fn main() {
    let mut player = Player::new("ゆうしゃ");
    player.damage(30);
    println!("{} {}", player.name, player.hp);
    player.damage(500);
    println!("{} {}", player.name, player.hp);
}`,
        explain: '「0より小さくしない」決まりをメソッドの中に入れておけば、使う人が毎回気をつけなくて済みます。`.max(0)` は「0と比べて大きいほう」です。',
        hints: ['`new` は `Player { name: name.to_string(), hp: 100 }` を返します。', '減らしてから、0より小さければ0にします。'],
        check: { out: true, tests: ['{ let mut p = Player::new("a"); p.damage(100); p.hp } // ちょうど100減らす', '{ let mut p = Player::new("a"); p.damage(1); p.damage(2); (p.name, p.hp) } // 1と2を続けて減らす'] },
        right: [`struct Player {
    name: String,
    hp: i32,
}
impl Player {
    fn new(name: &str) -> Self {
        Self { name: String::from(name), hp: 100 }
    }
    fn damage(&mut self, amount: i32) {
        if amount > self.hp {
            self.hp = 0;
        } else {
            self.hp -= amount;
        }
    }
}
fn main() {
    let mut player = Player::new("ゆうしゃ");
    player.damage(30);
    println!("{} {}", player.name, player.hp);
    player.damage(500);
    println!("{} {}", player.name, player.hp);
}`],
        wrong: [`struct Player {
    name: String,
    hp: i32,
}
impl Player {
    fn new(name: &str) -> Player {
        Player { name: name.to_string(), hp: 100 }
    }
    fn damage(&mut self, amount: i32) {
        self.hp -= amount;
    }
}
fn main() {
    let mut player = Player::new("ゆうしゃ");
    player.damage(30);
    println!("{} {}", player.name, player.hp);
    player.damage(500);
    println!("{} {}", player.name, player.hp);
}`],
      },
    },
  ],
  practice: [
    {
      id: 'rect', title: '長方形', level: 1,
      task: ['たて `height` と横 `width`（どちらも `f64`）を持つ `Rect` に、面積を返す `area` と、まわりの長さを返す `perimeter` を足してください。どちらも `&self` を受け取り、`f64` を返します。'],
      start: `struct Rect {
    height: f64,
    width: f64,
}

fn main() {
    let rect = Rect { height: 3.0, width: 4.5 };
    println!("{} {}", rect.area(), rect.perimeter());
}
`,
      answer: `struct Rect {
    height: f64,
    width: f64,
}

impl Rect {
    fn area(&self) -> f64 {
        self.height * self.width
    }

    fn perimeter(&self) -> f64 {
        (self.height + self.width) * 2.0
    }
}

fn main() {
    let rect = Rect { height: 3.0, width: 4.5 };
    println!("{} {}", rect.area(), rect.perimeter());
}`,
      explain: '`&self` で借りているだけなので、`rect` から何回でもメソッドを呼べます。',
      hints: ['`impl Rect { … }` の中に2つ書きます。', '小数の計算なので、2倍は `* 2.0` です。'],
      check: { out: true, tests: ['Rect { height: 1.0, width: 2.0 }.area()', 'Rect { height: 1.0, width: 2.0 }.perimeter()'] },
      wrong: [`struct Rect {
    height: f64,
    width: f64,
}
impl Rect {
    fn area(&self) -> f64 {
        self.height * self.width
    }
    fn perimeter(&self) -> f64 {
        self.height + self.width * 2.0
    }
}
fn main() {
    let rect = Rect { height: 3.0, width: 4.5 };
    println!("{} {}", rect.area(), rect.perimeter());
}`],
    },
    {
      id: 'cart', title: '買い物かご', level: 2,
      task: ['`Cart` は、値段のならび `prices`（`Vec<i32>`）を持ちます。次の3つを作ってください。', '空のかごを作る `new()`、値段を1つ足す `add(&mut self, price: i32)`、合計を返す `total(&self) -> i32`。'],
      start: `struct Cart {
    prices: Vec<i32>,
}

fn main() {
    let mut cart = Cart::new();
    cart.add(450);
    cart.add(520);
    println!("{}点で{}円", cart.prices.len(), cart.total());
}
`,
      answer: `struct Cart {
    prices: Vec<i32>,
}

impl Cart {
    fn new() -> Cart {
        Cart { prices: Vec::new() }
    }

    fn add(&mut self, price: i32) {
        self.prices.push(price);
    }

    fn total(&self) -> i32 {
        let mut total = 0;
        for price in &self.prices {
            total += price;
        }
        total
    }
}

fn main() {
    let mut cart = Cart::new();
    cart.add(450);
    cart.add(520);
    println!("{}点で{}円", cart.prices.len(), cart.total());
}`,
      explain: '`total` は `&self` で借りているだけなので、中身を持っていくことはできません。だから `for price in &self.prices` と、`&` をつけてくり返します。',
      hints: ['`new` は `Cart { prices: Vec::new() }` を返します。', '合計は `for price in &self.prices` で足します。'],
      check: { out: true, tests: ['Cart::new().total()', '{ let mut c = Cart::new(); c.add(1); c.add(2); c.add(3); c.total() } // 1・2・3 を足す'] },
      right: [`struct Cart {
    prices: Vec<i32>,
}
impl Cart {
    fn new() -> Self {
        Self { prices: vec![] }
    }
    fn add(&mut self, price: i32) {
        self.prices.push(price);
    }
    fn total(&self) -> i32 {
        self.prices.iter().sum()
    }
}
fn main() {
    let mut cart = Cart::new();
    cart.add(450);
    cart.add(520);
    println!("{}点で{}円", cart.prices.len(), cart.total());
}`],
      wrong: [`struct Cart {
    prices: Vec<i32>,
}
impl Cart {
    fn new() -> Cart {
        Cart { prices: vec![0] }
    }
    fn add(&mut self, price: i32) {
        self.prices.push(price);
    }
    fn total(&self) -> i32 {
        self.prices.iter().sum()
    }
}
fn main() {
    let mut cart = Cart::new();
    cart.add(450);
    cart.add(520);
    println!("{}点で{}円", cart.prices.len(), cart.total());
}`],
    },
    {
      id: 'neuron', title: 'AIの部品：ニューロン', level: 3,
      task: ['ニューロンは「入力と重みの内積に、バイアスを足す」計算をします。`Neuron` に、入力を `&[f64]` で借りて答えを返す `predict` を足してください。', '答え = 入力[0]×重み[0] + 入力[1]×重み[1] + … + バイアス、です。'],
      start: `struct Neuron {
    weights: Vec<f64>,
    bias: f64,
}

fn main() {
    let neuron = Neuron { weights: vec![0.5, -1.0], bias: 2.0 };
    println!("{}", neuron.predict(&[4.0, 1.0]));
}
`,
      answer: `struct Neuron {
    weights: Vec<f64>,
    bias: f64,
}

impl Neuron {
    fn predict(&self, inputs: &[f64]) -> f64 {
        let mut total = self.bias;
        for i in 0..self.weights.len() {
            total += inputs[i] * self.weights[i];
        }
        total
    }
}

fn main() {
    let neuron = Neuron { weights: vec![0.5, -1.0], bias: 2.0 };
    println!("{}", neuron.predict(&[4.0, 1.0]));
}`,
      explain: '4×0.5 + 1×(−1) + 2 = 3 です。バイアスから始めて足していくと、最後に足し忘れることがありません。',
      hints: ['`let mut total = self.bias;` から始めます。', '重みは `self.weights[i]`、入力は `inputs[i]` です。'],
      check: { out: true, tests: ['Neuron { weights: vec![1.0, 2.0, 3.0], bias: -1.0 }.predict(&vec![1.0, 1.0, 1.0])', 'Neuron { weights: vec![], bias: 0.5 }.predict(&vec![])'] },
      right: [`struct Neuron {
    weights: Vec<f64>,
    bias: f64,
}
impl Neuron {
    fn predict(&self, inputs: &[f64]) -> f64 {
        self.weights.iter().zip(inputs).map(|(w, x)| w * x).sum::<f64>() + self.bias
    }
}
fn main() {
    let neuron = Neuron { weights: vec![0.5, -1.0], bias: 2.0 };
    println!("{}", neuron.predict(&[4.0, 1.0]));
}`],
      wrong: [`struct Neuron {
    weights: Vec<f64>,
    bias: f64,
}
impl Neuron {
    fn predict(&self, inputs: &[f64]) -> f64 {
        let mut total = 0.0;
        for i in 0..self.weights.len() {
            total += inputs[i] * self.weights[i] + self.bias;
        }
        total
    }
}
fn main() {
    let neuron = Neuron { weights: vec![0.5, -1.0], bias: 2.0 };
    println!("{}", neuron.predict(&[4.0, 1.0]));
}`],
    },
  ],
  summary: [
    '`struct` で、名前のついた値をひとまとめにする。`#[derive(Debug)]` で `{:?}` が使える。',
    '`impl` の中にメソッドを書く。読むだけなら `&self`、書きかえるなら `&mut self`。',
    '作るための関数は `new` という名前にして、`型の名前::new( )` で呼ぶ。',
  ],
  next: '次は `enum`。「どれか1つ」を表す型で、Rust のいちばんの人気者です。',
} satisfies Lesson;
