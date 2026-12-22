import type { Lesson } from '../../types';

export default {
  make: '平均や割合を、正しい種類の数で計算するプログラム',
  lead: [
    'Rust では、すべての値に**型**（種類）があります。整数の型と小数の型は別もので、そのままではいっしょに計算できません。',
    '最初は面倒に感じますが、「いつのまにか小数が切り捨てられていた」という、気づきにくいまちがいを防いでくれます。',
  ],
  steps: [
    {
      heading: '整数は i32、小数は f64',
      blocks: [
        '名前のあとに `: 型` をつけると、種類をはっきり書けます。書かなければ、Rust が値を見て決めてくれます。',
        { code: `fn main() {
    let count: i32 = 7;
    let weight: f64 = 1.5;
    println!("{count}個、{weight}キロ");
    println!("{} {}", 7 / 2, 7.0 / 2.0);
}`, prints: '7個、1.5キロ\n3 3.5' },
        '`7` は整数なので、`7 / 2` は 3（切り捨て）。`7.0` は小数なので、`7.0 / 2.0` は 3.5 です。',
        '種類のちがう数をまぜると、動かす前に止められます。',
        { code: `fn main() {
    let price = 480;
    let rate = 0.8;
    println!("{}", price * rate);
}`, fails: 'E0277' },
        { table: { head: ['型', '中身', '使いどころ'], rows: [
          ['`i32`', '整数（マイナスもあり）', 'ふつうの整数'],
          ['`f64`', '小数', '平均、割合、AIの計算'],
          ['`usize`', '0以上の整数', '個数、番号'],
          ['`u8`', '0〜255 の整数', '画像の明るさ、文字のデータ'],
        ] } },
      ],
      exercise: {
        id: 'bmi', title: 'BMI を計算する',
        task: ['BMI は「体重 ÷ 身長 ÷ 身長」です。体重 `weight`（キロ）と身長 `height`（メートル）から計算して、`bmi` に入れてください。', '今のままでは、種類が合わずエラーになります。`weight` を小数にしましょう。'],
        start: `fn main() {
    let weight = 63;
    let height = 1.68;

    let bmi = weight / height / height;
    println!("{bmi:.1}");
}
`,
        answer: `fn main() {
    let weight = 63.0;
    let height = 1.68;

    let bmi = weight / height / height;
    println!("{bmi:.1}");
}`,
        explain: '`63` を `63.0` と書けば、小数になります。`{bmi:.1}` は「小数点の下を1けただけ見せる」という意味です。',
        hints: ['`63` に `.0` をつけます。'],
        check: { out: true, set: [{ weight: '50.0', height: '1.5' }] },
        right: [`fn main() {
    let weight = 63;
    let height = 1.68;
    let bmi = weight as f64 / height / height;
    println!("{bmi:.1}");
}`],
        wrong: [`fn main() {
    let weight = 63;
    let height = 2;
    let bmi = weight / height / height;
    println!("{bmi:.1}");
}`],
      },
    },
    {
      heading: 'as で種類を変える',
      blocks: [
        '整数で数えたものを小数の計算に使いたいときは、`値 as 型` で種類を変えます。',
        { code: `fn main() {
    let total = 23;
    let people = 5;
    let average = total as f64 / people as f64;
    println!("平均 {average}");
}`, prints: '平均 4.6' },
        '小数は長く続くことがあります。穴の中に `:.1` と書くと小数点の下1けたまで、`:.2` なら2けたまでを、四捨五入して見せます。',
        { code: `fn main() {
    let rate = 2.0 / 3.0;
    println!("{rate}");
    println!("{rate:.1} {rate:.2}");
}`, prints: '0.6666666666666666\n0.7 0.67' },
        { guess: '次の2つ、結果は同じでしょうか。', code: `fn main() {
    let total = 23;
    println!("{} {}", total as f64 / 5.0, (total / 5) as f64);
}`, choices: ['4.6 4', '4.6 4.6', '4 4'], answer: '4.6 4', why: '右は、先に整数のまま割って 4 になってから、小数に変えています。切り捨てられた 0.6 は、もう戻りません。変えるのは、割る前です。' },
        '小数を整数に変えると、小数点の下は切り捨てられます。四捨五入したいときは `.round()`、切り上げたいときは `.ceil()` を、先に使います。',
        { code: `fn main() {
    let sale: f64 = 487.0 * 0.8;
    println!("{sale} {} {}", sale as i32, sale.round() as i32);
    let boxes: f64 = 4.2;
    println!("{}", boxes.ceil() as i32);
}`, prints: '389.6 389 390\n5' },
        '小数にこうしたメソッドを使うときは、`: f64` と型を書いておきます。',
      ],
      exercise: {
        id: 'accuracy', title: '正解率を出す',
        task: ['AIが `total` 問のうち `correct` 問に正解しました。正解率をパーセントで計算し、`正解率 87.5%` のように、四捨五入して小数点の下1けたまで表示してください（`{rate:.1}` を使います）。'],
        start: `fn main() {
    let correct = 35;
    let total = 40;

    let rate = correct / total * 100;
    println!("正解率 {rate}%");
}
`,
        answer: `fn main() {
    let correct = 35;
    let total = 40;

    let rate = correct as f64 / total as f64 * 100.0;
    println!("正解率 {rate:.1}%");
}`,
        explain: '整数のままだと `35 / 40` は 0 になり、正解率は 0% になってしまいます。割る前に小数へ変えるのが大事です。',
        hints: ['`correct as f64` と `total as f64` にしてから割ります。', '`100` も小数の `100.0` にします。', '小数点の下1けたは `{rate:.1}` です。'],
        check: { out: true, set: [{ correct: '2', total: '3' }] },
        right: [`fn main() {
    let correct = 35;
    let total = 40;
    println!("正解率 {:.1}%", 100.0 * correct as f64 / total as f64);
}`],
        wrong: [`fn main() {
    let correct = 35;
    let total = 40;
    let rate = (correct * 100 / total) as f64;
    println!("正解率 {rate:.1}%");
}`],
      },
    },
    {
      heading: '入りきらない数は、止めてくれる',
      blocks: [
        '型には、表せる範囲があります。`u8` は 0〜255、`i32` はおよそ ±21億までです。',
        '範囲をこえる計算をすると、Rust はその場でプログラムを止めます。これを**パニック**といいます。',
        { code: `fn main() {
    let mut light: u8 = 200;
    let plus = 50;
    light += plus;
    println!("{light}");
    light += plus;
    println!("{light}");
}`, fails: 'attempt to add with overflow' },
        '1回目の足し算（250）までは動いて、2回目（300）で止まりました。だまっておかしな数で続けるより、ずっと安全です。',
        '限界で止めておきたいなら `saturating_add` があります。大きな整数がほしいなら `i64` を使います。',
        { code: `fn main() {
    let light: u8 = 200;
    println!("{}", light.saturating_add(100));
    let people: i64 = 8_100_000_000;
    println!("{people}");
}`, prints: '255\n8100000000' },
        { trap: 'この「止めてくれる」は、開発中のふつうの動かし方のときの話です。速さを優先する「リリース用」の作り方では、止まらずに別の数になります。こえるかもしれない計算では、`saturating_add` などをはっきり書きましょう。' },
        { tip: '`8_100_000_000` の `_` は、読みやすくするための区切りです。計算には関係ありません。' },
      ],
      exercise: {
        id: 'brighten', title: '画像を明るくする',
        task: ['画像の点の明るさ `pixel` は `u8`（0〜255）です。`plus` だけ明るくした値を `brighter` に入れてください。255 をこえるときは、255 にします。', '今のコードは、動かす前に `this arithmetic operation will overflow`（この計算は範囲をこえます）と止められます。値が先に分かるときは、コンパイルで見つけてくれるのです。'],
        start: `fn main() {
    let pixel: u8 = 230;
    let plus: u8 = 40;

    let brighter = pixel + plus;
    println!("{brighter}");
}
`,
        answer: `fn main() {
    let pixel: u8 = 230;
    let plus: u8 = 40;

    let brighter = pixel.saturating_add(plus);
    println!("{brighter}");
}`,
        explain: '`saturating_add` は、型の限界（ここでは255）で止まる足し算です。本物の画像処理でも使われます。',
        hints: ['`pixel.saturating_add( )` のかっこに、足す数を入れます。'],
        check: { out: true, set: [{ pixel: '100', plus: '40' }] },
        right: [`fn main() {
    let pixel: u8 = 230;
    let plus: u8 = 40;
    let brighter = (pixel as i32 + plus as i32).min(255);
    println!("{brighter}");
}`],
        wrong: [`fn main() {
    let pixel: u8 = 230;
    let plus: u8 = 40;
    let brighter = 255;
    println!("{brighter}");
}`, `fn main() {
    let pixel: u8 = 230;
    let plus: u8 = 40;
    let brighter = pixel as i32 + plus as i32;
    println!("{brighter}");
}`],
      },
    },
  ],
  practice: [
    {
      id: 'tax', title: '税込みの値段', level: 1,
      task: ['税抜き `price` 円に10%の税を足した値段を計算し、小数点の下を切り捨てた整数で `税込み〇〇円` と表示してください。'],
      start: `fn main() {
    let price = 198;

}
`,
      answer: `fn main() {
    let price = 198;

    let total = price * 110 / 100;
    println!("税込み{total}円");
}`,
      explain: '整数のまま `110` をかけて `100` で割ると、切り捨てまで一度にできます。お金の計算では、小数を使わないこの方法がよく使われます。',
      hints: ['10%増やすのは、110 をかけて 100 で割るのと同じです。'],
      check: { out: true, set: [{ price: '1000' }, { price: '55' }] },
      right: [`fn main() {
    let price = 198;
    println!("税込み{}円", price + price / 10);
}`],
      wrong: [`fn main() {
    let price = 198;
    let total = price as f64 * 1.1;
    println!("税込み{total:.0}円");
}`],
    },
    {
      id: 'normalize', title: '明るさを 0〜1 にする', level: 2,
      task: ['AIに画像を渡すときは、0〜255 の明るさを 0〜1 の小数に直します。`pixel` を 255 で割った値を、四捨五入して小数点の下2けたまで表示してください。'],
      start: `fn main() {
    let pixel: u8 = 128;

}
`,
      answer: `fn main() {
    let pixel: u8 = 128;

    let value = pixel as f64 / 255.0;
    println!("{value:.2}");
}`,
      explain: '`128 / 255` を整数のまま計算すると 0 になってしまいます。先に `f64` へ変えます。',
      hints: ['`pixel as f64` としてから割ります。', '2けた見せるのは `{value:.2}` です。'],
      check: { out: true, set: [{ pixel: '255' }, { pixel: '10' }] },
      wrong: [`fn main() {
    let pixel: u8 = 128;
    println!("{:.2}", (pixel / 255) as f64);
}`],
    },
    {
      id: 'boxes', title: '何箱いるか', level: 3,
      task: ['りんごが `apples` 個あり、1箱に `per_box` 個入ります。全部を入れるのに必要な箱の数を表示してください。', 'あまりが出たら、箱はもう1つ必要です。ぴったりのときは増やしません。小数でわり算をして、`.ceil()` で切り上げてみましょう。'],
      start: `fn main() {
    let apples = 50;
    let per_box = 12;

}
`,
      answer: `fn main() {
    let apples = 50;
    let per_box = 12;

    let boxes = (apples as f64 / per_box as f64).ceil();
    println!("{boxes}");
}`,
      explain: '50 ÷ 12 は 4.16…なので、切り上げて 5 です。整数のまま `(apples + per_box - 1) / per_box` と計算する方法もあります。',
      hints: ['50 ÷ 12 は 4 あまり 2。ほしい答えは 5 です。', '`apples as f64 / per_box as f64` を `( )` で囲んで、`.ceil()` をつけます。'],
      check: { out: true, set: [{ apples: '48' }, { apples: '1' }] },
      right: [`fn main() {
    let apples = 50;
    let per_box = 12;
    let boxes = (apples + per_box - 1) / per_box;
    println!("{boxes}");
}`],
      wrong: [`fn main() {
    let apples = 50;
    let per_box = 12;
    println!("{}", apples / per_box + 1);
}`],
    },
  ],
  summary: [
    '整数（`i32`）と小数（`f64`）は別の型。まぜて計算するには `as f64` でそろえる。',
    '整数どうしのわり算は切り捨て。平均や割合は、割る前に小数へ変える。',
    '型の範囲をこえると、開発中はその場で止まって教えてくれる。`saturating_add` なら限界で止めておける。',
  ],
  next: '次は、場合によって動きを変えます。Rust の `if` は、それ自体が値になります。',
} satisfies Lesson;
