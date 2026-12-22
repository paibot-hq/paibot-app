import type { Lesson } from '../../types';

export default {
  make: '部屋の広さから家賃を予測する、自分で学習するAI',
  lead: [
    '最終回です。部屋の広さと家賃のデータを見せると、自分で決まりを見つけて、まだ見ていない部屋の家賃を予測するAIを作ります。',
    'むずかしい数学の知識はいりません。「予想する → はずれを見る → 少し直す」を、何度もくり返すだけです。',
  ],
  steps: [
    {
      heading: '予想の式と、はずれ具合',
      blocks: [
        '家賃は「1平方メートルあたりの値段 × 広さ + 基本料」と考えます。1平方メートルあたりの値段を**重み** `weight`、基本料を**バイアス** `bias` と呼びます。',
        { code: `struct Model {
    weight: f64,
    bias: f64,
}

impl Model {
    fn predict(&self, size: f64) -> f64 {
        self.weight * size + self.bias
    }
}

fn main() {
    let model = Model { weight: 0.2, bias: 2.0 };
    println!("{}万円", model.predict(25.0));
}`, prints: '7万円' },
        '広さ 25平方メートルなら、0.2 × 25 + 2 = 7万円です。`weight` と `bias` の値を変えれば、予想も変わります。',
        '学習とは、この2つの数を、データに合うように直していくことです。そのために、どれくらいはずれているかを1つの数にします。',
        { code: `struct Model { weight: f64, bias: f64 }

impl Model {
    fn predict(&self, size: f64) -> f64 {
        self.weight * size + self.bias
    }
}

fn main() {
    let rooms = [(20.0, 6.0), (30.0, 8.0), (40.0, 10.0)];
    let model = Model { weight: 0.1, bias: 2.0 };
    for (size, rent) in rooms {
        let error = model.predict(size) - rent;
        println!("予想 {} 正解 {rent} 差 {error}", model.predict(size));
    }
}`, prints: '予想 4 正解 6 差 -2\n予想 5 正解 8 差 -3\n予想 6 正解 10 差 -4' },
        '差は、マイナスなら「安く予想しすぎ」、プラスなら「高く予想しすぎ」です。2乗して平均すると、向きに関係なく、はずれ具合を1つの数で表せます。',
      ],
      exercise: {
        id: 'loss', title: 'はずれ具合を計算する',
        task: ['データを `&[(f64, f64)]`（広さ、家賃の組）で借りて、「差の2乗の平均」を返すメソッド `loss` を作ってください。', '借りたならびから組を取り出すときは、`for &(size, rent) in rooms` と書くと、中の数をそのまま使えます。'],
        start: `struct Model { weight: f64, bias: f64 }

impl Model {
    fn predict(&self, size: f64) -> f64 {
        self.weight * size + self.bias
    }

    fn loss(&self, rooms: &[(f64, f64)]) -> f64 {
        0.0
    }
}

fn main() {
    let rooms = [(20.0, 6.0), (30.0, 8.0), (40.0, 10.0)];
    println!("{:.3}", Model { weight: 0.1, bias: 2.0 }.loss(&rooms));
    println!("{:.3}", Model { weight: 0.2, bias: 2.0 }.loss(&rooms));
}
`,
        answer: `struct Model { weight: f64, bias: f64 }

impl Model {
    fn predict(&self, size: f64) -> f64 {
        self.weight * size + self.bias
    }

    fn loss(&self, rooms: &[(f64, f64)]) -> f64 {
        let mut total = 0.0;
        for &(size, rent) in rooms {
            let error = self.predict(size) - rent;
            total += error * error;
        }
        total / rooms.len() as f64
    }
}

fn main() {
    let rooms = [(20.0, 6.0), (30.0, 8.0), (40.0, 10.0)];
    println!("{:.3}", Model { weight: 0.1, bias: 2.0 }.loss(&rooms));
    println!("{:.3}", Model { weight: 0.2, bias: 2.0 }.loss(&rooms));
}`,
        explain: '2つ目のモデルは 0.000。全部ぴったり当てています。この数が小さいほど、よいモデルです。',
        hints: ['`for &(size, rent) in rooms` で、組を2つの数に分けて取り出せます。', '差は `self.predict(size) - rent` です。'],
        check: { out: true, tests: ['Model { weight: 0.0, bias: 0.0 }.loss(&vec![(1.0, 2.0), (1.0, 4.0)])', 'Model { weight: 1.0, bias: 0.0 }.loss(&vec![(3.0, 5.0)])'] },
        right: [`struct Model { weight: f64, bias: f64 }
impl Model {
    fn predict(&self, size: f64) -> f64 {
        self.weight * size + self.bias
    }
    fn loss(&self, rooms: &[(f64, f64)]) -> f64 {
        rooms.iter().map(|(size, rent)| (self.predict(*size) - rent).powi(2)).sum::<f64>() / rooms.len() as f64
    }
}
fn main() {
    let rooms = [(20.0, 6.0), (30.0, 8.0), (40.0, 10.0)];
    println!("{:.3}", Model { weight: 0.1, bias: 2.0 }.loss(&rooms));
    println!("{:.3}", Model { weight: 0.2, bias: 2.0 }.loss(&rooms));
}`],
        wrong: [`struct Model { weight: f64, bias: f64 }
impl Model {
    fn predict(&self, size: f64) -> f64 {
        self.weight * size + self.bias
    }
    fn loss(&self, rooms: &[(f64, f64)]) -> f64 {
        let mut total = 0.0;
        for &(size, rent) in rooms {
            let error = self.predict(size) - rent;
            total += error * error;
        }
        total
    }
}
fn main() {
    let rooms = [(20.0, 6.0), (30.0, 8.0), (40.0, 10.0)];
    println!("{:.3}", Model { weight: 0.1, bias: 2.0 }.loss(&rooms));
    println!("{:.3}", Model { weight: 0.2, bias: 2.0 }.loss(&rooms));
}`],
      },
    },
    {
      heading: '少しだけ直す',
      blocks: [
        'どちらに直せばいいかは、差を見れば分かります。安く予想しすぎ（差がマイナス）なら、重みとバイアスを増やします。高すぎ（プラス）なら減らします。',
        'つまり、**差と反対の向きに、少しだけ**動かせばいいのです。',
        { steps: ['バイアスを直す量：差の平均 × 2', '重みを直す量：「差 × 広さ」の平均 × 2（広い部屋ほど、重みの影響が大きいから、広さをかけます）', 'どちらも、小さな数（**学習率**）をかけてから引く'] },
        '「× 2」は、2乗したものがどう変わるかを数学で求めると出てくる数です。ここでは「そういう決まり」と思って大丈夫です。',
        '広さは 20 や 40 と大きいので、先に 10 で割っておくと、学習が安定します。',
        { code: `fn main() {
    let rooms = [(2.0, 6.0), (3.0, 8.0), (4.0, 10.0)];
    let (mut weight, mut bias) = (0.0, 0.0);
    let rate = 0.05;
    for step in 1..=3 {
        let (mut slope_w, mut slope_b, mut loss) = (0.0, 0.0, 0.0);
        for (size, rent) in rooms {
            let error = weight * size + bias - rent;
            slope_w += 2.0 * error * size / 3.0;
            slope_b += 2.0 * error / 3.0;
            loss += error * error / 3.0;
        }
        println!("{step}回目 はずれ具合 {loss:.2}");
        weight -= rate * slope_w;
        bias -= rate * slope_b;
    }
}`, prints: '1回目 はずれ具合 66.67\n2回目 はずれ具合 0.35\n3回目 はずれ具合 0.11' },
        '1回目に出ているのは、まだ直す前のはずれ具合です。たった2回直しただけで、66.67 から 0.11 になりました。この方法を**勾配降下法**といいます。霧の山で、足元の坂を下るほうへ少しずつ進むのに似ています。',
        { trap: '学習率が大きすぎると、行きすぎて、かえってはずれ具合が増えていきます。`rate` を 0.2 にして試してみてください。' },
      ],
      exercise: {
        id: 'step', title: '1回分の学習',
        task: ['1回分の直しをするメソッド `step(&mut self, rooms: &[(f64, f64)], rate: f64)` を完成させてください。', '「差 × 広さ」の平均 × 2 を `slope_w`、差の平均 × 2 を `slope_b` として、`rate` をかけて引きます。', '全部の部屋を見終わってから、最後に1回だけ直すのがポイントです。'],
        start: `struct Model { weight: f64, bias: f64 }

impl Model {
    fn predict(&self, size: f64) -> f64 {
        self.weight * size + self.bias
    }

    fn step(&mut self, rooms: &[(f64, f64)], rate: f64) {
        let count = rooms.len() as f64;
        let mut slope_w = 0.0;
        let mut slope_b = 0.0;

    }
}

fn main() {
    let rooms = [(2.0, 6.0), (3.0, 8.0), (4.0, 10.0)];
    let mut model = Model { weight: 0.0, bias: 0.0 };
    model.step(&rooms, 0.05);
    println!("{:.3} {:.3}", model.weight, model.bias);
}
`,
        answer: `struct Model { weight: f64, bias: f64 }

impl Model {
    fn predict(&self, size: f64) -> f64 {
        self.weight * size + self.bias
    }

    fn step(&mut self, rooms: &[(f64, f64)], rate: f64) {
        let count = rooms.len() as f64;
        let mut slope_w = 0.0;
        let mut slope_b = 0.0;

        for &(size, rent) in rooms {
            let error = self.predict(size) - rent;
            slope_w += 2.0 * error * size / count;
            slope_b += 2.0 * error / count;
        }

        self.weight -= rate * slope_w;
        self.bias -= rate * slope_b;
    }
}

fn main() {
    let rooms = [(2.0, 6.0), (3.0, 8.0), (4.0, 10.0)];
    let mut model = Model { weight: 0.0, bias: 0.0 };
    model.step(&rooms, 0.05);
    println!("{:.3} {:.3}", model.weight, model.bias);
}`,
        explain: '自分自身を書きかえるので `&mut self`、データは読むだけなので `&[ ]`。どちらがどう使われるかが、1行目に書いてあります。',
        hints: ['差は `self.predict(size) - rent` です。', 'くり返しの中で `slope_w += 2.0 * error * size / count;`、`slope_b += 2.0 * error / count;` です。', 'くり返しのあとで `self.weight -= rate * slope_w;` とします。'],
        check: { out: true, tests: ['{ let mut m = Model { weight: 1.0, bias: 0.0 }; m.step(&vec![(1.0, 3.0)], 0.1); (m.weight, m.bias) } // 広さ1・家賃3の部屋で1回', '{ let mut m = Model { weight: 0.0, bias: 0.0 }; m.step(&vec![(1.0, 1.0), (2.0, 5.0)], 0.1); (m.weight, m.bias) } // 部屋が2つのとき'] },
        wrong: [`struct Model { weight: f64, bias: f64 }
impl Model {
    fn predict(&self, size: f64) -> f64 {
        self.weight * size + self.bias
    }
    fn step(&mut self, rooms: &[(f64, f64)], rate: f64) {
        let count = rooms.len() as f64;
        for &(size, rent) in rooms {
            let error = self.predict(size) - rent;
            self.weight -= rate * 2.0 * error * size / count;
            self.bias -= rate * 2.0 * error / count;
        }
    }
}
fn main() {
    let rooms = [(2.0, 6.0), (3.0, 8.0), (4.0, 10.0)];
    let mut model = Model { weight: 0.0, bias: 0.0 };
    model.step(&rooms, 0.05);
    println!("{:.3} {:.3}", model.weight, model.bias);
}`],
      },
    },
    {
      heading: 'くり返して、予測する',
      blocks: [
        'あとは、`step` を何百回かくり返すだけです。',
        { code: `struct Model { weight: f64, bias: f64 }

impl Model {
    fn predict(&self, size: f64) -> f64 {
        self.weight * size + self.bias
    }

    fn step(&mut self, rooms: &[(f64, f64)], rate: f64) {
        let count = rooms.len() as f64;
        let (mut slope_w, mut slope_b) = (0.0, 0.0);
        for &(size, rent) in rooms {
            let error = self.predict(size) - rent;
            slope_w += 2.0 * error * size / count;
            slope_b += 2.0 * error / count;
        }
        self.weight -= rate * slope_w;
        self.bias -= rate * slope_b;
    }
}

fn main() {
    let rooms = [(2.0, 6.1), (2.5, 6.9), (3.0, 8.2), (4.0, 9.8), (5.0, 12.1)];
    let mut model = Model { weight: 0.0, bias: 0.0 };
    for _ in 0..500 {
        model.step(&rooms, 0.05);
    }
    println!("重み {:.2} 基本料 {:.2}", model.weight, model.bias);
    println!("35平方メートルなら {:.1}万円", model.predict(3.5));
}`, prints: '重み 1.99 基本料 2.05\n35平方メートルなら 9.0万円' },
        '広さを 10 で割って渡しているので、重み 1.99 は「10平方メートルあたり約2万円」、つまり1平方メートルあたり約0.2万円という意味です。35平方メートルも、同じように 3.5 にして渡しています。',
        'データにはなかった 35平方メートルの部屋の家賃を、予測できました。誰も「1平方メートルあたり0.2万円」とは教えていません。データから、自分で見つけたのです。',
        '言葉のAIは、予想の式がずっと複雑で、直す数も何十億個以上ありますが、「予想する → はずれを見る → 少し直す」という学習の骨組みは同じです。',
        { tip: 'この小さなAIを、ページの中の道具で動かすと少し時間がかかります。自分のパソコンに Rust を入れて動かすと、同じ計算が一瞬で終わります。' },
      ],
      exercise: {
        id: 'train', title: '止めどきを決める',
        task: ['「はずれ具合が `goal` より小さくなるまで」学習をくり返し、かかった回数を返す関数 `train` を作ってください。', 'ただし、1000回やってもとどかなければ、そこであきらめて 1000 を返します。はじめからとどいていれば 0 です。', '広さは、10で割ったものが渡されます。`loss` の中の `.powi(2)` は「2乗」です。'],
        start: `struct Model { weight: f64, bias: f64 }

impl Model {
    fn loss(&self, rooms: &[(f64, f64)]) -> f64 {
        rooms.iter().map(|(x, y)| (self.weight * x + self.bias - y).powi(2)).sum::<f64>() / rooms.len() as f64
    }

    fn step(&mut self, rooms: &[(f64, f64)], rate: f64) {
        let count = rooms.len() as f64;
        let (mut slope_w, mut slope_b) = (0.0, 0.0);
        for (x, y) in rooms {
            let error = self.weight * x + self.bias - y;
            slope_w += 2.0 * error * x / count;
            slope_b += 2.0 * error / count;
        }
        self.weight -= rate * slope_w;
        self.bias -= rate * slope_b;
    }
}

fn train(model: &mut Model, rooms: &[(f64, f64)], goal: f64) -> i32 {
    // 学習率は 0.05 にします
    0
}

fn main() {
    let rooms = [(2.0, 6.0), (3.0, 8.0), (4.0, 10.0)];
    let mut model = Model { weight: 0.0, bias: 0.0 };
    let count = train(&mut model, &rooms, 0.05);
    println!("{count}回で {:.3}", model.loss(&rooms));
}
`,
        answer: `struct Model { weight: f64, bias: f64 }

impl Model {
    fn loss(&self, rooms: &[(f64, f64)]) -> f64 {
        rooms.iter().map(|(x, y)| (self.weight * x + self.bias - y).powi(2)).sum::<f64>() / rooms.len() as f64
    }

    fn step(&mut self, rooms: &[(f64, f64)], rate: f64) {
        let count = rooms.len() as f64;
        let (mut slope_w, mut slope_b) = (0.0, 0.0);
        for (x, y) in rooms {
            let error = self.weight * x + self.bias - y;
            slope_w += 2.0 * error * x / count;
            slope_b += 2.0 * error / count;
        }
        self.weight -= rate * slope_w;
        self.bias -= rate * slope_b;
    }
}

fn train(model: &mut Model, rooms: &[(f64, f64)], goal: f64) -> i32 {
    // 学習率は 0.05 にします
    let mut count = 0;
    while model.loss(rooms) >= goal && count < 1000 {
        model.step(rooms, 0.05);
        count += 1;
    }
    count
}

fn main() {
    let rooms = [(2.0, 6.0), (3.0, 8.0), (4.0, 10.0)];
    let mut model = Model { weight: 0.0, bias: 0.0 };
    let count = train(&mut model, &rooms, 0.05);
    println!("{count}回で {:.3}", model.loss(&rooms));
}`,
        explain: '`model` は `&mut` で借りているので、`train` の中での学習は、呼び出した側の `model` に残ります。学習には「いつまでたっても終わらない」おそれがあるので、回数の上限を決めておくのが大事です。',
        hints: ['`while` の条件は「まだ `goal` 以上」かつ「1000回より少ない」です。', '`model.step(rooms, 0.05);` のあとに回数を増やします。'],
        check: { out: true, tests: ['train(&mut Model { weight: 2.0, bias: 2.0 }, &vec![(2.0, 6.0)], 0.01) // はじめからとどいている', 'train(&mut Model { weight: 0.0, bias: 0.0 }, &vec![(1.0, 1.0), (1.0, 3.0)], 0.5) // どうしてもとどかない', '{ let mut m = Model { weight: 0.0, bias: 0.0 }; train(&mut m, &vec![(1.0, 2.0)], 0.1); (m.weight * 1000.0).round() } // 学習したあとの重み（1000倍）'] },
        wrong: [`struct Model { weight: f64, bias: f64 }
impl Model {
    fn loss(&self, rooms: &[(f64, f64)]) -> f64 {
        rooms.iter().map(|(x, y)| (self.weight * x + self.bias - y).powi(2)).sum::<f64>() / rooms.len() as f64
    }
    fn step(&mut self, rooms: &[(f64, f64)], rate: f64) {
        let count = rooms.len() as f64;
        let (mut slope_w, mut slope_b) = (0.0, 0.0);
        for (x, y) in rooms {
            let error = self.weight * x + self.bias - y;
            slope_w += 2.0 * error * x / count;
            slope_b += 2.0 * error / count;
        }
        self.weight -= rate * slope_w;
        self.bias -= rate * slope_b;
    }
}
fn train(model: &mut Model, rooms: &[(f64, f64)], goal: f64) -> i32 {
    for count in 1..=1000 {
        model.step(rooms, 0.05);
        if model.loss(rooms) < goal {
            return count;
        }
    }
    1000
}
fn main() {
    let rooms = [(2.0, 6.0), (3.0, 8.0), (4.0, 10.0)];
    let mut model = Model { weight: 0.0, bias: 0.0 };
    let count = train(&mut model, &rooms, 0.05);
    println!("{count}回で {:.3}", model.loss(&rooms));
}`],
      },
    },
  ],
  practice: [
    {
      id: 'scale', title: 'データを読みこむ', level: 1,
      task: ['`"20,6.1"` のような行のならびを読んで、`(広さ ÷ 10, 家賃)` の組の `Vec<(f64, f64)>` を返す関数 `load` を作ってください。', '`,` がない行や、数でない行は、とばします。数の前後に空白はないものとします。'],
      start: `fn load(lines: &[&str]) -> Vec<(f64, f64)> {
    vec![]
}

fn main() {
    println!("{:?}", load(&["20,6.1", "広さ,家賃", "30,8.5", "40"]));
}
`,
      answer: `fn load(lines: &[&str]) -> Vec<(f64, f64)> {
    let mut rooms = Vec::new();
    for line in lines {
        if let Some((size, rent)) = line.split_once(',') {
            if let (Ok(size), Ok(rent)) = (size.parse::<f64>(), rent.parse::<f64>()) {
                rooms.push((size / 10.0, rent));
            }
        }
    }
    rooms
}

fn main() {
    println!("{:?}", load(&["20,6.1", "広さ,家賃", "30,8.5", "40"]));
}`,
      explain: '`if let (Ok(size), Ok(rent)) = (…, …)` と組にすると、「両方とも成功したとき」を一度に調べられます。',
      hints: ['`line.split_once(\',\')` は `Some((前, 後))` か `None` です。', '`parse::<f64>()` が両方とも `Ok` のときだけ足します。'],
      check: { out: true, tests: ['load(&vec!["5,1", "x,2", "3,y"])', 'load(&vec![])'] },
      right: [`fn read(line: &str) -> Option<(f64, f64)> {
    let (size, rent) = line.split_once(',')?;
    Some((size.parse::<f64>().ok()? / 10.0, rent.parse::<f64>().ok()?))
}
fn load(lines: &[&str]) -> Vec<(f64, f64)> {
    lines.iter().filter_map(|line| read(line)).collect()
}
fn main() {
    println!("{:?}", load(&["20,6.1", "広さ,家賃", "30,8.5", "40"]));
}`],
      wrong: [`fn load(lines: &[&str]) -> Vec<(f64, f64)> {
    let mut rooms = Vec::new();
    for line in lines {
        if let Some((size, rent)) = line.split_once(',') {
            rooms.push((size.parse::<f64>().unwrap_or(0.0) / 10.0, rent.parse::<f64>().unwrap_or(0.0)));
        }
    }
    rooms
}
fn main() {
    println!("{:?}", load(&["20,6.1", "広さ,家賃", "30,8.5", "40"]));
}`],
    },
    {
      id: 'sigmoid', title: '「はい」か「いいえ」の確率にする', level: 2,
      task: ['「迷惑メールか」のように、はい・いいえを当てるAIでは、計算の結果を 0〜1 の確率に変えます。', 'シグモイド関数 `1 / (1 + e の (-x) 乗)` を `sigmoid` として作り、それを使って、重みと入力の内積から確率を返す `probability` も作ってください。バイアスはありません。', '`e` は約 2.718 の、数学で決まった数です。「e の a 乗」は `a.exp()` で計算できます。マイナスをつけるときは `(-x).exp()` と、かっこがいります。'],
      start: `fn main() {
    println!("{:.3} {:.3}", sigmoid(0.0), sigmoid(2.0));
    println!("{:.3}", probability(&[1.0, -2.0], &[3.0, 0.5]));
}
`,
      answer: `fn sigmoid(x: f64) -> f64 {
    1.0 / (1.0 + (-x).exp())
}

fn probability(weights: &[f64], inputs: &[f64]) -> f64 {
    let total: f64 = weights.iter().zip(inputs).map(|(w, x)| w * x).sum();
    sigmoid(total)
}

fn main() {
    println!("{:.3} {:.3}", sigmoid(0.0), sigmoid(2.0));
    println!("{:.3}", probability(&[1.0, -2.0], &[3.0, 0.5]));
}`,
      explain: '0 を入れると、ちょうど 0.5（どちらとも言えない）。大きいほど 1 に、小さいほど 0 に近づきます。',
      hints: ['`(-x).exp()` が「e の (-x) 乗」です。', '内積は、`zip`、`map`、`sum` で書けます。'],
      check: { out: true, tests: ['sigmoid(-3.0)', 'probability(&vec![0.5], &vec![4.0])', 'probability(&vec![], &vec![])'] },
      wrong: [`fn sigmoid(x: f64) -> f64 {
    1.0 / (1.0 + x.exp())
}
fn probability(weights: &[f64], inputs: &[f64]) -> f64 {
    let total: f64 = weights.iter().zip(inputs).map(|(w, x)| w * x).sum();
    sigmoid(total)
}
fn main() {
    println!("{:.3} {:.3}", sigmoid(0.0), sigmoid(2.0));
    println!("{:.3}", probability(&[1.0, -2.0], &[3.0, 0.5]));
}`],
    },
    {
      id: 'two-inputs', title: '手がかりを増やす', level: 3,
      task: ['広さだけでなく、駅からの分数なども使えるように、重みを `Vec<f64>` にしたモデルを作ります。1回分の学習をする `step` を完成させてください。', 'データは「手がかりのならびと、正解」の組です。重みごとに「差 × その手がかり」の平均 × 2 を求め、最後にまとめて直します。バイアスも忘れずに。', 'はじめのコードの `vec![0.0; 個数]` は、0.0 をその個数だけならべた `Vec` です。'],
      start: `struct Model { weights: Vec<f64>, bias: f64 }

impl Model {
    fn predict(&self, inputs: &[f64]) -> f64 {
        self.weights.iter().zip(inputs).map(|(w, x)| w * x).sum::<f64>() + self.bias
    }

    fn step(&mut self, data: &[(Vec<f64>, f64)], rate: f64) {
        let count = data.len() as f64;
        let mut slopes = vec![0.0; self.weights.len()];
        let mut slope_b = 0.0;

    }
}

fn main() {
    // 広さ（10平方メートル単位）と、駅からの分数（10分単位）
    let data = vec![(vec![2.0, 0.5], 5.5), (vec![3.0, 1.0], 7.0), (vec![4.0, 0.2], 9.8)];
    let mut model = Model { weights: vec![0.0, 0.0], bias: 0.0 };
    for _ in 0..3 {
        model.step(&data, 0.05);
    }
    println!("{:.3} {:.3} {:.3}", model.weights[0], model.weights[1], model.bias);
}
`,
      answer: `struct Model { weights: Vec<f64>, bias: f64 }

impl Model {
    fn predict(&self, inputs: &[f64]) -> f64 {
        self.weights.iter().zip(inputs).map(|(w, x)| w * x).sum::<f64>() + self.bias
    }

    fn step(&mut self, data: &[(Vec<f64>, f64)], rate: f64) {
        let count = data.len() as f64;
        let mut slopes = vec![0.0; self.weights.len()];
        let mut slope_b = 0.0;

        for (inputs, answer) in data {
            let error = self.predict(inputs) - answer;
            for i in 0..slopes.len() {
                slopes[i] += 2.0 * error * inputs[i] / count;
            }
            slope_b += 2.0 * error / count;
        }

        for i in 0..slopes.len() {
            self.weights[i] -= rate * slopes[i];
        }
        self.bias -= rate * slope_b;
    }
}

fn main() {
    // 広さ（10平方メートル単位）と、駅からの分数（10分単位）
    let data = vec![(vec![2.0, 0.5], 5.5), (vec![3.0, 1.0], 7.0), (vec![4.0, 0.2], 9.8)];
    let mut model = Model { weights: vec![0.0, 0.0], bias: 0.0 };
    for _ in 0..3 {
        model.step(&data, 0.05);
    }
    println!("{:.3} {:.3} {:.3}", model.weights[0], model.weights[1], model.bias);
}`,
      explain: '重みが何個になっても、同じプログラムで動きます。`vec![0.0; 個数]` は「0.0 を個数分ならべた `Vec`」です。これが書けたら、もう立派なAIの作り手です。',
      hints: ['`for (inputs, answer) in data` で組を取り出し、`error` を1回だけ計算します。', '中でもう1つ `for i in 0..slopes.len()` を使い、`slopes[i]` に足していきます。', '重みを直すのは、データを全部見終わってからです。'],
      check: { out: true, tests: ['{ let mut m = Model { weights: vec![1.0], bias: 1.0 }; m.step(&vec![(vec![2.0], 1.0)], 0.1); (m.weights, m.bias) } // 手がかりが1つのとき', '{ let mut m = Model { weights: vec![0.0, 0.0, 0.0], bias: 0.0 }; m.step(&vec![(vec![1.0, 0.0, 2.0], 3.0), (vec![0.0, 1.0, 1.0], 1.0)], 0.1); (m.weights, m.bias) } // 手がかりが3つのとき'] },
      wrong: [`struct Model { weights: Vec<f64>, bias: f64 }
impl Model {
    fn predict(&self, inputs: &[f64]) -> f64 {
        self.weights.iter().zip(inputs).map(|(w, x)| w * x).sum::<f64>() + self.bias
    }
    fn step(&mut self, data: &[(Vec<f64>, f64)], rate: f64) {
        let count = data.len() as f64;
        for (inputs, answer) in data {
            let error = self.predict(inputs) - answer;
            for i in 0..self.weights.len() {
                self.weights[i] -= rate * 2.0 * error * inputs[i] / count;
            }
            self.bias -= rate * 2.0 * error / count;
        }
    }
}
fn main() {
    let data = vec![(vec![2.0, 0.5], 5.5), (vec![3.0, 1.0], 7.0), (vec![4.0, 0.2], 9.8)];
    let mut model = Model { weights: vec![0.0, 0.0], bias: 0.0 };
    for _ in 0..3 {
        model.step(&data, 0.05);
    }
    println!("{:.3} {:.3} {:.3}", model.weights[0], model.weights[1], model.bias);
}`],
    },
  ],
  summary: [
    'モデルは「重み × 入力 + バイアス」。学習とは、この数をデータに合わせて直すこと。',
    '「予想する → 差を見る → 差と反対に少しだけ直す」をくり返すのが、勾配降下法。',
    '読むだけなら `&`、書きかえるなら `&mut`。所有権の決まりが、そのまま設計図になる。',
  ],
  links: [
    { href: '/programming/python/regression', label: 'Python：家賃を予測するAIを書く', why: '同じAIを、Python で書いてみる' },
    { href: '/programming/python/network', label: 'Python：小さなニューラルネットを書く', why: '層を重ねた、次の一歩' },
  ],
  next: '23回、おつかれさまでした。所有権のエラーを見ても、もう「どこで、だれが持っているか」を考えて直せるはずです。',
} satisfies Lesson;
