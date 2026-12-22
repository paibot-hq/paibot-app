import type { Lesson } from '../../types';

export default {
  make: '注文の状態を取りちがえない、案内メッセージ',
  lead: [
    '信号は「赤・黄・青」のどれか1つです。これを文字で `"red"` と書くと、`"rad"` と打ちまちがえても気づけません。',
    '`enum`（列挙型）は「この中のどれか1つ」を表す型です。`match` と組み合わせると、書き忘れまで見つけてくれます。',
  ],
  steps: [
    {
      heading: 'どれか1つ、を型にする',
      blocks: [
        { code: `enum Light {
    Red,
    Yellow,
    Green,
}

fn action(light: &Light) -> &str {
    match light {
        Light::Red => "止まる",
        Light::Yellow => "注意する",
        Light::Green => "進む",
    }
}

fn main() {
    let light = Light::Red;
    println!("{}", action(&light));
    println!("{}", action(&Light::Green));
}`, prints: '止まる\n進む' },
        '1つ1つを**バリアント**といい、`Light::Red` のように `型の名前::` をつけて使います。',
        '`match` で1つでも書き忘れると、エラーになります。あとからバリアントを増やしたときも、直すべき場所を全部教えてくれます。',
        { code: `enum Light { Red, Yellow, Green }

fn action(light: &Light) -> &str {
    match light {
        Light::Red => "止まる",
        Light::Green => "進む",
    }
}

fn main() {
    println!("{}", action(&Light::Yellow));
}`, fails: 'E0004' },
        { trap: '`_ => …`（それ以外）と書くとエラーは消えますが、書き忘れを教えてもらえなくなります。`enum` では、なるべく全部ならべましょう。' },
      ],
      exercise: {
        id: 'size', title: '飲み物のサイズ',
        task: ['`S`・`M`・`L` の3つを持つ `Size` を作り、値段を返す関数 `price` を書いてください。S は 300、M は 380、L は 460円です。'],
        start: `// ここに enum Size と fn price を書く

fn main() {
    println!("{} {} {}", price(&Size::S), price(&Size::M), price(&Size::L));
}
`,
        answer: `enum Size {
    S,
    M,
    L,
}

fn price(size: &Size) -> i32 {
    match size {
        Size::S => 300,
        Size::M => 380,
        Size::L => 460,
    }
}

fn main() {
    println!("{} {} {}", price(&Size::S), price(&Size::M), price(&Size::L));
}`,
        explain: '「ありえないサイズが来たら」という処理は、いりません。`Size` には、この3つしかないからです。',
        hints: ['`enum Size { S, M, L }` です。', '`fn price(size: &Size) -> i32` の中で `match size { … }` とします。'],
        check: { out: true, tests: ['price(&Size::S)', 'price(&Size::L)'] },
        wrong: [`enum Size { S, M, L }
fn price(size: &Size) -> i32 {
    match size {
        Size::S => 300,
        _ => 380,
    }
}
fn main() {
    println!("{} {} {}", price(&Size::S), price(&Size::M), price(&Size::L));
}`],
      },
    },
    {
      heading: 'バリアントに、値を持たせる',
      blocks: [
        '`enum` のすごいところは、バリアントごとに、ちがう値を持てることです。',
        { code: `enum Payment {
    Cash,
    Card(String),
    Points { used: i32, rest: i32 },
}

fn describe(payment: &Payment) -> String {
    match payment {
        Payment::Cash => "現金".to_string(),
        Payment::Card(brand) => format!("カード（{brand}）"),
        Payment::Points { used, rest } => format!("{used}ポイント使用、残り{rest}"),
    }
}

fn main() {
    println!("{}", describe(&Payment::Cash));
    println!("{}", describe(&Payment::Card("VISA".to_string())));
    println!("{}", describe(&Payment::Points { used: 300, rest: 120 }));
}`, prints: '現金\nカード（VISA）\n300ポイント使用、残り120' },
        '`Payment::Card(brand) =>` のように書くと、中の値を取り出して名前をつけられます。',
        '「現金なのにカード会社が入っている」のような、ありえない組み合わせは、そもそも作れません。',
        { tip: '`&` で借りたものを `match` すると、中の値も借りた形で取り出されます。数を比べたり計算したりするときや、`bool` を `if` で調べるときは、`*used` や `if *ok` のように `*` が必要なことがあります。' },
      ],
      exercise: {
        id: 'shape', title: '図形の面積',
        task: ['`Shape` は、半径を持つ `Circle(f64)` か、たてと横を持つ `Rect { height, width }` のどちらかです。面積を返す関数 `area` を完成させてください。', '円の面積は「半径 × 半径 × 円周率」。円周率は `std::f64::consts::PI` です。'],
        start: `enum Shape {
    Circle(f64),
    Rect { height: f64, width: f64 },
}

fn area(shape: &Shape) -> f64 {
    0.0
}

fn main() {
    println!("{:.2}", area(&Shape::Circle(2.0)));
    println!("{:.2}", area(&Shape::Rect { height: 3.0, width: 1.5 }));
}
`,
        answer: `enum Shape {
    Circle(f64),
    Rect { height: f64, width: f64 },
}

fn area(shape: &Shape) -> f64 {
    match shape {
        Shape::Circle(radius) => radius * radius * std::f64::consts::PI,
        Shape::Rect { height, width } => height * width,
    }
}

fn main() {
    println!("{:.2}", area(&Shape::Circle(2.0)));
    println!("{:.2}", area(&Shape::Rect { height: 3.0, width: 1.5 }));
}`,
        explain: '形がちがっても「図形の面積」という1つの関数で済みます。三角形を足したくなったら、`enum` に足せば、直すところを Rust が教えてくれます。',
        hints: ['`Shape::Circle(radius) => …` と、`Shape::Rect { height, width } => …` の2つを書きます。'],
        check: { out: true, tests: ['area(&Shape::Circle(1.0))', 'area(&Shape::Rect { height: 2.0, width: 5.0 })'] },
        wrong: [`enum Shape {
    Circle(f64),
    Rect { height: f64, width: f64 },
}
fn area(shape: &Shape) -> f64 {
    match shape {
        Shape::Circle(radius) => radius * 2.0 * std::f64::consts::PI,
        Shape::Rect { height, width } => height * width,
    }
}
fn main() {
    println!("{:.2}", area(&Shape::Circle(2.0)));
    println!("{:.2}", area(&Shape::Rect { height: 3.0, width: 1.5 }));
}`],
      },
    },
    {
      heading: 'enum にもメソッドを。1つだけ調べるなら if let',
      blocks: [
        '`struct` と同じように、`impl` でメソッドを足せます。状態を次へ進めるメソッドを作ってみます。',
        { code: `#[derive(Debug)]
enum Order {
    Waiting,
    Shipped(String),
    Arrived,
}

impl Order {
    fn message(&self) -> String {
        match self {
            Order::Waiting => "準備しています".to_string(),
            Order::Shipped(number) => format!("発送しました（{number}）"),
            Order::Arrived => "お届けしました".to_string(),
        }
    }
}

fn main() {
    let orders = vec![Order::Waiting, Order::Shipped("A-12".to_string()), Order::Arrived];
    for order in &orders {
        println!("{}", order.message());
    }
}`, prints: '準備しています\n発送しました（A-12）\nお届けしました' },
        '1つの場合だけに用があるときは、`if let` が短く書けます。「もし、この形に当てはまったら」と読みます。',
        { code: `enum Order {
    Waiting,
    Shipped(String),
}

fn main() {
    let orders = vec![Order::Waiting, Order::Shipped("A-12".to_string())];
    for order in &orders {
        if let Order::Shipped(number) = order {
            println!("追跡番号は{number}");
        }
    }
}`, prints: '追跡番号はA-12' },
      ],
      exercise: {
        id: 'command', title: 'ロボットへの命令',
        task: ['命令 `Command` は、`Forward(i32)`（何歩進む）、`Back(i32)`（何歩もどる）、`Stop` のどれかです。', '命令のならびを借りて、順番に実行したあとの位置を返す関数 `run` を作ってください。位置は 0 から始まり、`Stop` が来たら、そこで終わりです。'],
        start: `enum Command {
    Forward(i32),
    Back(i32),
    Stop,
}

fn run(commands: &[Command]) -> i32 {
    let mut position = 0;

    position
}

fn main() {
    let commands = vec![Command::Forward(5), Command::Back(2), Command::Stop, Command::Forward(100)];
    println!("{}", run(&commands));
}
`,
        answer: `enum Command {
    Forward(i32),
    Back(i32),
    Stop,
}

fn run(commands: &[Command]) -> i32 {
    let mut position = 0;
    for command in commands {
        match command {
            Command::Forward(steps) => position += steps,
            Command::Back(steps) => position -= steps,
            Command::Stop => break,
        }
    }
    position
}

fn main() {
    let commands = vec![Command::Forward(5), Command::Back(2), Command::Stop, Command::Forward(100)];
    println!("{}", run(&commands));
}`,
        explain: '`match` の右側には、値だけでなく、`position += steps` や `break` のような動きも書けます。',
        hints: ['`for command in commands { match command { … } }` の形です。', '`Command::Stop => break,` で、くり返しを終わります。'],
        check: { out: true, tests: ['run(&vec![Command::Back(3), Command::Forward(1)])', 'run(&vec![Command::Stop, Command::Back(1)])'] },
        right: [`enum Command {
    Forward(i32),
    Back(i32),
    Stop,
}
fn run(commands: &[Command]) -> i32 {
    let mut position = 0;
    for command in commands {
        match command {
            Command::Forward(steps) => position += *steps,
            Command::Back(steps) => position -= *steps,
            Command::Stop => return position,
        }
    }
    position
}
fn main() {
    let commands = vec![Command::Forward(5), Command::Back(2), Command::Stop, Command::Forward(100)];
    println!("{}", run(&commands));
}`],
        wrong: [`enum Command {
    Forward(i32),
    Back(i32),
    Stop,
}
fn run(commands: &[Command]) -> i32 {
    let mut position = 0;
    for command in commands {
        match command {
            Command::Forward(steps) => position += steps,
            Command::Back(steps) => position -= steps,
            Command::Stop => {}
        }
    }
    position
}
fn main() {
    let commands = vec![Command::Forward(5), Command::Back(2), Command::Stop, Command::Forward(100)];
    println!("{}", run(&commands));
}`],
      },
    },
  ],
  practice: [
    {
      id: 'janken', title: 'じゃんけんで勝つ手', level: 1,
      task: ['`Hand` は `Rock`（グー）、`Scissors`（チョキ）、`Paper`（パー）のどれかです。渡された手に**勝つ**手の名前を、`グー`・`チョキ`・`パー` で返す関数 `winner` を作ってください。'],
      start: `enum Hand {
    Rock,
    Scissors,
    Paper,
}

fn main() {
    println!("{}", winner(&Hand::Rock));
    println!("{}", winner(&Hand::Scissors));
    println!("{}", winner(&Hand::Paper));
}
`,
      answer: `enum Hand {
    Rock,
    Scissors,
    Paper,
}

fn winner(hand: &Hand) -> &'static str {
    match hand {
        Hand::Rock => "パー",
        Hand::Scissors => "グー",
        Hand::Paper => "チョキ",
    }
}

fn main() {
    println!("{}", winner(&Hand::Rock));
    println!("{}", winner(&Hand::Scissors));
    println!("{}", winner(&Hand::Paper));
}`,
      explain: '返す型は `&str` でも `String` でもかまいません。`&\'static str` は「プログラムに直接書いてある文字」という意味です（ライフタイムの回で出てきます）。',
      hints: ['`fn winner(hand: &Hand) -> &str` として、`match hand { … }` を書きます。', 'グーに勝つのはパーです。'],
      check: { out: true, tests: ['winner(&Hand::Rock)', 'winner(&Hand::Paper)'] },
      right: [`enum Hand {
    Rock,
    Scissors,
    Paper,
}
fn winner(hand: &Hand) -> String {
    match hand {
        Hand::Rock => "パー".to_string(),
        Hand::Scissors => "グー".to_string(),
        Hand::Paper => "チョキ".to_string(),
    }
}
fn main() {
    println!("{}", winner(&Hand::Rock));
    println!("{}", winner(&Hand::Scissors));
    println!("{}", winner(&Hand::Paper));
}`],
      wrong: [`enum Hand {
    Rock,
    Scissors,
    Paper,
}
fn winner(hand: &Hand) -> &str {
    match hand {
        Hand::Rock => "グー",
        Hand::Scissors => "チョキ",
        Hand::Paper => "パー",
    }
}
fn main() {
    println!("{}", winner(&Hand::Rock));
    println!("{}", winner(&Hand::Scissors));
    println!("{}", winner(&Hand::Paper));
}`],
    },
    {
      id: 'toggle', title: 'スイッチを切りかえる', level: 2,
      task: ['`Switch` は `Off` か、明るさを持つ `On(i32)` です。`press(&mut self)` を作ってください。', 'Off なら明るさ1の On に。On は押すたびに1ずつ明るくなり、3 のときに押すと Off にもどります。', '`*self = Switch::Off;` のように書くと、自分自身を別のバリアントに変えられます。'],
      start: `#[derive(Debug)]
enum Switch {
    Off,
    On(i32),
}

impl Switch {

}

fn main() {
    let mut switch = Switch::Off;
    for _ in 0..5 {
        switch.press();
        println!("{switch:?}");
    }
}
`,
      answer: `#[derive(Debug)]
enum Switch {
    Off,
    On(i32),
}

impl Switch {
    fn press(&mut self) {
        *self = match self {
            Switch::Off => Switch::On(1),
            Switch::On(3) => Switch::Off,
            Switch::On(level) => Switch::On(*level + 1),
        };
    }
}

fn main() {
    let mut switch = Switch::Off;
    for _ in 0..5 {
        switch.press();
        println!("{switch:?}");
    }
}`,
      explain: '`Switch::On(3)` のように、中の値まで決めて当てはめられます。`match` は上から順に調べるので、3 の場合を、ふつうの On より先に書きます。',
      hints: ['`match self { … }` で、次の状態を決めます。', '`Switch::On(3) => …` を、`Switch::On(level) => …` より前に書きます。'],
      check: { out: true, tests: ['{ let mut s = Switch::On(3); s.press(); s } // On(3) を1回押す', '{ let mut s = Switch::On(1); s.press(); s } // On(1) を1回押す'] },
      wrong: [`#[derive(Debug)]
enum Switch {
    Off,
    On(i32),
}
impl Switch {
    fn press(&mut self) {
        *self = match self {
            Switch::Off => Switch::On(1),
            Switch::On(level) => Switch::On(*level + 1),
        };
    }
}
fn main() {
    let mut switch = Switch::Off;
    for _ in 0..5 {
        switch.press();
        println!("{switch:?}");
    }
}`],
    },
    {
      id: 'message', title: 'AIとの会話の記録', level: 3,
      task: ['会話の1つ1つは、人の発言 `User(String)`、AIの発言 `Assistant(String)`、道具の結果 `Tool { name, ok }` のどれかです。', '記録を借りて、次の形の `Vec<String>` を返す関数 `render` を作ってください。', '人は `あなた: …`、AIは `AI: …`、道具は成功なら `［検索］成功`、失敗なら `［検索］失敗`（検索のところは `name`）です。'],
      start: `enum Message {
    User(String),
    Assistant(String),
    Tool { name: String, ok: bool },
}

fn main() {
    let log = vec![
        Message::User("明日の天気は？".to_string()),
        Message::Tool { name: "検索".to_string(), ok: true },
        Message::Assistant("晴れです".to_string()),
    ];
    for line in render(&log) {
        println!("{line}");
    }
}
`,
      answer: `enum Message {
    User(String),
    Assistant(String),
    Tool { name: String, ok: bool },
}

fn render(log: &[Message]) -> Vec<String> {
    let mut lines = Vec::new();
    for message in log {
        lines.push(match message {
            Message::User(text) => format!("あなた: {text}"),
            Message::Assistant(text) => format!("AI: {text}"),
            Message::Tool { name, ok: true } => format!("［{name}］成功"),
            Message::Tool { name, ok: false } => format!("［{name}］失敗"),
        });
    }
    lines
}

fn main() {
    let log = vec![
        Message::User("明日の天気は？".to_string()),
        Message::Tool { name: "検索".to_string(), ok: true },
        Message::Assistant("晴れです".to_string()),
    ];
    for line in render(&log) {
        println!("{line}");
    }
}`,
      explain: 'AIとやりとりするプログラムでは、本当にこのような `enum` を使います。`{ name, ok }` と受け取って、中で `if *ok` と分けても正解です。',
      hints: ['`for message in log` の中で `match message { … }` を書き、`lines.push( )` します。', '`Message::Tool { name, ok }` で受け取り、`if *ok { "成功" } else { "失敗" }` としてもかまいません。'],
      check: { out: true, tests: ['render(&vec![Message::Tool { name: "計算".to_string(), ok: false }])', 'render(&vec![])'] },
      right: [`enum Message {
    User(String),
    Assistant(String),
    Tool { name: String, ok: bool },
}
fn render(log: &[Message]) -> Vec<String> {
    log.iter().map(|message| match message {
        Message::User(text) => format!("あなた: {text}"),
        Message::Assistant(text) => format!("AI: {text}"),
        Message::Tool { name, ok } => format!("［{name}］{}", if *ok { "成功" } else { "失敗" }),
    }).collect()
}
fn main() {
    let log = vec![
        Message::User("明日の天気は？".to_string()),
        Message::Tool { name: "検索".to_string(), ok: true },
        Message::Assistant("晴れです".to_string()),
    ];
    for line in render(&log) {
        println!("{line}");
    }
}`],
      wrong: [`enum Message {
    User(String),
    Assistant(String),
    Tool { name: String, ok: bool },
}
fn render(log: &[Message]) -> Vec<String> {
    let mut lines = Vec::new();
    for message in log {
        lines.push(match message {
            Message::User(text) => format!("あなた: {text}"),
            Message::Assistant(text) => format!("AI: {text}"),
            Message::Tool { name, .. } => format!("［{name}］成功"),
        });
    }
    lines
}
fn main() {
    let log = vec![
        Message::User("明日の天気は？".to_string()),
        Message::Tool { name: "検索".to_string(), ok: true },
        Message::Assistant("晴れです".to_string()),
    ];
    for line in render(&log) {
        println!("{line}");
    }
}`],
    },
  ],
  summary: [
    '`enum` は「この中のどれか1つ」を表す型。`型の名前::バリアント` で使う。',
    'バリアントごとにちがう値を持てる。`match` で、中の値を取り出して名前をつける。',
    '`match` は全部の場合を書く。1つだけ調べたいときは `if let`。',
  ],
  next: '次は、Rust にはじめから用意されている、いちばんよく使う `enum`、`Option` です。',
} satisfies Lesson;
