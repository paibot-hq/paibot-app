import type { Lesson } from '../../types';

export default {
  make: '見つからないかもしれない検索を、止まらずにあつかう関数',
  lead: [
    '検索しても見つからない、最後の1つを取ろうとしたら空だった。「ない」ことは、よくあります。',
    '多くの言葉では「ない」を忘れて使い、動いている途中で止まる事故が起きます。Rust では `Option` という型で「ないかもしれない」と書いておくので、忘れることができません。',
  ],
  steps: [
    {
      heading: 'Some か None のどちらか',
      blocks: [
        '`Option` は、前の回の `enum` です。値があれば `Some(値)`、なければ `None` です。',
        { code: `fn main() {
    let numbers = vec![10, 20, 30];
    println!("{:?}", numbers.get(0));
    println!("{:?}", numbers.get(5));
}`, prints: 'Some(10)\nNone' },
        '`Some(10)` は「10が入った箱」のようなもので、10 そのものではありません。そのままでは計算できません。',
        { code: `fn main() {
    let numbers = vec![10, 20, 30];
    let first = numbers.get(0);
    println!("{}", first + 1);
}`, fails: 'E0369' },
        '`match` で箱を開けて、「ない」場合も決めておきます。',
        { code: `fn main() {
    let numbers = vec![10, 20, 30];
    match numbers.get(0) {
        Some(n) => println!("{}", n + 1),
        None => println!("ありません"),
    }
}`, prints: '11' },
        '`enum` なので、`None` の場合を書き忘れると、動かす前に止められます。',
      ],
      exercise: {
        id: 'winner', title: '最後の人を呼ぶ',
        task: ['順番待ちの列 `line` から、`.pop()` で最後の人を取り出します。`.pop()` は `Option` を返します。', '人がいれば `佐藤さん、どうぞ`、だれもいなければ `お待ちの方はいません` と表示してください。'],
        start: `fn main() {
    let mut line: Vec<&str> = vec!["鈴木", "佐藤"];

    let last = line.pop();
    println!("{last:?}さん、どうぞ");
}
`,
        answer: `fn main() {
    let mut line: Vec<&str> = vec!["鈴木", "佐藤"];

    let last = line.pop();
    match last {
        Some(name) => println!("{name}さん、どうぞ"),
        None => println!("お待ちの方はいません"),
    }
}`,
        explain: '`.pop()` は、空のときに止まるかわりに `None` を返します。だから、列が空でも安心して呼べます。',
        hints: ['`match last { Some(name) => …, None => … }` の形です。'],
        check: { out: true, set: [{ line: 'vec![]' }, { line: 'vec!["高橋"]' }] },
        right: [`fn main() {
    let mut line: Vec<&str> = vec!["鈴木", "佐藤"];
    if let Some(name) = line.pop() {
        println!("{name}さん、どうぞ");
    } else {
        println!("お待ちの方はいません");
    }
}`],
        wrong: [`fn main() {
    let mut line: Vec<&str> = vec!["鈴木", "佐藤"];
    println!("{}さん、どうぞ", line.pop().unwrap());
}`],
      },
    },
    {
      heading: 'Option を返す関数を作る',
      blocks: [
        '「見つからないかもしれない」関数は、返す型を `Option<型>` にします。使う人は、型を見るだけで「ないことがある」と分かります。',
        { code: `fn find_price(name: &str) -> Option<i32> {
    match name {
        "コーヒー" => Some(450),
        "紅茶" => Some(480),
        _ => None,
    }
}

fn main() {
    for name in ["コーヒー", "カレー"] {
        match find_price(name) {
            Some(price) => println!("{name}は{price}円"),
            None => println!("{name}はありません"),
        }
    }
}`, prints: 'コーヒーは450円\nカレーはありません' },
        '返すときは、値を `Some( )` で包むのを忘れずに。包まずに返すと、型が合わないというエラーになります。',
        { code: `fn half(n: i32) -> Option<i32> {
    if n % 2 == 0 {
        n / 2
    } else {
        None
    }
}

fn main() {
    println!("{:?}", half(10));
}`, fails: 'E0308' },
      ],
      exercise: {
        id: 'divide', title: '0で割らないわり算',
        task: ['`a ÷ b` を `Option<f64>` で返す関数 `divide` を作ってください。`b` が 0 のときは `None` です。'],
        start: `fn main() {
    println!("{:?}", divide(7.0, 2.0));
    println!("{:?}", divide(7.0, 0.0));
}
`,
        answer: `fn divide(a: f64, b: f64) -> Option<f64> {
    if b == 0.0 {
        None
    } else {
        Some(a / b)
    }
}

fn main() {
    println!("{:?}", divide(7.0, 2.0));
    println!("{:?}", divide(7.0, 0.0));
}`,
        explain: '「割れないことがある」と型に書いてあるので、使う人は必ずその場合を考えることになります。',
        hints: ['返す型は `Option<f64>` です。', '割れるときは `Some(a / b)` と包みます。'],
        check: { out: true, tests: ['divide(1.0, 4.0)', 'divide(0.0, 0.0)', 'divide(0.0, 5.0)'] },
        wrong: [`fn divide(a: f64, b: f64) -> Option<f64> {
    Some(a / b)
}
fn main() {
    println!("{:?}", divide(7.0, 2.0));
    println!("{:?}", divide(7.0, 0.0));
}`],
      },
    },
    {
      heading: '短く書く：unwrap_or、if let、?',
      blocks: [
        '毎回 `match` を書かなくても済むように、便利なメソッドがあります。`unwrap_or(値)` は「なければこの値」です。',
        { code: `fn main() {
    let scores = vec![80, 65];
    println!("{}", scores.get(1).unwrap_or(&0));
    println!("{}", scores.get(7).unwrap_or(&0));
}`, prints: '65\n0' },
        '`.get( )` は中の値を借りて返すので、かわりの値も `&0` と、借りた形にします。',
        '似た名前の `unwrap()` は、「必ずあるはず」と決めつけて取り出します。なければ、そこで止まります。',
        { code: `fn main() {
    let scores: Vec<i32> = vec![];
    let best = scores.iter().max().unwrap();
    println!("{best}");
}`, fails: 'called `Option::unwrap()` on a `None` value' },
        { trap: '`unwrap()` は、試しに書くときには便利ですが、本番では事故のもとです。「なければどうするか」を決められないか、まず考えましょう。' },
        '返す型が `Option` の関数の中なら、`?` も使えます。`Some` なら中身を取り出し、`None` なら、その場で関数から `None` を返します。',
        { code: `fn first_length(words: &[&str]) -> Option<usize> {
    let first = words.first()?;
    Some(first.chars().count())
}

fn main() {
    println!("{:?} {:?}", first_length(&["りんご", "柿"]), first_length(&[]));
}`, prints: 'Some(3) None' },
      ],
      exercise: {
        id: 'nickname', title: 'ニックネームがあれば',
        task: ['`User` の `nickname` は `Option<String>` です。あればニックネームを、なければ `name` を返すメソッド `display_name(&self) -> &str` を作ってください。', '借りている中身を見るので、`match &self.nickname { … }` と `&` をつけるのがこつです。'],
        start: `struct User {
    name: String,
    nickname: Option<String>,
}

impl User {

}

fn main() {
    let a = User { name: "佐藤花子".to_string(), nickname: Some("はなちゃん".to_string()) };
    let b = User { name: "鈴木一郎".to_string(), nickname: None };
    println!("{} {}", a.display_name(), b.display_name());
}
`,
        answer: `struct User {
    name: String,
    nickname: Option<String>,
}

impl User {
    fn display_name(&self) -> &str {
        match &self.nickname {
            Some(nickname) => nickname,
            None => &self.name,
        }
    }
}

fn main() {
    let a = User { name: "佐藤花子".to_string(), nickname: Some("はなちゃん".to_string()) };
    let b = User { name: "鈴木一郎".to_string(), nickname: None };
    println!("{} {}", a.display_name(), b.display_name());
}`,
        explain: '`&` をつけずに `match self.nickname` とすると、借りているものの中身を持っていこうとしてエラー（E0507）になることがあります。',
        hints: ['`Some(nickname) => nickname,` で、ニックネームを返します。', 'ないときは `None => &self.name,` です。'],
        check: { out: true, tests: ['User { name: "あ".to_string(), nickname: None }.display_name()', 'User { name: "あ".to_string(), nickname: Some("い".to_string()) }.display_name()'] },
        right: [`struct User {
    name: String,
    nickname: Option<String>,
}
impl User {
    fn display_name(&self) -> &str {
        self.nickname.as_deref().unwrap_or(&self.name)
    }
}
fn main() {
    let a = User { name: "佐藤花子".to_string(), nickname: Some("はなちゃん".to_string()) };
    let b = User { name: "鈴木一郎".to_string(), nickname: None };
    println!("{} {}", a.display_name(), b.display_name());
}`],
        wrong: [`struct User {
    name: String,
    nickname: Option<String>,
}
impl User {
    fn display_name(&self) -> &str {
        &self.name
    }
}
fn main() {
    let a = User { name: "佐藤花子".to_string(), nickname: Some("はなちゃん".to_string()) };
    let b = User { name: "鈴木一郎".to_string(), nickname: None };
    println!("{} {}", a.display_name(), b.display_name());
}`],
      },
    },
  ],
  practice: [
    {
      id: 'first-pass', title: '最初の合格点', level: 1,
      task: ['点数のならびを借りて、80点以上の最初の点数を `Option<i32>` で返す関数 `first_pass` を作ってください。1つもなければ `None` です。'],
      start: `fn main() {
    println!("{:?}", first_pass(&[62, 81, 95]));
    println!("{:?}", first_pass(&[62, 70]));
}
`,
      answer: `fn first_pass(scores: &[i32]) -> Option<i32> {
    for &score in scores {
        if score >= 80 {
            return Some(score);
        }
    }
    None
}

fn main() {
    println!("{:?}", first_pass(&[62, 81, 95]));
    println!("{:?}", first_pass(&[62, 70]));
}`,
      explain: '見つけたらすぐ `return` で返し、最後まで見つからなければ `None`。検索の関数の、基本の形です。',
      hints: ['見つかったら `return Some(score);` です。', 'くり返しのあとに `None` と書きます。'],
      check: { out: true, tests: ['first_pass(&vec![80])', 'first_pass(&vec![])'] },
      right: [`fn first_pass(scores: &[i32]) -> Option<i32> {
    scores.iter().copied().find(|&s| s >= 80)
}
fn main() {
    println!("{:?}", first_pass(&[62, 81, 95]));
    println!("{:?}", first_pass(&[62, 70]));
}`],
      wrong: [`fn first_pass(scores: &[i32]) -> Option<i32> {
    let mut found = None;
    for &score in scores {
        if score >= 80 {
            found = Some(score);
        }
    }
    found
}
fn main() {
    println!("{:?}", first_pass(&[62, 81, 95]));
    println!("{:?}", first_pass(&[62, 70]));
}`],
    },
    {
      id: 'argmax', title: 'いちばん自信のある答え', level: 2,
      task: ['AIは、答えの候補ごとに確率を出します。確率のならびを借りて、いちばん大きいものの**番号**を `Option<usize>` で返す関数 `argmax` を作ってください。空なら `None` です。', '同じ大きさのものがあれば、先に出てきたほうにします。'],
      start: `fn main() {
    println!("{:?}", argmax(&[0.1, 0.7, 0.2]));
}
`,
      answer: `fn argmax(values: &[f64]) -> Option<usize> {
    if values.is_empty() {
        return None;
    }
    let mut best = 0;
    for i in 1..values.len() {
        if values[i] > values[best] {
            best = i;
        }
    }
    Some(best)
}

fn main() {
    println!("{:?}", argmax(&[0.1, 0.7, 0.2]));
}`,
      explain: '手書き数字を読むAIなどは、最後にこの計算をして「答えは3」のように決めます。空の場合を先に片づけると、`values[0]` を安心して使えます。',
      hints: ['先に `is_empty()` を調べて、空なら `None` を返します。', '番号 `best` を持っておき、`values[i] > values[best]` なら入れかえます。'],
      check: { out: true, tests: ['argmax(&vec![])', 'argmax(&vec![-3.0, -1.0, -2.0])', 'argmax(&vec![0.5, 0.5])'] },
      wrong: [`fn argmax(values: &[f64]) -> Option<usize> {
    let mut best = 0;
    for i in 0..values.len() {
        if values[i] >= values[best] {
            best = i;
        }
    }
    Some(best)
}
fn main() {
    println!("{:?}", argmax(&[0.1, 0.7, 0.2]));
}`],
    },
    {
      id: 'change', title: '伸び率を計算する', level: 3,
      task: ['売上のならびを借りて、「最後 ÷ 最初」を `Option<f64>` で返す関数 `growth` を、`?` を使って作ってください。', 'ならびが空のとき、または最初が 0 のときは `None` です。最初は `.first()`、最後は `.last()` で、どちらも `Option` を返します。取り出したものは借りた数なので、0 と比べるときは `*first == 0.0` と書きます。'],
      start: `fn main() {
    println!("{:?}", growth(&[200.0, 180.0, 300.0]));
    println!("{:?}", growth(&[]));
}
`,
      answer: `fn growth(sales: &[f64]) -> Option<f64> {
    let first = sales.first()?;
    let last = sales.last()?;
    if *first == 0.0 {
        return None;
    }
    Some(last / first)
}

fn main() {
    println!("{:?}", growth(&[200.0, 180.0, 300.0]));
    println!("{:?}", growth(&[]));
}`,
      explain: '`?` のおかげで、「空なら None」を1文字で書けました。`first` は借りたものなので、0 と比べるときは `*first` とします。',
      hints: ['`let first = sales.first()?;` で、空なら自動で `None` が返ります。', '0 かどうかは `*first == 0.0` で調べます。'],
      check: { out: true, tests: ['growth(&vec![0.0, 5.0])', 'growth(&vec![4.0])'] },
      right: [`fn growth(sales: &[f64]) -> Option<f64> {
    match (sales.first(), sales.last()) {
        (Some(&first), Some(&last)) if first != 0.0 => Some(last / first),
        _ => None,
    }
}
fn main() {
    println!("{:?}", growth(&[200.0, 180.0, 300.0]));
    println!("{:?}", growth(&[]));
}`],
      wrong: [`fn growth(sales: &[f64]) -> Option<f64> {
    let first = sales.first()?;
    let last = sales.last()?;
    Some(last / first)
}
fn main() {
    println!("{:?}", growth(&[200.0, 180.0, 300.0]));
    println!("{:?}", growth(&[]));
}`],
    },
  ],
  summary: [
    '「ないかもしれない」値は `Option`。あれば `Some(値)`、なければ `None`。',
    '`match` や `if let`、`unwrap_or` で、「ない場合」を決めてから中身を使う。',
    '`unwrap()` は、ないと止まる。`Option` を返す関数の中なら、`?` で `None` をそのまま返せる。',
  ],
  next: '次は「失敗したとき、その理由も返す」`Result` です。',
} satisfies Lesson;
