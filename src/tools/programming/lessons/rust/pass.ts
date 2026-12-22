import type { Lesson } from '../../types';

export default {
  make: '文字を受け取って加工し、持ち主ごと返す関数',
  lead: [
    '前の回で、値を別の名前に渡すと持ち主が移ることを見ました。関数に渡すのも、同じことです。引数という「別の名前」に渡しているからです。',
    'ここが分かると、次の回の「貸す」のありがたみが、よく分かります。',
  ],
  steps: [
    {
      heading: '渡したら、持ち主は関数になる',
      blocks: [
        { code: `fn show(text: String) {
    println!("[{text}]");
}

fn main() {
    let memo = String::from("牛乳");
    show(memo);
    println!("{memo}");
}`, fails: 'E0382' },
        '`show(memo)` のところで、文字の持ち主は `main` の `memo` から、`show` の `text` に移りました。',
        '`show` が終わると、持ち主の `text` がいなくなるので、文字は片づけられます。だから、`main` に戻ってきても、もう `memo` は使えません。',
        '最後に使うだけなら、渡してしまってかまいません。',
        { code: `fn show(text: String) {
    println!("[{text}]");
}

fn main() {
    let memo = String::from("牛乳");
    println!("{memo}を買う");
    show(memo);
}`, prints: '牛乳を買う\n[牛乳]' },
      ],
      exercise: {
        id: 'twice', title: '2回渡したい',
        task: ['同じ `memo` を `show` に2回渡そうとして、エラーになっています。`main` の中だけを直して、`[牛乳]` を2行表示させてください。'],
        start: `fn show(text: String) {
    println!("[{text}]");
}

fn main() {
    let memo = String::from("牛乳");
    show(memo);
    show(memo);
}
`,
        answer: `fn show(text: String) {
    println!("[{text}]");
}

fn main() {
    let memo = String::from("牛乳");
    show(memo.clone());
    show(memo);
}`,
        explain: '1回目には複製を渡し、`memo` は手元に残します。2回目はもう最後なので、そのまま渡せます。',
        hints: ['1回目に渡すものを、複製にします。'],
        check: { out: true, set: [{ memo: 'String::from("たまご")' }] },
        wrong: [`fn show(text: String) {
    println!("[{text}]");
}
fn main() {
    let memo = String::from("牛乳");
    show(memo);
}`],
      },
    },
    {
      heading: '返せば、持ち主も戻ってくる',
      blocks: [
        '関数が値を返すと、持ち主は呼び出した側に移ります。受け取って、加工して、返す形です。',
        { code: `fn polite(mut text: String) -> String {
    text.push_str("です");
    text
}

fn main() {
    let word = String::from("元気");
    let word = polite(word);
    println!("{word}");
}`, prints: '元気です' },
        '`word` は `polite` に移り、`です` がついて、また `main` の新しい `word` に戻ってきました。複製は1回もしていません。',
        '引数の前の `mut` は、「受け取った値を、この関数の中で変えます」という意味です。もう自分のものなので、変えてもかまわないのです。',
        '関数の中で作った `String` を返すのも、よくある形です。`format!( )` は、`println!` と同じ書き方で、表示するかわりに `String` を作ります。',
        { code: `fn label(name: &str, price: i32) -> String {
    format!("{name}（{price}円）")
}

fn main() {
    let text = label("コーヒー", 450);
    println!("{text}");
}`, prints: 'コーヒー（450円）' },
      ],
      exercise: {
        id: 'bracket', title: 'かっこで囲んで返す',
        task: ['`String` を受け取り、`「` と `」` で囲んだ `String` を返す関数 `quote` を作ってください。'],
        start: `// ここに fn quote を書く

fn main() {
    let word = String::from("所有権");
    let word = quote(word);
    println!("{word}");
}
`,
        answer: `fn quote(text: String) -> String {
    format!("「{text}」")
}

fn main() {
    let word = String::from("所有権");
    let word = quote(word);
    println!("{word}");
}`,
        explain: '`format!` で作った新しい `String` を返しています。最後の行に `;` をつけると返らないので、気をつけましょう。',
        hints: ['受け取る型も、返す型も `String` です。', '`format!("「{text}」")` で、囲んだ文字を作れます。'],
        check: { out: true, tests: ['quote(String::from("あ"))', 'quote(quote(String::new())) // 空の文字を2回囲む'] },
        right: [`fn quote(text: String) -> String {
    let mut result = String::from("「");
    result.push_str(&text);
    result.push_str("」");
    result
}
fn main() {
    println!("{}", quote(String::from("所有権")));
}`],
        wrong: [`fn quote(mut text: String) -> String {
    text.push_str("」");
    text
}
fn main() {
    let word = String::from("「所有権");
    println!("{}", quote(word));
}`],
      },
    },
    {
      heading: '返すだけのために、渡すのは大変',
      blocks: [
        '文字の長さを知りたいだけの関数を考えます。渡すと持ち主が移ってしまいます。長さを知るだけのために複製するのももったいないので、返してもらうことにします。',
        '値を2つ返すには、`( )` でまとめます。これを**タプル**といいます。',
        { code: `fn length(text: String) -> (String, usize) {
    let count = text.chars().count();
    (text, count)
}

fn main() {
    let title = String::from("所有権入門");
    let (title, count) = length(title);
    println!("{title}は{count}文字");
}`, prints: '所有権入門は5文字' },
        '`.chars().count()` は文字の数を数えます。`let (title, count) = …` で、2つを一度に受け取れます。',
        '動きますが、毎回「渡して、返してもらう」のは面倒ですね。読むだけなら、**貸して**もらえば済むはずです。それが次の回の `&` です。',
        { guess: '`i32` を受け取る関数なら、どうでしょう。', code: `fn add_one(n: i32) -> i32 {
    n + 1
}

fn main() {
    let a = 5;
    let b = add_one(a);
    println!("{a} {b}");
}`, choices: ['5 6', '6 6', 'エラーになる'], answer: '5 6', why: '数は自動でコピーされるので、関数に渡しても `a` はそのまま使えます。関数の中で変わるのは、コピーのほうだけです。' },
      ],
      exercise: {
        id: 'both', title: '文字と文字数を返す',
        task: ['`String` を受け取り、うしろに `！` をつけた文字と、つけたあとの文字数を、タプルで返す関数 `shout` を作ってください。'],
        start: `fn main() {
    let word = String::from("やった");
    let (word, count) = shout(word);
    println!("{word} {count}");
}
`,
        answer: `fn shout(mut text: String) -> (String, usize) {
    text.push_str("！");
    let count = text.chars().count();
    (text, count)
}

fn main() {
    let word = String::from("やった");
    let (word, count) = shout(word);
    println!("{word} {count}");
}`,
        explain: '先に `count` を求めてから、`text` を返しています。`(text, text.chars().count())` と書くと、移したあとに使うことになってエラーです。',
        hints: ['返す型は `(String, usize)` です。', '文字数は `text.chars().count()` で、返す前に求めておきます。'],
        check: { out: true, tests: ['shout(String::from("すごい"))', 'shout(String::new()) // 空の文字を渡す'] },
        right: [`fn shout(text: String) -> (String, usize) {
    let text = format!("{text}！");
    let count = text.chars().count();
    (text, count)
}
fn main() {
    let (word, count) = shout(String::from("やった"));
    println!("{word} {count}");
}`],
        wrong: [`fn shout(mut text: String) -> (String, usize) {
    text.push_str("！");
    let count = text.len();
    (text, count)
}
fn main() {
    let (word, count) = shout(String::from("やった"));
    println!("{word} {count}");
}`],
      },
    },
  ],
  practice: [
    {
      id: 'join', title: '姓と名をつなぐ', level: 1,
      task: ['姓 `family` と名 `given` を `String` で受け取り、`佐藤 花` のように、間に半角の空白を入れてつないだ `String` を返す関数 `full_name` を作ってください。'],
      start: `fn main() {
    let family = String::from("佐藤");
    let given = String::from("花");
    println!("{}", full_name(family, given));
}
`,
      answer: `fn full_name(family: String, given: String) -> String {
    format!("{family} {given}")
}

fn main() {
    let family = String::from("佐藤");
    let given = String::from("花");
    println!("{}", full_name(family, given));
}`,
      explain: '`family` と `given` は関数に移って、終わったところで片づけられます。返るのは、新しく作った文字です。',
      hints: ['`format!("{family} {given}")` を返します。'],
      check: { out: true, tests: ['full_name(String::from("鈴木"), String::from("一"))'] },
      wrong: [`fn full_name(family: String, given: String) -> String {
    format!("{family}{given}")
}
fn main() {
    println!("{}", full_name(String::from("佐藤"), String::from("花")));
}`],
    },
    {
      id: 'repeat', title: '何度もつなげる', level: 2,
      task: ['`String` と回数を受け取り、その文字を回数分つなげた `String` を返す関数 `repeat_text` を、くり返しを使って作ってください。型は `fn repeat_text(text: String, times: i32) -> String` です。回数が 0 なら、空の文字列を返します。', '`push_str` に `String` を足すときは、`result.push_str(&text);` と `&` をつけます。「貸すだけ」という印で、次の回でくわしく習います。'],
      start: `fn main() {
    println!("{}", repeat_text(String::from("ワン"), 3));
}
`,
      answer: `fn repeat_text(text: String, times: i32) -> String {
    let mut result = String::new();
    for _ in 0..times {
        result.push_str(&text);
    }
    result
}

fn main() {
    println!("{}", repeat_text(String::from("ワン"), 3));
}`,
      explain: '`String::new()` は、空の文字です。`push_str` に `String` を渡すときは `&` をつけます。「貸すだけ」なので、何回でも使えます。',
      hints: ['空の `String::new()` から始めます。', '`result.push_str(&text);` をくり返します。`&` を忘れずに。'],
      check: { out: true, tests: ['repeat_text(String::from("あ"), 5)', 'repeat_text(String::from("い"), 0)'] },
      right: [`fn repeat_text(text: String, times: i32) -> String {
    text.repeat(times as usize)
}
fn main() {
    println!("{}", repeat_text(String::from("ワン"), 3));
}`],
      wrong: [`fn repeat_text(text: String, times: i32) -> String {
    let mut result = text.clone();
    for _ in 0..times {
        result.push_str(&text);
    }
    result
}
fn main() {
    println!("{}", repeat_text(String::from("ワン"), 2));
}`],
    },
    {
      id: 'chain', title: '順番に手を加える', level: 3,
      task: ['2つの関数を作り、`main` を完成させてください。', '`trim_text` は、前後の空白を取った `String` を返します。`add_san` は、うしろに `さん` をつけた `String` を返します。どちらも `String` を受け取ります。', '`.trim()` が返すのは `&str` なので、`text.trim().to_string()` として `String` を作り直します。', '`name` を2つの関数に順番に通し、`佐藤さん` と表示します。'],
      start: `fn main() {
    let name = String::from("  佐藤 ");

    println!("{name}");
}
`,
      answer: `fn trim_text(text: String) -> String {
    text.trim().to_string()
}

fn add_san(mut text: String) -> String {
    text.push_str("さん");
    text
}

fn main() {
    let name = String::from("  佐藤 ");

    let name = add_san(trim_text(name));

    println!("{name}");
}`,
      explain: '`.trim()` が返すのは、元の文字の一部を指す `&str` です。`.to_string()` で、自分のものになる `String` を作ってから返します。',
      hints: ['`text.trim().to_string()` で、空白を取った `String` になります。', '`add_san(trim_text(name))` と重ねて呼べます。'],
      check: { out: true, tests: ['trim_text(String::from(" あ い "))', 'add_san(String::from("鈴木"))'], set: [{ name: 'String::from("高橋  ")' }] },
      wrong: [`fn trim_text(text: String) -> String {
    text
}
fn add_san(mut text: String) -> String {
    text.push_str("さん");
    text
}
fn main() {
    let name = String::from("佐藤");
    let name = add_san(trim_text(name));
    println!("{name}");
}`],
    },
  ],
  summary: [
    '関数に `String` を渡すと、持ち主が関数に移り、渡した側では使えなくなる。',
    '関数が値を返せば、持ち主は呼び出した側に戻る。',
    '数は自動でコピーされるので、渡しても元の変数を使える。',
  ],
  next: '次は、持ち主を変えずに「貸す」方法です。Rust のプログラムのほとんどは、これで書かれています。',
} satisfies Lesson;
