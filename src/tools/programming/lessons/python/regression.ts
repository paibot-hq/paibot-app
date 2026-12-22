import type { Lesson } from '../../types';

const DATA = 'import numpy as np\n\narea = np.array([18, 22, 25, 30, 34, 40, 45, 52])\nrent = np.array([5.4, 6.0, 7.4, 8.3, 8.4, 10.6, 11.2, 11.9])\n';

export default {
  make: '8部屋のデータから自分で学び、家賃を予測するAI',
  lead: [
    'ライブラリに頼らず、機械学習を最初から最後まで自分で書きます。使うのは、これまでに学んだ道具だけです。',
    '予測の式は「家賃 ＝ `a` × 広さ ＋ `b`」。ちょうどいい `a` と `b` を、データから見つけるのが「学習」です。',
  ],
  steps: [
    {
      heading: '予測して、外れを測る',
      blocks: [
        '家賃のわかっている8部屋があります。まず `a` と `b` を適当に決めて予測し、どれだけ外れたかを平均二乗誤差（MSE）で測ります。',
        { code: `${DATA}\na, b = 0.1, 5\npred = a * area + b\nprint(((pred - rent) ** 2).mean().round(3))\n\na, b = 0.2, 2\npred = a * area + b\nprint(((pred - rent) ** 2).mean().round(3))`, prints: '1.48\n0.158' },
        '2つ目のほうが、誤差が小さい。つまり「より良いAI」です。`a` と `b` を変えて、もっと小さくできるか試してみてください。',
      ],
      exercise: {
        id: 'loss', title: '損失関数',
        task: ['`a` と `b` を受け取り、8部屋についての MSE を返す関数 `loss` を書いてください。`area` と `rent` は、関数の中からそのまま使えます。'],
        start: `${DATA}\ndef loss(a, b):\n    pass\n\nprint(loss(0.1, 5))\nprint(loss(0.2, 2))\n`,
        answer: `${DATA}\ndef loss(a, b):\n    pred = a * area + b\n    return ((pred - rent) ** 2).mean()\n\nprint(loss(0.1, 5))\nprint(loss(0.2, 2))`,
        explain: '学習とは、この関数の値をできるだけ小さくする `a` と `b` を探すことです。「何を小さくしたいか」を決めるので、損失関数と呼ばれます。',
        hints: ['関数の中で `pred` を作り、差の二乗の平均を返します。'],
        check: { tests: ['loss(0.1, 5)', 'loss(0.2, 2)', 'loss(0, 0)'] },
        wrong: [`${DATA}\ndef loss(a, b):\n    pred = a * area + b\n    return ((pred - rent) ** 2).sum()`],
      },
    },
    {
      heading: 'どちらに動かせば減るか',
      blocks: [
        '`a` をほんの少しだけ増やして、損失が増えるか減るかを見れば、動かすべき向きがわかります。この「少し動かしたときの変わり方」が**傾き（勾配）**です。',
        { code: `${DATA}\ndef loss(a, b):\n    return ((a * area + b - rent) ** 2).mean()\n\na, b = 0.1, 2\nh = 0.0001\nprint((loss(a + h, b) - loss(a, b)) / h < 0)`, prints: 'True' },
        '傾きがマイナス、つまり「`a` を増やすと損失が減る」ので、`a` は増やすのが正解です。**傾きと逆の向きに動かす**。これが勾配降下法です。',
        '毎回少し動かして調べなくても、微分を使うと傾きは式で出せます。`d` を「予測 − 正解」とすると、`a` の傾きは `2 * (d * area).mean()`、`b` の傾きは `2 * d.mean()` です。',
      ],
      exercise: {
        id: 'gradient', title: '傾きの式を確かめる',
        task: ['`a` と `b` を受け取り、`a` の傾きと `b` の傾きを**この順で**返す関数 `grad` を、上の式どおりに書いてください。', '実行すると、少し動かして調べた値（数値微分）とならべて表示されます。ほとんど同じなら成功です。`1e-5` は 0.00001 のことです。'],
        start: `${DATA}\ndef loss(a, b):\n    return ((a * area + b - rent) ** 2).mean()\n\ndef grad(a, b):\n    pass\n\nh = 1e-5\nprint("式　　　", grad(0.1, 2))\nprint("数値微分", (loss(0.1 + h, 2) - loss(0.1 - h, 2)) / (2 * h), (loss(0.1, 2 + h) - loss(0.1, 2 - h)) / (2 * h))\n`,
        answer: `${DATA}\ndef loss(a, b):\n    return ((a * area + b - rent) ** 2).mean()\n\ndef grad(a, b):\n    d = a * area + b - rent\n    return 2 * (d * area).mean(), 2 * d.mean()\n\nh = 1e-5\nprint("式　　　", grad(0.1, 2))\nprint("数値微分", (loss(0.1 + h, 2) - loss(0.1 - h, 2)) / (2 * h), (loss(0.1, 2 + h) - loss(0.1, 2 - h)) / (2 * h))`,
        explain: '式で出した傾きが正しいかを、数値微分とくらべて確かめる。これは「勾配確認」といって、自分で微分を書いたときには必ず行う検算です。',
        hints: ['`d = a * area + b - rent` から始めます。', '`return aの傾き, bの傾き` の順です。'],
        check: { tests: ['grad(0.1, 2)', 'grad(0.3, 0)', 'grad(0.2, 2)'] },
        wrong: [`${DATA}\ndef grad(a, b):\n    d = rent - (a * area + b)\n    return 2 * (d * area).mean(), 2 * d.mean()`, `${DATA}\ndef grad(a, b):\n    d = a * area + b - rent\n    return 2 * d.mean(), 2 * (d * area).mean()`],
      },
    },
    {
      heading: '学習させる',
      blocks: [
        'あとは「傾きを調べて、逆向きに少し動かす」をくり返すだけです。動かす幅を決めるのが**学習率** `lr` です。',
        '広さは 18〜52 と大きな数なので、このままだと `a` と `b` の動きやすさが違いすぎます。学習率を大きくすると `a` が行きすぎをくり返して、とんでもない数になり、小さくすると今度は `b` がなかなか進みません。先に標準化して、平均 0・ばらつき 1 にそろえます。',
        { code: `${DATA}\nmean, std = area.mean(), area.std()\nx = (area - mean) / std\nprint(x.round(2))`, prints: '[-1.38 -1.02 -0.75 -0.29  0.07  0.61  1.07  1.7 ]' },
      ],
      exercise: {
        id: 'train', title: 'AIを学習させる',
        task: ['`x`（標準化した広さ）を使い、`a` と `b` を 0 から始めて、100回くり返し更新してください。1回ごとに、次をします。', '1. `d = a * x + b - rent` を計算する。2. `a` から「`lr` × `a` の傾き」を、`b` から「`lr` × `b` の傾き」を引く。', '最後の行が、30m² の部屋の予測を表示します。'],
        start: `${DATA}\nmean, std = area.mean(), area.std()\nx = (area - mean) / std\n\na, b = 0.0, 0.0\nlr = 0.1\nfor step in range(100):\n    pass\n\nnew = (30 - mean) / std\nprint(f"30m2 の予測は {a * new + b:.2f}万円")\n`,
        answer: `${DATA}\nmean, std = area.mean(), area.std()\nx = (area - mean) / std\n\na, b = 0.0, 0.0\nlr = 0.1\nfor step in range(100):\n    d = a * x + b - rent\n    a -= lr * 2 * (d * x).mean()\n    b -= lr * 2 * d.mean()\n\nnew = (30 - mean) / std\nprint(f"30m2 の予測は {a * new + b:.2f}万円")`,
        explain: '予測は 8.00万円。新しい部屋の広さも、学習に使ったデータの平均とばらつきで標準化するのがポイントです。モデルが大きくなっても、ディープラーニングの学習はこの5行と同じ形をしています。',
        hints: ['`d` は `a` と `b` を変える前に1回だけ計算します。', '`a -= lr * 2 * (d * x).mean()` と `b -= lr * 2 * d.mean()` です。'],
        check: { out: true, tests: ['a', 'b'] },
        right: [`${DATA}\nmean, std = area.mean(), area.std()\nx = (area - mean) / std\na, b = 0.0, 0.0\nlr = 0.1\nfor step in range(100):\n    pred = a * x + b\n    ga = (2 * (pred - rent) * x).mean()\n    gb = (2 * (pred - rent)).mean()\n    a, b = a - lr * ga, b - lr * gb\nnew = (30 - mean) / std\nprint(f"30m2 の予測は {a * new + b:.2f}万円")`],
        wrong: [`${DATA}\nmean, std = area.mean(), area.std()\nx = (area - mean) / std\na, b = 0.0, 0.0\nlr = 0.1\nfor step in range(100):\n    d = a * x + b - rent\n    a += lr * 2 * (d * x).mean()\n    b += lr * 2 * d.mean()\nnew = (30 - mean) / std\nprint(f"30m2 の予測は {a * new + b:.2f}万円")`],
      },
    },
  ],
  practice: [
    {
      id: 'history', level: 1, title: '学習の様子を記録する',
      task: ['学習の1回ごとに、**更新する前の**損失（差の二乗の平均）を `history` というリストに足してください。最後に、最初の損失と最後の損失を小数点から下2けたで1行ずつ表示します。'],
      start: 'import numpy as np\n\nx = np.array([-1.0, 0.0, 1.0])\ny = np.array([1.0, 3.0, 5.0])\n\na, b = 0.0, 0.0\nhistory = []\nfor step in range(20):\n    d = a * x + b - y\n    a -= 0.1 * 2 * (d * x).mean()\n    b -= 0.1 * 2 * d.mean()\n\nprint(f"{history[0]:.2f}")\nprint(f"{history[-1]:.2f}")\n',
      answer: 'import numpy as np\n\nx = np.array([-1.0, 0.0, 1.0])\ny = np.array([1.0, 3.0, 5.0])\n\na, b = 0.0, 0.0\nhistory = []\nfor step in range(20):\n    d = a * x + b - y\n    history.append((d ** 2).mean())\n    a -= 0.1 * 2 * (d * x).mean()\n    b -= 0.1 * 2 * d.mean()\n\nprint(f"{history[0]:.2f}")\nprint(f"{history[-1]:.2f}")',
      explain: '損失がなめらかに減っていれば、学習はうまく進んでいます。増えたり暴れたりしたら、まず学習率を疑います。',
      hints: ['`d` を計算したすぐ後に、`history.append(...)` を入れます。', '損失は `(d ** 2).mean()` です。'],
      check: { out: true, tests: ['history'] },
      wrong: ['import numpy as np\nx = np.array([-1.0, 0.0, 1.0])\ny = np.array([1.0, 3.0, 5.0])\na, b = 0.0, 0.0\nhistory = []\nfor step in range(20):\n    d = a * x + b - y\n    history.append(d.mean())\n    a -= 0.1 * 2 * (d * x).mean()\n    b -= 0.1 * 2 * d.mean()\nprint(f"{history[0]:.2f}")\nprint(f"{history[-1]:.2f}")'],
    },
    {
      id: 'class-model', level: 2, title: 'クラスにまとめる',
      task: ['学習と予測を、クラス `LinearRegression` にまとめてください。', '`fit(x, y)`：`self.a` と `self.b` を 0.0 から始め、`self.lr` の学習率で `self.steps` 回更新して、`self` を返す。`predict(x)`：予測の配列を返す。'],
      start: 'import numpy as np\n\nclass LinearRegression:\n    def __init__(self, lr=0.1, steps=200):\n        self.lr = lr\n        self.steps = steps\n\n    def fit(self, x, y):\n        pass\n\n    def predict(self, x):\n        pass\n\nmodel = LinearRegression().fit(np.array([-1.0, 0.0, 1.0]), np.array([1.0, 3.0, 5.0]))\nprint(model.predict(np.array([2.0])).round(2))\n',
      answer: 'import numpy as np\n\nclass LinearRegression:\n    def __init__(self, lr=0.1, steps=200):\n        self.lr = lr\n        self.steps = steps\n\n    def fit(self, x, y):\n        self.a, self.b = 0.0, 0.0\n        for _ in range(self.steps):\n            d = self.predict(x) - y\n            self.a -= self.lr * 2 * (d * x).mean()\n            self.b -= self.lr * 2 * d.mean()\n        return self\n\n    def predict(self, x):\n        return self.a * x + self.b\n\nmodel = LinearRegression().fit(np.array([-1.0, 0.0, 1.0]), np.array([1.0, 3.0, 5.0]))\nprint(model.predict(np.array([2.0])).round(2))',
      explain: 'scikit-learn の `LinearRegression` も、使う側から見れば同じ `fit` と `predict` です。中身を自分で書いたので、もう「魔法の箱」ではありません。',
      hints: ['`fit` の中でも `self.predict(x)` が使えます。', '最後の `return self` を忘れずに。'],
      check: { tests: ['LinearRegression().fit(np.array([-1.0, 0.0, 1.0]), np.array([1.0, 3.0, 5.0])).predict(np.array([2.0]))', 'LinearRegression(steps=1).fit(np.array([-1.0, 1.0]), np.array([0.0, 2.0])).a', 'LinearRegression(lr=0.2, steps=3).fit(np.array([-1.0, 1.0]), np.array([0.0, 2.0])).b'] },
      wrong: ['import numpy as np\nclass LinearRegression:\n    def __init__(self, lr=0.1, steps=200):\n        self.lr = lr\n        self.steps = steps\n    def fit(self, x, y):\n        self.a, self.b = 0.0, 0.0\n        for _ in range(self.steps):\n            d = y - self.predict(x)\n            self.a -= self.lr * 2 * (d * x).mean()\n            self.b -= self.lr * 2 * d.mean()\n        return self\n    def predict(self, x):\n        return self.a * x + self.b'],
    },
    {
      id: 'many-features', level: 3, title: '特徴が何個でも',
      task: ['広さだけでなく、駅からの時間なども使えるようにします。`x` は（件数, 特徴の数）、`w` は（特徴の数,）、予測は `x @ w + b` です。', '`x` `y` `w` `b` を受け取り、MSE に対する `w` の傾きと `b` の傾きをこの順で返す関数 `grad` を、くり返しを使わずに書いてください。', '`w` の傾きは「2 × (`x` の転置 @ 差) ÷ 件数」です。'],
      start: 'import numpy as np\n\ndef grad(x, y, w, b):\n    pass\n\nx = np.array([[1.0, 2.0], [3.0, 4.0], [5.0, 6.0]])\ny = np.array([1.0, 2.0, 3.0])\nprint(grad(x, y, np.zeros(2), 0.0))\n',
      answer: 'import numpy as np\n\ndef grad(x, y, w, b):\n    d = x @ w + b - y\n    return 2 * x.T @ d / len(y), 2 * d.mean()\n\nx = np.array([[1.0, 2.0], [3.0, 4.0], [5.0, 6.0]])\ny = np.array([1.0, 2.0, 3.0])\nprint(grad(x, y, np.zeros(2), 0.0))',
      explain: '形で確かめます。`x.T` は (特徴, 件数)、`d` は (件数,) なので、積は (特徴,)。`w` と同じ形になりました。傾きの形は、必ずもとのパラメータと同じになります。',
      hints: ['`d = x @ w + b - y` の形は (件数,) です。', '`x.T @ d` の形が `w` と同じになることを確かめます。'],
      check: { tests: ['grad(x, y, np.zeros(2), 0.0)', 'grad(x, y, np.array([0.5, -0.5]), 1.0)', 'grad(np.ones((4, 3)), np.arange(4.0), np.ones(3), 0.5)'] },
      right: ['import numpy as np\ndef grad(x, y, w, b):\n    d = x @ w + b - y\n    return (2 * d[:, None] * x).mean(axis=0), 2 * d.mean()\nx = np.array([[1.0, 2.0], [3.0, 4.0], [5.0, 6.0]])\ny = np.array([1.0, 2.0, 3.0])'],
      wrong: ['import numpy as np\ndef grad(x, y, w, b):\n    d = x @ w + b - y\n    return 2 * x.T @ d, 2 * d.sum()\nx = np.array([[1.0, 2.0], [3.0, 4.0], [5.0, 6.0]])\ny = np.array([1.0, 2.0, 3.0])'],
    },
  ],
  summary: [
    '学習は「予測する → 外れを測る → 傾きと逆に少し動かす」のくり返しです。',
    '傾きの式は、少し動かして調べた値とくらべて検算できます。',
    '特徴を標準化すると、学習が進みやすくなります。新しいデータにも同じ物差しを使います。',
  ],
  links: [
    { href: '/workshop/rent', label: '作って学ぶAI「家賃を予測する」', why: '同じ8部屋で、なぜこの式になるのかを図で' },
    { href: '/ai-ds/ml/linear-regression', label: '線形回帰', why: '最小二乗法と、式で一度に解く方法' },
    { href: '/ai-ds/nn/optimizers', label: '最適化手法', why: '勾配降下法を速く安定させる工夫' },
  ],
  next: '次回は「数を当てる」から「種類を当てる」へ。確率で答えるための部品を書きます。',
} satisfies Lesson;
