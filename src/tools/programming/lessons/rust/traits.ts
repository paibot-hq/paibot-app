import type { Lesson } from '../../types';

export default {
  make: 'どんな型にも使える「いちばん大きいもの」を探す関数',
  lead: [
    '円も長方形も、面積を計算できます。犬もねこも、鳴くことができます。「できること」に名前をつけたものが**トレイト**です。',
    'これまで使ってきた `#[derive(Debug)]` や `.clone()` も、実はトレイトでした。種明かしの回です。',
  ],
  steps: [
    {
      heading: '「できること」を決めて、型ごとに書く',
      blocks: [
        { code: `trait Speak {
    fn speak(&self) -> String;
}

struct Dog;
struct Robot { number: i32 }

impl Speak for Dog {
    fn speak(&self) -> String {
        "ワン".to_string()
    }
}

impl Speak for Robot {
    fn speak(&self) -> String {
        format!("ワタシハ {} 号デス", self.number)
    }
}

fn main() {
    println!("{}", Dog.speak());
    println!("{}", Robot { number: 7 }.speak());
}`, prints: 'ワン\nワタシハ 7 号デス' },
        '`trait Speak { … }` は約束です。「`Speak` できるものは、`speak` を呼ぶと `String` を返す」とだけ決めます。',
        '`impl Speak for Dog { … }` で、「Dog は、こうやって約束を守ります」と書きます。',
        '`struct Dog;` は、項目を1つも持たない型です。',
        '約束した関数を書き忘れると、エラーになります。',
        { code: `trait Speak {
    fn speak(&self) -> String;
}

struct Cat;

impl Speak for Cat {}

fn main() {
    println!("{}", Cat.speak());
}`, fails: 'E0046' },
      ],
      exercise: {
        id: 'area', title: '面積を計算できるもの',
        task: ['トレイト `Area` を、`Circle` と `Square` の両方に書いてください。円は「半径 × 半径 × 3.14」、正方形は「1辺 × 1辺」とします。'],
        start: `trait Area {
    fn area(&self) -> f64;
}

struct Circle { radius: f64 }
struct Square { side: f64 }

fn main() {
    println!("{:.2}", Circle { radius: 2.0 }.area());
    println!("{:.2}", Square { side: 3.0 }.area());
}
`,
        answer: `trait Area {
    fn area(&self) -> f64;
}

struct Circle { radius: f64 }
struct Square { side: f64 }

impl Area for Circle {
    fn area(&self) -> f64 {
        self.radius * self.radius * 3.14
    }
}

impl Area for Square {
    fn area(&self) -> f64 {
        self.side * self.side
    }
}

fn main() {
    println!("{:.2}", Circle { radius: 2.0 }.area());
    println!("{:.2}", Square { side: 3.0 }.area());
}`,
        explain: '`impl トレイト for 型 { … }` を、型ごとに書きます。中身はちがっても、呼び方は同じ `.area()` です。',
        hints: ['`impl Area for Circle { fn area(&self) -> f64 { … } }` の形です。'],
        check: { out: true, tests: ['Area::area(&Circle { radius: 1.0 }) // 半径 1.0 の円', 'Area::area(&Square { side: 0.5 }) // 1辺 0.5 の正方形'] },
        wrong: [`trait Area {
    fn area(&self) -> f64;
}
struct Circle { radius: f64 }
struct Square { side: f64 }
impl Area for Circle {
    fn area(&self) -> f64 {
        self.radius * 2.0 * 3.14
    }
}
impl Area for Square {
    fn area(&self) -> f64 {
        self.side * self.side
    }
}
fn main() {
    println!("{:.2}", Circle { radius: 2.0 }.area());
    println!("{:.2}", Square { side: 3.0 }.area());
}`],
      },
    },
    {
      heading: '「できるもの」なら、何でも受け取る',
      blocks: [
        '引数の型を `&impl Speak` とすると、「`Speak` できるものなら何でも」という意味になります。',
        { code: `trait Speak {
    fn speak(&self) -> String;
}

struct Dog;
impl Speak for Dog {
    fn speak(&self) -> String { "ワン".to_string() }
}

struct Cat;
impl Speak for Cat {
    fn speak(&self) -> String { "ニャー".to_string() }
}

fn twice(animal: &impl Speak) {
    println!("{0} {0}", animal.speak());
}

fn main() {
    twice(&Dog);
    twice(&Cat);
}`, prints: 'ワン ワン\nニャー ニャー' },
        '`{0} {0}` は、「1つ目の値を2回入れる」という書き方です。',
        '同じことを、型に名前をつけて `fn twice<T: Speak>(animal: &T)` とも書けます。`T` は「あとで決まる型」、`: Speak` は「ただし `Speak` できるもの」です。こういう「型をあとで決める」書き方を**ジェネリクス**といいます。',
        '約束のない型を渡すと、呼び出したところで教えてくれます。',
        { code: `trait Speak {
    fn speak(&self) -> String;
}

fn twice(animal: &impl Speak) {
    println!("{0} {0}", animal.speak());
}

fn main() {
    twice(&5);
}`, fails: 'E0277' },
        '種類のちがうものを1つのならびに入れたいときは、`Vec<Box<dyn Speak>>` という型にして、`Box::new( )` で包みます。「`Speak` できる何かが入った箱」のならびです。',
        { code: `trait Speak {
    fn speak(&self) -> String;
}

struct Dog;
impl Speak for Dog {
    fn speak(&self) -> String { "ワン".to_string() }
}

struct Cat;
impl Speak for Cat {
    fn speak(&self) -> String { "ニャー".to_string() }
}

fn main() {
    let pets: Vec<Box<dyn Speak>> = vec![Box::new(Dog), Box::new(Cat)];
    for pet in &pets {
        println!("{}", pet.speak());
    }
}`, prints: 'ワン\nニャー' },
      ],
      exercise: {
        id: 'discount', title: '値段のあるもの',
        task: ['`Priced` は「値段がある」という約束です。`Priced` できるものを何でも借りて、2割引の値段（元の値段の8割）を返す関数 `sale_price` を作ってください。小数点の下は切り捨てます。たとえば、123円なら 98円です。'],
        start: `trait Priced {
    fn price(&self) -> i32;
}

struct Book { pages: i32 }
impl Priced for Book {
    fn price(&self) -> i32 { self.pages * 5 }
}

struct Pen;
impl Priced for Pen {
    fn price(&self) -> i32 { 120 }
}

fn main() {
    println!("{} {}", sale_price(&Book { pages: 300 }), sale_price(&Pen));
}
`,
        answer: `trait Priced {
    fn price(&self) -> i32;
}

struct Book { pages: i32 }
impl Priced for Book {
    fn price(&self) -> i32 { self.pages * 5 }
}

struct Pen;
impl Priced for Pen {
    fn price(&self) -> i32 { 120 }
}

fn sale_price(item: &impl Priced) -> i32 {
    item.price() * 80 / 100
}

fn main() {
    println!("{} {}", sale_price(&Book { pages: 300 }), sale_price(&Pen));
}`,
        explain: '`sale_price` は、本のことも、ペンのことも知りません。「値段がある」ことだけを当てにしているので、新しい商品が増えても、直さずに済みます。',
        hints: ['引数は `item: &impl Priced` です。', '2割引は、80 をかけて 100 で割ります。'],
        check: { out: true, tests: ['sale_price(&Book { pages: 101 })', 'sale_price(&Pen)'] },
        right: [`trait Priced {
    fn price(&self) -> i32;
}
struct Book { pages: i32 }
impl Priced for Book {
    fn price(&self) -> i32 { self.pages * 5 }
}
struct Pen;
impl Priced for Pen {
    fn price(&self) -> i32 { 120 }
}
fn sale_price<T: Priced>(item: &T) -> i32 {
    item.price() * 8 / 10
}
fn main() {
    println!("{} {}", sale_price(&Book { pages: 300 }), sale_price(&Pen));
}`],
        wrong: [`trait Priced {
    fn price(&self) -> i32;
}
struct Book { pages: i32 }
impl Priced for Book {
    fn price(&self) -> i32 { self.pages * 5 }
}
struct Pen;
impl Priced for Pen {
    fn price(&self) -> i32 { 120 }
}
fn sale_price(item: &Book) -> i32 {
    item.price() * 80 / 100
}
fn main() {
    println!("{} 96", sale_price(&Book { pages: 300 }));
}`],
      },
    },
    {
      heading: '用意されているトレイトと derive',
      blocks: [
        '標準で用意されているトレイトを知っておくと、エラーの意味がぐっと分かりやすくなります。',
        { table: { head: ['トレイト', 'できること', 'つけ方'], rows: [
          ['`Debug`', '`{:?}` で表示', '`derive`'],
          ['`Display`', '`{}` で表示', '自分で書く'],
          ['`Clone`', '`.clone()` で複製', '`derive`'],
          ['`Copy`', '渡すと自動でコピー', '`derive`（`Clone` もいる）'],
          ['`PartialEq`', '`==` で比べる', '`derive`'],
          ['`PartialOrd`', '`<` や `>` で比べる', '`derive`（`PartialEq` もいる）'],
        ] } },
        '`#[derive( )]` は「決まりきった中身だから、自動で書いておいて」というお願いです。',
        { code: `#[derive(Debug, Clone, PartialEq)]
struct Point { x: i32, y: i32 }

fn main() {
    let a = Point { x: 1, y: 2 };
    let b = a.clone();
    println!("{} {b:?}", a == b);
}`, prints: 'true Point { x: 1, y: 2 }' },
        '`{}` での見せ方は人が決めるものなので、`Display` は自分で書きます。形は決まっているので、そのまま使いまわせます。',
        { code: `use std::fmt;

struct Money(i32);

impl fmt::Display for Money {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "{}円", self.0)
    }
}

fn main() {
    println!("合計は{}です", Money(1200));
}`, prints: '合計は1200円です' },
        '`struct Money(i32)` は、項目に名前をつけない書き方で、中身は `.0` で取り出します。',
      ],
      exercise: {
        id: 'largest', title: '何でも比べられる「最大」',
        task: ['「比べられて（`PartialOrd`）、コピーできる（`Copy`）」型なら何でも使える、最大を返す関数 `largest` を作ってください。ならびには、1つ以上入っています。', '1行目は `fn largest<T: PartialOrd + Copy>(items: &[T]) -> T` です。'],
        start: `fn largest(items: &[i32]) -> i32 {
    let mut best = items[0];
    for &item in items {
        if item > best {
            best = item;
        }
    }
    best
}

fn main() {
    println!("{}", largest(&[3, 9, 4]));
    println!("{}", largest(&[0.5, 0.25]));
    println!("{}", largest(&['a', 'z', 'c']));
}
`,
        answer: `fn largest<T: PartialOrd + Copy>(items: &[T]) -> T {
    let mut best = items[0];
    for &item in items {
        if item > best {
            best = item;
        }
    }
    best
}

fn main() {
    println!("{}", largest(&[3, 9, 4]));
    println!("{}", largest(&[0.5, 0.25]));
    println!("{}", largest(&['a', 'z', 'c']));
}`,
        explain: '変えたのは1行目だけです。`>` を使うから `PartialOrd`、`items[0]` を取り出すから `Copy`。必要な「できること」を書くと、どんな型でも受け取れます。',
        hints: ['中身はそのままで、1行目だけを変えます。'],
        check: { out: true, tests: ['largest(&vec![-1.5, -0.5])', 'largest(&vec!["い", "あ"]) // 文字を比べる'] },
        right: [`fn largest<T>(items: &[T]) -> T
where
    T: PartialOrd + Copy,
{
    items.iter().copied().fold(items[0], |a, b| if b > a { b } else { a })
}
fn main() {
    println!("{}", largest(&[3, 9, 4]));
    println!("{}", largest(&[0.5, 0.25]));
    println!("{}", largest(&['a', 'z', 'c']));
}`],
        wrong: [`fn largest<T: Copy>(items: &[T]) -> T {
    items[0]
}
fn main() {
    println!("{}", largest(&[9, 3, 4]));
    println!("{}", largest(&[0.5, 0.25]));
    println!("{}", largest(&['z', 'a', 'c']));
}`],
      },
    },
  ],
  practice: [
    {
      id: 'derive', title: '足りない derive', level: 1,
      task: ['`main` を変えずに動くように、`Color` に必要なものを `derive` でつけてください。エラーが、何が足りないかを教えてくれます。'],
      start: `struct Color {
    r: u8,
    g: u8,
    b: u8,
}

fn main() {
    let red = Color { r: 255, g: 0, b: 0 };
    let copy = red.clone();
    println!("{}", red == copy);
    println!("{copy:?}");
}
`,
      answer: `#[derive(Debug, Clone, PartialEq)]
struct Color {
    r: u8,
    g: u8,
    b: u8,
}

fn main() {
    let red = Color { r: 255, g: 0, b: 0 };
    let copy = red.clone();
    println!("{}", red == copy);
    println!("{copy:?}");
}`,
      explain: '`.clone()` には `Clone`、`==` には `PartialEq`、`{:?}` には `Debug` が必要です。どれも、ならべて書けます。',
      hints: ['`#[derive(…, …, …)]` を `struct` の上に書きます。', '必要なのは3つです。'],
      check: { out: true, tests: ['Color { r: 1, g: 2, b: 3 } == Color { r: 1, g: 2, b: 4 } // 1か所ちがう色を比べる'] },
      wrong: [`#[derive(Debug, Clone)]
struct Color {
    r: u8,
    g: u8,
    b: u8,
}
fn main() {
    let red = Color { r: 255, g: 0, b: 0 };
    let copy = red.clone();
    println!("{}", red.r == copy.r);
    println!("{copy:?}");
}`],
    },
    {
      id: 'display', title: '時刻を見やすく', level: 2,
      task: ['`Time` に `Display` を書いて、`{}` で `9:05` のように表示できるようにしてください。分は、必ず2けたで見せます（`{:02}` は「2けたになるまで 0 を入れる」）。'],
      start: `use std::fmt;

struct Time { hour: i32, minute: i32 }

fn main() {
    println!("{} {}", Time { hour: 9, minute: 5 }, Time { hour: 18, minute: 30 });
}
`,
      answer: `use std::fmt;

struct Time { hour: i32, minute: i32 }

impl fmt::Display for Time {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "{}:{:02}", self.hour, self.minute)
    }
}

fn main() {
    println!("{} {}", Time { hour: 9, minute: 5 }, Time { hour: 18, minute: 30 });
}`,
      explain: '一度書いておけば、`println!` でも `format!` でも、`.to_string()` でも使えます。',
      hints: ['上の `Money` の形を、そのまままねします。', '`write!(f, "{}:{:02}", …)` です。行の終わりに `;` はつけません。'],
      check: { out: true, tests: ['Time { hour: 0, minute: 0 }.to_string()'] },
      wrong: [`use std::fmt;
struct Time { hour: i32, minute: i32 }
impl fmt::Display for Time {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "{}:{}", self.hour, self.minute)
    }
}
fn main() {
    println!("{} {}", Time { hour: 9, minute: 5 }, Time { hour: 18, minute: 30 });
}`],
    },
    {
      id: 'layers', title: 'AIの層をつなぐ', level: 3,
      task: ['ニューラルネットは「層」を順に通していきます。トレイト `Layer` を、2つの層に書いてください。', '`Scale(f64)` は、全部の値にその数をかけます。`Relu` は、0より小さい値を 0.0 にします。', '続けて、入力を全部の層に順に通して答えを返す関数 `run` も作ります。'],
      start: `trait Layer {
    fn forward(&self, input: Vec<f64>) -> Vec<f64>;
}

struct Scale(f64);
struct Relu;

fn main() {
    let layers: Vec<Box<dyn Layer>> = vec![Box::new(Scale(2.0)), Box::new(Relu), Box::new(Scale(0.5))];
    println!("{:?}", run(&layers, vec![1.0, -3.0, 0.5]));
}
`,
      answer: `trait Layer {
    fn forward(&self, input: Vec<f64>) -> Vec<f64>;
}

struct Scale(f64);
struct Relu;

impl Layer for Scale {
    fn forward(&self, input: Vec<f64>) -> Vec<f64> {
        input.into_iter().map(|x| x * self.0).collect()
    }
}

impl Layer for Relu {
    fn forward(&self, input: Vec<f64>) -> Vec<f64> {
        input.into_iter().map(|x| x.max(0.0)).collect()
    }
}

fn run(layers: &[Box<dyn Layer>], input: Vec<f64>) -> Vec<f64> {
    let mut values = input;
    for layer in layers {
        values = layer.forward(values);
    }
    values
}

fn main() {
    let layers: Vec<Box<dyn Layer>> = vec![Box::new(Scale(2.0)), Box::new(Relu), Box::new(Scale(0.5))];
    println!("{:?}", run(&layers, vec![1.0, -3.0, 0.5]));
}`,
      explain: '前の層の答えを、持ち主ごと次の層に渡していきます。本物のAIの道具も、「層」という約束を決めて、いろいろな種類をつなげる作りになっています。',
      hints: ['`Scale` の中の数は `self.0` です。', '`run` は `let mut values = input;` から始め、`values = layer.forward(values);` をくり返します。'],
      check: { out: true, tests: ['Scale(-1.0).forward(vec![2.0, -3.0])', 'Relu.forward(vec![-0.5, 4.0])', 'run(&vec![], vec![7.0]) // 層が1つもないとき'] },
      wrong: [`trait Layer {
    fn forward(&self, input: Vec<f64>) -> Vec<f64>;
}
struct Scale(f64);
struct Relu;
impl Layer for Scale {
    fn forward(&self, input: Vec<f64>) -> Vec<f64> {
        input.into_iter().map(|x| x * self.0).collect()
    }
}
impl Layer for Relu {
    fn forward(&self, input: Vec<f64>) -> Vec<f64> {
        input.into_iter().map(|x| x.abs()).collect()
    }
}
fn run(layers: &[Box<dyn Layer>], input: Vec<f64>) -> Vec<f64> {
    let mut values = input;
    for layer in layers {
        values = layer.forward(values);
    }
    values
}
fn main() {
    let layers: Vec<Box<dyn Layer>> = vec![Box::new(Scale(2.0)), Box::new(Relu), Box::new(Scale(0.5))];
    println!("{:?}", run(&layers, vec![1.0, -3.0, 0.5]));
}`],
    },
  ],
  summary: [
    'トレイトは「できること」の約束。`impl トレイト for 型` で、型ごとに中身を書く。',
    '`&impl トレイト` や `<T: トレイト>` で、「それができる型なら何でも」受け取れる。',
    '`Debug`、`Clone`、`PartialEq` などは `#[derive( )]` で自動でつけられる。',
  ],
  next: '次は「ライフタイム」。所有権の話の、最後のピースです。',
} satisfies Lesson;
