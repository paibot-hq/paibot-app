import type { Lesson } from '../../types';

export default {
  make: '「もう使えない」というエラーを見て、理由を言えて、直せるようになる',
  lead: [
    'Rust がむずかしいと言われる理由は、ほとんどがこの**所有権**です。でも、決まりは3つだけ。1つずつ動かしながら見れば、ちゃんと分かります。',
    '本にたとえてみましょう。1冊の本には、持ち主が1人います。友だちにあげたら、もう自分の手元にはありません。Rust の値も、これと同じです。',
  ],
  steps: [
    {
      heading: '別の名前に渡すと、持ち主が移る',
      blocks: [
        'まず、あとから伸ばせる文字列（文字のならび）、`String` を作ります。`" "` の文字から `String::from( )` で作れます。',
        { code: `fn main() {
    let book = String::from("Rust入門");
    let friend = book;
    println!("{friend}");
}`, prints: 'Rust入門' },
        '`let friend = book;` で、文字の持ち主は `book` から `friend` に移りました。これを**ムーブ**（移動）といいます。',
        'では、移したあとで `book` を使うと、どうなるでしょう。',
        { code: `fn main() {
    let book = String::from("Rust入門");
    let friend = book;
    println!("{book}");
}`, fails: 'E0382' },
        '`borrow of moved value: book`。「もう移してしまった `book` を使おうとしています」というエラーです。本をあげたあとで、自分の本棚を探しているのと同じです。',
        'エラーには、どの行で移したか（`value moved here`）と、どの行で使おうとしたか（`value borrowed here after move`）の両方が出ています。',
        { tip: '決まり1：値には、持ち主の変数がある。決まり2：持ち主は、いつも1人だけ。' },
      ],
      exercise: {
        id: 'who', title: '今の持ち主を使う',
        task: ['`title` の値は、もう `label` に移っています。エラーを読んで、今の持ち主のほうを表示するように直してください。`【おしらせ】` と表示されれば正解です。'],
        start: `fn main() {
    let title = String::from("おしらせ");
    let label = title;

    println!("【{title}】");
}
`,
        answer: `fn main() {
    let title = String::from("おしらせ");
    let label = title;

    println!("【{label}】");
}`,
        explain: '値そのものが消えたのではなく、呼び名が `label` に変わったと考えると分かりやすいです。',
        hints: ['値を今持っているのは、どちらの名前でしょう。'],
        check: { out: true },
        right: [`fn main() {
    let title = String::from("おしらせ");
    println!("【{title}】");
}`],
        wrong: [`fn main() {
    let title = String::from("おしらせ");
    let label = title;
    println!("【label】");
}`],
      },
    },
    {
      heading: '両方で使いたいなら、clone で複製する',
      blocks: [
        '元の名前でも使い続けたいなら、`.clone()` で同じ中身の複製を作ります。本を1冊コピーして渡すようなものです。',
        { code: `fn main() {
    let original = String::from("レポート");
    let mut copy = original.clone();
    copy.push_str("（改）");
    println!("{original}");
    println!("{copy}");
}`, prints: 'レポート\nレポート（改）' },
        '`.push_str( )` は、`String` のうしろに文字を足します。複製は別ものなので、片方を変えても、もう片方はそのままです。',
        { guess: 'このプログラムは動くでしょうか。', code: `fn main() {
    let a = String::from("あ");
    let b = a.clone();
    let c = a;
    println!("{b}{c}");
}`, choices: ['ああ', 'エラーになる'], answer: 'ああ', why: '`a` を移したのは最後の `c` のところで、そのあと `a` は使っていません。`b` は複製なので、もちろん使えます。移すこと自体は、まちがいではないのです。' },
        { trap: 'エラーが出るたびに `.clone()` をつけると、とりあえずは動きます。でも、大きなデータを何度も複製すると遅くなります。もっとよい方法（貸す）を、2回あとに習います。' },
      ],
      exercise: {
        id: 'draft', title: '下書きを残しておく',
        task: ['`draft` を元に、うしろに `（完成）` をつけた `finished` を作ります。`draft` もあとで表示したいので、エラーになっています。1か所直して、`企画書` と `企画書（完成）` の2行を表示させてください。'],
        start: `fn main() {
    let draft = String::from("企画書");

    let mut finished = draft;
    finished.push_str("（完成）");

    println!("{draft}");
    println!("{finished}");
}
`,
        answer: `fn main() {
    let draft = String::from("企画書");

    let mut finished = draft.clone();
    finished.push_str("（完成）");

    println!("{draft}");
    println!("{finished}");
}`,
        explain: '書きかえるものと、残しておくものの両方が必要なので、ここは複製がぴったりです。',
        hints: ['`draft` を移すのではなく、複製を渡します。'],
        check: { out: true, set: [{ draft: 'String::from("メモ")' }] },
        right: [`fn main() {
    let draft = String::from("企画書");
    let finished = format!("{draft}（完成）");
    println!("{draft}");
    println!("{finished}");
}`],
        wrong: [`fn main() {
    let mut draft = String::from("企画書");
    println!("{draft}");
    draft.push_str("完成");
    println!("{draft}");
}`],
      },
    },
    {
      heading: '数はコピーされる。{ } の終わりで片づく',
      blocks: [
        '数で同じことをしても、エラーになりません。',
        { code: `fn main() {
    let a = 5;
    let b = a;
    println!("{a} {b}");
}`, prints: '5 5' },
        '数や `bool` のような小さな値は、移すのではなく、自動でコピーされます。メモに数を書き写すのは、一瞬だからです。',
        { table: { head: ['代入や、関数に渡したとき', '型の例'], rows: [
          ['自動でコピーされる（元も使える）', '`i32`、`f64`、`bool`、`char`、`&str`'],
          ['移る（元は使えなくなる）', '`String`、これから習う `Vec` など'],
        ] } },
        '3つ目の決まりは、片づけです。持ち主の変数が `{ }` の終わりに来ると、値は自動で片づけられます。',
        { code: `fn main() {
    {
        let memo = String::from("買い物");
        println!("{memo}");
    }
    println!("{memo}");
}`, fails: 'E0425' },
        '`{ }` の中で作った名前は、外では使えません（これは数でも同じです）。そして `String` は、このとき中身も自動で片づけられます。',
        '持ち主が必ず1人だから、「いつ片づければいいか」が迷わず決まります。片づけ忘れも、2回片づけることも起きません。所有権は、このための決まりです。',
        { tip: '決まり3：持ち主がいなくなる（`{ }` が終わる）と、値は片づけられる。' },
      ],
      exercise: {
        id: 'outside', title: '外側で使えるようにする',
        task: ['`message` は、内側の `{ }` の終わりで片づけられてしまい、最後の行で使えません。`ようこそ、佐藤さん` と表示されるように直してください。'],
        start: `fn main() {
    let name = "佐藤";

    {
        let mut message = String::from("ようこそ、");
        message.push_str(name);
        message.push_str("さん");
    }

    println!("{message}");
}
`,
        answer: `fn main() {
    let name = "佐藤";

    let mut message = String::from("ようこそ、");
    {
        message.push_str(name);
        message.push_str("さん");
    }

    println!("{message}");
}`,
        explain: '最後まで使うものは、外側で作ります。内側の `{ }` を消してしまっても正解です。',
        hints: ['`let mut message = …` の行を、`{` より前に移します。'],
        check: { out: true, set: [{ name: '"鈴木"' }] },
        right: [`fn main() {
    let name = "佐藤";
    let message = {
        let mut message = String::from("ようこそ、");
        message.push_str(name);
        message.push_str("さん");
        message
    };
    println!("{message}");
}`],
        wrong: [`fn main() {
    let name = "佐藤";
    let message = String::from("ようこそ、");
    {
        let mut message = String::from("ようこそ、");
        message.push_str(name);
    }
    println!("{message}");
}`],
      },
    },
  ],
  practice: [
    {
      id: 'order', title: '順番を変えて直す', level: 1,
      task: ['このプログラムはエラーになります。`.clone()` を使わずに、行の順番を変えるだけで直してください。`古い: ノート` と `新しい: ノート` の2行が出れば正解です。'],
      start: `fn main() {
    let old = String::from("ノート");
    let new = old;
    println!("古い: {old}");
    println!("新しい: {new}");
}
`,
      answer: `fn main() {
    let old = String::from("ノート");
    println!("古い: {old}");
    let new = old;
    println!("新しい: {new}");
}`,
      explain: '移す前なら、もちろん使えます。「使い終わってから移す」のが、いちばん安くて簡単な直し方です。',
      hints: ['`old` を使う行を、移す行より前にします。'],
      check: { out: true },
      wrong: [`fn main() {
    let old = String::from("ノート");
    let new = old;
    println!("新しい: {new}");
}`],
    },
    {
      id: 'label', title: '数と文字のちがい', level: 2,
      task: ['`price` は数、`name` は `String` です。エラーになるのは片方だけ。必要なところだけに `.clone()` をつけて、次の2行を表示させてください。', '`コーヒー 450円` `控え: コーヒー 450円`'],
      start: `fn main() {
    let name = String::from("コーヒー");
    let price = 450;

    let copied_name = name;
    let copied_price = price;

    println!("{name} {price}円");
    println!("控え: {copied_name} {copied_price}円");
}
`,
      answer: `fn main() {
    let name = String::from("コーヒー");
    let price = 450;

    let copied_name = name.clone();
    let copied_price = price;

    println!("{name} {price}円");
    println!("控え: {copied_name} {copied_price}円");
}`,
      explain: '数は自動でコピーされるので、そのままで大丈夫。`String` は移ってしまうので、複製を渡します。',
      hints: ['エラーに出てくる名前は、どちらでしょう。'],
      check: { out: true, set: [{ name: 'String::from("茶")', price: '300' }] },
      wrong: [`fn main() {
    let name = String::from("コーヒー");
    let price = 450;
    println!("コーヒー {price}円");
    println!("控え: {name}{price}円");
}`],
    },
    {
      id: 'loop', title: 'くり返しの中で移してしまう', level: 3,
      task: ['くり返しの2回目で、もう移したものを使うことになり、エラーになります。`1: こんにちは！` から `3: こんにちは！` まで、3行出るように直してください。'],
      start: `fn main() {
    let word = String::from("こんにちは");

    for n in 1..=3 {
        let mut line = word;
        line.push_str("！");
        println!("{n}: {line}");
    }
}
`,
      answer: `fn main() {
    let word = String::from("こんにちは");

    for n in 1..=3 {
        let mut line = word.clone();
        line.push_str("！");
        println!("{n}: {line}");
    }
}`,
      explain: 'エラーの `value moved here, in previous iteration of loop` は、「前の回で、もう移しています」という意味です。毎回新しい複製を作れば、`word` はずっと残ります。',
      hints: ['`word` は1つしかないのに、3回渡そうとしています。', '毎回、複製を渡します。'],
      check: { out: true, set: [{ word: 'String::from("やあ")' }] },
      right: [`fn main() {
    let word = String::from("こんにちは");
    for n in 1..=3 {
        println!("{n}: {word}！");
    }
}`],
      wrong: [`fn main() {
    let mut word = String::from("こんにちは");
    for n in 1..=3 {
        word.push_str("！");
        println!("{n}: {word}");
    }
}`],
    },
  ],
  summary: [
    '値の持ち主は、いつも1人だけ。別の名前に渡すと移り（ムーブ）、元の名前では使えなくなる。',
    '両方で使いたいなら `.clone()` で複製する。数や `bool` は、自動でコピーされる。',
    '持ち主がいる `{ }` が終わると、値は自動で片づけられる。',
  ],
  next: '次は、関数に渡したときに何が起きるかを見ます。決まりは、今日とまったく同じです。',
} satisfies Lesson;
