import type { Lesson } from '../../types';

export default {
  make: '文字を借りて調べ、持ち主はそのままの関数',
  lead: [
    '本を読みたいだけなら、もらう必要はありません。借りて、読んで、返せばいいのです。',
    'Rust では `&` をつけると、持ち主を変えずに貸せます。これを**借用**、借りたものを**参照**といいます。',
  ],
  steps: [
    {
      heading: '& をつけて貸す',
      blocks: [
        '前の回の「文字の長さを知りたいだけの関数」を、借りる形に書き直します。',
        { code: `fn length(text: &String) -> usize {
    text.chars().count()
}

fn main() {
    let title = String::from("所有権入門");
    let count = length(&title);
    println!("{title}は{count}文字");
}`, prints: '所有権入門は5文字' },
        '`&` は2か所にあります。渡すほうの `&title` は「貸します」、受け取るほうの `text: &String` は「借ります」です。',
        '持ち主はずっと `title` なので、貸したあとも使えます。返してもらう書き方もいりません。',
        { trap: '渡すほうの `&` を忘れると「`&String` がほしいのに `String` が来た」、受け取るほうで忘れると、その逆のエラーになります。2つはセットです。' },
        { code: `fn length(text: &String) -> usize {
    text.chars().count()
}

fn main() {
    let title = String::from("所有権入門");
    println!("{}", length(title));
}`, fails: 'E0308' },
      ],
      exercise: {
        id: 'lend', title: '借りる形に直す',
        task: ['`show` が `memo` を受け取ってしまうので、2回目でエラーになります。`.clone()` を使わず、`&` をつけて借りる形に直してください。'],
        start: `fn show(text: String) {
    println!("[{text}]");
}

fn main() {
    let memo = String::from("牛乳");
    show(memo);
    show(memo);
}
`,
        answer: `fn show(text: &String) {
    println!("[{text}]");
}

fn main() {
    let memo = String::from("牛乳");
    show(&memo);
    show(&memo);
}`,
        explain: '受け取る側の型と、渡す側の両方に `&` をつけます。複製しないので、どんなに長い文字でも一瞬で渡せます。',
        hints: ['`fn show(text: &String)` に変えます。', '呼ぶほうも `show(&memo);` にします。'],
        check: { out: true, tests: ['{ let s = String::from("a"); show(&s); s } // 貸したあとも、元の文字が使える'], set: [{ memo: 'String::from("たまご")' }] },
        right: [`fn show(text: &str) {
    println!("[{text}]");
}
fn main() {
    let memo = String::from("牛乳");
    show(&memo);
    show(&memo);
}`],
        wrong: [`fn show(text: String) {
    println!("[{text}]");
}
fn main() {
    let memo = String::from("牛乳");
    show(memo.clone());
    show(memo);
}`],
      },
    },
    {
      heading: '文字を借りるなら &str',
      blocks: [
        '`&String` のかわりに `&str` と書くと、`String` を借りたものも、`" "` で書いた文字も、両方受け取れます。文字を読むだけの引数は、`&str` にするのがふつうです。',
        { code: `fn count(text: &str) -> usize {
    text.chars().count()
}

fn main() {
    let title = String::from("所有権");
    println!("{} {}", count(&title), count("借用"));
}`, prints: '3 2' },
        '今まで出てきた `name: &str` の `&` は、「借りる」の `&` だったのです。',
        { table: { head: ['型', 'たとえると', 'できること'], rows: [
          ['`String`', '自分の本', '持つ、書き足す、あげる'],
          ['`&str`', '借りて読んでいる本', '読む'],
        ] } },
        '`&str` から自分の `String` がほしくなったら、`.to_string()` で作ります。',
        { code: `fn main() {
    let read = "メモ";
    let mut mine = read.to_string();
    mine.push_str("帳");
    println!("{read} {mine}");
}`, prints: 'メモ メモ帳' },
      ],
      exercise: {
        id: 'greeting', title: '名前を借りて、あいさつを作る',
        task: ['名前を `&str` で受け取り、`佐藤さん、こんにちは` のような `String` を返す関数 `greet` を作ってください。'],
        start: `fn main() {
    let name = String::from("佐藤");
    println!("{}", greet(&name));
    println!("{}", greet("鈴木"));
    println!("{name}さんは、まだいます");
}
`,
        answer: `fn greet(name: &str) -> String {
    format!("{name}さん、こんにちは")
}

fn main() {
    let name = String::from("佐藤");
    println!("{}", greet(&name));
    println!("{}", greet("鈴木"));
    println!("{name}さんは、まだいます");
}`,
        explain: '「借りて読み、新しく作ったものを返す」のは、いちばんよく書く関数の形です。',
        hints: ['受け取る型は `&str`、返す型は `String` です。', '`format!` で文字を作って返します。'],
        check: { out: true, tests: ['greet("高橋")', '{ let s = String::from("田中"); let g = greet(&s); (s, g) } // 貸した名前も、あいさつも使える'] },
        wrong: [`fn greet(name: &str) -> String {
    name.to_string()
}
fn main() {
    let name = String::from("佐藤");
    println!("{}さん、こんにちは", greet(&name));
    println!("{}さん、こんにちは", greet("鈴木"));
    println!("{name}さんは、まだいます");
}`],
      },
    },
    {
      heading: '読む人は、何人いてもいい',
      blocks: [
        '読むだけなら、同時に何か所にでも貸せます。',
        { code: `fn main() {
    let news = String::from("晴れ");
    let a = &news;
    let b = &news;
    println!("{a} {b} {news}");
}`, prints: '晴れ 晴れ 晴れ' },
        'ただし、貸しているあいだは、持ち主でも手放せません。',
        { code: `fn main() {
    let news = String::from("晴れ");
    let reader = &news;
    let taken = news;
    println!("{reader} {taken}");
}`, fails: 'E0505' },
        '`cannot move out of news because it is borrowed`。「貸し出し中なので、あげられません」です。',
        { guess: '最後の行を変えました。動くでしょうか。', code: `fn main() {
    let news = String::from("晴れ");
    let reader = &news;
    println!("{reader}");
    let taken = news;
    println!("{taken}");
}`, choices: ['晴れが2行出る', 'エラーになる'], prints: '晴れ\n晴れ', answer: '晴れが2行出る', why: '`reader` を最後に使ったのは4行目です。貸し出しは「最後に使ったところまで」なので、5行目ではもう返却済み。持ち主を移せます。' },
      ],
      exercise: {
        id: 'longer', title: '長いほうの文字数',
        task: ['2つの文字を `&str` で借りて、文字数の多いほうの文字数を返す関数 `longest` を作ってください。返す型は `usize` です。'],
        start: `fn main() {
    let a = String::from("ねこ");
    let b = String::from("うさぎ");
    println!("{a}と{b}: {}", longest(&a, &b));
}
`,
        answer: `fn longest(a: &str, b: &str) -> usize {
    let a = a.chars().count();
    let b = b.chars().count();
    if a > b { a } else { b }
}

fn main() {
    let a = String::from("ねこ");
    let b = String::from("うさぎ");
    println!("{a}と{b}: {}", longest(&a, &b));
}`,
        explain: '借りただけなので、`println!` の中で `a` と `b` を同時に使っても問題ありません。',
        hints: ['文字数は `a.chars().count()` です。', '`if` で大きいほうを返します。'],
        check: { out: true, tests: ['longest("あいうえお", "か")', 'longest("", "")'] },
        right: [`fn longest(a: &str, b: &str) -> usize {
    a.chars().count().max(b.chars().count())
}
fn main() {
    let a = String::from("ねこ");
    let b = String::from("うさぎ");
    println!("{a}と{b}: {}", longest(&a, &b));
}`],
        wrong: [`fn longest(a: &str, b: &str) -> usize {
    a.len().max(b.len())
}
fn main() {
    let a = String::from("ねこ");
    let b = String::from("うさぎ");
    println!("{a}と{b}: {}", longest(&a, &b));
}`],
      },
    },
  ],
  practice: [
    {
      id: 'contains', title: '言葉がふくまれるか', level: 1,
      task: ['文 `text` と言葉 `word` を借りて、ふくまれていれば `true` を返す関数 `has_word` を作ってください。`text.contains(word)` が、そのまま `bool` になります。'],
      start: `fn main() {
    let mail = String::from("本日限定！無料プレゼント");
    println!("{} {}", has_word(&mail, "無料"), has_word(&mail, "会議"));
}
`,
      answer: `fn has_word(text: &str, word: &str) -> bool {
    text.contains(word)
}

fn main() {
    let mail = String::from("本日限定！無料プレゼント");
    println!("{} {}", has_word(&mail, "無料"), has_word(&mail, "会議"));
}`,
      explain: '`mail` を2回貸しています。借りるだけの関数なら、何回呼んでも大丈夫です。',
      hints: ['引数は2つとも `&str` です。'],
      check: { out: true, tests: ['has_word("あいう", "い")', 'has_word("", "あ")'] },
      wrong: [`fn has_word(text: &str, word: &str) -> bool {
    text == word
}
fn main() {
    let mail = String::from("本日限定！無料プレゼント");
    println!("{} {}", has_word(&mail, "無料"), has_word(&mail, "会議"));
}`],
    },
    {
      id: 'choose', title: 'もらう？借りる？', level: 2,
      task: ['`main` は変えずに動くように、2つの関数の引数の型だけを直してください。', '`print_title` は読むだけです。`archive` は、最後に受け取って片づけます。'],
      start: `fn print_title(title: String) {
    println!("題名: {title}");
}

fn archive(title: &str) {
    println!("{title} をしまいました");
}

fn main() {
    let title = String::from("議事録");
    print_title(&title);
    print_title(&title);
    archive(title);
}
`,
      answer: `fn print_title(title: &str) {
    println!("題名: {title}");
}

fn archive(title: String) {
    println!("{title} をしまいました");
}

fn main() {
    let title = String::from("議事録");
    print_title(&title);
    print_title(&title);
    archive(title);
}`,
      explain: '呼ぶ側に `&` があれば「借りる」、なければ「もらう」です。関数の1行目を見るだけで、渡したあとも使えるかどうかが分かります。',
      hints: ['`print_title(&title)` は貸しています。受け取る型にも `&` がいります。', '`archive(title)` は、持ち主ごと渡しています。'],
      check: { out: true, tests: ['{ let s = String::from("a"); print_title(&s); archive(s) } // 貸してから、渡す'] },
      right: [`fn print_title(title: &String) {
    println!("題名: {title}");
}
fn archive(title: String) {
    println!("{title} をしまいました");
}
fn main() {
    let title = String::from("議事録");
    print_title(&title);
    print_title(&title);
    archive(title);
}`],
      wrong: [`fn print_title(title: &str) {
    println!("題名: {title}");
}
fn archive(title: &str) {
    println!("{title} をしまいました");
}
fn main() {
    let title = String::from("議事録");
    print_title(&title);
    print_title(&title);
    archive(&title);
}`],
    },
    {
      id: 'count-char', title: '文字を数える', level: 3,
      task: ['文を借りて、その中に文字 `target` が何回出てくるかを返す関数 `count_char` を作ってください。型は `fn count_char(text: &str, target: char) -> i32` です。', '`for c in text.chars()` で、1文字ずつ取り出せます。1文字の型は `char` で、`\'あ\'` のように `\' \'` で囲みます。'],
      start: `fn main() {
    let text = String::from("すもももももももものうち");
    println!("{}", count_char(&text, 'も'));
}
`,
      answer: `fn count_char(text: &str, target: char) -> i32 {
    let mut count = 0;
    for c in text.chars() {
        if c == target {
            count += 1;
        }
    }
    count
}

fn main() {
    let text = String::from("すもももももももものうち");
    println!("{}", count_char(&text, 'も'));
}`,
      explain: '`"あ"` は文字のならび（`&str`）、`\'あ\'` は1文字（`char`）で、別の型です。',
      hints: ['`let mut count = 0;` から始めます。', '`if c == target` のときだけ1を足します。'],
      check: { out: true, tests: ['count_char("banana", \'a\')', 'count_char("", \'a\')'] },
      right: [`fn count_char(text: &str, target: char) -> i32 {
    text.chars().filter(|c| *c == target).count() as i32
}
fn main() {
    let text = String::from("すもももももももものうち");
    println!("{}", count_char(&text, 'も'));
}`],
      wrong: [`fn count_char(text: &str, target: char) -> i32 {
    let mut count = 0;
    for c in text.chars() {
        if c == target {
            count = 1;
        }
    }
    count
}
fn main() {
    let text = String::from("すもももももももものうち");
    println!("{}", count_char(&text, 'も'));
}`],
    },
  ],
  summary: [
    '`&` をつけると、持ち主を変えずに貸せる。受け取る型にも `&` をつける。',
    '文字を読むだけの引数は `&str`。`String` も `" "` の文字も受け取れる。',
    '読むだけなら同時に何人にでも貸せる。貸し出し中は、持ち主を移せない。',
  ],
  next: '次は、貸した相手に書きかえてもらう方法です。',
} satisfies Lesson;
