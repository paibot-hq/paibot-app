import type { Lesson } from '../../types';

export default {
  make: '2つの文字列のうち長いほうを、複製せずに返す関数',
  lead: [
    '`\'a` という見なれない記号が出てくるので、ここで止まってしまう人がたくさんいます。でも、新しい仕組みではありません。',
    '「借りたものは、持ち主がいなくなったら使えない」。このことを、関数の1行目にも書いておくための**名札**です。',
  ],
  steps: [
    {
      heading: '持ち主より長くは使えない',
      blocks: [
        'まず、おさらいです。借りたものは、持ち主より長生きできません。',
        { code: `fn main() {
    let borrowed;
    {
        let owner = String::from("本");
        borrowed = &owner;
    }
    println!("{borrowed}");
}`, fails: 'E0597' },
        '`owner` は内側の `}` で片づけられるので、そのあとで `borrowed` を使うことはできません。この「使える期間」を**ライフタイム**といいます。',
        '関数の中で作ったものを、借りた形で返すこともできません。関数が終わると、持ち主がいなくなるからです。',
        { code: `fn make() -> &String {
    let text = String::from("本");
    &text
}

fn main() {
    println!("{}", make());
}`, fails: 'E0106' },
        'エラーの `there is no value for it to be borrowed from` は、「借りる元がどこにもない」という意味です。こういうときの正しい直し方は、`String` をそのまま返すことです。',
      ],
      exercise: {
        id: 'own', title: '借りて返せないときは',
        task: ['`title` は関数の中で作られているので、借りた形では返せません。持ち主ごと返すように直してください。`第3回 所有権` と表示されれば正解です。', '返す型に `&str` と書いてある今のままなら、`E0515`（関数の中の変数を、借りた形では返せない）と出ます。原因は、上の例と同じです。'],
        start: `fn heading(number: i32, name: &str) -> &str {
    let title = format!("第{number}回 {name}");
    &title
}

fn main() {
    println!("{}", heading(3, "所有権"));
}
`,
        answer: `fn heading(number: i32, name: &str) -> String {
    let title = format!("第{number}回 {name}");
    title
}

fn main() {
    println!("{}", heading(3, "所有権"));
}`,
        explain: '新しく作ったものは、持ち主ごと返します。`\'a` をつけても、この問題は直りません。「返したいのは、作ったものか、借りているものか」を先に考えましょう。',
        hints: ['返す型を `String` にします。', '最後の行の `&` も取ります。'],
        check: { out: true, tests: ['heading(1, "借用")'] },
        right: [`fn heading(number: i32, name: &str) -> String {
    format!("第{number}回 {name}")
}
fn main() {
    println!("{}", heading(3, "所有権"));
}`],
        wrong: [`fn heading(number: i32, name: &str) -> &str {
    name
}
fn main() {
    println!("第3回 {}", heading(3, "所有権"));
}`],
      },
    },
    {
      heading: "'a は「どれから借りたか」の名札",
      blocks: [
        '借りるものが1つだけなら、返すものがどこから来たかは明らかです。だから、何も書かなくて済んでいました。',
        '2つあると、Rust には分かりません。',
        { code: `fn longer(a: &str, b: &str) -> &str {
    if a.chars().count() > b.chars().count() { a } else { b }
}

fn main() {
    println!("{}", longer("ねこ", "うさぎ"));
}`, fails: 'E0106' },
        '`this function\'s return type contains a borrowed value, but the signature does not say whether it is borrowed from a or b`。「`a` から借りたのか、`b` から借りたのか、書いてありません」と、はっきり言っています。',
        'そこで、`\'a` という名札をつけます。',
        { code: `fn longer<'a>(a: &'a str, b: &'a str) -> &'a str {
    if a.chars().count() > b.chars().count() { a } else { b }
}

fn main() {
    println!("{}", longer("ねこ", "うさぎ"));
}`, prints: 'うさぎ' },
        '「返すものは、`a` か `b` から借りたもの。だから、**どちらも**生きているあいだだけ使えます」という意味になります。',
        { tip: '`\'a` は「エー」や「ティック・エー」と読みます。`<\'a>` は「これから `\'a` という名札を使います」という宣言です。名札をつけても、長生きになるわけではありません。関係を書いておくだけです。' },
      ],
      exercise: {
        id: 'first-nonempty', title: '空でないほうを返す',
        task: ['1つ目の文字列が空でなければそれを、空なら2つ目を返す関数 `or_default` に、名札をつけて動くようにしてください。'],
        start: `fn or_default(text: &str, default: &str) -> &str {
    if text.is_empty() { default } else { text }
}

fn main() {
    let input = String::new();
    println!("{}", or_default(&input, "名無し"));
    println!("{}", or_default("佐藤", "名無し"));
}
`,
        answer: `fn or_default<'a>(text: &'a str, default: &'a str) -> &'a str {
    if text.is_empty() { default } else { text }
}

fn main() {
    let input = String::new();
    println!("{}", or_default(&input, "名無し"));
    println!("{}", or_default("佐藤", "名無し"));
}`,
        explain: 'どちらが返るか分からないので、両方に同じ名札をつけます。中身の処理は、1文字も変わっていません。',
        hints: ['関数名のあとに `<\'a>` を書きます。', '3つの `&str` を、全部 `&\'a str` にします。'],
        check: { out: true, tests: ['or_default("", "x")', 'or_default("y", "x")'] },
        right: [`fn or_default<'t>(text: &'t str, default: &'t str) -> &'t str {
    match text {
        "" => default,
        _ => text,
    }
}
fn main() {
    let input = String::new();
    println!("{}", or_default(&input, "名無し"));
    println!("{}", or_default("佐藤", "名無し"));
}`],
        wrong: [`fn or_default<'a>(text: &'a str, default: &'a str) -> &'a str {
    default
}
fn main() {
    let input = String::new();
    println!("{}", or_default(&input, "名無し"));
    println!("佐藤");
}`],
      },
    },
    {
      heading: '借りたものを struct にしまう',
      blocks: [
        '`struct` の中に借りたものをしまうときも、名札がいります。「この値は、借り元より長くは使えません」と書いておくためです。',
        { code: `struct Quote<'a> {
    text: &'a str,
    page: i32,
}

fn main() {
    let book = String::from("値の持ち主は、いつも1人だけです。");
    let quote = Quote { text: book.trim_end_matches('。'), page: 12 };
    println!("「{}」（{}ページ）", quote.text, quote.page);
}`, prints: '「値の持ち主は、いつも1人だけです」（12ページ）' },
        '借り元の `book` が先にいなくなるように書くと、やはり止められます。',
        { guess: '迷ったら、どちらにするのがよいでしょう。', choices: ['`&\'a str` で借りてしまう', '`String` で持ってしまう'], answer: '`String` で持ってしまう', why: '多くの場合、`String` で持つほうが簡単で、あとの苦労も少なくなります。複製のコストが気になるほど大きなデータや、速さが大事な部品だけ、借りる形を考えれば十分です。' },
        '`&\'static str` という型を見かけることもあります。`\'static` は「プログラムが終わるまでずっと使える」という特別な名札で、`" "` で直接書いた文字がこれにあたります。',
        { code: `fn weekday(n: i32) -> &'static str {
    match n {
        0 => "日",
        6 => "土",
        _ => "平日",
    }
}

fn main() {
    println!("{} {}", weekday(0), weekday(3));
}`, prints: '日 平日' },
      ],
      exercise: {
        id: 'split-pair', title: '分けて、しまう',
        task: ['`"名前=値"` の形の文字を、複製せずに `Setting` に分ける関数 `parse` を完成させてください。`struct` には、名札を自分でつけます。返す型の `Setting<\'_>` は「名札はおまかせ」という意味です。', '`=` がなければ `None` を返します。`text.split_once(\'=\')` は `Some((前, 後))` か `None` を返すので、`?` が使えます。'],
        start: `#[derive(Debug)]
struct Setting {
    key: &str,
    value: &str,
}

fn parse(text: &str) -> Option<Setting<'_>> {
    None
}

fn main() {
    let line = String::from("color=blue");
    println!("{:?}", parse(&line));
    println!("{:?}", parse("color"));
}
`,
        answer: `#[derive(Debug)]
struct Setting<'a> {
    key: &'a str,
    value: &'a str,
}

fn parse(text: &str) -> Option<Setting<'_>> {
    let (key, value) = text.split_once('=')?;
    Some(Setting { key, value })
}

fn main() {
    let line = String::from("color=blue");
    println!("{:?}", parse(&line));
    println!("{:?}", parse("color"));
}`,
        explain: '`parse` が借りるのは `text` の1つだけなので、名札はおまかせの `\'_` で済みます。',
        hints: ['`struct Setting<\'a> { key: &\'a str, value: &\'a str }` とします。', '`let (key, value) = text.split_once(\'=\')?;` で2つに分けます。'],
        check: { out: true, tests: ['parse("a=b=c")', 'parse("=")', 'parse("")'] },
        right: [`#[derive(Debug)]
struct Setting<'a> {
    key: &'a str,
    value: &'a str,
}
fn parse<'a>(text: &'a str) -> Option<Setting<'a>> {
    match text.split_once('=') {
        Some((key, value)) => Some(Setting { key, value }),
        None => None,
    }
}
fn main() {
    let line = String::from("color=blue");
    println!("{:?}", parse(&line));
    println!("{:?}", parse("color"));
}`],
        wrong: [`#[derive(Debug)]
struct Setting<'a> {
    key: &'a str,
    value: &'a str,
}
fn parse(text: &str) -> Option<Setting> {
    let (key, value) = text.rsplit_once('=')?;
    Some(Setting { key, value })
}
fn main() {
    let line = String::from("color=blue");
    println!("{:?}", parse(&line));
    println!("{:?}", parse("color"));
}`],
      },
    },
  ],
  practice: [
    {
      id: 'scope', title: '持ち主を外へ', level: 1,
      task: ['`longest` が指している文字が、先に片づけられてしまいます。`result` を使うところまで持ち主が残るように、行を動かして直してください。`いちばん長い: 渋谷駅前` と表示されれば正解です。'],
      start: `fn longer<'a>(a: &'a str, b: &'a str) -> &'a str {
    if a.chars().count() > b.chars().count() { a } else { b }
}

fn main() {
    let first = String::from("新宿");
    let result;
    {
        let second = String::from("渋谷駅前");
        result = longer(&first, &second);
    }
    println!("いちばん長い: {result}");
}
`,
      answer: `fn longer<'a>(a: &'a str, b: &'a str) -> &'a str {
    if a.chars().count() > b.chars().count() { a } else { b }
}

fn main() {
    let first = String::from("新宿");
    let second = String::from("渋谷駅前");
    let result = longer(&first, &second);
    println!("いちばん長い: {result}");
}`,
      explain: '`println!` を内側の `{ }` に入れても直ります。大事なのは「借り元が生きているあいだに使う」ことです。',
      hints: ['`second` を、`result` と同じ場所で作ります。'],
      check: { out: true },
      wrong: [`fn main() {
    println!("いちばん長い: 新宿");
}`],
    },
    {
      id: 'one-side', title: '名札は、必要なところだけ', level: 2,
      task: ['文 `text` の中で、`word` より前の部分を返す関数 `before` を完成させてください。`word` がなければ、`text` 全体を返します。', '返すものは、いつも `text` から借りたものです。だから、名札は `text` と返す型だけにつけます。', '`text.find(word)` は、見つかれば `Some(場所)` を返します。場所 `at` より前は `&text[..at]` です。'],
      start: `fn before(text: &str, word: &str) -> &str {
    text
}

fn main() {
    let address = String::from("東京都新宿区");
    let result;
    {
        let word = String::from("新宿");
        result = before(&address, &word);
    }
    println!("{result}");
}
`,
      answer: `fn before<'a>(text: &'a str, word: &str) -> &'a str {
    match text.find(word) {
        Some(at) => &text[..at],
        None => text,
    }
}

fn main() {
    let address = String::from("東京都新宿区");
    let result;
    {
        let word = String::from("新宿");
        result = before(&address, &word);
    }
    println!("{result}");
}`,
      explain: '`word` にも `\'a` をつけると、「`word` が生きているあいだしか使えない」ことになり、`main` でエラーになります。関係のないものには、つけないのがこつです。',
      hints: ['`fn before<\'a>(text: &\'a str, word: &str) -> &\'a str` です。'],
      check: { out: true, tests: ['before("abcabc", "c")', 'before("abc", "x")'] },
      wrong: [`fn before<'a>(text: &'a str, word: &'a str) -> &'a str {
    match text.find(word) {
        Some(at) => &text[..at],
        None => text,
    }
}
fn main() {
    let address = String::from("東京都新宿区");
    let result;
    {
        let word = String::from("新宿");
        result = before(&address, &word);
    }
    println!("{result}");
}`],
    },
    {
      id: 'longest-list', title: 'いちばん長い文', level: 3,
      task: ['`&str` のならびを借りて、いちばん文字数の多い文字列を `Option<&str>` で返す関数 `longest` を作ってください。空なら `None`、同じ長さなら先に出てきたほうです。', '返すのは「ならび」からではなく「中の文字」から借りたものなので、`fn longest<\'a>(texts: &[&\'a str]) -> Option<&\'a str>` と書きます。'],
      start: `fn main() {
    let a = String::from("こんにちは");
    let b = String::from("おはようございます");
    println!("{:?}", longest(&[&a, &b, "やあ"]));
}
`,
      answer: `fn longest<'a>(texts: &[&'a str]) -> Option<&'a str> {
    let mut best: Option<&'a str> = None;
    for &text in texts {
        let longer = match best {
            Some(b) => text.chars().count() > b.chars().count(),
            None => true,
        };
        if longer {
            best = Some(text);
        }
    }
    best
}

fn main() {
    let a = String::from("こんにちは");
    let b = String::from("おはようございます");
    println!("{:?}", longest(&[&a, &b, "やあ"]));
}`,
      explain: '`&[&\'a str]` は「`\'a` の名札がついた文字のならび」。ならびのほうは一時的に借りているだけなので、名札をつけていません。',
      hints: ['`best` を `None` から始めます。', 'まだ何もないか、今のものより長ければ、入れかえます。'],
      check: { out: true, tests: ['longest(&vec!["ab", "cd", "e"])', 'longest(&vec![])', '{ let s = String::from("長い文字"); let r = longest(&vec![s.as_str(), "短"]).map(|t| t.to_string()); r } // 「長い文字」と「短」'] },
      right: [`fn longest<'a>(texts: &[&'a str]) -> Option<&'a str> {
    let mut best = *texts.first()?;
    for text in texts {
        if text.chars().count() > best.chars().count() {
            best = text;
        }
    }
    Some(best)
}
fn main() {
    let a = String::from("こんにちは");
    let b = String::from("おはようございます");
    println!("{:?}", longest(&[&a, &b, "やあ"]));
}`],
      wrong: [`fn longest<'a>(texts: &[&'a str]) -> Option<&'a str> {
    texts.iter().copied().max_by_key(|t| t.chars().count())
}
fn main() {
    let a = String::from("こんにちは");
    let b = String::from("おはようございます");
    println!("{:?}", longest(&[&a, &b, "やあ"]));
}`],
    },
  ],
  summary: [
    '借りたものは、持ち主より長くは使えない。その「使える期間」がライフタイム。',
    '`\'a` は「返すものは、どれから借りたか」を示す名札。つけても長生きにはならない。',
    '関数の中で作ったものは、借りて返せない。持ち主ごと返す。迷ったら `String` で持つ。',
  ],
  next: '次は、所有権のありがたみがいちばんよく分かる場面、「同時に動かす」です。',
} satisfies Lesson;
