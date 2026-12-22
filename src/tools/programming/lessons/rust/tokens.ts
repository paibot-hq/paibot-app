import type { Lesson } from '../../types';

export default {
  make: '文を番号の列に変え、番号から文に戻す部品（トークナイザー）',
  lead: [
    'ChatGPT や Claude のような言葉のAIは、文字をそのまま読んでいるのではありません。文を**トークン**という小さな単位に分け、1つ1つを番号に変えてから計算しています。',
    'この「文を番号に変える部品」は、本物のAIでも、Rust で書かれたものがよく使われています。小さなものを、自分で作ってみましょう。',
  ],
  steps: [
    {
      heading: '文を、トークンに分ける',
      blocks: [
        'いちばん簡単なのは、空白で区切る方法です。',
        { code: `fn split(text: &str) -> Vec<&str> {
    text.split_whitespace().collect()
}

fn main() {
    println!("{:?}", split("I like cats, and dogs."));
}`, prints: '["I", "like", "cats,", "and", "dogs."]' },
        '`cats,` のように、記号がくっついてしまいました。`cats` と `cats,` が別の単語になるのは困ります。',
        'そこで、1文字ずつ見ながら、記号だけは別のトークンにします。作りかけの単語を `word` にためておくのがこつです。',
        { code: `fn split(text: &str) -> Vec<String> {
    let mut tokens = Vec::new();
    let mut word = String::new();
    for c in text.chars() {
        if c.is_alphanumeric() {
            word.push(c);
        } else {
            if !word.is_empty() {
                tokens.push(word);
                word = String::new();
            }
            if !c.is_whitespace() {
                tokens.push(c.to_string());
            }
        }
    }
    if !word.is_empty() {
        tokens.push(word);
    }
    tokens
}

fn main() {
    println!("{:?}", split("I like cats, and dogs."));
}`, prints: '["I", "like", "cats", ",", "and", "dogs", "."]' },
        '`is_alphanumeric()` は「文字か数字」、`is_whitespace()` は「空白」かどうかを調べます。',
        '`tokens.push(word);` で `word` の持ち主は `tokens` に移ります。だから、すぐ次の行で、新しい空の `String` を入れ直しています。',
      ],
      exercise: {
        id: 'lower', title: '大文字と小文字をそろえる',
        task: ['`The` と `the` を同じトークンにしたいので、空白で区切ったあと、全部小文字にして返す関数 `tokenize` を作ってください。', '`.to_lowercase()` は、小文字にした新しい `String` を返します。'],
        start: `fn tokenize(text: &str) -> Vec<String> {
    vec![]
}

fn main() {
    println!("{:?}", tokenize("The cat and THE dog"));
}
`,
        answer: `fn tokenize(text: &str) -> Vec<String> {
    text.split_whitespace().map(|w| w.to_lowercase()).collect()
}

fn main() {
    println!("{:?}", tokenize("The cat and THE dog"));
}`,
        explain: '小文字にしたものは、新しく作った文字です。だから、返す型は借りた `&str` ではなく `String` になります。',
        hints: ['`text.split_whitespace()` に `.map( )` をつなげます。', '最後は `.collect()` です。'],
        check: { out: true, tests: ['tokenize("  A  b ")', 'tokenize("")'] },
        right: [`fn tokenize(text: &str) -> Vec<String> {
    let mut tokens = Vec::new();
    for w in text.to_lowercase().split_whitespace() {
        tokens.push(w.to_string());
    }
    tokens
}
fn main() {
    println!("{:?}", tokenize("The cat and THE dog"));
}`],
        wrong: [`fn tokenize(text: &str) -> Vec<String> {
    text.split_whitespace().map(|w| w.to_string()).collect()
}
fn main() {
    println!("{:?}", tokenize("The cat and THE dog"));
}`],
      },
    },
    {
      heading: '語彙を作る',
      blocks: [
        'トークンに番号をつけた表を**語彙**（ごい）といいます。はじめて出てきたトークンに、0から順に番号をつけます。',
        { code: `use std::collections::HashMap;

fn build(tokens: &[&str]) -> HashMap<String, usize> {
    let mut ids = HashMap::new();
    for token in tokens {
        let next = ids.len();
        ids.entry(token.to_string()).or_insert(next);
    }
    ids
}

fn main() {
    let ids = build(&["the", "cat", "and", "the", "dog"]);
    println!("{:?} {:?} {:?}", ids.get("the"), ids.get("dog"), ids.len());
}`, prints: 'Some(0) Some(3) 4' },
        '`let next = ids.len();` を先に取り出しているのは、`ids.entry( )` で書きかえるために借りているあいだは、`ids.len()` で読めないからです。借用の回の「先に値だけ取り出す」が、ここで役に立ちます。',
        { trap: '`ids.entry(token.to_string()).or_insert(ids.len())` と1行にまとめると、まさにそのエラー（E0502）になります。' },
        '番号から元のトークンに戻すには、`Vec<String>` があれば十分です。番号が、そのまま `Vec` の番号になります。',
      ],
      exercise: {
        id: 'vocab', title: '語彙の struct',
        task: ['`Vocab` に、トークンの番号を返すメソッド `add(&mut self, token: &str) -> usize` を作ってください。', 'もうあるトークンなら、その番号を返します。なければ、`words` のうしろに足して、`ids` にも番号をしまい、新しい番号を返します。'],
        start: `use std::collections::HashMap;

struct Vocab {
    ids: HashMap<String, usize>,
    words: Vec<String>,
}

impl Vocab {
    fn new() -> Vocab {
        Vocab { ids: HashMap::new(), words: Vec::new() }
    }

    fn add(&mut self, token: &str) -> usize {
        0
    }
}

fn main() {
    let mut vocab = Vocab::new();
    for token in ["the", "cat", "the", "dog"] {
        println!("{token} {}", vocab.add(token));
    }
    println!("{:?}", vocab.words);
}
`,
        answer: `use std::collections::HashMap;

struct Vocab {
    ids: HashMap<String, usize>,
    words: Vec<String>,
}

impl Vocab {
    fn new() -> Vocab {
        Vocab { ids: HashMap::new(), words: Vec::new() }
    }

    fn add(&mut self, token: &str) -> usize {
        if let Some(id) = self.ids.get(token) {
            return *id;
        }
        let id = self.words.len();
        self.words.push(token.to_string());
        self.ids.insert(token.to_string(), id);
        id
    }
}

fn main() {
    let mut vocab = Vocab::new();
    for token in ["the", "cat", "the", "dog"] {
        println!("{token} {}", vocab.add(token));
    }
    println!("{:?}", vocab.words);
}`,
        explain: '「もうある場合」を先に `return` で片づけました。`words` の長さが、そのまま次の番号になります。',
        hints: ['`if let Some(id) = self.ids.get(token) { return *id; }` で始めます。', '新しい番号は `self.words.len()` です。足す前に取り出しておきます。'],
        check: { out: true, tests: ['{ let mut v = Vocab::new(); let list = vec![v.add("a"), v.add("b"), v.add("a"), v.add("c")]; (list, v.words, v.ids.len()) } // a, b, a, c の順に足す'] },
        wrong: [`use std::collections::HashMap;
struct Vocab {
    ids: HashMap<String, usize>,
    words: Vec<String>,
}
impl Vocab {
    fn new() -> Vocab {
        Vocab { ids: HashMap::new(), words: Vec::new() }
    }
    fn add(&mut self, token: &str) -> usize {
        let id = self.words.len();
        self.words.push(token.to_string());
        self.ids.insert(token.to_string(), id);
        id
    }
}
fn main() {
    let mut vocab = Vocab::new();
    for token in ["the", "cat", "the", "dog"] {
        println!("{token} {}", vocab.add(token));
    }
    println!("{:?}", vocab.words);
}`],
      },
    },
    {
      heading: '番号に変えて、文に戻す',
      blocks: [
        '語彙にない単語が来ることもあります。本物のAIでも、「知らないトークン」のための特別な番号を用意しておくことがあります。ここでは 0 番を `<unk>`（unknown の略）にします。',
        { code: `use std::collections::HashMap;

fn encode(ids: &HashMap<&str, usize>, text: &str) -> Vec<usize> {
    text.split_whitespace().map(|w| *ids.get(w).unwrap_or(&0)).collect()
}

fn main() {
    let ids = HashMap::from([("<unk>", 0), ("the", 1), ("cat", 2)]);
    println!("{:?}", encode(&ids, "the big cat"));
}`, prints: '[1, 0, 2]' },
        '`big` は語彙にないので 0 になりました。`encode` は文から番号へ、反対の `decode` は番号から文へ戻します。',
        { guess: '`encode` してから `decode` すると、いつも元の文に戻るでしょうか。', choices: ['戻る', '戻らないことがある'], answer: '戻らないことがある', why: '知らない単語は、どれも `<unk>` になってしまうので、元が何だったかは分かりません。だから本物のAIは、単語をもっと細かく分けて、どんな文字でも番号にできるようにしています。' },
        '戻すときは、番号で `Vec` を引いて、空白でつなぎます。`.join(" ")` は、文字のならびをつなげて1つの `String` にします。',
        { code: `fn main() {
    let words = vec!["the", "cat", "runs"];
    println!("{}", words.join(" "));
}`, prints: 'the cat runs' },
      ],
      exercise: {
        id: 'decode', title: '番号から文に戻す',
        task: ['語彙 `words` と番号のならび `ids` を借りて、文に戻す関数 `decode` を作ってください。語彙にない大きな番号は `<unk>` とします。', '`words.get(番号)` は `Option<&String>` を返します。'],
        start: `fn decode(words: &[String], ids: &[usize]) -> String {
    String::new()
}

fn main() {
    let words: Vec<String> = ["the", "cat", "runs"].iter().map(|w| w.to_string()).collect();
    println!("{}", decode(&words, &[0, 1, 2]));
    println!("{}", decode(&words, &[0, 9, 2]));
}
`,
        answer: `fn decode(words: &[String], ids: &[usize]) -> String {
    let mut list = Vec::new();
    for &id in ids {
        match words.get(id) {
            Some(word) => list.push(word.as_str()),
            None => list.push("<unk>"),
        }
    }
    list.join(" ")
}

fn main() {
    let words: Vec<String> = ["the", "cat", "runs"].iter().map(|w| w.to_string()).collect();
    println!("{}", decode(&words, &[0, 1, 2]));
    println!("{}", decode(&words, &[0, 9, 2]));
}`,
        explain: '`word.as_str()` は、`String` を `&str` として借ります。これで `"<unk>"` と型がそろいます。`words[id]` と書くと、大きな番号で止まってしまいます。',
        hints: ['`match words.get(id) { Some(word) => …, None => … }` です。', '`Vec<&str>` に集めて、最後に `.join(" ")` でつなぎます。'],
        check: { out: true, tests: ['decode(&vec!["a".to_string()], &vec![0, 0, 1])', 'decode(&vec![], &vec![])'] },
        right: [`fn decode(words: &[String], ids: &[usize]) -> String {
    ids.iter().map(|&id| words.get(id).map_or("<unk>", |w| w.as_str())).collect::<Vec<_>>().join(" ")
}
fn main() {
    let words: Vec<String> = ["the", "cat", "runs"].iter().map(|w| w.to_string()).collect();
    println!("{}", decode(&words, &[0, 1, 2]));
    println!("{}", decode(&words, &[0, 9, 2]));
}`],
        wrong: [`fn decode(words: &[String], ids: &[usize]) -> String {
    let mut list = Vec::new();
    for &id in ids {
        if let Some(word) = words.get(id) {
            list.push(word.as_str());
        }
    }
    list.join(" ")
}
fn main() {
    let words: Vec<String> = ["the", "cat", "runs"].iter().map(|w| w.to_string()).collect();
    println!("{}", decode(&words, &[0, 1, 2]));
    println!("{}", decode(&words, &[0, 9, 2]));
}`],
      },
    },
  ],
  practice: [
    {
      id: 'chars', title: '1文字ずつのトークン', level: 1,
      task: ['日本語は空白で区切られていないので、1文字を1トークンにする方法もあります。文を借りて、空白をのぞいた1文字ずつの `Vec<char>` を返す関数 `char_tokens` を作ってください。'],
      start: `fn main() {
    println!("{:?}", char_tokens("ねこ が好き"));
}
`,
      answer: `fn char_tokens(text: &str) -> Vec<char> {
    text.chars().filter(|c| !c.is_whitespace()).collect()
}

fn main() {
    println!("{:?}", char_tokens("ねこ が好き"));
}`,
      explain: 'どんな言葉でも分けられますが、トークンの数が多くなります。本物のAIは、「よく出てくる文字の組」を1つにまとめて、その中間をとっています。',
      hints: ['`text.chars()` を流して、`filter` で空白をのぞきます。'],
      check: { out: true, tests: ['char_tokens(" a b")', 'char_tokens("")'] },
      wrong: [`fn char_tokens(text: &str) -> Vec<char> {
    text.chars().collect()
}
fn main() {
    println!("{:?}", char_tokens("ねこ が好き"));
}`],
    },
    {
      id: 'pairs', title: 'よくとなり合う組', level: 2,
      task: ['トークンのならびを借りて、いちばん多く出てくる「となり合う2つの組」を `Option<(String, String)>` で返す関数 `top_pair` を作ってください。', '同じ回数の組があるときは、先に出てきたほうにします。トークンが2つより少なければ `None` です。型は `fn top_pair(tokens: &[&str]) -> Option<(String, String)>` とします。', '`tokens.windows(2)` で、となり合う2つを順に取り出せます。組は `(pair[0], pair[1])` のまま `HashMap` のキーにでき、引くときは `counts.get(&(a, b))` です。', '`HashMap` には順番がありません。数えたあと、もう一度 `windows(2)` を前から見て、いちばん多いものを探しましょう。'],
      start: `use std::collections::HashMap;

fn main() {
    let tokens = ["a", "b", "a", "b", "c"];
    println!("{:?}", top_pair(&tokens));
}
`,
      answer: `use std::collections::HashMap;

fn top_pair(tokens: &[&str]) -> Option<(String, String)> {
    let mut counts = HashMap::new();
    for pair in tokens.windows(2) {
        *counts.entry((pair[0], pair[1])).or_insert(0) += 1;
    }
    let mut best = None;
    let mut most = 0;
    for pair in tokens.windows(2) {
        let count = counts[&(pair[0], pair[1])];
        if count > most {
            most = count;
            best = Some((pair[0].to_string(), pair[1].to_string()));
        }
    }
    best
}

fn main() {
    let tokens = ["a", "b", "a", "b", "c"];
    println!("{:?}", top_pair(&tokens));
}`,
      explain: '「いちばん多い組を1つにまとめる」ことを何千回もくり返して語彙を育てる方法を BPE といい、多くの言葉のAIで使われています。次の問題と合わせると、その1回分になります。表をくり返すと順番が決まらないので、元のならびの順に調べ直しているのがポイントです。',
      hints: ['組 `(pair[0], pair[1])` を `HashMap` のキーにして数えます。', '同じ回数のときに先のほうを選ぶため、もう一度 `windows(2)` で元の順に見ていきます。'],
      check: { out: true, tests: ['top_pair(&vec!["x", "y", "z"])', 'top_pair(&vec!["x"])', 'top_pair(&vec!["p", "q", "r", "q", "r"])'] },
      wrong: [`fn top_pair(tokens: &[&str]) -> Option<(String, String)> {
    let last = tokens.windows(2).last()?;
    Some((last[0].to_string(), last[1].to_string()))
}
fn main() {
    let tokens = ["b", "c", "a", "b"];
    println!("{:?}", top_pair(&tokens));
}`],
    },
    {
      id: 'merge', title: '組を1つにまとめる', level: 3,
      task: ['トークンのならびの中で、`first` と `second` がとなり合っているところを、つなげて1つのトークンにした `Vec<String>` を返す関数 `merge` を作ってください。', '`["l", "o", "w", "l", "o"]` で `l` と `o` をまとめると、`["lo", "w", "lo"]` です。一度まとめたトークンは、次の組には使いません。'],
      start: `fn merge(tokens: &[String], first: &str, second: &str) -> Vec<String> {
    vec![]
}

fn main() {
    let tokens: Vec<String> = "lowlo".chars().map(|c| c.to_string()).collect();
    println!("{:?}", merge(&tokens, "l", "o"));
}
`,
      answer: `fn merge(tokens: &[String], first: &str, second: &str) -> Vec<String> {
    let mut result = Vec::new();
    let mut i = 0;
    while i < tokens.len() {
        if i + 1 < tokens.len() && tokens[i] == first && tokens[i + 1] == second {
            result.push(format!("{first}{second}"));
            i += 2;
        } else {
            result.push(tokens[i].clone());
            i += 1;
        }
    }
    result
}

fn main() {
    let tokens: Vec<String> = "lowlo".chars().map(|c| c.to_string()).collect();
    println!("{:?}", merge(&tokens, "l", "o"));
}`,
      explain: 'まとめたときは2つ、そうでないときは1つ進むので、`for` より `while` が向いています。`i + 1 < tokens.len()` を先に調べるのは、最後の1つで範囲をこえないためです。',
      hints: ['番号 `i` を自分で進める `while` を使います。', 'まとめたら `i += 2;`、そうでなければ `i += 1;` です。'],
      check: { out: true, tests: ['merge(&vec!["a".to_string(), "a".to_string(), "a".to_string()], "a", "a") // a が3つ', 'merge(&vec![], "a", "b")', 'merge(&vec!["b".to_string(), "a".to_string()], "a", "b") // 順番が逆の b と a'] },
      wrong: [`fn merge(tokens: &[String], first: &str, second: &str) -> Vec<String> {
    let mut result = Vec::new();
    for i in 0..tokens.len() {
        if i + 1 < tokens.len() && tokens[i] == first && tokens[i + 1] == second {
            result.push(format!("{first}{second}"));
        } else {
            result.push(tokens[i].clone());
        }
    }
    result
}
fn main() {
    let tokens: Vec<String> = "lowlo".chars().map(|c| c.to_string()).collect();
    println!("{:?}", merge(&tokens, "l", "o"));
}`],
    },
  ],
  summary: [
    '言葉のAIは、文をトークンに分け、番号に変えてから計算する。',
    '語彙は「トークン → 番号」の `HashMap` と、「番号 → トークン」の `Vec` で作れる。',
    '書きかえのために借りる前に、必要な値（`len()` など）を取り出しておく。',
  ],
  next: '次が最終回です。家賃を予測するAIを、Rust だけで書きます。',
} satisfies Lesson;
