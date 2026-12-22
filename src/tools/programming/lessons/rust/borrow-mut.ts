import type { Lesson } from '../../types';

export default {
  make: '残高を借りて、その場で書きかえる関数',
  lead: [
    'ノートを貸して、書きこんで返してもらうこともありますね。Rust では `&mut` で「書きかえてもいいよ」と貸せます。',
    'ただし、決まりが1つあります。**書きかえる人がいるあいだは、ほかの誰も使えません。** 書いている途中のノートを、ほかの人が読んだら混乱するからです。',
  ],
  steps: [
    {
      heading: '&mut で、書きかえを頼む',
      blocks: [
        { code: `fn add_exclamation(text: &mut String) {
    text.push_str("！");
}

fn main() {
    let mut word = String::from("やった");
    add_exclamation(&mut word);
    println!("{word}");
}`, prints: 'やった！' },
        '`mut` が3か所にあります。`let mut word`（変えられる変数）、`&mut word`（書きかえてよいと貸す）、`text: &mut String`（書きかえるために借りる）。3つそろって、はじめて書きかえられます。',
        '借りた数を書きかえたり、計算に使ったりするときは、`*` をつけます。`*n` は「`n` が指している先の値」という意味です。',
        { code: `fn double(n: &mut i32) {
    *n *= 2;
}

fn main() {
    let mut score = 30;
    double(&mut score);
    println!("{score}");
}`, prints: '60' },
        { trap: '`&` だけで借りたものは、読むだけです。書きかえようとすると、`cannot borrow … as mutable` と止められます。' },
        { code: `fn add_exclamation(text: &String) {
    text.push_str("！");
}

fn main() {
    let word = String::from("やった");
    add_exclamation(&word);
    println!("{word}");
}`, fails: 'E0596' },
      ],
      exercise: {
        id: 'deposit', title: '残高に入金する',
        task: ['残高を借りて、`amount` 円を足す関数 `deposit` を完成させ、`main` も直して `残高 1500円` と表示させてください。返す値はありません。'],
        start: `fn deposit(balance: i32, amount: i32) {
    // ここで balance を増やす
}

fn main() {
    let balance = 1000;
    deposit(balance, 500);
    println!("残高 {balance}円");
}
`,
        answer: `fn deposit(balance: &mut i32, amount: i32) {
    *balance += amount;
}

fn main() {
    let mut balance = 1000;
    deposit(&mut balance, 500);
    println!("残高 {balance}円");
}`,
        explain: '`&mut` をつけずに渡すと、数はコピーされ、関数の中でコピーが変わるだけです。元の残高を変えてほしいので、`&mut` で貸します。',
        hints: ['`balance: &mut i32` と受け取ります。', '中では `*balance += amount;` です。', '`main` では、`let mut` と `&mut balance` がいります。'],
        check: { out: true, tests: ['{ let mut b = 200; deposit(&mut b, 50); b } // 200円に50円を入金', '{ let mut b = 0; deposit(&mut b, 1); deposit(&mut b, 2); b } // 1円と2円を続けて入金'] },
        wrong: [`fn deposit(balance: i32, amount: i32) -> i32 {
    balance + amount
}
fn main() {
    let balance = deposit(1000, 500);
    println!("残高 {balance}円");
}`],
      },
    },
    {
      heading: '書く人がいるあいだは、ほかの人は使えない',
      blocks: [
        'いちばん大事な決まりです。同時にできるのは、「読む人が何人でも」か「書く人が1人だけ」の、どちらかです。',
        { code: `fn main() {
    let mut text = String::from("メモ");
    let reader = &text;
    text.push_str("帳");
    println!("{reader}");
}`, fails: 'E0502' },
        '`reader` が読むために借りているのに、4行目で書きかえようとしました。もしこれを許すと、`reader` は、知らないうちに中身が変わったものを読むことになります。',
        '貸し出しは「最後に使ったところまで」です。読み終わってから書きかえれば、問題ありません。',
        { code: `fn main() {
    let mut text = String::from("メモ");
    let reader = &text;
    println!("{reader}");
    text.push_str("帳");
    println!("{text}");
}`, prints: 'メモ\nメモ帳' },
        { guess: '書く人が2人いると？', code: `fn main() {
    let mut text = String::from("メモ");
    let a = &mut text;
    let b = &mut text;
    a.push_str("1");
    b.push_str("2");
    println!("{text}");
}`, choices: ['メモ12', 'メモ2', 'エラーになる'], answer: 'エラーになる', why: '`E0499`、「書きかえるための貸し出しは、同時に1つだけ」というエラーです。`a` を使い終わってから `b` を作れば、動きます。' },
      ],
      exercise: {
        id: 'after', title: '読み終わってから書く',
        task: ['「前の値」を見せながら書きかえようとして、エラーになっています。行の順番を変えるだけで直し、`前: 下書き` と `後: 下書き（済）` の2行を表示させてください。'],
        start: `fn main() {
    let mut status = String::from("下書き");
    let before = &status;
    status.push_str("（済）");
    println!("前: {before}");
    println!("後: {status}");
}
`,
        answer: `fn main() {
    let mut status = String::from("下書き");
    let before = &status;
    println!("前: {before}");
    status.push_str("（済）");
    println!("後: {status}");
}`,
        explain: '`before` を最後に使うところが、書きかえる行より前に来ました。これで貸し出しが重なりません。',
        hints: ['`before` を使う行を、書きかえる行より前に動かします。'],
        check: { out: true, set: [{ status: 'String::from("作業")' }] },
        right: [`fn main() {
    let mut status = String::from("下書き");
    let before = status.clone();
    status.push_str("（済）");
    println!("前: {before}");
    println!("後: {status}");
}`],
        wrong: [`fn main() {
    let mut status = String::from("下書き");
    status.push_str("（済）");
    let before = &status;
    println!("前: {before}");
    println!("後: {status}");
}`],
      },
    },
    {
      heading: '重なったら、こう直す',
      blocks: [
        '借用のエラーが出たら、直し方はだいたい次の3つです。上から順に考えます。',
        { steps: ['**順番を変える**：読み終わってから、書きかえる。', '**先に値だけ取り出す**：数などは、借りたままにせず、変数にコピーしておく。', '**複製する**：どうしても両方いるなら、`.clone()`。'] },
        '2番目の例です。`text` の長さを使いながら、`text` に書き足したいとします。',
        { code: `fn main() {
    let mut text = String::from("ありがとう");
    let count = text.chars().count();
    text.push_str(&format!("（{count}文字）"));
    println!("{text}");
}`, prints: 'ありがとう（5文字）' },
        '`count` は数なので、取り出した時点で `text` とは関係がなくなります。だから、そのあと自由に書きかえられます。',
        '`&format!( )` は、作った文字を「貸す」形にして渡しています。`push_str` は、読むだけでいいからです。',
      ],
      exercise: {
        id: 'fee', title: '手数料を引く',
        task: ['残高を借りて、`percent` パーセントの手数料を引く関数 `take_fee` を作ってください。引いた手数料の金額を返します（小数点の下は切り捨て）。', '型は `fn take_fee(balance: &mut i32, percent: i32) -> i32` です。'],
        start: `fn main() {
    let mut balance = 2000;
    let fee = take_fee(&mut balance, 5);
    println!("手数料 {fee}円、残高 {balance}円");
}
`,
        answer: `fn take_fee(balance: &mut i32, percent: i32) -> i32 {
    let fee = *balance * percent / 100;
    *balance -= fee;
    fee
}

fn main() {
    let mut balance = 2000;
    let fee = take_fee(&mut balance, 5);
    println!("手数料 {fee}円、残高 {balance}円");
}`,
        explain: '先に手数料を計算して `fee` に取っておき、それから残高を書きかえます。読むのも `*balance` です。',
        hints: ['手数料は `*balance * percent / 100` です。', '`*balance -= fee;` で引き、最後に `fee` を返します。'],
        check: { out: true, tests: ['{ let mut b = 1000; let f = take_fee(&mut b, 10); (f, b) } // 1000円から10%（手数料と残高）', '{ let mut b = 99; let f = take_fee(&mut b, 1); (f, b) } // 99円から1%（手数料と残高）'] },
        wrong: [`fn take_fee(balance: &mut i32, percent: i32) -> i32 {
    *balance -= *balance * percent / 100;
    *balance * percent / 100
}
fn main() {
    let mut balance = 2000;
    let fee = take_fee(&mut balance, 5);
    println!("手数料 {fee}円、残高 {balance}円");
}`],
      },
    },
  ],
  practice: [
    {
      id: 'reset', title: '0に戻す', level: 1,
      task: ['数を借りて 0 に戻す関数 `reset` を作ってください。返す値はありません。'],
      start: `fn main() {
    let mut count = 42;
    reset(&mut count);
    println!("{count}");
}
`,
      answer: `fn reset(count: &mut i32) {
    *count = 0;
}

fn main() {
    let mut count = 42;
    reset(&mut count);
    println!("{count}");
}`,
      explain: '`*count = 0;` は「`count` が指している先を 0 にする」。`*` を忘れると、型が合わないというエラーになります。',
      hints: ['受け取る型は `&mut i32` です。', '`*count = 0;` と書きます。'],
      check: { out: true, tests: ['{ let mut n = 7; reset(&mut n); n } // 7 を渡したあとの値'] },
      wrong: [`fn reset(mut count: &mut i32) {
}
fn main() {
    let mut count = 42;
    reset(&mut count);
    println!("0");
}`],
    },
    {
      id: 'swap', title: '2つの数を入れかえる関数', level: 2,
      task: ['2つの数を `&mut` で借りて、中身を入れかえる関数 `swap` を作ってください。'],
      start: `fn main() {
    let mut left = 10;
    let mut right = 25;
    swap(&mut left, &mut right);
    println!("{left} {right}");
}
`,
      answer: `fn swap(a: &mut i32, b: &mut i32) {
    let kept = *a;
    *a = *b;
    *b = kept;
}

fn main() {
    let mut left = 10;
    let mut right = 25;
    swap(&mut left, &mut right);
    println!("{left} {right}");
}`,
      explain: '`left` と `right` は別の値なので、`&mut` を1つずつ、同時に貸せます。「1つの値につき、書く人は1人」という決まりです。標準の `std::mem::swap` も、同じ仕事をします。',
      hints: ['片方の値を `let kept = *a;` で取っておきます。'],
      check: { out: true, tests: ['{ let mut a = 1; let mut b = 2; swap(&mut a, &mut b); (a, b) } // 1 と 2 を入れかえる'] },
      right: [`fn swap(a: &mut i32, b: &mut i32) {
    std::mem::swap(a, b);
}
fn main() {
    let mut left = 10;
    let mut right = 25;
    swap(&mut left, &mut right);
    println!("{left} {right}");
}`],
      wrong: [`fn swap(a: &mut i32, b: &mut i32) {
    *a = *b;
    *b = *a;
}
fn main() {
    let mut left = 10;
    let mut right = 25;
    swap(&mut left, &mut right);
    println!("{left} {right}");
}`],
    },
    {
      id: 'log', title: '記録を書き足す', level: 3,
      task: ['記録 `log` と、これまでの回数 `count` を `&mut` で借りて、回数を1増やし、`1: 起動` のような1行を `log` に足す関数 `record` を作ってください。行の終わりには改行 `\\n` をつけます。', '型は `fn record(log: &mut String, count: &mut i32, message: &str)` です。'],
      start: `fn main() {
    let mut log = String::new();
    let mut count = 0;
    record(&mut log, &mut count, "起動");
    record(&mut log, &mut count, "保存");
    print!("{log}");
    println!("全部で{count}件");
}
`,
      answer: `fn record(log: &mut String, count: &mut i32, message: &str) {
    *count += 1;
    log.push_str(&format!("{count}: {message}\\n"));
}

fn main() {
    let mut log = String::new();
    let mut count = 0;
    record(&mut log, &mut count, "起動");
    record(&mut log, &mut count, "保存");
    print!("{log}");
    println!("全部で{count}件");
}`,
      explain: '書きかえる2つは `&mut`、読むだけの `message` は `&str`。引数の型を見るだけで、この関数が何を変えるのかが分かります。',
      hints: ['先に `*count += 1;` です。', '`log.push_str(&format!("{count}: {message}\\n"));` で1行足します。'],
      check: { out: true, tests: ['{ let mut log = String::from("前\\n"); let mut n = 4; record(&mut log, &mut n, "終了"); (log, n) } // 4件あるところに「終了」を足す'] },
      wrong: [`fn record(log: &mut String, count: &mut i32, message: &str) {
    log.push_str(&format!("{count}: {message}\\n"));
    *count += 1;
}
fn main() {
    let mut log = String::new();
    let mut count = 0;
    record(&mut log, &mut count, "起動");
    record(&mut log, &mut count, "保存");
    print!("{log}");
    println!("全部で{count}件");
}`],
    },
  ],
  summary: [
    '`&mut` で借りると、持ち主の値を書きかえられる。数なら `*n += 1` のように `*` をつける。',
    '同時にできるのは、「読む人が何人でも」か「書く人が1人だけ」のどちらか。',
    '重なったら、順番を変える、先に値だけ取り出す、複製する、の順に考える。',
  ],
  next: '次は、文字や値のならびの「一部だけ」を借ります。所有権の章の、最後の回です。',
} satisfies Lesson;
