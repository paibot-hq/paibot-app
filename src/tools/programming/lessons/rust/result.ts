import type { Lesson } from '../../types';

export default {
  make: '入力がおかしいとき、理由を教えてくれるフォームの検査',
  lead: [
    '`Option` は「ない」ことしか伝えられません。「なぜだめだったのか」も伝えたいときは `Result` を使います。',
    'Rust には、エラーを投げて飛んでいく仕組み（例外）がありません。失敗も、ふつうの値として返します。だから、見落としにくいのです。',
  ],
  steps: [
    {
      heading: 'Ok か Err のどちらか',
      blocks: [
        '`Result` も `enum` です。うまくいけば `Ok(値)`、失敗なら `Err(理由)` です。',
        '文字を数に変える `.parse()` は、`Result` を返します。文字が数とは限らないからです。',
        { code: `fn main() {
    let good: Result<i32, _> = "42".parse();
    let bad: Result<i32, _> = "abc".parse();
    println!("{good:?}");
    println!("{bad:?}");
}`, prints: 'Ok(42)\nErr(ParseIntError { kind: InvalidDigit })' },
        '`Result<i32, _>` は「成功なら `i32`、失敗の型はおまかせ」という意味です。何に変えたいのかを書かないと、`.parse()` は決められません。',
        '使い方は `Option` と同じ。`match` で両方の場合を書きます。',
        { code: `fn main() {
    let input = "25";
    match input.parse::<i32>() {
        Ok(age) => println!("来年は{}歳", age + 1),
        Err(_) => println!("数字で入力してください"),
    }
}`, prints: '来年は26歳' },
        '`.parse::<i32>()` のように、`::<型>` で変えたい型を書くこともできます。`input` を `"二十五"` に変えて試してみてください。',
      ],
      exercise: {
        id: 'order', title: '注文の個数を読む',
        task: ['`input` を `i32` の個数に変えて、1個 120円の代金を `360円` のように表示してください。数でなければ `個数は数字で入力してください` と表示します。'],
        start: `fn main() {
    let input = "3";

}
`,
        answer: `fn main() {
    let input = "3";

    match input.parse::<i32>() {
        Ok(count) => println!("{}円", count * 120),
        Err(_) => println!("個数は数字で入力してください"),
    }
}`,
        explain: '人が入力したものは、いつでもまちがっている可能性があります。`Err` の場合を書かないと動かせないので、忘れようがありません。',
        hints: ['`match input.parse::<i32>() { … }` から始めます。', '`Ok(count) => …` と `Err(_) => …` の2つを書きます。'],
        check: { out: true, set: [{ input: '"三"' }, { input: '"10"' }] },
        right: [`fn main() {
    let input = "3";
    if let Ok(count) = input.parse::<i32>() {
        println!("{}円", count * 120);
    } else {
        println!("個数は数字で入力してください");
    }
}`],
        wrong: [`fn main() {
    let input = "3";
    println!("{}円", input.parse::<i32>().unwrap() * 120);
}`],
      },
    },
    {
      heading: '自分の関数で、理由を返す',
      blocks: [
        '返す型を `Result<成功の型, 失敗の型>` にします。まずは、失敗の理由を `String` で返してみましょう。',
        { code: `fn check_age(age: i32) -> Result<i32, String> {
    if age < 0 {
        return Err("年れいがマイナスです".to_string());
    }
    if age > 150 {
        return Err(format!("{age}歳は大きすぎます"));
    }
    Ok(age)
}

fn main() {
    println!("{:?}", check_age(30));
    println!("{:?}", check_age(300));
}`, prints: 'Ok(30)\nErr("300歳は大きすぎます")' },
        'だめな場合を先に `return Err( )` で片づけ、最後に `Ok( )` を返す形が読みやすいです。',
        { trap: '成功のときも `Ok( )` で包みます。`age` とだけ書くと、型が合わないというエラーになります。' },
      ],
      exercise: {
        id: 'password', title: 'パスワードの検査',
        task: ['パスワードを借りて検査する関数 `check` を作ってください。成功なら `Ok(())`、失敗なら理由の `String` を返します。`()` は「返す中身はない」という意味です。', '8文字より少なければ `8文字以上にしてください`、数字が1つもなければ `数字を入れてください` です。長さを先に調べます。', '文字数は `password.chars().count()` で数えます（`.len()` は、文字数ではなくデータの大きさです）。数字があるかは `password.chars().any(|c| c.is_numeric())` で分かります。`|c| …` は「1文字を `c` として受け取って調べる」という意味です。'],
        start: `fn check(password: &str) -> Result<(), String> {
    Ok(())
}

fn main() {
    println!("{:?}", check("abc"));
    println!("{:?}", check("abcdefgh"));
    println!("{:?}", check("abcdefg1"));
}
`,
        answer: `fn check(password: &str) -> Result<(), String> {
    if password.chars().count() < 8 {
        return Err("8文字以上にしてください".to_string());
    }
    if !password.chars().any(|c| c.is_numeric()) {
        return Err("数字を入れてください".to_string());
    }
    Ok(())
}

fn main() {
    println!("{:?}", check("abc"));
    println!("{:?}", check("abcdefgh"));
    println!("{:?}", check("abcdefg1"));
}`,
        explain: '`|c| c.is_numeric()` は、その場で書く小さな関数です（くわしくは「くり返しを、つないで書く」の回で）。`any` は「1つでも当てはまるものがあるか」を調べます。',
        hints: ['文字数は `password.chars().count()` です。', '「数字がない」は、`any` の前に `!` をつけます。'],
        check: { out: true, tests: ['check("1234567")', 'check("あいうえおかきく")', 'check("a1b2c3d4")'] },
        wrong: [`fn check(password: &str) -> Result<(), String> {
    if !password.chars().any(|c| c.is_numeric()) {
        return Err("数字を入れてください".to_string());
    }
    if password.chars().count() < 8 {
        return Err("8文字以上にしてください".to_string());
    }
    Ok(())
}
fn main() {
    println!("{:?}", check("abc"));
    println!("{:?}", check("abcdefgh"));
    println!("{:?}", check("abcdefg1"));
}`],
      },
    },
    {
      heading: '? で、失敗をそのまま上に渡す',
      blocks: [
        '失敗するかもしれないことを続けてすると、`match` だらけになります。`?` を使うと、「成功なら中身を取り出す、失敗なら、ここで関数を終えてその `Err` を返す」を1文字で書けます。',
        { code: `use std::num::ParseIntError;

fn add(a: &str, b: &str) -> Result<i32, ParseIntError> {
    let a = a.parse::<i32>()?;
    let b = b.parse::<i32>()?;
    Ok(a + b)
}

fn main() {
    println!("{:?}", add("3", "4"));
    println!("{:?}", add("3", "x"));
}`, prints: 'Ok(7)\nErr(ParseIntError { kind: InvalidDigit })' },
        '`use` は、別の場所にある名前を短く使えるようにする行です。`parse` の失敗の型が `ParseIntError` なので、返す型に書いています。',
        '自分の言葉の理由に変えてから渡したいときは、`.map_err( )` を使います。中の `|_| …` は「受け取ったものは使わずに、… を返す」という、名前のない小さな関数です（くわしくは「くり返しを、つないで書く」の回で）。',
        { code: `fn read_age(text: &str) -> Result<i32, String> {
    let age = text.parse::<i32>().map_err(|_| format!("「{text}」は数ではありません"))?;
    if age < 0 {
        return Err("マイナスです".to_string());
    }
    Ok(age)
}

fn main() {
    println!("{:?} {:?}", read_age("20"), read_age("はたち"));
}`, prints: 'Ok(20) Err("「はたち」は数ではありません")' },
        { guess: '`?` を、何も返さない `main` の中で使うと？', code: `fn main() {
    let n = "5".parse::<i32>()?;
    println!("{n}");
}`, choices: ['5', 'エラーになる'], answer: 'エラーになる', why: '`?` は、失敗したらその `Err` を返します。だから、`Result` を返す関数の中でしか使えません（`Option` に使う `?` なら、`Option` を返す関数の中です）。`main` でも、`fn main() -> Result<(), 失敗の型>` とすれば使えます。' },
      ],
      exercise: {
        id: 'price', title: '代金を計算する',
        task: ['値段と個数を文字で受け取り、代金を返す関数 `total` を、`?` を使って作ってください。', '数でない文字があれば、`数ではありません: 〇〇`（〇〇は、その文字）という `String` を `Err` で返します。'],
        start: `fn read(text: &str) -> Result<i32, String> {
    text.parse::<i32>().map_err(|_| format!("数ではありません: {text}"))
}

fn total(price: &str, count: &str) -> Result<i32, String> {
    Ok(0)
}

fn main() {
    println!("{:?}", total("120", "3"));
    println!("{:?}", total("120", "三"));
}
`,
        answer: `fn read(text: &str) -> Result<i32, String> {
    text.parse::<i32>().map_err(|_| format!("数ではありません: {text}"))
}

fn total(price: &str, count: &str) -> Result<i32, String> {
    let price = read(price)?;
    let count = read(count)?;
    Ok(price * count)
}

fn main() {
    println!("{:?}", total("120", "3"));
    println!("{:?}", total("120", "三"));
}`,
        explain: '`read` が失敗の理由を作り、`total` は `?` でそのまま上に渡すだけ。役割が分かれて、すっきりしました。',
        hints: ['用意してある `read` を使います。', '`let price = read(price)?;` で、成功なら数が入ります。'],
        check: { out: true, tests: ['total("ひゃく", "x")', 'total("50", "2")'] },
        right: [`fn total(price: &str, count: &str) -> Result<i32, String> {
    let read = |text: &str| text.parse::<i32>().map_err(|_| format!("数ではありません: {text}"));
    Ok(read(price)? * read(count)?)
}
fn main() {
    println!("{:?}", total("120", "3"));
    println!("{:?}", total("120", "三"));
}`],
        wrong: [`fn total(price: &str, count: &str) -> Result<i32, String> {
    let price = price.parse::<i32>().unwrap_or(0);
    let count = count.parse::<i32>().unwrap_or(0);
    Ok(price * count)
}
fn main() {
    println!("{:?}", total("120", "3"));
    println!("{:?}", total("120", "三"));
}`],
      },
    },
  ],
  practice: [
    {
      id: 'withdraw', title: '残高が足りないとき', level: 1,
      task: ['残高 `balance` から `amount` を引いた残りを返す関数 `withdraw` を作ってください。足りなければ `Err` で `200円足りません` のように、足りない金額を伝えます。', '型は `fn withdraw(balance: i32, amount: i32) -> Result<i32, String>` です。'],
      start: `fn main() {
    println!("{:?}", withdraw(1000, 300));
    println!("{:?}", withdraw(1000, 1200));
}
`,
      answer: `fn withdraw(balance: i32, amount: i32) -> Result<i32, String> {
    if amount > balance {
        return Err(format!("{}円足りません", amount - balance));
    }
    Ok(balance - amount)
}

fn main() {
    println!("{:?}", withdraw(1000, 300));
    println!("{:?}", withdraw(1000, 1200));
}`,
      explain: 'ちょうど同じ金額なら引き出せて、残りは 0 です。境目の場合を、いつも1つは試すようにしましょう。',
      hints: ['先に `if amount > balance` で、だめな場合を片づけます。'],
      check: { out: true, tests: ['withdraw(500, 500)', 'withdraw(0, 1)'] },
      wrong: [`fn withdraw(balance: i32, amount: i32) -> Result<i32, String> {
    if amount >= balance {
        return Err(format!("{}円足りません", amount - balance));
    }
    Ok(balance - amount)
}
fn main() {
    println!("{:?}", withdraw(1000, 300));
    println!("{:?}", withdraw(1000, 1200));
}`],
    },
    {
      id: 'sum-lines', title: 'カンマ区切りの数を足す', level: 2,
      task: ['`"10,20,30"` のような文字を借りて、合計を返す関数 `sum_csv` を作ってください。数の前後の空白は、`.trim()` で取ります。', '数でないものがあれば、その失敗をそのまま返します。型は `fn sum_csv(text: &str) -> Result<i32, std::num::ParseIntError>` です。', '`for part in text.split(\',\')` で、区切って1つずつ取り出せます。'],
      start: `fn main() {
    println!("{:?}", sum_csv("10, 20,30"));
    println!("{:?}", sum_csv("10,二十"));
}
`,
      answer: `fn sum_csv(text: &str) -> Result<i32, std::num::ParseIntError> {
    let mut total = 0;
    for part in text.split(',') {
        total += part.trim().parse::<i32>()?;
    }
    Ok(total)
}

fn main() {
    println!("{:?}", sum_csv("10, 20,30"));
    println!("{:?}", sum_csv("10,二十"));
}`,
      explain: 'くり返しの中でも `?` は使えます。失敗したら、くり返しの途中でも、すぐに関数から返ります。',
      hints: ['`part.trim().parse::<i32>()?` で、1つの数になります。', '最後は `Ok(total)` です。'],
      check: { out: true, tests: ['sum_csv("7")', 'sum_csv("1,,2")'] },
      right: [`fn sum_csv(text: &str) -> Result<i32, std::num::ParseIntError> {
    text.split(',').map(|part| part.trim().parse::<i32>()).sum()
}
fn main() {
    println!("{:?}", sum_csv("10, 20,30"));
    println!("{:?}", sum_csv("10,二十"));
}`],
      wrong: [`fn sum_csv(text: &str) -> Result<i32, std::num::ParseIntError> {
    let mut total = 0;
    for part in text.split(',') {
        if let Ok(n) = part.trim().parse::<i32>() {
            total += n;
        }
    }
    Ok(total)
}
fn main() {
    println!("{:?}", sum_csv("10, 20,30"));
    println!("{:?}", sum_csv("10,二十"));
}`],
    },
    {
      id: 'own-error', title: '失敗の種類を enum にする', level: 3,
      task: ['AIの返事 `"確率,ラベル"`（例 `"0.92,spam"`）を読む関数 `read_answer` を完成させてください。成功なら `(f64, String)` を返します。', '`,` がなければ `BadFormat`、`,` の前後に空白はないものとします。確率が数でなければ `NotNumber`、0〜1 の範囲になければ `OutOfRange(その数)` を `Err` で返します。', '`text.split_once(\',\')` は、最初の `,` で2つに分けて `Some((前, 後))` を返し、なければ `None` です。`.ok_or(失敗)?` で、`None` を `Err` に変えられます。'],
      start: `#[derive(Debug)]
enum AnswerError {
    BadFormat,
    NotNumber,
    OutOfRange(f64),
}

fn read_answer(text: &str) -> Result<(f64, String), AnswerError> {
    Err(AnswerError::BadFormat)
}

fn main() {
    for text in ["0.92,spam", "spam", "高い,spam", "1.5,spam"] {
        println!("{:?}", read_answer(text));
    }
}
`,
      answer: `#[derive(Debug)]
enum AnswerError {
    BadFormat,
    NotNumber,
    OutOfRange(f64),
}

fn read_answer(text: &str) -> Result<(f64, String), AnswerError> {
    let (number, label) = text.split_once(',').ok_or(AnswerError::BadFormat)?;
    let probability = number.parse::<f64>().map_err(|_| AnswerError::NotNumber)?;
    if probability < 0.0 || probability > 1.0 {
        return Err(AnswerError::OutOfRange(probability));
    }
    Ok((probability, label.to_string()))
}

fn main() {
    for text in ["0.92,spam", "spam", "高い,spam", "1.5,spam"] {
        println!("{:?}", read_answer(text));
    }
}`,
      explain: '失敗の種類を `enum` にしておくと、使う側が `match` で「形式がおかしければもう一度聞く」のように、種類ごとに動きを変えられます。',
      hints: ['`let (number, label) = text.split_once(\',\').ok_or(AnswerError::BadFormat)?;` で始めます。', '数に変えるところは `.map_err(|_| AnswerError::NotNumber)?` です。', '最後は `Ok((probability, label.to_string()))` です。'],
      check: { out: true, tests: ['read_answer("1,ham")', 'read_answer("-0.1,x")', 'read_answer("")'] },
      wrong: [`#[derive(Debug)]
enum AnswerError {
    BadFormat,
    NotNumber,
    OutOfRange(f64),
}
fn read_answer(text: &str) -> Result<(f64, String), AnswerError> {
    let (number, label) = text.split_once(',').ok_or(AnswerError::BadFormat)?;
    let probability = number.parse::<f64>().map_err(|_| AnswerError::NotNumber)?;
    if probability > 1.0 {
        return Err(AnswerError::OutOfRange(probability));
    }
    Ok((probability, label.to_string()))
}
fn main() {
    for text in ["0.92,spam", "spam", "高い,spam", "1.5,spam"] {
        println!("{:?}", read_answer(text));
    }
}`],
    },
  ],
  summary: [
    '失敗するかもしれない関数は `Result` を返す。成功は `Ok(値)`、失敗は `Err(理由)`。',
    'だめな場合を先に `return Err( )` で片づけ、最後に `Ok( )` を返す。',
    '`?` は「成功なら中身、失敗ならそのまま返す」。`map_err` で理由を変えられる。',
  ],
  next: '次は、名前で引ける表 `HashMap` です。',
} satisfies Lesson;
