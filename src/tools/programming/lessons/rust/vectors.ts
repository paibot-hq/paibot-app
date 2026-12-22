import type { Lesson } from '../../types';

export default {
  make: '点数を集めて、追加し、合格した人だけを取り出すプログラム',
  lead: [
    '前の回の配列 `[1, 2, 3]` は、作ったあとで長さを変えられません。あとから足したいときは `Vec`（ベック）を使います。',
    '`Vec` は、`String` と同じで「持ち主がいる」値です。所有権の章で習ったことが、そのまま使えます。',
  ],
  steps: [
    {
      heading: 'vec! で作り、push で足す',
      blocks: [
        { code: `fn main() {
    let mut fruits = vec!["りんご", "みかん"];
    fruits.push("ぶどう");
    println!("{:?}", fruits);
    println!("{}個、最初は{}", fruits.len(), fruits[0]);
}`, prints: '["りんご", "みかん", "ぶどう"]\n3個、最初はりんご' },
        '空から始めるときは `Vec::new()` です。何を入れるのか分かるように、型を `Vec<i32>` のように書くこともあります。',
        { code: `fn main() {
    let mut squares: Vec<i32> = Vec::new();
    for n in 1..=5 {
        squares.push(n * n);
    }
    println!("{squares:?}");
}`, prints: '[1, 4, 9, 16, 25]' },
        '`.pop()` は最後の1つを取り出し、`.contains(&値)` は入っているかを調べます。',
        { trap: '番号は 0 から始まります。3個入っていれば、使える番号は 0・1・2。`fruits[3]` は、動いている途中で止まります。' },
      ],
      exercise: {
        id: 'evens', title: '偶数だけを集める',
        task: ['1から `last` までの偶数を `evens` に集めて、`{:?}` で表示してください。'],
        start: `fn main() {
    let last = 10;
    let mut evens: Vec<i32> = Vec::new();

    println!("{evens:?}");
}
`,
        answer: `fn main() {
    let last = 10;
    let mut evens: Vec<i32> = Vec::new();

    for n in 1..=last {
        if n % 2 == 0 {
            evens.push(n);
        }
    }

    println!("{evens:?}");
}`,
        explain: '「空のならびを作る → くり返す → 条件に合えば足す」は、とてもよく使う形です。',
        hints: ['`for n in 1..=last` でくり返します。', '`if n % 2 == 0` のときだけ `evens.push(n);` です。'],
        check: { out: true, set: [{ last: '5' }, { last: '1' }] },
        right: [`fn main() {
    let last = 10;
    let evens: Vec<i32> = (1..=last).filter(|n| n % 2 == 0).collect();
    println!("{evens:?}");
}`],
        wrong: [`fn main() {
    let last = 10;
    let mut evens: Vec<i32> = Vec::new();
    for n in 1..last {
        if n % 2 == 0 {
            evens.push(n);
        }
    }
    println!("{evens:?}");
}`],
      },
    },
    {
      heading: 'くり返すときは、& をつけるか考える',
      blocks: [
        '`for` に `Vec` をそのまま渡すと、持ち主ごと渡したことになります。',
        { code: `fn main() {
    let names = vec![String::from("佐藤"), String::from("鈴木")];
    for name in names {
        println!("{name}");
    }
    println!("{}人", names.len());
}`, fails: 'E0382' },
        '関数に渡すのと同じですね。読むだけなら `&` をつけて貸します。',
        { code: `fn main() {
    let names = vec![String::from("佐藤"), String::from("鈴木")];
    for name in &names {
        println!("{name}");
    }
    println!("{}人", names.len());
}`, prints: '佐藤\n鈴木\n2人' },
        { table: { head: ['書き方', '意味', 'くり返したあと'], rows: [
          ['`for x in &list`', '1つずつ借りて読む', '使える'],
          ['`for x in &mut list`', '1つずつ借りて書きかえる', '使える'],
          ['`for x in list`', '1つずつもらう', 'もう使えない'],
        ] } },
        '読むだけのときも、`x` は借りたものです。`if *x >= 60` や `result.push(*x)` のように、数そのものがほしいところでは `*` をつけます。書きかえるときも `*x` です。',
        { code: `fn main() {
    let mut prices = vec![100, 250, 400];
    for price in &mut prices {
        *price += 10;
    }
    println!("{prices:?}");
}`, prints: '[110, 260, 410]' },
      ],
      exercise: {
        id: 'half', title: '全部を半額にする',
        task: ['`prices` の中身を、全部半分の値段に書きかえてください。そのあと `[50, 125, 200]` のように表示し、次の行に、半額にしたあとの合計（この例では 375）を表示します。1円未満は切り捨てです。'],
        start: `fn main() {
    let mut prices = vec![100, 250, 400];
    let mut total = 0;

    // 半額にする

    // 合計する

    println!("{prices:?}");
    println!("{total}");
}
`,
        answer: `fn main() {
    let mut prices = vec![100, 250, 400];
    let mut total = 0;

    for price in &mut prices {
        *price /= 2;
    }

    for price in &prices {
        total += price;
    }

    println!("{prices:?}");
    println!("{total}");
}`,
        explain: '書きかえるときは `&mut prices`、足すだけのときは `&prices`。1回のくり返しで両方やってもかまいません。',
        hints: ['半額は `for price in &mut prices { *price /= 2; }` です。', '合計は `for price in &prices { … }` で足していきます。'],
        check: { out: true, set: [{ prices: 'vec![30, 40]' }] },
        right: [`fn main() {
    let mut prices = vec![100, 250, 400];
    let mut total = 0;
    for i in 0..prices.len() {
        prices[i] /= 2;
        total += prices[i];
    }
    println!("{prices:?}");
    println!("{total}");
}`],
        wrong: [`fn main() {
    let prices = vec![100, 250, 400];
    let mut total = 0;
    for price in &prices {
        total += price / 2;
    }
    println!("{prices:?}");
    println!("{total}");
}`],
      },
    },
    {
      heading: '取り出すときと、変えるとき',
      blocks: [
        '番号があるかどうか分からないときは、`.get(番号)` を使います。なければ `None` を返すだけで、止まりません。',
        { code: `fn main() {
    let list = vec![10, 20, 30];
    println!("{:?} {:?}", list.get(1), list.get(9));
}`, prints: 'Some(20) None' },
        '借りているあいだに `push` すると、所有権の章で見たエラーになります。',
        { code: `fn main() {
    let mut list = vec![10, 20, 30];
    let first = &list[0];
    list.push(40);
    println!("{first}");
}`, fails: 'E0502' },
        '`Vec` は、入りきらなくなると、もっと広い場所へ全部引っ越します。そのとき `first` が前の場所を指したままだと、何もないところを読んでしまいます。Rust が止めているのは、本当に起きる事故なのです。',
        '直し方は前と同じ。数なら `let first = list[0];` と、値だけ先に取り出します。',
        { code: `fn main() {
    let mut list = vec![10, 20, 30];
    let first = list[0];
    list.push(40);
    println!("{first} {list:?}");
}`, prints: '10 [10, 20, 30, 40]' },
      ],
      exercise: {
        id: 'append-sum', title: '最後の値の2倍と3倍を、うしろに追加する',
        task: ['`list` の最後の値（この例では 8）の、2倍の値と3倍の値を、順にうしろへ追加してください。`[3, 5, 8, 16, 24]` になれば正解です。今のままでは、借りているあいだに書きかえようとしてエラーになります。'],
        start: `fn main() {
    let mut list = vec![3, 5, 8];

    let last = &list[list.len() - 1];
    list.push(last * 2);
    list.push(last * 3);

    println!("{list:?}");
}
`,
        answer: `fn main() {
    let mut list = vec![3, 5, 8];

    let last = list[list.len() - 1];
    list.push(last * 2);
    list.push(last * 3);

    println!("{list:?}");
}`,
        explain: '`&` を取ると、数がコピーされて `last` に入ります。もう `list` を借りていないので、何回でも書きかえられます。',
        hints: ['借りるのをやめて、値を取り出します。', '消すのは1文字だけです。'],
        check: { out: true, set: [{ list: 'vec![7]' }] },
        wrong: [`fn main() {
    let mut list = vec![3, 5, 8];
    list.push(list[list.len() - 1] * 2);
    list.push(list[list.len() - 1] * 3);
    println!("{list:?}");
}`],
      },
    },
  ],
  practice: [
    {
      id: 'passed', title: '合格した点数だけ返す', level: 1,
      task: ['点数のならびを借りて、`line` 点以上のものだけを入れた新しい `Vec<i32>` を返す関数 `passed` を作ってください。順番はそのままです。', '`Vec` を借りる引数も、前の回と同じ `&[i32]` で書きます。`&scores` と渡せば、`Vec` でも配列でも受け取れます。'],
      start: `fn main() {
    let scores = vec![72, 45, 90, 60];
    println!("{:?}", passed(&scores, 60));
    println!("全部で{}人", scores.len());
}
`,
      answer: `fn passed(scores: &[i32], line: i32) -> Vec<i32> {
    let mut result = Vec::new();
    for &score in scores {
        if score >= line {
            result.push(score);
        }
    }
    result
}

fn main() {
    let scores = vec![72, 45, 90, 60];
    println!("{:?}", passed(&scores, 60));
    println!("全部で{}人", scores.len());
}`,
      explain: '`Vec` を借りる引数は `&[i32]` と書くのがふつうです。`&scores` を、そのまま渡せます。',
      hints: ['引数は `scores: &[i32], line: i32`、返す型は `Vec<i32>` です。', '`for &score in scores` で、数として取り出せます。'],
      check: { out: true, tests: ['passed(&vec![10, 20, 30], 20)', 'passed(&vec![], 60)'] },
      right: [`fn passed(scores: &Vec<i32>, line: i32) -> Vec<i32> {
    let mut result = vec![];
    for score in scores {
        if *score >= line {
            result.push(*score);
        }
    }
    result
}
fn main() {
    let scores = vec![72, 45, 90, 60];
    println!("{:?}", passed(&scores, 60));
    println!("全部で{}人", scores.len());
}`],
      wrong: [`fn passed(scores: &[i32], line: i32) -> Vec<i32> {
    let mut result = Vec::new();
    for &score in scores {
        if score > line {
            result.push(score);
        }
    }
    result
}
fn main() {
    let scores = vec![72, 45, 90, 60];
    println!("{:?}", passed(&scores, 60));
    println!("全部で{}人", scores.len());
}`],
    },
    {
      id: 'sorted', title: 'まん中の値', level: 2,
      task: ['数のならびを借りて、小さい順にならべたときのまん中の値を返す関数 `median` を作ってください。個数は必ず奇数とします。', '借りたならびは変えられないので、`.to_vec()` で複製してから `.sort()` でならべかえます。'],
      start: `fn main() {
    let incomes = vec![300, 2500, 350, 420, 280];
    println!("{}", median(&incomes));
    println!("{incomes:?}");
}
`,
      answer: `fn median(numbers: &[i32]) -> i32 {
    let mut sorted = numbers.to_vec();
    sorted.sort();
    sorted[sorted.len() / 2]
}

fn main() {
    let incomes = vec![300, 2500, 350, 420, 280];
    println!("{}", median(&incomes));
    println!("{incomes:?}");
}`,
      explain: 'まん中の値（中央値）は、1つだけ飛びぬけた値があっても、あまり影響を受けません。複製をならべかえたので、元の順番はそのままです。',
      hints: ['`let mut sorted = numbers.to_vec();` で、自分用の複製を作ります。', '5個なら、まん中の番号は 2。`sorted.len() / 2` です。'],
      check: { out: true, tests: ['median(&vec![3, 1, 2])', 'median(&vec![9])'] },
      wrong: [`fn median(numbers: &[i32]) -> i32 {
    numbers[numbers.len() / 2]
}
fn main() {
    let incomes = vec![300, 2500, 350, 420, 280];
    println!("{}", median(&incomes));
    println!("{incomes:?}");
}`],
    },
    {
      id: 'dot', title: 'AIの部品：内積', level: 3,
      task: ['同じ長さの2つのならびを借りて、「同じ番号どうしをかけて、全部足した数」を返す関数 `dot` を作ってください。型は `f64` です。', 'たとえば `[1.0, 2.0]` と `[3.0, 4.0]` なら、1×3 + 2×4 = 11 です。'],
      start: `fn main() {
    let inputs = vec![1.0, 2.0, 3.0];
    let weights = vec![0.5, -1.0, 2.0];
    println!("{}", dot(&inputs, &weights));
}
`,
      answer: `fn dot(a: &[f64], b: &[f64]) -> f64 {
    let mut total = 0.0;
    for i in 0..a.len() {
        total += a[i] * b[i];
    }
    total
}

fn main() {
    let inputs = vec![1.0, 2.0, 3.0];
    let weights = vec![0.5, -1.0, 2.0];
    println!("{}", dot(&inputs, &weights));
}`,
      explain: 'これを**内積**といいます。AIは、入力と「重み」の内積を、ものすごい回数計算しています。Rust がAIの道具に使われるのは、この種の計算が速いからです。',
      hints: ['`for i in 0..a.len()` で番号をくり返します。', '`total += a[i] * b[i];` です。'],
      check: { out: true, tests: ['dot(&vec![1.0, 2.0], &vec![3.0, 4.0])', 'dot(&vec![], &vec![])'] },
      right: [`fn dot(a: &[f64], b: &[f64]) -> f64 {
    a.iter().zip(b).map(|(x, y)| x * y).sum()
}
fn main() {
    println!("{}", dot(&[1.0, 2.0, 3.0], &[0.5, -1.0, 2.0]));
}`],
      wrong: [`fn dot(a: &[f64], b: &[f64]) -> f64 {
    let mut total = 0.0;
    for i in 0..a.len() {
        total += a[i] + b[i];
    }
    total
}
fn main() {
    println!("{}", dot(&[1.0, 2.0, 3.0], &[0.5, -1.0, 2.0]));
}`],
    },
  ],
  summary: [
    '`vec![ ]` か `Vec::new()` で作り、`push` で足す。長さは `len()`。',
    'くり返すとき、読むなら `&list`、書きかえるなら `&mut list`。そのまま渡すと、もう使えない。',
    '借りたまま `push` はできない。必要な値を先に取り出してから書きかえる。',
  ],
  next: '次は、名前や値段のような「種類のちがう値」を、1つにまとめます。',
} satisfies Lesson;
