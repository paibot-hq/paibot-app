import type { Lesson } from '../../types';

export default {
  make: '貯金が目標にとどくまで、何か月かかるかの計算',
  lead: [
    '同じことを何度もするのは、コンピューターの得意なことです。',
    'Rust のくり返しは3つ。回数や範囲が決まっているなら `for`、条件が続くあいだなら `while`、自分で止めるなら `loop` です。',
  ],
  steps: [
    {
      heading: 'for で、範囲をくり返す',
      blocks: [
        '`1..=3` は「1から3まで」。`for` は、そこから1つずつ取り出して `{ }` の中を動かします。',
        { code: `fn main() {
    for month in 1..=3 {
        println!("{month}か月目");
    }
}`, prints: '1か月目\n2か月目\n3か月目' },
        '`=` のない `0..3` は「0から、3の**手前**まで」で、0・1・2 です。番号を数えるときによく使います。',
        { code: `fn main() {
    let mut total = 0;
    for number in 0..5 {
        total += number;
    }
    println!("{total}");
}`, prints: '10' },
        '`total` のように、くり返しの**外**で作った変数に、少しずつ足していくのが合計の基本の形です。',
        { trap: '`let mut total = 0;` をくり返しの中に書くと、毎回 0 に戻ってしまいます。' },
      ],
      exercise: {
        id: 'sum', title: '1から100までの合計',
        task: ['1から `last` までの整数を全部足して、結果を表示してください。`last` もふくみます。'],
        start: `fn main() {
    let last = 100;
    let mut total = 0;

    println!("{total}");
}
`,
        answer: `fn main() {
    let last = 100;
    let mut total = 0;

    for number in 1..=last {
        total += number;
    }

    println!("{total}");
}`,
        explain: '`last` もふくむので `1..=last` です。`1..last` だと 99 までになり、答えは 4950 になってしまいます。',
        hints: ['`for number in 1..=last { … }` です。', '中で `total += number;` とします。'],
        check: { out: true, set: [{ last: '10' }, { last: '1' }] },
        right: [`fn main() {
    let last = 100;
    println!("{}", last * (last + 1) / 2);
}`],
        wrong: [`fn main() {
    let last = 100;
    let mut total = 0;
    for number in 1..last {
        total += number;
    }
    println!("{total}");
}`],
      },
    },
    {
      heading: 'while で、条件が続くあいだ',
      blocks: [
        '何回くり返すか分からないときは、`while 条件 { … }` を使います。条件が成り立たなくなったら終わりです。',
        { code: `fn main() {
    let mut money = 1000;
    let mut count = 0;
    while money >= 300 {
        money -= 300;
        count += 1;
    }
    println!("{count}回買えて、{money}円残る");
}`, prints: '3回買えて、100円残る' },
        { guess: '最後に表示される数は？', code: `fn main() {
    let mut n = 1;
    while n < 20 {
        n = n * 3;
    }
    println!("{n}");
}`, choices: ['9', '18', '27'], answer: '27', why: '1 → 3 → 9 → 27 と変わります。9 のときはまだ 20 より小さいので、もう1回動いて 27 になり、そこで止まります。' },
        { trap: '中で条件にかかわる値を変え忘れると、いつまでも終わりません。このページでは、15秒たつと自動で止めます。' },
      ],
      exercise: {
        id: 'goal', title: '目標まで何か月？',
        task: ['貯金 `savings` に毎月 `monthly` 円ずつ足します。`goal` 円以上になるまで何か月かかるか数えて、`〇〇か月` と表示してください。'],
        start: `fn main() {
    let mut savings = 20000;
    let monthly = 8000;
    let goal = 100000;
    let mut months = 0;

    println!("{months}か月");
}
`,
        answer: `fn main() {
    let mut savings = 20000;
    let monthly = 8000;
    let goal = 100000;
    let mut months = 0;

    while savings < goal {
        savings += monthly;
        months += 1;
    }

    println!("{months}か月");
}`,
        explain: '「目標以上になるまで」は、「目標より少ないあいだ続ける」と言いかえると `while` に書けます。',
        hints: ['続ける条件は `savings < goal` です。', '中で、貯金と月の両方を増やします。'],
        check: { out: true, set: [{ goal: '20000' }, { goal: '28000' }, { monthly: '30000' }] },
        wrong: [`fn main() {
    let mut savings = 20000;
    let monthly = 8000;
    let goal = 100000;
    let mut months = 0;
    while savings <= goal {
        savings += monthly;
        months += 1;
    }
    println!("{months}か月");
}`],
      },
    },
    {
      heading: 'loop と break、continue',
      blocks: [
        '`loop` は、`break` に出会うまでずっとくり返します。`break 値;` と書くと、その値が `loop` の結果になります。',
        { code: `fn main() {
    let mut size = 1;
    let answer = loop {
        size *= 2;
        if size > 1000 {
            break size;
        }
    };
    println!("{answer}");
}`, prints: '1024' },
        '`continue` は「今回はここまでにして、次へ」です。',
        { code: `fn main() {
    for number in 1..=10 {
        if number % 3 != 0 {
            continue;
        }
        println!("{number}");
    }
}`, prints: '3\n6\n9' },
        '`for` や `while` の中でも `break;` は使えます。ただし、`break 値;` と値をつけられるのは `loop` だけです。',
        { tip: '番号を使わずに、ただ3回くり返したいときは、`for _ in 0..3 { … }` と書きます。`_` は「使わない」という印です。' },
      ],
      exercise: {
        id: 'find', title: 'はじめて割り切れる数',
        task: ['`start` から1ずつ大きくしていき、7 で割り切れる最初の数を表示してください（`start` 自身が割り切れるなら、それが答えです）。'],
        start: `fn main() {
    let start = 100;

}
`,
        answer: `fn main() {
    let start = 100;

    let mut number = start;
    let found = loop {
        if number % 7 == 0 {
            break number;
        }
        number += 1;
    };
    println!("{found}");
}`,
        explain: '割り切れるかを**先に**調べてから、1つ進めます。順番を逆にすると、`start` 自身を見落とします。',
        hints: ['`loop` の中で、割り切れたら `break number;` です。', '割り切れなければ `number += 1;` で次へ進みます。'],
        check: { out: true, set: [{ start: '21' }, { start: '1' }] },
        right: [`fn main() {
    let start = 100;
    let mut number = start;
    while number % 7 != 0 {
        number += 1;
    }
    println!("{number}");
}`],
        wrong: [`fn main() {
    let start = 100;
    let mut number = start;
    let found = loop {
        number += 1;
        if number % 7 == 0 {
            break number;
        }
    };
    println!("{found}");
}`],
      },
    },
  ],
  practice: [
    {
      id: 'table', title: '7の段', level: 1,
      task: ['`7 x 1 = 7` から `7 x 9 = 63` まで、9行表示してください。かける記号は、小文字の `x` です。'],
      start: `fn main() {
    let base = 7;

}
`,
      answer: `fn main() {
    let base = 7;

    for n in 1..=9 {
        println!("{base} x {n} = {}", base * n);
    }
}`,
      explain: '名前だけの穴 `{base}` と、式を入れる穴 `{}` は、いっしょに使えます。',
      hints: ['`for n in 1..=9` でくり返します。'],
      check: { out: true, set: [{ base: '3' }] },
      wrong: [`fn main() {
    let base = 7;
    for n in 1..9 {
        println!("{base} x {n} = {}", base * n);
    }
}`],
    },
    {
      id: 'fizz', title: '3と5で名前が変わる', level: 2,
      task: ['1から15までを順に表示します。ただし、3の倍数は数のかわりに `Fizz`、5の倍数は `Buzz`、両方の倍数は `FizzBuzz` とします。'],
      start: `fn main() {
    for n in 1..=15 {
        println!("{n}");
    }
}
`,
      answer: `fn main() {
    for n in 1..=15 {
        if n % 15 == 0 {
            println!("FizzBuzz");
        } else if n % 3 == 0 {
            println!("Fizz");
        } else if n % 5 == 0 {
            println!("Buzz");
        } else {
            println!("{n}");
        }
    }
}`,
      explain: '`if` は上から順に見るので、「両方の倍数」を先に調べます。あとにすると、15 は「3の倍数」で先に当てはまってしまいます。',
      hints: ['3と5の両方の倍数は、15の倍数です。', 'いちばん条件のきびしいものから調べます。'],
      check: { out: true },
      right: [`fn main() {
    for n in 1..=15 {
        match (n % 3, n % 5) {
            (0, 0) => println!("FizzBuzz"),
            (0, _) => println!("Fizz"),
            (_, 0) => println!("Buzz"),
            _ => println!("{n}"),
        }
    }
}`],
      wrong: [`fn main() {
    for n in 1..=15 {
        if n % 3 == 0 {
            println!("Fizz");
        } else if n % 5 == 0 {
            println!("Buzz");
        } else if n % 15 == 0 {
            println!("FizzBuzz");
        } else {
            println!("{n}");
        }
    }
}`],
    },
    {
      id: 'compound', title: '利息がつくと、何年で2倍？', level: 3,
      task: ['お金が毎年 `rate` パーセントずつ増えます（増えた分にも利息がつきます）。はじめの2倍以上になるのは何年後か、`〇〇年後` と表示してください。', 'はじめのお金がいくらでも答えは同じなので、`1.0` として計算してかまいません。'],
      start: `fn main() {
    let rate = 5.0;

}
`,
      answer: `fn main() {
    let rate = 5.0;

    let mut money = 1.0;
    let mut years = 0;
    while money < 2.0 {
        money *= 1.0 + rate / 100.0;
        years += 1;
    }
    println!("{years}年後");
}`,
      explain: 'はじめの金額はいくらでも年数は同じなので、1.0 から始めて 2.0 になるまで数えれば十分です。5%なら15年で2倍になります。',
      hints: ['5%増えるのは、1.05 をかけるのと同じです。', '`money` を 1.0 から始めて、`money < 2.0` のあいだくり返します。'],
      check: { out: true, set: [{ rate: '100.0' }, { rate: '3.0' }] },
      right: [`fn main() {
    let rate = 5.0;
    let mut money: f64 = 10000.0;
    let mut years = 0;
    loop {
        if money >= 20000.0 {
            break;
        }
        money = money + money * rate / 100.0;
        years += 1;
    }
    println!("{years}年後");
}`],
      wrong: [`fn main() {
    let rate = 5.0;
    println!("{}年後", (100.0 / rate) as i32);
}`],
    },
  ],
  summary: [
    '`for n in 1..=10` は10もふくみ、`0..10` は10の手前まで。',
    '`while 条件` は、条件が成り立つあいだくり返す。',
    '`loop` は `break` で止める。`break 値;` なら、その値が結果になる。',
  ],
  next: '次は、よく使う計算に名前をつけて、自分の命令（関数）を作ります。',
} satisfies Lesson;
