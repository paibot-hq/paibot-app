import type { Lesson } from '../../types';

export default {
  make: '「選ぶ・変える・まとめる」を、1つの流れで書いたデータ処理',
  lead: [
    '「空の `Vec` を作る → くり返す → 条件に合えば足す」を、もう何度も書きました。',
    '**イテレータ**を使うと、同じことを「選んで、変えて、集める」と、やりたい順にそのまま書けます。',
  ],
  steps: [
    {
      heading: 'iter → map → collect',
      blocks: [
        { code: `fn main() {
    let prices = vec![100, 250, 400];
    let taxed: Vec<i32> = prices.iter().map(|p| p * 110 / 100).collect();
    println!("{taxed:?}");
}`, prints: '[110, 275, 440]' },
        '`.iter()` で1つずつ流し始め、`.map( )` で1つ1つを変え、`.collect()` で集めます。',
        '`|p| p * 110 / 100` は**クロージャ**といい、名前のない小さな関数です。`|p|` が受け取るもの、そのうしろが返すものです。',
        '何に集めるのかは、`Vec<i32>` のように型で伝えます。これを書かないと、Rust には決められません。',
        { code: `fn main() {
    let prices = vec![100, 250, 400];
    let taxed = prices.iter().map(|p| p * 2).collect();
    println!("{taxed:?}");
}`, fails: 'E0283' },
        { tip: '中身の型はおまかせして、`Vec<_>` と書くこともできます。' },
      ],
      exercise: {
        id: 'lengths', title: '文字数のならび',
        task: ['単語のならび `words` から、それぞれの文字数を集めた `Vec<usize>` を作り、表示してください。文字数は `w.chars().count()` です。'],
        start: `fn main() {
    let words = vec!["りんご", "柿", "ぶどう", "もも"];

    let lengths: Vec<usize> = vec![];
    println!("{lengths:?}");
}
`,
        answer: `fn main() {
    let words = vec!["りんご", "柿", "ぶどう", "もも"];

    let lengths: Vec<usize> = words.iter().map(|w| w.chars().count()).collect();
    println!("{lengths:?}");
}`,
        explain: '`map` は、個数を変えずに中身だけを変えます。4つ入れれば、4つ出てきます。',
        hints: ['`words.iter().map(|w| …).collect()` の形です。'],
        check: { out: true, set: [{ words: 'vec!["a", "bcd"]' }] },
        right: [`fn main() {
    let words = vec!["りんご", "柿", "ぶどう", "もも"];
    let mut lengths: Vec<usize> = Vec::new();
    for w in &words {
        lengths.push(w.chars().count());
    }
    println!("{lengths:?}");
}`],
        wrong: [`fn main() {
    let words = vec!["りんご", "柿", "ぶどう", "もも"];
    let lengths: Vec<usize> = words.iter().map(|w| w.len()).collect();
    println!("{lengths:?}");
}`],
      },
    },
    {
      heading: 'filter で選び、sum でまとめる',
      blocks: [
        '`.filter( )` は、条件に合うものだけを通します。',
        { code: `fn main() {
    let scores = vec![72, 45, 90, 60];
    let passed: Vec<&i32> = scores.iter().filter(|s| **s >= 60).collect();
    println!("{passed:?}");
}`, prints: '[72, 90, 60]' },
        '`**s` に驚いたかもしれません。`.iter()` が「借りたもの」を流し、`filter` がそれをさらに借りて渡すので、二重に借りた形になっています。',
        '数のように小さな値なら、`.copied()` で値そのものにしてから流すと、すっきりします。',
        { code: `fn main() {
    let scores = vec![72, 45, 90, 60];
    let passed: Vec<i32> = scores.iter().copied().filter(|&s| s >= 60).collect();
    println!("{passed:?}");
    let total: i32 = scores.iter().sum();
    let best = scores.iter().max();
    println!("{total} {best:?} {}", scores.iter().filter(|&&s| s < 60).count());
}`, prints: '[72, 90, 60]\n267 Some(90) 1' },
        '`.sum()` は合計、`.count()` は個数、`.max()` は最大（空かもしれないので `Option`）です。`|&s|` は「借りたものの `&` をはずして、中の値を `s` と呼ぶ」書き方で、二重に借りているときは `|&&s|` です。',
        { guess: 'つないだ順に動きます。結果は？', code: `fn main() {
    let total: i32 = (1..=5).filter(|n| n % 2 == 1).map(|n| n * 10).sum();
    println!("{total}");
}`, choices: ['90', '150', '60'], answer: '90', why: '1〜5 から奇数の 1・3・5 を選び、10倍して 10・30・50、合計で 90 です。`1..=5` のような範囲も、そのまま流せます。' },
      ],
      exercise: {
        id: 'sales', title: '1000円以上の売上の合計',
        task: ['売上のならびを借りて、1000円以上のものだけの合計を返す関数 `big_sales` を、`for` を使わずに作ってみましょう。'],
        start: `fn big_sales(sales: &[i32]) -> i32 {
    0
}

fn main() {
    println!("{}", big_sales(&[800, 1200, 3000, 999, 1000]));
}
`,
        answer: `fn big_sales(sales: &[i32]) -> i32 {
    sales.iter().copied().filter(|&s| s >= 1000).sum()
}

fn main() {
    println!("{}", big_sales(&[800, 1200, 3000, 999, 1000]));
}`,
        explain: '左から読むと「売上を流して、1000円以上を選んで、合計する」。やりたいことが、そのまま書いてあります。',
        hints: ['`sales.iter().copied()` から始めます。', '`.filter(|&s| s >= 1000)` で選び、`.sum()` で合計します。'],
        check: { out: true, tests: ['big_sales(&vec![])', 'big_sales(&vec![1000, 1])'] },
        right: [`fn big_sales(sales: &[i32]) -> i32 {
    sales.iter().filter(|s| **s >= 1000).sum()
}
fn main() {
    println!("{}", big_sales(&[800, 1200, 3000, 999, 1000]));
}`],
        wrong: [`fn big_sales(sales: &[i32]) -> i32 {
    sales.iter().copied().filter(|&s| s > 1000).sum()
}
fn main() {
    println!("{}", big_sales(&[800, 1200, 3000, 999, 1000]));
}`],
      },
    },
    {
      heading: '借りて流すか、もらって流すか',
      blocks: [
        'イテレータの始め方にも、所有権の3つの渡し方があります。',
        { table: { head: ['書き方', '流れてくるもの', '元のならび'], rows: [
          ['`list.iter()`', '借りたもの（`&T`）', '使える'],
          ['`list.iter_mut()`', '書きかえられるもの（`&mut T`）', '使える（中身は変わる）'],
          ['`list.into_iter()`', '値そのもの（`T`）', 'もう使えない'],
        ] } },
        { code: `fn main() {
    let names = vec!["佐藤".to_string(), "鈴木".to_string()];
    let polite: Vec<String> = names.into_iter().map(|n| n + "さん").collect();
    println!("{polite:?}");
}`, prints: '["佐藤さん", "鈴木さん"]' },
        '`into_iter()` なら `String` をもらえるので、複製しなくても、うしろに書き足せます。元の `names` は、もういらないからです。',
        '2つのならびを組にする `.zip( )` と、番号をつける `.enumerate()` もよく使います。',
        { code: `fn main() {
    let names = ["数学", "英語"];
    let scores = [82, 91];
    for (i, (name, score)) in names.iter().zip(scores.iter()).enumerate() {
        println!("{}. {name} {score}点", i + 1);
    }
}`, prints: '1. 数学 82点\n2. 英語 91点' },
        { trap: '`map` や `filter` だけでは、まだ何も動きません。`collect`、`sum`、`for` のように「最後に受け取るもの」があって、はじめて流れ始めます。' },
      ],
      exercise: {
        id: 'dot', title: '内積を1行で',
        task: ['前に `for` で書いた「同じ番号どうしをかけて、全部足す」関数 `dot` を、`zip`、`map`、`sum` を使って作ってください。', '`f64` の合計では、`let total: f64 = … .sum();` のように型を伝えるか、関数の最後にそのまま置きます。'],
        start: `fn dot(a: &[f64], b: &[f64]) -> f64 {
    0.0
}

fn main() {
    println!("{}", dot(&[1.0, 2.0, 3.0], &[0.5, -1.0, 2.0]));
}
`,
        answer: `fn dot(a: &[f64], b: &[f64]) -> f64 {
    a.iter().zip(b.iter()).map(|(x, y)| x * y).sum()
}

fn main() {
    println!("{}", dot(&[1.0, 2.0, 3.0], &[0.5, -1.0, 2.0]));
}`,
        explain: '番号を使わないので、「範囲をこえて止まる」まちがいが起きません。それでいて、速さは `for` と変わりません。',
        hints: ['`a.iter().zip(b.iter())` で、組が流れてきます。', '`.map(|(x, y)| x * y)` でかけて、`.sum()` で足します。'],
        check: { out: true, tests: ['dot(&vec![1.0, 2.0], &vec![3.0, 4.0])', 'dot(&vec![], &vec![])'] },
        right: [`fn dot(a: &[f64], b: &[f64]) -> f64 {
    let mut total = 0.0;
    for (x, y) in a.iter().zip(b) {
        total += x * y;
    }
    total
}
fn main() {
    println!("{}", dot(&[1.0, 2.0, 3.0], &[0.5, -1.0, 2.0]));
}`],
        wrong: [`fn dot(a: &[f64], b: &[f64]) -> f64 {
    a.iter().zip(b.iter()).map(|(x, y)| x + y).sum()
}
fn main() {
    println!("{}", dot(&[1.0, 2.0, 3.0], &[0.5, -1.0, 2.0]));
}`],
      },
    },
  ],
  practice: [
    {
      id: 'squares', title: '奇数の2乗', level: 1,
      task: ['1から `last` までの奇数を2乗したならびを作り、`[1, 9, 25]` のように表示してください。'],
      start: `fn main() {
    let last = 9;

}
`,
      answer: `fn main() {
    let last = 9;

    let squares: Vec<i32> = (1..=last).filter(|n| n % 2 == 1).map(|n| n * n).collect();
    println!("{squares:?}");
}`,
      explain: '先に選んでから変えると、むだな計算をしません。',
      hints: ['`(1..=last)` から流し始めます。', '`.filter(|n| n % 2 == 1)` で奇数を選びます。'],
      check: { out: true, set: [{ last: '4' }] },
      wrong: [`fn main() {
    let last = 9;
    let squares: Vec<i32> = (1..=last).map(|n| n * n).collect();
    println!("{squares:?}");
}`],
    },
    {
      id: 'mse', title: 'AIの「はずれ具合」', level: 2,
      task: ['予想のならび `predicted` と正解のならび `actual` から、「差の2乗の平均」を返す関数 `mean_squared_error` を作ってください。長さは同じで、空ではないものとします。', '`[3.0, 5.0]` と `[1.0, 5.0]` なら、差は 2 と 0、2乗して 4 と 0、平均で 2 です。'],
      start: `fn main() {
    println!("{}", mean_squared_error(&[3.0, 5.0], &[1.0, 5.0]));
}
`,
      answer: `fn mean_squared_error(predicted: &[f64], actual: &[f64]) -> f64 {
    let total: f64 = predicted.iter().zip(actual).map(|(p, a)| (p - a) * (p - a)).sum();
    total / predicted.len() as f64
}

fn main() {
    println!("{}", mean_squared_error(&[3.0, 5.0], &[1.0, 5.0]));
}`,
      explain: 'これを**平均二乗誤差**といいます。AIは、この数が小さくなるように学習します。最後の回で使います。',
      hints: ['`zip` で組にして、`(p - a) * (p - a)` に変えます。', '合計を `len() as f64` で割ります。'],
      check: { out: true, tests: ['mean_squared_error(&vec![1.0, 2.0, 3.0], &vec![2.0, 4.0, 3.0])', 'mean_squared_error(&vec![0.5], &vec![0.0])'] },
      wrong: [`fn mean_squared_error(predicted: &[f64], actual: &[f64]) -> f64 {
    let total: f64 = predicted.iter().zip(actual).map(|(p, a)| p - a).sum();
    total * total / predicted.len() as f64
}
fn main() {
    println!("{}", mean_squared_error(&[3.0, 5.0], &[1.0, 5.0]));
}`],
    },
    {
      id: 'names', title: '20さい以上の人の名前', level: 3,
      task: ['`Person` のならびを借りて、20さい以上の人の名前を、年れいの小さい順に集めた `Vec<String>` を返す関数 `adults` を作ってください。同じ年れいの人は、いないものとします。', '途中でいったん `Vec` に集めてから、`sort_by_key(|p| p.age)` でならべられます。'],
      start: `struct Person {
    name: String,
    age: i32,
}

fn adults(people: &[Person]) -> Vec<String> {
    vec![]
}

fn main() {
    let people = vec![
        Person { name: "佐藤".to_string(), age: 41 },
        Person { name: "鈴木".to_string(), age: 12 },
        Person { name: "高橋".to_string(), age: 20 },
    ];
    println!("{:?}", adults(&people));
}
`,
      answer: `struct Person {
    name: String,
    age: i32,
}

fn adults(people: &[Person]) -> Vec<String> {
    let mut chosen: Vec<&Person> = people.iter().filter(|p| p.age >= 20).collect();
    chosen.sort_by_key(|p| p.age);
    chosen.iter().map(|p| p.name.clone()).collect()
}

fn main() {
    let people = vec![
        Person { name: "佐藤".to_string(), age: 41 },
        Person { name: "鈴木".to_string(), age: 12 },
        Person { name: "高橋".to_string(), age: 20 },
    ];
    println!("{:?}", adults(&people));
}`,
      explain: '途中の `chosen` は「借りたもののならび」なので、人のデータは複製していません。最後に、必要な名前だけを `.clone()` しています。',
      hints: ['まず `let mut chosen: Vec<&Person> = people.iter().filter(…).collect();` です。', '名前は借りているので、集めるときに `.clone()` がいります。'],
      check: { out: true, tests: ['adults(&vec![Person { name: "a".to_string(), age: 19 }]) // 19さいの人だけ', 'adults(&vec![Person { name: "b".to_string(), age: 30 }, Person { name: "c".to_string(), age: 25 }]) // 30さいの b と、25さいの c'] },
      wrong: [`struct Person {
    name: String,
    age: i32,
}
fn adults(people: &[Person]) -> Vec<String> {
    people.iter().filter(|p| p.age >= 20).map(|p| p.name.clone()).collect()
}
fn main() {
    let people = vec![
        Person { name: "佐藤".to_string(), age: 41 },
        Person { name: "鈴木".to_string(), age: 12 },
        Person { name: "高橋".to_string(), age: 20 },
    ];
    println!("{:?}", adults(&people));
}`],
    },
  ],
  summary: [
    '`.iter()` で流し、`map` で変え、`filter` で選び、`collect` や `sum` で受け取る。',
    '`|x| 式` はクロージャ。名前のない、小さな関数。',
    '読むだけなら `iter()`、もらってしまうなら `into_iter()`。',
  ],
  next: '次は、ちがう型に「同じことができる」という約束をつける、トレイトです。',
} satisfies Lesson;
