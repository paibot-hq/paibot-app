import type { Lesson } from '../../types';

export default {
  make: '仕事を4つに分けて同時に進め、答えを1つに合わせる集計',
  lead: [
    '4人で手分けをすれば、早く終わります。コンピューターにも、同時に働ける部分がいくつもあります。その1つ1つの流れを**スレッド**といいます。',
    'ただ、同じノートに2人が同時に書きこむと、めちゃくちゃになります。多くの言葉では、動かしてみるまで気づけません。Rust は、所有権の決まりを使って、動かす前に止めてくれます。',
  ],
  steps: [
    {
      heading: 'spawn で始めて、join で待つ',
      blocks: [
        { code: `use std::thread;

fn main() {
    let worker = thread::spawn(|| {
        let mut total = 0;
        for n in 1..=100 {
            total += n;
        }
        total
    });
    println!("計算をまかせました");
    let answer = worker.join().unwrap();
    println!("答えは{answer}");
}`, prints: '計算をまかせました\n答えは5050' },
        '`thread::spawn( )` に、やってほしいことをクロージャで渡します。受け取るものがないので `||` です。',
        '`.join()` は「終わるまで待って、答えを受け取る」です。スレッドが途中で止まることもあるので `Result` が返り、ここでは `unwrap()` しています。`join` しないまま `main` が終わると、スレッドは途中でも打ち切られます。',
        'では、外の値を使ってみます。',
        { code: `use std::thread;

fn main() {
    let name = String::from("佐藤");
    let worker = thread::spawn(|| {
        println!("{name}さん");
    });
    worker.join().unwrap();
}`, fails: 'E0373' },
        '`closure may outlive the current function`、「スレッドは、この関数より長く動くかもしれません」。借りたままだと、持ち主が先にいなくなるおそれがあるのです。',
        '`||` の前に `move` をつけると、使う値を持ち主ごと渡せます。',
        { code: `use std::thread;

fn main() {
    let name = String::from("佐藤");
    let worker = thread::spawn(move || {
        println!("{name}さん");
    });
    worker.join().unwrap();
}`, prints: '佐藤さん' },
      ],
      exercise: {
        id: 'move', title: '合計をまかせる',
        task: ['`numbers` の合計を、別のスレッドで計算してもらい、受け取った答えを `合計 60` のように表示してください。今のままではエラーになります。'],
        start: `use std::thread;

fn main() {
    let numbers = vec![10, 20, 30];

    let worker = thread::spawn(|| {
        let total: i32 = numbers.iter().sum();
        total
    });

    println!("合計 {}", 0);
}
`,
        answer: `use std::thread;

fn main() {
    let numbers = vec![10, 20, 30];

    let worker = thread::spawn(move || {
        let total: i32 = numbers.iter().sum();
        total
    });

    println!("合計 {}", worker.join().unwrap());
}`,
        explain: '`move` で `numbers` の持ち主がスレッドに移りました。だから、`main` ではもう使えません。いつもの所有権の決まりです。',
        hints: ['`||` の前に `move` をつけます。', '答えは `worker.join().unwrap()` で受け取ります。'],
        check: { out: true, set: [{ numbers: 'vec![1, 2]' }] },
        wrong: [`use std::thread;
fn main() {
    let numbers = vec![10, 20, 30];
    let worker = thread::spawn(move || {
        numbers.len() as i32
    });
    println!("合計 {}", worker.join().unwrap());
}`],
      },
    },
    {
      heading: '手分けして、答えを合わせる',
      blocks: [
        '仕事をいくつかに分け、スレッドを `Vec` に集めておいて、あとで順に待ちます。',
        { code: `use std::thread;

fn main() {
    let mut workers = Vec::new();
    for id in 0..3 {
        workers.push(thread::spawn(move || id * 10));
    }
    let mut answers = Vec::new();
    for worker in workers {
        answers.push(worker.join().unwrap());
    }
    println!("{answers:?}");
}`, prints: '[0, 10, 20]' },
        '終わる順番はばらばらでも、`join` を順番に呼ぶので、答えはならべた順になります。',
        { trap: 'スレッドの中で `println!` すると、どれが先に出るかは、動かすたびに変わります。表示は、答えを集めてからにしましょう。' },
        '`thread::scope` を使うと、「この `{ }` の中で必ず終わる」と約束できるので、`move` で渡さなくても、借りるだけで済みます。',
        { code: `use std::thread;

fn main() {
    let numbers = vec![1, 2, 3, 4, 5, 6];
    let (left, right) = numbers.split_at(3);
    let (a, b) = thread::scope(|s| {
        let a = s.spawn(|| left.iter().sum::<i32>());
        let b = s.spawn(|| right.iter().sum::<i32>());
        (a.join().unwrap(), b.join().unwrap())
    });
    println!("{a} + {b} = {}", a + b);
    println!("{numbers:?}");
}`, prints: '6 + 15 = 21\n[1, 2, 3, 4, 5, 6]' },
        '`split_at(3)` は、3つ目のところで2つのスライスに分けます。読むだけなので、何人で借りても安全です。',
        'ただし、`for` の変数のように `scope` の中で作った値を使うときは、ここでも `move` をつけます。スライスのような借りたものなら、`move` で渡しても、元のデータはそのままです。',
      ],
      exercise: {
        id: 'squares', title: '1つずつまかせる',
        task: ['`numbers` の1つ1つについて、2乗する仕事を別々のスレッドにまかせ、答えを元の順番で集めて `[9, 25, 49]` のように表示してください。'],
        start: `use std::thread;

fn main() {
    let numbers = vec![3, 5, 7];

    let mut workers = Vec::new();
    for n in numbers {

    }

    let mut answers: Vec<i32> = Vec::new();

    println!("{answers:?}");
}
`,
        answer: `use std::thread;

fn main() {
    let numbers = vec![3, 5, 7];

    let mut workers = Vec::new();
    for n in numbers {
        workers.push(thread::spawn(move || n * n));
    }

    let mut answers: Vec<i32> = Vec::new();
    for worker in workers {
        answers.push(worker.join().unwrap());
    }

    println!("{answers:?}");
}`,
        explain: 'くり返しの中ですぐに `join` すると、1つ終わるまで次を始められず、手分けになりません。全部始めてから、まとめて待つのがこつです。',
        hints: ['`workers.push(thread::spawn(move || n * n));` で始めます。', '2つ目のくり返しで `worker.join().unwrap()` を集めます。'],
        check: { out: true, set: [{ numbers: 'vec![2]' }, { numbers: 'vec![1, 10]' }] },
        wrong: [`use std::thread;
fn main() {
    let numbers = vec![3, 5, 7];
    let mut workers = Vec::new();
    for n in numbers {
        workers.push(thread::spawn(move || n * 2));
    }
    let mut answers: Vec<i32> = Vec::new();
    for worker in workers {
        answers.push(worker.join().unwrap());
    }
    println!("{answers:?}");
}`],
      },
    },
    {
      heading: 'みんなで1つを書きかえる：Arc と Mutex',
      blocks: [
        'みんなで同じ数を増やしたいときは、2つの道具を組み合わせます。',
        { table: { head: ['道具', 'たとえると', '役割'], rows: [
          ['`Mutex`', 'かぎつきの部屋に置いたノート', '部屋に入れるのを、一度に1人だけにする'],
          ['`Arc`', '共同の持ち主', '持ち主を何人にもする（最後の人がいなくなったら片づける）'],
        ] } },
        { code: `use std::sync::{Arc, Mutex};
use std::thread;

fn main() {
    let count = Arc::new(Mutex::new(0));
    let mut workers = Vec::new();
    for _ in 0..4 {
        let count = Arc::clone(&count);
        workers.push(thread::spawn(move || {
            for _ in 0..25 {
                *count.lock().unwrap() += 1;
            }
        }));
    }
    for worker in workers {
        worker.join().unwrap();
    }
    println!("{}", *count.lock().unwrap());
}`, prints: '100' },
        '`Arc::clone(&count)` は、中身の複製ではなく、「持ち主を1人増やす」だけです。それぞれのスレッドに、1つずつ渡します。',
        '`.lock().unwrap()` で、ほかの人が入れないようにかぎをかけて、中身を借ります。だれかが使っているあいだは、空くまで待ちます。使い終わる（借りた値がなくなる）と、かぎは自動で外れます。',
        'これまでの「持ち主は1人」「書く人は1人」という決まりを、動いている途中で守るための道具だと考えると、すっきりします。',
        { tip: '今回のような足し算なら、前の「手分けして、答えを合わせる」ほうが簡単で速いです。`Mutex` は、どうしても1つを共有したいときの方法です。' },
      ],
      exercise: {
        id: 'log', title: 'みんなで集める',
        task: ['1から `people` までの番号のスレッドが、それぞれ「番号 × 100」を `results`（みんなで使う `Vec`）に入れます。中の1行を書いて完成させてください。', '入る順番は決まっていないので、最後にならべてから表示しています。'],
        start: `use std::sync::{Arc, Mutex};
use std::thread;

fn main() {
    let people = 4;
    let results = Arc::new(Mutex::new(Vec::new()));

    let mut workers = Vec::new();
    for id in 1..=people {
        let results = Arc::clone(&results);
        workers.push(thread::spawn(move || {
            // ここに1行書く
        }));
    }
    for worker in workers {
        worker.join().unwrap();
    }

    let mut list: Vec<i32> = results.lock().unwrap().clone();
    list.sort();
    println!("{list:?}");
}
`,
        answer: `use std::sync::{Arc, Mutex};
use std::thread;

fn main() {
    let people = 4;
    let results = Arc::new(Mutex::new(Vec::new()));

    let mut workers = Vec::new();
    for id in 1..=people {
        let results = Arc::clone(&results);
        workers.push(thread::spawn(move || {
            results.lock().unwrap().push(id * 100);
        }));
    }
    for worker in workers {
        worker.join().unwrap();
    }

    let mut list: Vec<i32> = results.lock().unwrap().clone();
    list.sort();
    println!("{list:?}");
}`,
        explain: '`lock().unwrap()` で借りたものは、中の `Vec` と同じように使えます。`push` の1行が終わると、かぎは自動で外れます。',
        hints: ['`results.lock().unwrap()` で、中の `Vec` を借ります。', 'それに `.push(id * 100)` をつなげます。'],
        check: { out: true, set: [{ people: '2' }] },
        wrong: [`use std::sync::{Arc, Mutex};
use std::thread;
fn main() {
    let people = 4;
    let results = Arc::new(Mutex::new(Vec::new()));
    let mut workers = Vec::new();
    for id in 1..=people {
        let results = Arc::clone(&results);
        workers.push(thread::spawn(move || {
            results.lock().unwrap().push(id);
        }));
    }
    for worker in workers {
        worker.join().unwrap();
    }
    let mut list: Vec<i32> = results.lock().unwrap().clone();
    list.sort();
    println!("{list:?}");
}`],
      },
    },
  ],
  practice: [
    {
      id: 'keep', title: '渡したあとも使いたい', level: 1,
      task: ['`message` をスレッドに渡したあと、`main` でも使おうとしてエラーになっています。スレッドには複製を渡して、`5文字` と `こんにちは` の2行を表示させてください。'],
      start: `use std::thread;

fn main() {
    let message = String::from("こんにちは");

    let worker = thread::spawn(move || message.chars().count());

    println!("{}文字", worker.join().unwrap());
    println!("{message}");
}
`,
      answer: `use std::thread;

fn main() {
    let message = String::from("こんにちは");

    let copy = message.clone();
    let worker = thread::spawn(move || copy.chars().count());

    println!("{}文字", worker.join().unwrap());
    println!("{message}");
}`,
      explain: '「渡すと使えなくなる → 複製を渡す」。関数のときと、まったく同じ直し方です。',
      hints: ['`let copy = message.clone();` を作り、スレッドの中では `copy` を使います。'],
      check: { out: true, set: [{ message: 'String::from("やあ")' }] },
      right: [`use std::thread;
fn main() {
    let message = String::from("こんにちは");
    let count = thread::scope(|s| s.spawn(|| message.chars().count()).join().unwrap());
    println!("{count}文字");
    println!("{message}");
}`],
      wrong: [`use std::thread;
fn main() {
    let message = String::from("こんにちは");
    let worker = thread::spawn(move || message.len());
    println!("{}文字", worker.join().unwrap());
    println!("こんにちは");
}`],
    },
    {
      id: 'chunks', title: '大きなデータを手分けして足す', level: 2,
      task: ['ならびを借りて、`size` 個ずつに分け、1つ1つのかたまりを別々のスレッドで合計し、全体の合計を返す関数 `parallel_sum` を、`thread::scope` を使って作ってください。', '`numbers.chunks(size)` で、`size` 個ずつのスライスを順に取り出せます。`for` の変数を使うので、`s.spawn(move || …)` と `move` をつけます。'],
      start: `use std::thread;

fn parallel_sum(numbers: &[i32], size: usize) -> i32 {
    0
}

fn main() {
    let numbers: Vec<i32> = (1..=20).collect();
    println!("{}", parallel_sum(&numbers, 6));
}
`,
      answer: `use std::thread;

fn parallel_sum(numbers: &[i32], size: usize) -> i32 {
    thread::scope(|s| {
        let mut workers = Vec::new();
        for part in numbers.chunks(size) {
            workers.push(s.spawn(move || part.iter().sum::<i32>()));
        }
        let mut total = 0;
        for worker in workers {
            total += worker.join().unwrap();
        }
        total
    })
}

fn main() {
    let numbers: Vec<i32> = (1..=20).collect();
    println!("{}", parallel_sum(&numbers, 6));
}`,
      explain: '20個を6個ずつ分けると、6・6・6・2 の4つになります。`part` はスライス（借りたもの）なので、`move` で渡しても、元のデータは動きません。',
      hints: ['`thread::scope(|s| { … })` の中で、`s.spawn(move || …)` を集めます。', '最後に、全部の `join` の答えを足します。'],
      check: { out: true, tests: ['parallel_sum(&vec![5, 6, 7], 1)', 'parallel_sum(&vec![], 3)', 'parallel_sum(&vec![1, 2], 10)'] },
      wrong: [`use std::thread;
fn parallel_sum(numbers: &[i32], size: usize) -> i32 {
    thread::scope(|s| {
        let part = numbers.chunks(size).next().unwrap_or(&[]);
        s.spawn(move || part.iter().sum::<i32>()).join().unwrap()
    })
}
fn main() {
    let numbers: Vec<i32> = (1..=20).collect();
    println!("{}", parallel_sum(&numbers, 6));
}`],
    },
    {
      id: 'channel', title: '伝言で受け取る', level: 3,
      task: ['かぎを使わない方法もあります。`mpsc::channel()` は、送る口 `tx` と受け取る口 `rx` の組を作ります。送る口は `clone()` で増やせます。', '`words` の1つ1つをスレッドに渡し、`(単語, 文字数)` を `tx.send( )` で送ってもらいます。受け取ったものを全部 `list` に集めてください。', '`for item in rx` で、全部の送る口がなくなるまで受け取れます。そのため、最後に `main` の `tx` も `drop(tx);` で片づけます。'],
      start: `use std::sync::mpsc;
use std::thread;

fn main() {
    let words = vec!["りんご", "柿", "ぶどう園"];
    let (tx, rx) = mpsc::channel();

    for word in words {
        let tx = tx.clone();
        thread::spawn(move || {
            // ここで送る
        });
    }
    drop(tx);

    let mut list: Vec<(&str, usize)> = Vec::new();
    // ここで受け取る

    list.sort_by_key(|item| item.1);
    println!("{list:?}");
}
`,
      answer: `use std::sync::mpsc;
use std::thread;

fn main() {
    let words = vec!["りんご", "柿", "ぶどう園"];
    let (tx, rx) = mpsc::channel();

    for word in words {
        let tx = tx.clone();
        thread::spawn(move || {
            tx.send((word, word.chars().count())).unwrap();
        });
    }
    drop(tx);

    let mut list: Vec<(&str, usize)> = Vec::new();
    for item in rx {
        list.push(item);
    }

    list.sort_by_key(|item| item.1);
    println!("{list:?}");
}`,
      explain: '送ると、値の持ち主は受け取る側に移ります。「共有して書きかえる」のではなく「渡す」ので、所有権の考え方とよく合います。',
      hints: ['送るのは `tx.send((word, word.chars().count())).unwrap();` です。', '受け取るのは `for item in rx { list.push(item); }` です。'],
      check: { out: true, set: [{ words: 'vec!["a", "bb"]' }] },
      right: [`use std::sync::mpsc;
use std::thread;
fn main() {
    let words = vec!["りんご", "柿", "ぶどう園"];
    let (tx, rx) = mpsc::channel();
    for word in words {
        let tx = tx.clone();
        thread::spawn(move || {
            tx.send((word, word.chars().count())).unwrap();
        });
    }
    drop(tx);
    let mut list: Vec<(&str, usize)> = rx.iter().collect();
    list.sort_by_key(|item| item.1);
    println!("{list:?}");
}`],
      wrong: [`use std::sync::mpsc;
use std::thread;
fn main() {
    let words = vec!["りんご", "柿", "ぶどう園"];
    let (tx, rx) = mpsc::channel();
    for word in words {
        let tx = tx.clone();
        thread::spawn(move || {
            tx.send((word, word.chars().count())).unwrap();
        });
    }
    drop(tx);
    let mut list: Vec<(&str, usize)> = Vec::new();
    list.push(rx.recv().unwrap());
    list.sort_by_key(|item| item.1);
    println!("{list:?}");
}`],
    },
  ],
  summary: [
    '`thread::spawn` で始め、`join` で待って答えを受け取る。使う値は `move` で渡す。',
    '`thread::scope` の中なら、借りるだけで手分けできる。',
    '1つを共有して書きかえるなら `Arc<Mutex<…>>`。所有権の決まりが、同時の書きこみを防ぐ。',
  ],
  next: 'いよいよ最後の章です。習ったことを全部使って、AIの部品を書きます。',
} satisfies Lesson;
