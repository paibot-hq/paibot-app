import type { Lesson } from '../../types';

export default {
  make: '文の中の、いちばん多い単語を見つけるプログラム',
  lead: [
    '電話帳は、名前から番号を引く表です。`HashMap`（ハッシュマップ）は、それをプログラムで作るものです。',
    '「あるか分からない」ものを引くので `Option` が、中にしまうので所有権が、また登場します。今まで習ったことの、よい復習になります。',
  ],
  steps: [
    {
      heading: 'しまう、引く',
      blocks: [
        '最初に `use` の行がいります。よく使うものではありますが、自動では入っていません。',
        { code: `use std::collections::HashMap;

fn main() {
    let mut prices = HashMap::new();
    prices.insert("コーヒー", 450);
    prices.insert("紅茶", 480);
    println!("{:?}", prices.get("コーヒー"));
    println!("{:?}", prices.get("カレー"));
    println!("{}品", prices.len());
}`, prints: 'Some(450)\nNone\n2品' },
        '`.insert(キー, 値)` でしまい、`.get(キー)` で引きます。引く名前（**キー**）がないこともあるので、返ってくるのは `Option` です。',
        '同じキーでもう一度 `insert` すると、値が入れかわります。`.contains_key( )` であるかどうか、`.remove( )` で取りのぞくこともできます。',
        { code: `use std::collections::HashMap;

fn main() {
    let mut stock = HashMap::from([("ノート", 10), ("ペン", 5)]);
    stock.insert("ペン", 8);
    if let Some(count) = stock.get("ペン") {
        println!("ペンは{count}本");
    }
    stock.remove("ノート");
    println!("{}", stock.contains_key("ノート"));
}`, prints: 'ペンは8本\nfalse' },
      ],
      exercise: {
        id: 'menu', title: 'メニューの値段を引く',
        task: ['メニュー `menu` から `order` の値段を引き、あれば `カレーは900円`、なければ `ピザはありません` のように表示してください。'],
        start: `use std::collections::HashMap;

fn main() {
    let menu = HashMap::from([("カレー", 900), ("パスタ", 1100)]);
    let order = "カレー";

}
`,
        answer: `use std::collections::HashMap;

fn main() {
    let menu = HashMap::from([("カレー", 900), ("パスタ", 1100)]);
    let order = "カレー";

    match menu.get(order) {
        Some(price) => println!("{order}は{price}円"),
        None => println!("{order}はありません"),
    }
}`,
        explain: '`menu[order]` とも書けますが、キーがないときに止まってしまいます。あるか分からないときは `.get( )` を使います。',
        hints: ['`match menu.get(order) { … }` で、`Some` と `None` に分けます。'],
        check: { out: true, set: [{ order: '"ピザ"' }, { order: '"パスタ"' }] },
        wrong: [`use std::collections::HashMap;
fn main() {
    let menu = HashMap::from([("カレー", 900), ("パスタ", 1100)]);
    let order = "カレー";
    println!("{order}は{}円", menu[order]);
}`],
      },
    },
    {
      heading: 'entry で数える',
      blocks: [
        '「あれば1足す、なければ1から始める」を、`entry` で1行に書けます。',
        { code: `use std::collections::HashMap;

fn main() {
    let votes = ["赤", "青", "赤", "赤", "青"];
    let mut counts = HashMap::new();
    for vote in votes {
        *counts.entry(vote).or_insert(0) += 1;
    }
    println!("{:?} {:?}", counts.get("赤"), counts.get("青"));
}`, prints: 'Some(3) Some(2)' },
        '`counts.entry(vote)` は「`vote` の欄」、`.or_insert(0)` は「なければ 0 を入れて、その欄を `&mut` で貸して」。借りたものなので、`*` をつけて足します。',
        '数えること以外にも、「なければ空の `Vec` を入れて、そこに足す」という形でグループ分けができます。',
        { code: `use std::collections::HashMap;

fn main() {
    let people = [("営業", "佐藤"), ("開発", "鈴木"), ("営業", "高橋")];
    let mut teams: HashMap<&str, Vec<&str>> = HashMap::new();
    for (team, name) in people {
        teams.entry(team).or_insert(Vec::new()).push(name);
    }
    println!("{:?}", teams["営業"]);
}`, prints: '["佐藤", "高橋"]' },
        '`teams["営業"]` のように `[ ]` でも引けますが、キーがないと、その場で止まります。あるか分からないときは `.get( )` を使いましょう。',
      ],
      exercise: {
        id: 'words', title: '単語を数える',
        task: ['文を借りて、空白で区切った単語ごとの数を `HashMap<String, i32>` で返す関数 `count_words` を作ってください。', '`for word in text.split_whitespace()` で単語を取り出せます。キーは `String` なので、`word.to_string()` でしまいます。'],
        start: `use std::collections::HashMap;

fn count_words(text: &str) -> HashMap<String, i32> {
    let mut counts = HashMap::new();

    counts
}

fn main() {
    let counts = count_words("the cat and the dog and the bird");
    println!("{:?} {:?}", counts.get("the"), counts.get("cat"));
}
`,
        answer: `use std::collections::HashMap;

fn count_words(text: &str) -> HashMap<String, i32> {
    let mut counts = HashMap::new();
    for word in text.split_whitespace() {
        *counts.entry(word.to_string()).or_insert(0) += 1;
    }
    counts
}

fn main() {
    let counts = count_words("the cat and the dog and the bird");
    println!("{:?} {:?}", counts.get("the"), counts.get("cat"));
}`,
        explain: '`String` でしまうと、表が単語の持ち主になります。元の文がなくなったあとも、この表は使えます。',
        hints: ['くり返しの中は、1行で書けます。', '`*counts.entry(word.to_string()).or_insert(0) += 1;` です。'],
        check: { out: true, tests: ['count_words("a b a").get("a")', 'count_words("a b a").len()', 'count_words("").is_empty()'] },
        right: [`use std::collections::HashMap;
fn count_words(text: &str) -> HashMap<String, i32> {
    let mut counts: HashMap<String, i32> = HashMap::new();
    for word in text.split_whitespace() {
        let before = counts.get(word).copied().unwrap_or(0);
        counts.insert(word.to_string(), before + 1);
    }
    counts
}
fn main() {
    let counts = count_words("the cat and the dog and the bird");
    println!("{:?} {:?}", counts.get("the"), counts.get("cat"));
}`],
        wrong: [`use std::collections::HashMap;
fn count_words(text: &str) -> HashMap<String, i32> {
    let mut counts = HashMap::new();
    for word in text.split_whitespace() {
        counts.insert(word.to_string(), 1);
    }
    counts
}
fn main() {
    let counts = count_words("the cat and the dog and the bird");
    println!("{:?} {:?}", counts.get("the"), counts.get("cat"));
}`],
      },
    },
    {
      heading: '順番はない。だから、ならべてから見せる',
      blocks: [
        '`HashMap` には、順番がありません。`for` で取り出す順番は、動かすたびに変わることがあります。',
        { trap: '「たまたま入れた順に出てきた」ように見えることもありますが、あてにしてはいけません。' },
        '決まった順で見せたいときは、`Vec` に移してからならべます。',
        { code: `use std::collections::HashMap;

fn main() {
    let counts = HashMap::from([("青", 2), ("赤", 3), ("緑", 1)]);
    let mut list: Vec<_> = counts.into_iter().collect();
    list.sort_by(|a, b| b.1.cmp(&a.1));
    for (color, count) in &list {
        println!("{color} {count}票");
    }
}`, prints: '赤 3票\n青 2票\n緑 1票' },
        '`into_iter().collect()` は、中身を全部 `Vec` に移す書き方です。1つ1つは `(キー, 値)` の組になります。',
        '`sort_by` には「2つをどう比べるか」を渡します。`b.1.cmp(&a.1)` は、値（組の2つ目）の大きい順。`a.1.cmp(&b.1)` なら小さい順です。',
        { tip: 'いつもキーの順にならんでいてほしいなら、`HashMap` のかわりに `BTreeMap` を使います。使い方は、ほとんど同じです。' },
      ],
      exercise: {
        id: 'ranking', title: '売上の順位表',
        task: ['店ごとの売上 `sales` を、多い順に `1位 駅前店 520` のように表示してください。順位は1からの番号です。', '`for (i, (shop, amount)) in list.iter().enumerate()` とすると、0からの番号 `i` もいっしょに取り出せます。'],
        start: `use std::collections::HashMap;

fn main() {
    let sales = HashMap::from([("本店", 480), ("駅前店", 520), ("南店", 310)]);

}
`,
        answer: `use std::collections::HashMap;

fn main() {
    let sales = HashMap::from([("本店", 480), ("駅前店", 520), ("南店", 310)]);

    let mut list: Vec<_> = sales.into_iter().collect();
    list.sort_by(|a, b| b.1.cmp(&a.1));
    for (i, (shop, amount)) in list.iter().enumerate() {
        println!("{}位 {shop} {amount}", i + 1);
    }
}`,
        explain: '「`Vec` に移す → ならべる → 番号をつけて見せる」は、ランキングのお決まりの手順です。',
        hints: ['`let mut list: Vec<_> = sales.into_iter().collect();` で `Vec` にします。', '大きい順は `list.sort_by(|a, b| b.1.cmp(&a.1));` です。', '番号は0からなので、表示は `i + 1` です。'],
        check: { out: true, set: [{ sales: 'HashMap::from([("A", 1), ("B", 5), ("C", 3), ("D", 4)])' }] },
        wrong: [`use std::collections::HashMap;
fn main() {
    let sales = HashMap::from([("本店", 480), ("駅前店", 520), ("南店", 310)]);
    let mut list: Vec<_> = sales.into_iter().collect();
    list.sort_by(|a, b| a.1.cmp(&b.1));
    for (i, (shop, amount)) in list.iter().enumerate() {
        println!("{}位 {shop} {amount}", i + 1);
    }
}`],
      },
    },
  ],
  practice: [
    {
      id: 'total', title: '注文の合計', level: 1,
      task: ['値段表 `menu` と注文のならび `orders` を借りて、合計を返す関数 `bill` を作ってください。値段表にないものは、0円として数えます。'],
      start: `use std::collections::HashMap;

fn bill(menu: &HashMap<&str, i32>, orders: &[&str]) -> i32 {
    0
}

fn main() {
    let menu = HashMap::from([("カレー", 900), ("サラダ", 350)]);
    println!("{}", bill(&menu, &["カレー", "サラダ", "カレー", "ピザ"]));
}
`,
      answer: `use std::collections::HashMap;

fn bill(menu: &HashMap<&str, i32>, orders: &[&str]) -> i32 {
    let mut total = 0;
    for order in orders {
        total += menu.get(order).unwrap_or(&0);
    }
    total
}

fn main() {
    let menu = HashMap::from([("カレー", 900), ("サラダ", 350)]);
    println!("{}", bill(&menu, &["カレー", "サラダ", "カレー", "ピザ"]));
}`,
      explain: '`.get( )` は値を借りて返すので、かわりの値も `&0` と書きます。',
      hints: ['`for order in orders` で、1つずつ値段を引きます。', 'なければ 0 は、`.unwrap_or(&0)` です。'],
      check: { out: true, tests: ['bill(&HashMap::from([("a", 1)]), &vec!["a", "a"])', 'bill(&HashMap::from([("a", 1)]), &vec![])'] },
      wrong: [`use std::collections::HashMap;
fn bill(menu: &HashMap<&str, i32>, orders: &[&str]) -> i32 {
    menu.values().sum()
}
fn main() {
    let menu = HashMap::from([("カレー", 900), ("サラダ", 350)]);
    println!("{}", bill(&menu, &["カレー", "サラダ", "カレー", "ピザ"]));
}`],
    },
    {
      id: 'top', title: 'いちばん多い文字', level: 2,
      task: ['文を借りて、いちばん多く出てくる文字と、その回数を `Option<(char, i32)>` で返す関数 `most_common` を作ってください。空の文なら `None` です。', '同じ回数の文字があるときは考えなくてかまいません。'],
      start: `use std::collections::HashMap;

fn main() {
    println!("{:?}", most_common("たけやぶやけたや"));
}
`,
      answer: `use std::collections::HashMap;

fn most_common(text: &str) -> Option<(char, i32)> {
    let mut counts = HashMap::new();
    for c in text.chars() {
        *counts.entry(c).or_insert(0) += 1;
    }
    let mut best = None;
    let mut most = 0;
    for (c, count) in counts {
        if count > most {
            most = count;
            best = Some((c, count));
        }
    }
    best
}

fn main() {
    println!("{:?}", most_common("たけやぶやけたや"));
}`,
      explain: '`best` を `None` から始めておけば、空の文のときは、そのまま `None` が返ります。`counts.into_iter().max_by_key(|pair| pair.1)` と1行で書くこともできます。',
      hints: ['まず、文字ごとに数えます。', '数えた表をくり返して、いちばん大きいものを覚えておきます。'],
      check: { out: true, tests: ['most_common("aab")', 'most_common("")'] },
      right: [`use std::collections::HashMap;
fn most_common(text: &str) -> Option<(char, i32)> {
    let mut counts = HashMap::new();
    for c in text.chars() {
        *counts.entry(c).or_insert(0) += 1;
    }
    counts.into_iter().max_by_key(|pair| pair.1)
}
fn main() {
    println!("{:?}", most_common("たけやぶやけたや"));
}`],
      wrong: [`fn most_common(text: &str) -> Option<(char, i32)> {
    let c = text.chars().next()?;
    Some((c, text.chars().filter(|&x| x == c).count() as i32))
}
fn main() {
    println!("{:?}", most_common("たけやぶやけたや"));
}`],
    },
    {
      id: 'index', title: '検索のための索引', level: 3,
      task: ['文書のならびを借りて、「単語 → その単語が出てくる文書の番号のならび」の表を返す関数 `build_index` を作ってください。', '番号は 0 から始め、小さい順です。同じ文書に同じ単語が2回出てきても、番号は1回だけ入れます。'],
      start: `use std::collections::HashMap;

fn build_index(docs: &[&str]) -> HashMap<String, Vec<usize>> {
    let mut index: HashMap<String, Vec<usize>> = HashMap::new();

    index
}

fn main() {
    let index = build_index(&["rust is fast", "python is easy", "fast fast car"]);
    println!("{:?} {:?}", index.get("fast"), index.get("is"));
}
`,
      answer: `use std::collections::HashMap;

fn build_index(docs: &[&str]) -> HashMap<String, Vec<usize>> {
    let mut index: HashMap<String, Vec<usize>> = HashMap::new();
    for (number, doc) in docs.iter().enumerate() {
        for word in doc.split_whitespace() {
            let list = index.entry(word.to_string()).or_insert(Vec::new());
            if !list.contains(&number) {
                list.push(number);
            }
        }
    }
    index
}

fn main() {
    let index = build_index(&["rust is fast", "python is easy", "fast fast car"]);
    println!("{:?} {:?}", index.get("fast"), index.get("is"));
}`,
      explain: 'これは「転置インデックス」といって、検索エンジンの基本の仕組みです。AIに資料を探させるときにも、同じ考え方が使われています。',
      hints: ['`docs.iter().enumerate()` で、番号と文書をいっしょに取り出します。', '`index.entry( … ).or_insert(Vec::new())` で、その単語の `Vec` を借ります。', '`contains(&number)` で、もう入っているか調べます。'],
      check: { out: true, tests: ['build_index(&vec!["a a", "b", "a"]).get("a")', 'build_index(&vec!["a a", "b", "a"]).len()'] },
      wrong: [`use std::collections::HashMap;
fn build_index(docs: &[&str]) -> HashMap<String, Vec<usize>> {
    let mut index: HashMap<String, Vec<usize>> = HashMap::new();
    for (number, doc) in docs.iter().enumerate() {
        for word in doc.split_whitespace() {
            index.entry(word.to_string()).or_insert(Vec::new()).push(number);
        }
    }
    index
}
fn main() {
    let index = build_index(&["rust is fast", "python is easy", "fast fast car"]);
    println!("{:?} {:?}", index.get("fast"), index.get("is"));
}`],
    },
  ],
  summary: [
    '`HashMap` は、キーから値を引く表。`insert` でしまい、`get` で引くと `Option` が返る。',
    '`*表.entry(キー).or_insert(0) += 1` で、「なければ0から」数えられる。',
    '順番はないので、見せるときは `Vec` に移して `sort_by` でならべる。',
  ],
  next: 'データの形の章は、これで終わりです。次は、くり返しを短くつないで書く方法です。',
} satisfies Lesson;
