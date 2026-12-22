import type { Lesson } from '../../types';

export default {
  make: '点数から、合格・再挑戦・不合格を決める判定',
  lead: [
    '「80点以上なら合格」のように、場合によって動きを変えるのが `if` です。',
    'Rust の `if` には、ほかの言葉にはあまりない便利な使い方があります。`if` 全体が、1つの**値**になるのです。',
  ],
  steps: [
    {
      heading: 'if と else',
      blocks: [
        '`if 条件 { … } else { … }` と書きます。条件を `( )` で囲む必要はありません。',
        { code: `fn main() {
    let score = 72;
    if score >= 80 {
        println!("合格です");
    } else if score >= 60 {
        println!("もう一歩です");
    } else {
        println!("また挑戦しましょう");
    }
}`, prints: 'もう一歩です' },
        '上から順に調べて、最初に当てはまったところだけが動きます。`score` を 85 や 40 に変えて試してみてください。',
        { table: { head: ['書き方', '意味'], rows: [
          ['`a == b`、`a != b`', '等しい、等しくない'],
          ['`a >= b`、`a < b`', '以上、より小さい'],
          ['`条件1 && 条件2`', '両方が成り立つ'],
          ['`条件1 || 条件2`', 'どちらかが成り立つ'],
          ['`!条件`', '成り立たない'],
        ] } },
        { trap: '`=` は「値を入れる」、`==` は「等しいか比べる」です。`if score = 80` と書くと、動かす前にエラーで教えてくれます。' },
      ],
      exercise: {
        id: 'fee', title: '入場料を決める',
        task: ['年れい `age` が 6さい未満なら `無料`、65さい以上なら `500円`、それ以外は `1000円` と表示してください。'],
        start: `fn main() {
    let age = 70;

    println!("1000円");
}
`,
        answer: `fn main() {
    let age = 70;

    if age < 6 {
        println!("無料");
    } else if age >= 65 {
        println!("500円");
    } else {
        println!("1000円");
    }
}`,
        explain: '「6さい未満」は 6 をふくまないので `<`、「65さい以上」は 65 をふくむので `>=` です。',
        hints: ['`if age < 6 { … }` から書き始めます。', '続けて `else if age >= 65 { … }` です。'],
        check: { out: true, set: [{ age: '5' }, { age: '6' }, { age: '65' }] },
        wrong: [`fn main() {
    let age = 70;
    if age <= 6 {
        println!("無料");
    } else if age > 65 {
        println!("500円");
    } else {
        println!("1000円");
    }
}`],
      },
    },
    {
      heading: 'if は値になる',
      blocks: [
        '`{ }` の最後の行を `;` なしで書くと、それがそのまとまりの値になります。だから、`let` の右に `if` を置けます。',
        { code: `fn main() {
    let score = 72;
    let label = if score >= 60 { "合格" } else { "不合格" };
    println!("{label}");
}`, prints: '合格' },
        '「`label` は、60以上なら合格、そうでなければ不合格」と、そのまま読めますね。`mut` もいりません。',
        '2つの場合で、値の型はそろっている必要があります。',
        { code: `fn main() {
    let score = 72;
    let label = if score >= 60 { "合格" } else { 0 };
    println!("{label}");
}`, fails: 'E0308' },
        { guess: '`else` を書かないと、どうなるでしょう。', code: `fn main() {
    let member = true;
    let price = if member { 800 };
    println!("{price}");
}`, choices: ['800', '0', 'エラーになる'], answer: 'エラーになる', why: '`member` が `false` だったときに、`price` に入れる値がないからです。値として使う `if` には、必ず `else` がいります。' },
      ],
      exercise: {
        id: 'shipping', title: '送料を計算する',
        task: ['`total` が 3000円以上なら送料 0円、それより少なければ 500円です。`if` を `let` の右に置いて `shipping` を決め、`お支払いは〇〇円` と表示してください。'],
        start: `fn main() {
    let total = 2400;

    let shipping = 500;
    println!("お支払いは{}円", total + shipping);
}
`,
        answer: `fn main() {
    let total = 2400;

    let shipping = if total >= 3000 { 0 } else { 500 };
    println!("お支払いは{}円", total + shipping);
}`,
        explain: '`shipping` は1回で決まるので、`mut` にする必要がありません。あとから「どこで変わったのか」を探さずに済みます。',
        hints: ['`let shipping = if total >= 3000 { … } else { … };` の形です。'],
        check: { out: true, set: [{ total: '3000' }, { total: '5000' }] },
        right: [`fn main() {
    let total = 2400;
    let mut shipping = 500;
    if total >= 3000 {
        shipping = 0;
    }
    println!("お支払いは{}円", total + shipping);
}`],
        wrong: [`fn main() {
    let total = 2400;
    let shipping = if total > 3000 { 0 } else { 500 };
    println!("お支払いは{}円", total + shipping);
}`],
      },
    },
    {
      heading: 'match で、場合をならべる',
      blocks: [
        '「この値ならこう」がいくつもあるときは、`match` が見やすく書けます。',
        { code: `fn main() {
    let day = 3;
    let name = match day {
        1 => "月曜日",
        2 => "火曜日",
        3 => "水曜日",
        4 | 5 => "木曜日か金曜日",
        _ => "週末",
    };
    println!("{name}");
}`, prints: '水曜日' },
        '`4 | 5` は「4 か 5」、`_` は「それ以外の全部」です。',
        '`match` は、**起こりうる場合を全部書かないと**エラーになります。書き忘れを、動かす前に見つけてくれます。',
        { code: `fn main() {
    let day = 3;
    let name = match day {
        1 => "月曜日",
        2 => "火曜日",
    };
    println!("{name}");
}`, fails: 'E0004' },
        '範囲は `80..=100`（80から100まで、100もふくむ）と書けます。',
        { code: `fn main() {
    let score = 85;
    let grade = match score {
        80..=100 => "A",
        60..=79 => "B",
        _ => "C",
    };
    println!("{grade}");
}`, prints: 'A' },
      ],
      exercise: {
        id: 'season', title: '月から季節を決める',
        task: ['`month`（1〜12）が 3〜5 なら `春`、6〜8 なら `夏`、9〜11 なら `秋`、それ以外は `冬` と表示してください。`match` を使ってみましょう。'],
        start: `fn main() {
    let month = 10;

}
`,
        answer: `fn main() {
    let month = 10;

    let season = match month {
        3..=5 => "春",
        6..=8 => "夏",
        9..=11 => "秋",
        _ => "冬",
    };
    println!("{season}");
}`,
        explain: '冬は 12・1・2 と離れていますが、「残り全部」なので `_` にまとめられます。',
        hints: ['`3..=5 => "春",` のように書きます。', '最後に `_ => "冬",` を書きます。'],
        check: { out: true, set: [{ month: '5' }, { month: '6' }, { month: '12' }] },
        wrong: [`fn main() {
    let month = 10;
    let season = match month {
        3..=4 => "春",
        6..=8 => "夏",
        9..=11 => "秋",
        _ => "冬",
    };
    println!("{season}");
}`],
      },
    },
  ],
  practice: [
    {
      id: 'even', title: '偶数か奇数か', level: 1,
      task: ['`number` が 2 で割り切れれば `偶数`、そうでなければ `奇数` と表示してください。'],
      start: `fn main() {
    let number = 7;

}
`,
      answer: `fn main() {
    let number = 7;

    if number % 2 == 0 {
        println!("偶数");
    } else {
        println!("奇数");
    }
}`,
      explain: '「割り切れる」は「あまりが0」と同じです。`%` であまりを出して比べます。',
      hints: ['`number % 2 == 0` が「2で割り切れる」です。'],
      check: { out: true, set: [{ number: '8' }, { number: '0' }] },
      wrong: [`fn main() {
    let number = 7;
    if number / 2 == 0 {
        println!("偶数");
    } else {
        println!("奇数");
    }
}`],
    },
    {
      id: 'spam', title: '迷惑メールかもしれない', level: 2,
      task: ['AIが出した「迷惑メールらしさ」`probability`（0〜1）と、知り合いからかどうか `known` で決めます。', '知り合いなら必ず `受信`。知り合いでなければ、0.9 以上は `迷惑メール`、0.5 以上は `確認が必要`、それ以外は `受信` と表示してください。'],
      start: `fn main() {
    let probability = 0.95;
    let known = false;

}
`,
      answer: `fn main() {
    let probability = 0.95;
    let known = false;

    let result = if known || probability < 0.5 {
        "受信"
    } else if probability >= 0.9 {
        "迷惑メール"
    } else {
        "確認が必要"
    };
    println!("{result}");
}`,
      explain: '`known` はもともと `true` か `false` なので、`known == true` と書かなくても条件になります。先に「受信」の場合を片づけると、残りがすっきりします。',
      hints: ['いちばん先に `known` を調べます。', '`if known { … } else if probability >= 0.9 { … }` と続けてもかまいません。'],
      check: { out: true, set: [{ known: 'true' }, { probability: '0.5' }, { probability: '0.2' }, { probability: '0.7', known: 'true' }] },
      right: [`fn main() {
    let probability = 0.95;
    let known = false;
    if known {
        println!("受信");
    } else if probability >= 0.9 {
        println!("迷惑メール");
    } else if probability >= 0.5 {
        println!("確認が必要");
    } else {
        println!("受信");
    }
}`],
      wrong: [`fn main() {
    let probability = 0.95;
    let known = false;
    if probability >= 0.9 {
        println!("迷惑メール");
    } else if known {
        println!("受信");
    } else if probability >= 0.5 {
        println!("確認が必要");
    } else {
        println!("受信");
    }
}`],
    },
    {
      id: 'leap', title: 'うるう年', level: 3,
      task: ['`year` がうるう年なら `うるう年`、そうでなければ `平年` と表示してください。', '4で割り切れる年は、うるう年です。ただし、そのうち100で割り切れる年は平年です。それでも、400で割り切れる年だけは、うるう年になります。', 'たとえば、2024年はうるう年、1900年は平年、2000年はうるう年です。'],
      start: `fn main() {
    let year = 2028;

}
`,
      answer: `fn main() {
    let year = 2028;

    let leap = (year % 4 == 0 && year % 100 != 0) || year % 400 == 0;
    println!("{}", if leap { "うるう年" } else { "平年" });
}`,
      explain: '条件そのものにも `leap` と名前をつけられます。`&&` と `||` をまぜるときは、`( )` をつけると読みまちがえません。',
      hints: ['例外の強いほうから調べます。まず400、次に100、最後に4です。', '`if year % 400 == 0 { … } else if year % 100 == 0 { … }` と続けても書けます。'],
      check: { out: true, set: [{ year: '2027' }, { year: '2100' }, { year: '2000' }] },
      right: [`fn main() {
    let year = 2028;
    let name = if year % 400 == 0 {
        "うるう年"
    } else if year % 100 == 0 {
        "平年"
    } else if year % 4 == 0 {
        "うるう年"
    } else {
        "平年"
    };
    println!("{name}");
}`],
      wrong: [`fn main() {
    let year = 2028;
    println!("{}", if year % 4 == 0 { "うるう年" } else { "平年" });
}`],
    },
  ],
  summary: [
    '`if 条件 { } else if 条件 { } else { }` で、最初に当てはまったところだけが動く。',
    '`let 名前 = if 条件 { 値1 } else { 値2 };` のように、`if` をそのまま値として使える。',
    '`match` は場合をならべて書く。全部の場合を書かないと、エラーで教えてくれる。',
  ],
  next: '次は、同じことをくり返します。',
} satisfies Lesson;
