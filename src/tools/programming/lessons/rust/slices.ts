import type { Lesson } from '../../types';

export default {
  make: '文の最初の単語や、データの一部を、複製せずに取り出す関数',
  lead: [
    '本を丸ごと借りなくても、「3ページから5ページだけ見せて」で済むことがあります。',
    '値のならびの一部だけを借りたものを**スライス**といいます。複製しないので、データがどんなに大きくても一瞬です。',
  ],
  steps: [
    {
      heading: '数のならびの一部を借りる',
      blocks: [
        '`[ ]` で、同じ型の値をならべられます。これを**配列**といいます。番号は 0 から始まります。',
        { code: `fn main() {
    let temps = [18, 21, 25, 23, 19];
    println!("{} {}", temps[0], temps.len());
    println!("{:?}", temps);
}`, prints: '18 5\n[18, 21, 25, 23, 19]' },
        '`{:?}` は、ならびをそのまま見せる書き方です。`{}` では表示できないので、配列にはこちらを使います。',
        '一部だけを借りるには、`&temps[1..3]` のように範囲を書きます。1番から、3番の**手前**までです。',
        { code: `fn main() {
    let temps = [18, 21, 25, 23, 19];
    println!("{:?}", &temps[1..3]);
    println!("{:?} {:?}", &temps[..2], &temps[3..]);
}`, prints: '[21, 25]\n[18, 21] [23, 19]' },
        '`..2` は「はじめから2番の手前まで」、`3..` は「3番から終わりまで」です。',
        '番号も必要なときは、`0..長さ` でくり返して、`temps[i]` で取り出します。',
        { code: `fn main() {
    let temps = [18, 21, 25];
    for i in 0..temps.len() {
        println!("{i}番は{}度", temps[i]);
    }
}`, prints: '0番は18度\n1番は21度\n2番は25度' },
      ],
      exercise: {
        id: 'middle', title: '両端をのぞく',
        task: ['`scores` の最初と最後をのぞいた部分を、スライスで `middle` に借りて、`{:?}` で表示してください。ならびの長さが変わっても動くように、`scores.len()` を使います。'],
        start: `fn main() {
    let scores = [55, 80, 72, 91, 60];

    let middle = &scores[..];
    println!("{middle:?}");
}
`,
        answer: `fn main() {
    let scores = [55, 80, 72, 91, 60];

    let middle = &scores[1..scores.len() - 1];
    println!("{middle:?}");
}`,
        explain: '長さが5なら `1..4`、つまり1番から3番までです。`scores[1..4]` の前に `&` をつけるのを忘れずに。',
        hints: ['始まりは 1 です。', '終わりは「最後の番号の手前まで」なので、`scores.len() - 1` です。'],
        check: { out: true, set: [{ scores: '[1, 2, 3]' }, { scores: '[9, 8, 7, 6, 5, 4]' }] },
        wrong: [`fn main() {
    let scores = [55, 80, 72, 91, 60];
    let middle = &scores[1..4];
    println!("{middle:?}");
}`],
      },
    },
    {
      heading: '&[型] で受け取ると、どんな長さでもいい',
      blocks: [
        'スライスの型は `&[i32]` のように書きます。引数をこれにすると、配列の全体でも一部でも受け取れます。',
        { code: `fn sum(numbers: &[i32]) -> i32 {
    let mut total = 0;
    for n in numbers {
        total += n;
    }
    total
}

fn main() {
    let sales = [120, 80, 200, 150];
    println!("{} {}", sum(&sales), sum(&sales[..2]));
}`, prints: '550 200' },
        '`for n in numbers` で、1つずつ**借りて**取り出せます。`n` は「借りた数」なので、足し算はそのままできますが、ふつうの数と比べたり、変数に入れたりするときは `*n`（指している先の値）と書きます。',
        { code: `fn count_big(numbers: &[i32]) -> i32 {
    let mut count = 0;
    for n in numbers {
        if *n >= 100 {
            count += 1;
        }
    }
    count
}

fn main() {
    println!("{}", count_big(&[120, 80, 200]));
}`, prints: '2' },
        '`for &n in numbers` と書くと、はじめから `&` をはずした、ふつうの数として受け取れます。どちらでもかまいません。',
        { trap: '範囲が長さをこえると、動いている途中で止まります（パニック）。空かもしれないときは、`is_empty()` で先に確かめます。' },
        { code: `fn first_two(numbers: &[i32]) -> &[i32] {
    &numbers[..2]
}

fn main() {
    println!("{:?}", first_two(&[1, 2, 3]));
    println!("{:?}", first_two(&[1]));
}`, fails: 'range end index 2 out of range' },
      ],
      exercise: {
        id: 'average', title: '平均を返す',
        task: ['`f64` のならびを借りて平均を返す関数 `average` を作ってください。空のならびなら 0.0 を返します。'],
        start: `fn main() {
    let temps = [18.0, 21.0, 25.5, 23.5];
    println!("{}", average(&temps));
}
`,
        answer: `fn average(numbers: &[f64]) -> f64 {
    if numbers.is_empty() {
        return 0.0;
    }
    let mut total = 0.0;
    for n in numbers {
        total += n;
    }
    total / numbers.len() as f64
}

fn main() {
    let temps = [18.0, 21.0, 25.5, 23.5];
    println!("{}", average(&temps));
}`,
        explain: '空のときに 0 個で割ると、小数では `NaN`（数ではない）という値になってしまいます。先に片づけておくと安心です。',
        hints: ['受け取る型は `&[f64]` です。', '個数は `numbers.len()`。`as f64` で小数に変えて割ります。'],
        check: { out: true, tests: ['average(&vec![1.0, 2.0])', 'average(&vec![])', 'average(&vec![5.0, 1.0, 9.0][1..])'] },
        right: [`fn average(numbers: &[f64]) -> f64 {
    if numbers.is_empty() { 0.0 } else { numbers.iter().sum::<f64>() / numbers.len() as f64 }
}
fn main() {
    let temps = [18.0, 21.0, 25.5, 23.5];
    println!("{}", average(&temps));
}`],
        wrong: [`fn average(numbers: &[f64]) -> f64 {
    let mut total = 0.0;
    for n in numbers {
        total += n;
    }
    total / 4.0
}
fn main() {
    let temps = [18.0, 21.0, 25.5, 23.5];
    println!("{}", average(&temps));
}`, `fn average(numbers: &[f64]) -> f64 {
    let mut total = 0.0;
    for n in numbers {
        total += n;
    }
    total / numbers.len() as f64
}
fn main() {
    let temps = [18.0, 21.0, 25.5, 23.5];
    println!("{}", average(&temps));
}`],
      },
    },
    {
      heading: '&str も、文字の一部を借りたもの',
      blocks: [
        '`&str` は、文字のスライスです。文字を区切ると、元の文字の一部を借りたものが返ってきます。',
        { code: `fn first_word(text: &str) -> &str {
    match text.find(' ') {
        Some(at) => &text[..at],
        None => text,
    }
}

fn main() {
    let line = String::from("hello rust world");
    println!("[{}]", first_word(&line));
}`, prints: '[hello]' },
        '`text.find(\' \')` は、空白が見つかれば `Some(場所)`、なければ `None` を返します（くわしくは「Option」の回で）。',
        '返しているのは、`line` の一部を指すだけのものです。だから、`line` が片づけられたら、使えなくなります。Rust は、それも見張っています。',
        { code: `fn main() {
    let word;
    {
        let line = String::from("hello rust");
        word = line.trim();
    }
    println!("{word}");
}`, fails: 'E0597' },
        '1行目の `let word;` は、名前だけ先に用意して、あとで値を入れる書き方です。',
        '`line does not live long enough`、「`line` のほうが先にいなくなります」。貸した本が捨てられたのに、まだ読もうとしている状態です。',
        { trap: '日本語は1文字が3バイトなどになるので、`&text[..1]` のように途中で切ると止まります。文字の番号で切るのは避けて、`find`、`split`、`chars` を使いましょう。' },
      ],
      exercise: {
        id: 'domain', title: 'メールアドレスの @ のうしろ',
        task: ['メールアドレスを借りて、`@` のうしろだけを `&str` で返す関数 `domain` を作ってください。`@` がなければ、空の文字 `""` を返します。', '`@` の場所を `at` とすると、うしろは `&address[at + 1..]` です。'],
        start: `fn domain(address: &str) -> &str {
    address
}

fn main() {
    let address = String::from("hana@example.com");
    println!("{}", domain(&address));
}
`,
        answer: `fn domain(address: &str) -> &str {
    match address.find('@') {
        Some(at) => &address[at + 1..],
        None => "",
    }
}

fn main() {
    let address = String::from("hana@example.com");
    println!("{}", domain(&address));
}`,
        explain: '`@` は1バイトの文字なので、`at + 1` で次の文字の頭になります。新しい `String` は作らず、元の文字の一部を指すだけです。',
        hints: ['`match address.find(\'@\') { … }` を使います。', '見つかったら `Some(at) => &address[at + 1..],`、なければ `None => "",` です。'],
        check: { out: true, tests: ['domain("a@b.jp")', 'domain("なし")'] },
        right: [`fn domain(address: &str) -> &str {
    address.split_once('@').map_or("", |(_, rest)| rest)
}
fn main() {
    println!("{}", domain("hana@example.com"));
}`],
        wrong: [`fn domain(address: &str) -> &str {
    match address.find('@') {
        Some(at) => &address[at..],
        None => "",
    }
}
fn main() {
    println!("{}", domain("hana@example.com"));
}`],
      },
    },
  ],
  practice: [
    {
      id: 'max', title: 'いちばん大きい数', level: 1,
      task: ['整数のならびを借りて、いちばん大きい数を返す関数 `largest` を作ってください。ならびには、必ず1つ以上入っているものとします。'],
      start: `fn main() {
    println!("{}", largest(&[23, 87, 45, 61]));
}
`,
      answer: `fn largest(numbers: &[i32]) -> i32 {
    let mut best = numbers[0];
    for &n in numbers {
        if n > best {
            best = n;
        }
    }
    best
}

fn main() {
    println!("{}", largest(&[23, 87, 45, 61]));
}`,
      explain: '`for &n in numbers` と書くと、借りた先の数そのものを `n` に受け取れます。最初の値から始めるのは、全部がマイナスのときでも正しく動くようにするためです。',
      hints: ['`let mut best = numbers[0];` から始めます。', '`for &n in numbers` で取り出し、`best` より大きければ入れかえます。'],
      check: { out: true, tests: ['largest(&vec![-5, -2, -9])', 'largest(&vec![7])'] },
      right: [`fn largest(numbers: &[i32]) -> i32 {
    *numbers.iter().max().unwrap()
}
fn main() {
    println!("{}", largest(&[23, 87, 45, 61]));
}`],
      wrong: [`fn largest(numbers: &[i32]) -> i32 {
    let mut best = 0;
    for &n in numbers {
        if n > best {
            best = n;
        }
    }
    best
}
fn main() {
    println!("{}", largest(&[23, 87, 45, 61]));
}`],
    },
    {
      id: 'raise', title: 'ならびを書きかえる', level: 2,
      task: ['点数のならびを `&mut [i32]` で借りて、全員に `bonus` 点を足す関数 `raise` を作ってください。ただし、100点をこえるときは100点にします。', '`for score in scores.iter_mut()` で、1つずつ書きかえられる形で取り出せます。'],
      start: `fn main() {
    let mut scores = [70, 95, 100];
    raise(&mut scores, 10);
    println!("{scores:?}");
}
`,
      answer: `fn raise(scores: &mut [i32], bonus: i32) {
    for score in scores.iter_mut() {
        *score += bonus;
        if *score > 100 {
            *score = 100;
        }
    }
}

fn main() {
    let mut scores = [70, 95, 100];
    raise(&mut scores, 10);
    println!("{scores:?}");
}`,
      explain: '`score` は1つ1つの値を `&mut` で借りたものなので、`*score` で書きかえます。',
      hints: ['書きかえるときは `*score += bonus;` と、`*` をつけます。', '`(*score + bonus).min(100)` とまとめることもできます。'],
      check: { out: true, tests: ['{ let mut s = [0, 98]; raise(&mut s, 5); s } // [0, 98] に5点を足す'] },
      right: [`fn raise(scores: &mut [i32], bonus: i32) {
    for score in scores {
        *score = (*score + bonus).min(100);
    }
}
fn main() {
    let mut scores = [70, 95, 100];
    raise(&mut scores, 10);
    println!("{scores:?}");
}`],
      wrong: [`fn raise(scores: &mut [i32], bonus: i32) {
    for score in scores.iter_mut() {
        *score += bonus;
    }
}
fn main() {
    let mut scores = [70, 95, 100];
    raise(&mut scores, 10);
    println!("{scores:?}");
}`],
    },
    {
      id: 'moving', title: '3日間の平均を、1日ずつずらして', level: 3,
      task: ['売上のならびを借りて、続いた3日間の平均を、はじめから順に1行ずつ、小数点の下1けたまで表示する関数 `moving_average` を作ってください。', '4日分なら、「1〜3日目」と「2〜4日目」の2行になります。3日分に足りないときは、何も表示しません。', '長さ（`len()`）は 0以上の整数なので、`sales.len() - 2` は、長さが2より小さいと、0より小さくなって止まります。気をつけましょう。'],
      start: `fn moving_average(sales: &[f64]) {

}

fn main() {
    moving_average(&[100.0, 130.0, 160.0, 190.0]);
}
`,
      answer: `fn moving_average(sales: &[f64]) {
    for part in sales.windows(3) {
        let mut total = 0.0;
        for n in part {
            total += n;
        }
        println!("{:.1}", total / 3.0);
    }
}

fn main() {
    moving_average(&[100.0, 130.0, 160.0, 190.0]);
}`,
      explain: '`windows(3)` は、3つ続きのスライスを1つずつずらしながら貸してくれます。番号で `&sales[i..i + 3]` と書く方法もありますが、範囲をこえないように気をつける必要があります。',
      hints: ['`sales.windows(3)` を `for` でくり返すと、3つ続きのスライスが順に出てきます。', '`part[0] + part[1] + part[2]` で合計できます。'],
      check: { out: true, tests: ['moving_average(&vec![1.0, 2.0]) // 2日分だけ渡しても止まらない'] },
      right: [`fn moving_average(sales: &[f64]) {
    let mut i = 0;
    while i + 3 <= sales.len() {
        let part = &sales[i..i + 3];
        println!("{:.1}", (part[0] + part[1] + part[2]) / 3.0);
        i += 1;
    }
}
fn main() {
    moving_average(&[100.0, 130.0, 160.0, 190.0]);
}`],
      wrong: [`fn moving_average(sales: &[f64]) {
    for i in 0..sales.len() - 2 {
        println!("{:.1}", (sales[i] + sales[i + 1] + sales[i + 2]) / 3.0);
    }
    if sales.len() < 3 {
        println!("{}", sales[2]);
    }
}
fn main() {
    moving_average(&[100.0, 130.0, 160.0, 190.0]);
}`, `fn moving_average(sales: &[f64]) {
    for part in sales.chunks(3) {
        println!("{:.1}", part[0]);
    }
}
fn main() {
    moving_average(&[100.0, 130.0, 160.0, 190.0]);
}`],
    },
  ],
  summary: [
    '`&ならび[1..3]` で、1番から3番の手前までを、複製せずに借りられる。',
    '引数を `&[型]` にすると、どんな長さのならびでも受け取れる。`&str` は文字のスライス。',
    '借りたものは、元の値がいなくなったあとには使えない。Rust がそれを見張っている。',
  ],
  next: 'おつかれさまでした。所有権の山はこえました。次は、長さを変えられるならび `Vec` です。',
} satisfies Lesson;
