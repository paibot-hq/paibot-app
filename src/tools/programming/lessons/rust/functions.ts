import type { Lesson } from '../../types';

export default {
  make: '何度でも呼び出せる、割引計算の関数',
  lead: [
    '同じ計算をあちこちに書くと、直すときに全部直さなければなりません。計算に名前をつけて、1か所にまとめたものが**関数**です。',
    'この先で学ぶ「所有権」は、関数に値を渡すときに大事になります。ここで、渡し方と返し方の形に慣れておきましょう。',
  ],
  steps: [
    {
      heading: '受け取って、返す',
      blocks: [
        '`fn 名前(受け取る名前: 型) -> 返す型 { … }` と書きます。型は必ず書きます。',
        { code: `fn double(n: i32) -> i32 {
    n * 2
}

fn main() {
    println!("{}", double(5));
    println!("{}", double(double(5)));
}`, prints: '10\n20' },
        '**最後の行を `;` なしで書くと、それが返す値**になります。`if` のときと同じ決まりです。',
        '受け取る値（**引数**）は、`,` でいくつでもならべられます。',
        { code: `fn area(height: f64, width: f64) -> f64 {
    height * width
}

fn main() {
    println!("{}", area(2.5, 4.0));
}`, prints: '10' },
        { tip: '関数は、`main` の前に書いても、あとに書いてもかまいません。' },
      ],
      exercise: {
        id: 'discount', title: '割引後の値段',
        task: ['値段 `price` と、割引のパーセント `percent` を受け取り、割引後の値段を返す関数 `discount` を作ってください。どちらも `i32` で、返すのも `i32` です。', '割引後の値段に小数が出たら、小数点の下を切り捨てます。たとえば 198円の30%引きは 138.6 なので、138 を返します。'],
        start: `// ここに fn discount を書く

fn main() {
    println!("{}", discount(2000, 30));
}
`,
        answer: `fn discount(price: i32, percent: i32) -> i32 {
    price * (100 - percent) / 100
}

fn main() {
    println!("{}", discount(2000, 30));
}`,
        explain: '30%引きは「70%の値段」なので、70 をかけて 100 で割ります。先に割ると切り捨てが起きやすいので、かけ算を先にします。',
        hints: ['1行目は `fn discount(price: i32, percent: i32) -> i32 {` です。', '30%引きなら、`100 - percent` は 70 です。'],
        check: { out: true, tests: ['discount(1000, 0)', 'discount(198, 30)', 'discount(150, 10)'] },
        right: [`fn discount(price: i32, percent: i32) -> i32 {
    let rate = 100 - percent;
    return price * rate / 100;
}
fn main() {
    println!("{}", discount(2000, 30));
}`],
        wrong: [`fn discount(price: i32, percent: i32) -> i32 {
    price - percent
}
fn main() {
    println!("{}", discount(2000, 30));
}`, `fn discount(price: i32, percent: i32) -> i32 {
    price / 100 * (100 - percent)
}
fn main() {
    println!("{}", discount(2000, 30));
}`],
      },
    },
    {
      heading: '; が1つあるだけで、返らなくなる',
      blocks: [
        'Rust を始めた人が必ず一度は出会うエラーを、先に見ておきましょう。',
        { code: `fn double(n: i32) -> i32 {
    n * 2;
}

fn main() {
    println!("{}", double(5));
}`, fails: 'E0308' },
        '`;` をつけると「計算して、結果は捨てる」という意味になり、返す値がなくなります。エラーの中に `remove this semicolon`（この `;` を取って）と、直し方まで書いてあります。',
        '`()` は「値がない」という意味の型で、「ユニット」と読みます。`expected i32, found ()` は「`i32` がほしいのに、何もない」ということです。',
        '途中で返したいときは `return 値;` を使います。こちらは `;` がついていてかまいません。',
        { code: `fn ticket(age: i32) -> i32 {
    if age < 6 {
        return 0;
    }
    1000
}

fn main() {
    println!("{} {}", ticket(4), ticket(30));
}`, prints: '0 1000' },
      ],
      exercise: {
        id: 'bigger', title: '大きいほうを返す',
        task: ['2つの `i32` を受け取って、大きいほうを返す関数 `bigger` を作ります。今のプログラムはエラーになります。直してください。'],
        start: `fn bigger(a: i32, b: i32) -> i32 {
    if a > b { a; } else { b; }
}

fn main() {
    println!("{}", bigger(3, 8));
}
`,
        answer: `fn bigger(a: i32, b: i32) -> i32 {
    if a > b { a } else { b }
}

fn main() {
    println!("{}", bigger(3, 8));
}`,
        explain: '`{ a; }` の値は「なし」、`{ a }` の値は `a` です。`if` 全体が関数の最後にあるので、そのまま返す値になります。',
        hints: ['`{ }` の中の `;` を見直します。'],
        check: { out: true, tests: ['bigger(9, 2)', 'bigger(-5, -1)', 'bigger(4, 4)'] },
        right: [`fn bigger(a: i32, b: i32) -> i32 {
    a.max(b)
}
fn main() {
    println!("{}", bigger(3, 8));
}`],
        wrong: [`fn bigger(a: i32, b: i32) -> i32 {
    if a < b { a } else { b }
}
fn main() {
    println!("{}", bigger(3, 8));
}`],
      },
    },
    {
      heading: '小さな関数を組み合わせる',
      blocks: [
        '何も返さない関数は、`->` を書きません。表示するだけの関数などです。',
        { code: `fn line(name: &str, price: i32) {
    println!("{name}: {price}円");
}

fn main() {
    line("コーヒー", 450);
    line("ケーキ", 520);
}`, prints: 'コーヒー: 450円\nケーキ: 520円' },
        '`" "` で書いた文字を受け取るときの型は `&str` です。`&` の意味は「所有権」の章でくわしく説明します。今は「文字を受け取るときはこう書く」で大丈夫です。',
        '関数の中から、別の関数を呼べます。1つの関数には、1つの仕事だけをさせると読みやすくなります。',
        { code: `fn is_leap(year: i32) -> bool {
    (year % 4 == 0 && year % 100 != 0) || year % 400 == 0
}

fn days(year: i32) -> i32 {
    if is_leap(year) { 366 } else { 365 }
}

fn main() {
    println!("{} {}", days(2027), days(2028));
}`, prints: '365 366' },
        '`bool` は「はい（`true`）か、いいえ（`false`）」の型です。',
      ],
      exercise: {
        id: 'accuracy', title: '合格かどうかを決める',
        task: ['2つの関数を作ってください。', '`rate(correct: i32, total: i32) -> f64` は、正解の割合（0〜1）を返します。', '`passed(correct: i32, total: i32) -> bool` は、`rate` を使い、割合が 0.8 以上なら `true` を返します。'],
        start: `fn main() {
    println!("{} {}", rate(45, 50), passed(45, 50));
}
`,
        answer: `fn rate(correct: i32, total: i32) -> f64 {
    correct as f64 / total as f64
}

fn passed(correct: i32, total: i32) -> bool {
    rate(correct, total) >= 0.8
}

fn main() {
    println!("{} {}", rate(45, 50), passed(45, 50));
}`,
        explain: '比べた結果はそのまま `bool` なので、`if … { true } else { false }` と書く必要はありません。',
        hints: ['整数どうしで割ると切り捨てられます。`as f64` で小数に変えます。', '`rate(correct, total) >= 0.8` は、それだけで `true` か `false` になります。'],
        check: { out: true, tests: ['rate(1, 4)', 'passed(4, 5)', 'passed(7, 10)'] },
        right: [`fn rate(correct: i32, total: i32) -> f64 {
    f64::from(correct) / f64::from(total)
}
fn passed(correct: i32, total: i32) -> bool {
    if rate(correct, total) >= 0.8 { true } else { false }
}
fn main() {
    println!("{} {}", rate(45, 50), passed(45, 50));
}`],
        wrong: [`fn rate(correct: i32, total: i32) -> f64 {
    (correct / total) as f64
}
fn passed(correct: i32, total: i32) -> bool {
    rate(correct, total) >= 0.8
}
fn main() {
    println!("{} {}", rate(45, 50), passed(45, 50));
}`, `fn rate(correct: i32, total: i32) -> f64 {
    correct as f64 / total as f64
}
fn passed(correct: i32, total: i32) -> bool {
    rate(correct, total) > 0.8
}
fn main() {
    println!("{} {}", rate(45, 50), passed(45, 50));
}`],
      },
    },
  ],
  practice: [
    {
      id: 'fahrenheit', title: '温度を変える', level: 1,
      task: ['セ氏の温度を受け取り、カ氏に変えて返す関数 `to_fahrenheit` を作ってください。式は「セ氏 × 1.8 + 32」、型はどちらも `f64` です。'],
      start: `fn main() {
    println!("{:.1}", to_fahrenheit(25.0));
}
`,
      answer: `fn to_fahrenheit(celsius: f64) -> f64 {
    celsius * 1.8 + 32.0
}

fn main() {
    println!("{:.1}", to_fahrenheit(25.0));
}`,
      explain: '小数の計算なので、`32` ではなく `32.0` と書きます。',
      hints: ['`fn to_fahrenheit(celsius: f64) -> f64 { … }` です。'],
      check: { out: true, tests: ['to_fahrenheit(0.0)', 'to_fahrenheit(100.0)'] },
      wrong: [`fn to_fahrenheit(celsius: f64) -> f64 {
    celsius * (1.8 + 32.0)
}
fn main() {
    println!("{:.1}", to_fahrenheit(25.0));
}`],
    },
    {
      id: 'relu', title: 'AIの部品：マイナスを0にする', level: 2,
      task: ['ニューラルネットでよく使う関数 `relu` を作ってください。`f64` を受け取り、0より小さければ 0.0 を、そうでなければ受け取った値をそのまま返します。'],
      start: `fn main() {
    println!("{} {}", relu(-1.5), relu(2.5));
}
`,
      answer: `fn relu(x: f64) -> f64 {
    if x < 0.0 { 0.0 } else { x }
}

fn main() {
    println!("{} {}", relu(-1.5), relu(2.5));
}`,
      explain: '「レル」や「レルー」と読みます。たったこれだけの関数が、今のAIの中でたくさん動いています。',
      hints: ['`if x < 0.0 { … } else { … }` を、関数の最後に置きます。'],
      check: { out: true, tests: ['relu(0.25)', 'relu(-100.0)'] },
      right: [`fn relu(x: f64) -> f64 {
    x.max(0.0)
}
fn main() {
    println!("{} {}", relu(-1.5), relu(2.5));
}`],
      wrong: [`fn relu(x: f64) -> f64 {
    x.abs()
}
fn main() {
    println!("{} {}", relu(-1.5), relu(2.5));
}`],
    },
    {
      id: 'power', title: '何乗かを計算する', level: 3,
      task: ['`base` を `times` 回かけた数を返す関数 `power` を、くり返しを使って作ってください。`power(2, 3)` は 2×2×2 で 8、`power(5, 0)` は 1 です。', '型は `fn power(base: i64, times: u32) -> i64` とします。'],
      start: `fn power(base: i64, times: u32) -> i64 {
    0
}

fn main() {
    println!("{}", power(2, 10));
}
`,
      answer: `fn power(base: i64, times: u32) -> i64 {
    let mut result = 1;
    for _ in 0..times {
        result *= base;
    }
    result
}

fn main() {
    println!("{}", power(2, 10));
}`,
      explain: 'かけ算の積み重ねは、0 ではなく 1 から始めます。`_` は「この値は使いません」という名前です。',
      hints: ['`let mut result = 1;` から始めます。', '`for _ in 0..times { … }` で、`times` 回くり返します。', '最後の行に `result` と書いて返します。'],
      check: { out: true, tests: ['power(2, 3)', 'power(5, 0)', 'power(-3, 3)'] },
      right: [`fn power(base: i64, times: u32) -> i64 {
    base.pow(times)
}
fn main() {
    println!("{}", power(2, 10));
}`],
      wrong: [`fn power(base: i64, times: u32) -> i64 {
    base * times as i64
}
fn main() {
    println!("{}", power(2, 10));
}`],
    },
  ],
  summary: [
    '`fn 名前(引数: 型) -> 返す型 { … }`。型は必ず書く。',
    '最後の行を `;` なしで書くと、それが返す値になる。`;` をつけると返らない。',
    '比べた結果は、そのまま `bool`（`true` か `false`）として返せる。',
  ],
  next: '次からは、いよいよ「所有権」です。5回に分けて、ゆっくり進みます。',
} satisfies Lesson;
