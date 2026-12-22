import type { Lesson } from '../../types';

export default {
  make: '金額を1か所変えるだけで使い回せる、貯金の計算',
  lead: [
    '`println!("{}", 1900 * 2)` を来月見て、1900 が何の数だったか思い出せるでしょうか。',
    '値に名前をつけておけば、読めばわかり、変えるのも1か所で済みます。この名前つきの値を**変数**と呼びます。',
  ],
  steps: [
    {
      heading: 'let で名前をつける',
      blocks: [
        '`let 名前 = 値;` と書くと、値に名前がつきます。',
        { code: `fn main() {
    let price = 480;
    let count = 3;
    println!("{}円", price * count);
}`, prints: '1440円' },
        '名前だけなら、穴の中に直接書けます。`{price}` は「ここに `price` の値を入れる」という意味です。',
        { code: `fn main() {
    let price = 480;
    let count = 3;
    let total = price * count;
    println!("{price}円が{count}個で、{total}円");
}`, prints: '480円が3個で、1440円' },
        { trap: '`{price * count}` のように、穴の中に式は書けません。いったん名前をつけるか、`{}` にしてあとに式を書きます。' },
      ],
      exercise: {
        id: 'room', title: '部屋の広さ',
        task: ['たて `height` と横 `width` から面積を計算し、`area` という名前をつけて、`広さは〇〇平方メートル` と表示してください。', '数を変えても正しく動くように、名前を使って計算します。'],
        start: `fn main() {
    let height = 4;
    let width = 6;

    // ここに書く
}
`,
        answer: `fn main() {
    let height = 4;
    let width = 6;

    let area = height * width;
    println!("広さは{area}平方メートル");
}`,
        explain: '名前を使って計算しておくと、`height` を変えるだけで、答えも表示も変わります。',
        hints: ['`let area = ` の右に、かけ算を書きます。', '表示は `println!("広さは{area}平方メートル");` です。'],
        check: { out: true, set: [{ height: '3', width: '5' }] },
        right: [`fn main() {
    let height = 4;
    let width = 6;
    println!("広さは{}平方メートル", width * height);
}`],
        wrong: [`fn main() {
    let height = 4;
    let width = 6;
    println!("広さは24平方メートル");
}`],
      },
    },
    {
      heading: '変えたいときは mut をつける',
      blocks: [
        'Rust の変数は、ふつうは**あとから変えられません**。変えようとすると、動かす前に止められます。',
        { code: `fn main() {
    let savings = 1000;
    savings = savings + 500;
    println!("{savings}円");
}`, fails: 'E0384' },
        '不便に見えますが、「この値はずっと同じ」と信じて読めるのは、長いプログラムではとても助かります。',
        '変えるつもりの変数には `mut`（変えられる、という意味）をつけます。',
        { code: `fn main() {
    let mut savings = 1000;
    savings = savings + 500;
    println!("{savings}円");
    savings += 300;
    println!("{savings}円");
}`, prints: '1500円\n1800円' },
        '`savings = savings + 500` は、「今の値に500を足したものを、新しい値にする」と読みます。`savings += 500` は、その短い書き方です。',
        { guess: '最後に表示されるのは？', code: `fn main() {
    let mut price = 100;
    let double = price * 2;
    price = 500;
    println!("{double}");
}`, choices: ['200', '1000', '500'], answer: '200', why: '`double` は、2行目が動いたときの `price`（100）で計算済みです。あとで `price` を変えても、計算し直されません。' },
      ],
      exercise: {
        id: 'balance', title: 'おこづかい帳',
        task: ['残高 `balance` に、入ったお金 `income` を足し、使ったお金 `spent` を引いて、最後に `残高 〇〇円` と表示してください。', '今のままではエラーになります。どこを直せばいいかも考えてみましょう。'],
        start: `fn main() {
    let balance = 3200;
    let income = 5000;
    let spent = 1850;

    balance = balance + income;

    println!("残高 {balance}円");
}
`,
        answer: `fn main() {
    let mut balance = 3200;
    let income = 5000;
    let spent = 1850;

    balance = balance + income;
    balance = balance - spent;

    println!("残高 {balance}円");
}`,
        explain: '変わるのは `balance` だけなので、`mut` もそこだけにつけます。どれが変わる値なのか、ひと目で分かります。',
        hints: ['変える変数には `mut` がいります。', '`balance -= spent;` を足します。'],
        check: { out: true, set: [{ balance: '0', income: '700', spent: '200' }] },
        right: [`fn main() {
    let balance = 3200;
    let income = 5000;
    let spent = 1850;
    let balance = balance + income - spent;
    println!("残高 {balance}円");
}`],
        wrong: [`fn main() {
    let mut balance = 3200;
    let income = 5000;
    let spent = 1850;
    balance = balance + income;
    println!("残高 {balance}円");
}`],
      },
    },
    {
      heading: '同じ名前で、作り直す',
      blocks: [
        '`mut` をつけなくても、もう一度 `let` を書けば、同じ名前で新しい変数を作れます。前のものは隠れて見えなくなります。',
        { code: `fn main() {
    let name = "  佐藤  ";
    let name = name.trim();
    println!("[{name}]さん");
}`, prints: '[佐藤]さん' },
        '`.trim()` は、前後の空白を取った文字を返します。「整える前」と「整えたあと」を同じ名前で呼べるので、`name2` のような名前を考えずに済みます。',
        { table: { head: ['書き方', 'どういうときに'], rows: [
          ['`let x = …;`', 'ふつうはこれ。変わらない値'],
          ['`let mut x = …;`', '合計や残高のように、少しずつ変えていく値'],
          ['もう一度 `let x = …;`', '整えたり変換したりして、別の値として作り直す'],
        ] } },
        'プログラムのどこでも使う決まった数には、`const` もあります。名前は大文字で書き、種類（`: i32` など。次の回で説明します）を必ずつけます。',
        { code: `const TAX: i32 = 10;

fn main() {
    let price = 1500;
    println!("税は{}円", price * TAX / 100);
}`, prints: '税は150円' },
      ],
      exercise: {
        id: 'tidy', title: '入力を整える',
        task: ['`answer` には、前後に余分な空白がついています。`mut` を使わずに、同じ名前 `answer` で空白を取った値を作り直し、`[はい]` と表示してください。'],
        start: `fn main() {
    let answer = "   はい ";

    println!("[{answer}]");
}
`,
        answer: `fn main() {
    let answer = "   はい ";
    let answer = answer.trim();

    println!("[{answer}]");
}`,
        explain: '2つ目の `let` で、新しい `answer` ができます。右側の `answer` は、まだ1つ目のものです。',
        hints: ['`let answer = answer.trim();` を、表示の前に入れます。'],
        check: { out: true, set: [{ answer: '" いいえ  "' }] },
        right: [`fn main() {
    let answer = "   はい ";
    println!("[{}]", answer.trim());
}`],
        wrong: [`fn main() {
    let answer = "   はい ";
    answer.trim();
    println!("[{answer}]");
}`],
      },
    },
  ],
  practice: [
    {
      id: 'split', title: '割り勘', level: 1,
      task: ['合計 `total` を `people` 人で割り、`1人〇〇円、あまり〇〇円` と表示してください。'],
      start: `fn main() {
    let total = 10000;
    let people = 3;

}
`,
      answer: `fn main() {
    let total = 10000;
    let people = 3;

    let each = total / people;
    let rest = total % people;
    println!("1人{each}円、あまり{rest}円");
}`,
      explain: '整数のわり算は、あまりを切り捨てます。切り捨てた分は `%` で分かります。',
      hints: ['1人分は `total / people`、あまりは `total % people` です。'],
      check: { out: true, set: [{ total: '8400', people: '4' }, { total: '500', people: '6' }] },
      wrong: [`fn main() {
    let total = 10000;
    let people = 3;
    println!("1人{}円、あまり{}円", total / people, 1);
}`],
    },
    {
      id: 'swap', title: '2つの値を入れかえる', level: 2,
      task: ['`left` と `right` の中身を入れかえてください。表示の行は変えません。', '`left = right;` としたとたんに、前の `left` は消えてしまいます。先にどこかへ取っておきましょう。'],
      start: `fn main() {
    let mut left = 10;
    let mut right = 25;

    println!("{left} {right}");
}
`,
      answer: `fn main() {
    let mut left = 10;
    let mut right = 25;

    let kept = left;
    left = right;
    right = kept;

    println!("{left} {right}");
}`,
      explain: '`kept` に取っておくのが基本の形です。`(left, right) = (right, left);` と、一度に入れかえる書き方もあります。',
      hints: ['`let kept = left;` で、`left` の値を取っておきます。', '`right` には、`kept` を入れます。'],
      check: { out: true, set: [{ left: '1', right: '2' }] },
      right: [`fn main() {
    let mut left = 10;
    let mut right = 25;
    (left, right) = (right, left);
    println!("{left} {right}");
}`],
      wrong: [`fn main() {
    let mut left = 10;
    let mut right = 25;
    left = right;
    right = left;
    println!("{left} {right}");
}`, `fn main() {
    let left = 10;
    let right = 25;
    println!("25 10");
}`],
    },
    {
      id: 'saving', title: '3か月後の貯金', level: 2,
      task: ['貯金 `savings` に、毎月 `monthly` 円ずつ足します。1か月ごとに `1か月後 〇〇円` のように、3か月後まで3行表示してください。'],
      start: `fn main() {
    let savings = 20000;
    let monthly = 8000;

}
`,
      answer: `fn main() {
    let mut savings = 20000;
    let monthly = 8000;

    savings += monthly;
    println!("1か月後 {savings}円");
    savings += monthly;
    println!("2か月後 {savings}円");
    savings += monthly;
    println!("3か月後 {savings}円");
}`,
      explain: '同じことを3回書きました。「くり返し」を習うと、もっと短くできます。',
      hints: ['`savings` は変わっていくので、`mut` がいります。', '「足す、表示する」を3回くり返します。'],
      check: { out: true, set: [{ savings: '0', monthly: '500' }] },
      right: [`fn main() {
    let savings = 20000;
    let monthly = 8000;
    println!("1か月後 {}円", savings + monthly);
    println!("2か月後 {}円", savings + monthly * 2);
    println!("3か月後 {}円", savings + monthly * 3);
}`],
      wrong: [`fn main() {
    let savings = 20000;
    let monthly = 8000;
    println!("1か月後 {}円", savings + monthly);
    println!("2か月後 {}円", savings + monthly);
    println!("3か月後 {}円", savings + monthly);
}`],
    },
  ],
  summary: [
    '`let 名前 = 値;` で名前をつけ、`{名前}` で文字の中に入れられる。',
    '変数はふつう変えられない。変えていく値にだけ `let mut` をつける。',
    '同じ名前でもう一度 `let` を書くと、新しい値で作り直せる。',
  ],
  next: '次は「数の種類」です。Rust では、整数と小数は別のものとしてあつかいます。',
} satisfies Lesson;
