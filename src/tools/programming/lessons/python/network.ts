import type { Lesson } from '../../types';

const XOR = 'x = np.array([[0.0, 0.0], [0.0, 1.0], [1.0, 0.0], [1.0, 1.0]])\ny = np.array([0, 1, 1, 0])\n';
const PARTS = `import numpy as np

class Linear:
    def __init__(self, n_in, n_out, rng):
        self.w = rng.normal(size=(n_in, n_out))
        self.b = np.zeros(n_out)

    def forward(self, x):
        self.x = x
        return x @ self.w + self.b

    def backward(self, g):
        self.dw = self.x.T @ g
        self.db = g.sum(axis=0)
        return g @ self.w.T

class ReLU:
    def forward(self, x):
        self.mask = x > 0
        return x * self.mask

    def backward(self, g):
        return g * self.mask
`;
const TRAIN_HEAD = `${PARTS}
def softmax(x):
    e = np.exp(x - x.max(axis=1, keepdims=True))
    return e / e.sum(axis=1, keepdims=True)

${XOR}
rng = np.random.default_rng(0)
layers = [Linear(2, 8, rng), ReLU(), Linear(8, 2, rng)]
lr = 0.5

`;

export default {
  make: '直線では分けられない問題を解く、手作りのニューラルネット',
  lead: [
    '最終回です。層を重ね、間違いを後ろから前へ伝えて、全部の重みを少しずつ直す。ディープラーニングの心臓部を、60行ほどで書き上げます。',
    '解く問題は「2つの入力のうち、**片方だけ**が 1 なら 1」。XOR といって、1本の直線ではどうやっても分けられないことで知られる問題です。',
  ],
  steps: [
    {
      heading: '前に進む：順伝播',
      blocks: [
        '層をクラスにして、`forward` で計算します。このとき、あとで使うために入力を `self.x` に覚えておくのがコツです。',
        { code: `import numpy as np

class Linear:
    def __init__(self, w, b):
        self.w, self.b = w, b

    def forward(self, x):
        self.x = x
        return x @ self.w + self.b

layer = Linear(np.array([[1.0, -1.0], [1.0, -1.0]]), np.array([0.0, 1.0]))
print(layer.forward(np.array([[1.0, 0.0], [1.0, 1.0]])))`, prints: '[[ 1.  0.]\n [ 2. -1.]]' },
        'ReLU も同じ形の部品にします。学習する重みはありませんが、「どこがプラスだったか」を覚えておきます。',
      ],
      exercise: {
        id: 'relu-forward', title: '覚えておく ReLU',
        task: ['クラス `ReLU` の `forward(x)` を書いてください。プラスの場所が `True` の配列を `self.mask` に覚え、プラスはそのまま、それ以外は 0 にした配列を返します。'],
        start: 'import numpy as np\n\nclass ReLU:\n    def forward(self, x):\n        pass\n\nrelu = ReLU()\nprint(relu.forward(np.array([[1.0, -2.0], [0.0, 3.0]])))\nprint(relu.mask)\n',
        answer: 'import numpy as np\n\nclass ReLU:\n    def forward(self, x):\n        self.mask = x > 0\n        return x * self.mask\n\nrelu = ReLU()\nprint(relu.forward(np.array([[1.0, -2.0], [0.0, 3.0]])))\nprint(relu.mask)',
        explain: '`True` は 1、`False` は 0 としてかけ算されるので、`x * self.mask` でプラスだけが残ります。',
        hints: ['`self.mask = x > 0` と覚えます。', '`x * self.mask` を返します。'],
        check: { tests: ['ReLU().forward(np.array([[1.0, -2.0], [0.0, 3.0]]))', '(lambda r: (r.forward(np.array([[1.0, -2.0]])), r.mask)[1])(ReLU())'] },
        wrong: ['import numpy as np\nclass ReLU:\n    def forward(self, x):\n        self.mask = x\n        return np.maximum(0, x)'],
      },
    },
    {
      heading: '後ろに伝える：逆伝播',
      blocks: [
        '`backward(g)` は、「自分の**出力**を動かすと損失がどう変わるか」`g` を受け取り、「自分の**入力**を動かすと損失がどう変わるか」に直して返します。それを1つ前の層が受け取って…と、後ろから前へリレーします。',
        '全結合の層 `x @ w + b` では、次の3つです。',
        { table: { head: ['求めるもの', '式', '形'], rows: [['`w` の傾き', '`x.T @ g`', '`w` と同じ'], ['`b` の傾き', '`g.sum(axis=0)`', '`b` と同じ'], ['前の層に渡す傾き', '`g @ w.T`', '`x` と同じ']] } },
        '覚えにくければ、形から組み立てられます。`w` は (入力, 出力)、`x` は (件数, 入力)、`g` は (件数, 出力)。(入力, 出力) を作れる組み合わせは `x.T @ g` しかありません。',
      ],
      exercise: {
        id: 'linear-backward', title: '全結合の層の逆伝播',
        task: ['`Linear` の `backward(g)` を書いてください。`w` の傾きを `self.dw`、`b` の傾きを `self.db` に覚え、前の層に渡す傾きを返します。'],
        start: `import numpy as np

class Linear:
    def __init__(self, w, b):
        self.w, self.b = w, b

    def forward(self, x):
        self.x = x
        return x @ self.w + self.b

    def backward(self, g):
        pass

layer = Linear(np.array([[1.0, 2.0, 0.0], [0.0, 1.0, -1.0]]), np.zeros(3))
layer.forward(np.array([[1.0, 2.0], [3.0, 4.0]]))
print(layer.backward(np.ones((2, 3))))
print(layer.dw)
print(layer.db)
`,
        answer: `import numpy as np

class Linear:
    def __init__(self, w, b):
        self.w, self.b = w, b

    def forward(self, x):
        self.x = x
        return x @ self.w + self.b

    def backward(self, g):
        self.dw = self.x.T @ g
        self.db = g.sum(axis=0)
        return g @ self.w.T

layer = Linear(np.array([[1.0, 2.0, 0.0], [0.0, 1.0, -1.0]]), np.zeros(3))
layer.forward(np.array([[1.0, 2.0], [3.0, 4.0]]))
print(layer.backward(np.ones((2, 3))))
print(layer.dw)
print(layer.db)`,
        explain: '`forward` で `self.x` を覚えておいたのは、`self.x.T @ g` で使うためです。',
        hints: ['表の3つの式を、そのまま書きます。', '最後に `return g @ self.w.T` です。'],
        check: { tests: [
          '(lambda l: (l.forward(np.array([[1.0, 2.0], [3.0, 4.0]])), l.backward(np.array([[1.0, 0.0], [0.5, -1.0]])))[1])(Linear(np.array([[1.0, 2.0], [0.0, 1.0]]), np.zeros(2)))',
          '(lambda l: (l.forward(np.array([[1.0, 2.0], [3.0, 4.0]])), l.backward(np.array([[1.0, 0.0], [0.5, -1.0]])), l.dw)[2])(Linear(np.array([[1.0, 2.0], [0.0, 1.0]]), np.zeros(2)))',
          '(lambda l: (l.forward(np.array([[1.0, 2.0], [3.0, 4.0]])), l.backward(np.array([[1.0, 0.0], [0.5, -1.0]])), l.db)[2])(Linear(np.array([[1.0, 2.0], [0.0, 1.0]]), np.zeros(2)))',
        ] },
        wrong: [`import numpy as np
class Linear:
    def __init__(self, w, b):
        self.w, self.b = w, b
    def forward(self, x):
        self.x = x
        return x @ self.w + self.b
    def backward(self, g):
        self.dw = self.x.T @ g
        self.db = g.sum(axis=0)
        return g @ self.w`],
      },
    },
    {
      heading: '全部つないで、学習させる',
      blocks: [
        '部品はそろいました。1回の学習は、次の4手です。',
        { steps: [
          '**順伝播**：`h = x` から始めて、`h = layer.forward(h)` を前の層から順に。',
          '**最初の傾き**：前回の「(確率 − one-hot) ÷ 件数」。',
          '**逆伝播**：`g = layer.backward(g)` を、後ろの層から順に。',
          '**更新**：`Linear` の `w` と `b` を、傾きと逆に `lr` 倍だけ動かす。',
        ] },
        '後ろから順に取り出すには `reversed(layers)` を使います。`isinstance(layer, Linear)` は「これは `Linear` の実物か」を調べます。',
      ],
      exercise: {
        id: 'train-xor', title: 'XOR を学習させる',
        task: ['`for` の中に、上の4手を書いてください。2手目の傾きの計算は書いてあります。', '最後に、4つの入力への答えが表示されます。`[0 1 1 0]` になれば、直線では解けない問題を解けています。'],
        start: `${TRAIN_HEAD}for step in range(500):
    h = x
    # 1. 順伝播

    # 2. 最初の傾き
    g = (softmax(h) - np.eye(2)[y]) / len(y)

    # 3. 逆伝播

    # 4. 更新

h = x
for layer in layers:
    h = layer.forward(h)
print(h.argmax(axis=1))
`,
        answer: `${TRAIN_HEAD}for step in range(500):
    h = x
    # 1. 順伝播
    for layer in layers:
        h = layer.forward(h)

    # 2. 最初の傾き
    g = (softmax(h) - np.eye(2)[y]) / len(y)

    # 3. 逆伝播
    for layer in reversed(layers):
        g = layer.backward(g)

    # 4. 更新
    for layer in layers:
        if isinstance(layer, Linear):
            layer.w -= lr * layer.dw
            layer.b -= lr * layer.db

h = x
for layer in layers:
    h = layer.forward(h)
print(h.argmax(axis=1))`,
        explain: 'おめでとうございます。これがディープラーニングの学習のすべてです。PyTorch の `loss.backward()` は3手目を、`optimizer.step()` は4手目を、代わりにしてくれています。',
        hints: ['1手目は `for layer in layers: h = layer.forward(h)` です。', '3手目は `for layer in reversed(layers): g = layer.backward(g)` です。', '4手目は、`Linear` のときだけ `layer.w -= lr * layer.dw` と `layer.b -= lr * layer.db` をします。'],
        check: { out: true, tests: ['h.argmax(axis=1)', 'bool((softmax(h)[np.arange(4), y] > 0.9).all())'] },
        right: [`${TRAIN_HEAD}for step in range(500):
    h = layers[2].forward(layers[1].forward(layers[0].forward(x)))
    g = (softmax(h) - np.eye(2)[y]) / len(y)
    layers[0].backward(layers[1].backward(layers[2].backward(g)))
    for i in (0, 2):
        layers[i].w = layers[i].w - lr * layers[i].dw
        layers[i].b = layers[i].b - lr * layers[i].db

h = x
for layer in layers:
    h = layer.forward(h)
print(h.argmax(axis=1))`],
        wrong: [`${TRAIN_HEAD}for step in range(500):
    h = x
    for layer in layers:
        h = layer.forward(h)
    g = (softmax(h) - np.eye(2)[y]) / len(y)
    for layer in reversed(layers):
        g = layer.backward(g)

h = x
for layer in layers:
    h = layer.forward(h)
print(h.argmax(axis=1))`],
      },
    },
  ],
  practice: [
    {
      id: 'relu-backward', level: 1, title: 'ReLU の逆伝播',
      task: ['`ReLU` の `backward(g)` を書いてください。`forward` でプラスだった場所だけ `g` をそのまま通し、ほかは 0 にします。'],
      start: 'import numpy as np\n\nclass ReLU:\n    def forward(self, x):\n        self.mask = x > 0\n        return x * self.mask\n\n    def backward(self, g):\n        pass\n\nrelu = ReLU()\nrelu.forward(np.array([1.0, -2.0, 3.0]))\nprint(relu.backward(np.array([0.5, 0.5, -1.0])))\n',
      answer: 'import numpy as np\n\nclass ReLU:\n    def forward(self, x):\n        self.mask = x > 0\n        return x * self.mask\n\n    def backward(self, g):\n        return g * self.mask\n\nrelu = ReLU()\nrelu.forward(np.array([1.0, -2.0, 3.0]))\nprint(relu.backward(np.array([0.5, 0.5, -1.0])))',
      explain: '0 にされた入力は、少し動かしても出力が 0 のままなので、傾きは 0。プラスの入力は、動かした分だけ出力も動くので、そのまま通ります。`g` 自身がマイナスでも通すところが、`forward` との違いです。',
      hints: ['見るのは `g` の符号ではなく、覚えておいた `self.mask` です。'],
      check: { tests: ['(lambda r: (r.forward(np.array([1.0, -2.0, 3.0])), r.backward(np.array([0.5, 0.5, -1.0])))[1])(ReLU())', '(lambda r: (r.forward(np.array([-1.0, 4.0])), r.backward(np.array([2.0, -3.0])))[1])(ReLU())'] },
      wrong: ['import numpy as np\nclass ReLU:\n    def forward(self, x):\n        self.mask = x > 0\n        return x * self.mask\n    def backward(self, g):\n        return np.maximum(0, g)'],
    },
    {
      id: 'momentum', level: 2, title: '勢いをつけて進む：モーメンタム',
      task: ['更新のしかたを工夫します。クラス `Momentum` の `update(p, g)` を書いてください。', '勢い `v` は 0 から始まります。更新のたびに `v = 0.9 × v − lr × g` とし、新しいパラメータ `p + v` を返します。`0.9` は `self.mu` に入っています。'],
      start: 'import numpy as np\n\nclass Momentum:\n    def __init__(self, lr=0.1, mu=0.9):\n        self.lr = lr\n        self.mu = mu\n        self.v = 0\n\n    def update(self, p, g):\n        pass\n\nopt = Momentum()\np = np.array([1.0, 2.0])\nfor _ in range(3):\n    p = opt.update(p, np.array([1.0, -1.0]))\n    print(p)\n',
      answer: 'import numpy as np\n\nclass Momentum:\n    def __init__(self, lr=0.1, mu=0.9):\n        self.lr = lr\n        self.mu = mu\n        self.v = 0\n\n    def update(self, p, g):\n        self.v = self.mu * self.v - self.lr * g\n        return p + self.v\n\nopt = Momentum()\np = np.array([1.0, 2.0])\nfor _ in range(3):\n    p = opt.update(p, np.array([1.0, -1.0]))\n    print(p)',
      explain: '同じ向きの傾きが続くと、歩幅がだんだん大きくなります（0.1 → 0.19 → 0.271）。坂を転がるボールのように、浅い谷を抜けやすくなります。',
      hints: ['`self.v` に新しい勢いを入れ直します。', '`return p + self.v` です。'],
      check: { out: true, tests: ['(lambda o: [o.update(0.0, 1.0), o.update(0.0, 1.0)])(Momentum())', 'Momentum(lr=0.5).update(np.array([1.0]), np.array([2.0]))'] },
      wrong: ['import numpy as np\nclass Momentum:\n    def __init__(self, lr=0.1, mu=0.9):\n        self.lr = lr\n        self.mu = mu\n        self.v = 0\n    def update(self, p, g):\n        return p - self.lr * g\nopt = Momentum()\np = np.array([1.0, 2.0])\nfor _ in range(3):\n    p = opt.update(p, np.array([1.0, -1.0]))\n    print(p)'],
    },
    {
      id: 'dropout', level: 3, title: 'わざと休ませる：ドロップアウト',
      task: ['学習中に、一部の数をでたらめに 0 にして、特定の部品に頼りすぎないようにする層 `Dropout` を書きます。', '`forward(x, train)`：`train` が `True` なら、`x` と同じ形の乱数 `self.rng.random(x.shape)` が `self.p` **以上**の場所を `self.mask` として残し、残した分を `1 / (1 - self.p)` 倍して返す。`train` が `False` なら、`x` をそのまま返す。'],
      start: 'import numpy as np\n\nclass Dropout:\n    def __init__(self, p, rng):\n        self.p = p\n        self.rng = rng\n\n    def forward(self, x, train):\n        pass\n\nlayer = Dropout(0.5, np.random.default_rng(1))\nx = np.ones((2, 5))\nprint(layer.forward(x, True))\nprint(layer.forward(x, False))\n',
      answer: 'import numpy as np\n\nclass Dropout:\n    def __init__(self, p, rng):\n        self.p = p\n        self.rng = rng\n\n    def forward(self, x, train):\n        if not train:\n            return x\n        self.mask = self.rng.random(x.shape) >= self.p\n        return x * self.mask / (1 - self.p)\n\nlayer = Dropout(0.5, np.random.default_rng(1))\nx = np.ones((2, 5))\nprint(layer.forward(x, True))\nprint(layer.forward(x, False))',
      explain: '残した分を大きくしておくと、合計の大きさが平均では変わりません。だから、使うとき（`train=False`）は何もしなくてよくなります。PyTorch で `model.train()` と `model.eval()` を切りかえるのは、この層のように学習中だけ動きの違う部品があるからです。',
      hints: ['先に `train` が `False` の場合を返してしまいます。', '`self.rng.random(x.shape) >= self.p` が、残す場所です。'],
      check: { out: true, tests: ['Dropout(0.5, np.random.default_rng(3)).forward(np.ones((3, 4)), True)', 'Dropout(0.2, np.random.default_rng(3)).forward(np.arange(6.0), True)', 'Dropout(0.9, np.random.default_rng(3)).forward(np.arange(6.0), False)'] },
      wrong: ['import numpy as np\nclass Dropout:\n    def __init__(self, p, rng):\n        self.p = p\n        self.rng = rng\n    def forward(self, x, train):\n        if not train:\n            return x\n        self.mask = self.rng.random(x.shape) >= self.p\n        return x * self.mask\nlayer = Dropout(0.5, np.random.default_rng(1))\nx = np.ones((2, 5))\nprint(layer.forward(x, True))\nprint(layer.forward(x, False))'],
    },
  ],
  summary: [
    '順伝播で計算しながら入力を覚え、逆伝播で傾きを後ろから前へ伝えます。',
    '全結合の層の傾きは `x.T @ g`、前の層に渡すのは `g @ w.T`。迷ったら形から組み立てます。',
    'ライブラリの `backward()` と `step()` がしていることを、あなたはもう自分で書けます。',
  ],
  links: [
    { href: '/ai-ds/nn/backpropagation', label: '誤差逆伝播法', why: '傾きのリレーを、式でくわしく' },
    { href: '/backprop', label: '誤差逆伝播シミュレーター', why: '傾きが伝わる様子を動かして見る' },
    { href: '/ai-ds/nn/regularization', label: '正則化', why: 'ドロップアウトと、ほかの過学習の防ぎ方' },
  ],
  next: 'Python のコースはこれで終わりです。データを取り出す側に興味があれば、SQL のコースへ進んでください。',
} satisfies Lesson;
