import type { Lesson } from '../../types';

export default {
  make: '部品をつなげて動かす、ミニ PyTorch',
  lead: [
    'PyTorch でAIを書くとき、最初に出てくるのは `class Net(nn.Module):` という行です。かっこの中は何でしょう。',
    '答えは「もとになる設計図」です。今回は、その仕組みを自分で作って確かめます。',
  ],
  steps: [
    {
      heading: '設計図を引きつぐ',
      blocks: [
        '`class 子(親):` と書くと、親のメソッドをそのまま使えます。これを**継承**といいます。同じ名前で書き直した分だけが変わります。',
        { code: 'class Animal:\n    def __init__(self, name):\n        self.name = name\n\n    def voice(self):\n        return "..."\n\n    def greet(self):\n        return f"{self.name}「{self.voice()}」"\n\nclass Cat(Animal):\n    def voice(self):\n        return "ニャー"\n\nprint(Animal("なぞ").greet())\nprint(Cat("タマ").greet())', prints: 'なぞ「...」\nタマ「ニャー」' },
        '`Cat` には `__init__` も `greet` も書いていませんが、親のものが使われます。親の `greet` が呼ぶ `self.voice()` は、`Cat` のほうになります。',
      ],
      exercise: {
        id: 'activation', title: '活性化関数の部品',
        task: ['親クラス `Activation` は、リストの1つ1つに `f` を使う `forward` を持っています。これを継承して、次の2つを作ってください。', '`ReLU`：`f(x)` は、プラスならそのまま、それ以外は 0。`LeakyReLU`：`f(x)` は、プラスならそのまま、それ以外は `x * 0.01`。'],
        start: 'class Activation:\n    def f(self, x):\n        return x\n\n    def forward(self, values):\n        return [self.f(v) for v in values]\n\n# ここに2つのクラスを書く\n\n\nprint(ReLU().forward([-2, 3]))\nprint(LeakyReLU().forward([-2, 3]))\n',
        answer: 'class Activation:\n    def f(self, x):\n        return x\n\n    def forward(self, values):\n        return [self.f(v) for v in values]\n\nclass ReLU(Activation):\n    def f(self, x):\n        return max(0, x)\n\nclass LeakyReLU(Activation):\n    def f(self, x):\n        return x if x > 0 else x * 0.01\n\nprint(ReLU().forward([-2, 3]))\nprint(LeakyReLU().forward([-2, 3]))',
        explain: 'くり返しの部分は親に1回だけ書き、違うところだけを子に書きます。直すときも1か所で済みます。',
        hints: ['`class ReLU(Activation):` の中に、`f` だけを書きます。', '`forward` は書かなくても、親のものが使われます。'],
        check: { out: true, tests: ['ReLU().forward([1, -1, 0])', 'LeakyReLU().forward([1, -1, 0])', 'isinstance(ReLU(), Activation)'] },
        wrong: ['class Activation:\n    def f(self, x):\n        return x\n    def forward(self, values):\n        return [self.f(v) for v in values]\nclass ReLU(Activation):\n    pass\nclass LeakyReLU(Activation):\n    def f(self, x):\n        return x if x > 0 else x * 0.01\nprint(ReLU().forward([-2, 3]))\nprint(LeakyReLU().forward([-2, 3]))'],
      },
    },
    {
      heading: '親の準備も忘れずに',
      blocks: [
        '子で `__init__` を書き直すと、親の `__init__` は動かなくなります。`super().__init__( )` で、親の準備を呼び出します。',
        { code: 'class Layer:\n    def __init__(self, name):\n        self.name = name\n\nclass Scale(Layer):\n    def __init__(self, k):\n        super().__init__("拡大")\n        self.k = k\n\ns = Scale(3)\nprint(s.name, s.k)', prints: '拡大 3' },
        'PyTorch のモデルの1行目が必ず `super().__init__()` なのは、このためです。忘れると、部品を覚えておく準備ができず、エラーになります。',
      ],
      exercise: {
        id: 'saving-account', title: '利息のつく口座',
        task: ['`Account` を継承して、`SavingAccount` を作ってください。持ち主 `owner` と利率 `rate` を受け取ります。`owner` と `balance` の準備は、親にまかせます。', '`add_interest( )` は、残高に「残高 × 利率」を足します。'],
        start: 'class Account:\n    def __init__(self, owner):\n        self.owner = owner\n        self.balance = 0\n\n    def deposit(self, amount):\n        self.balance += amount\n\n# ここに SavingAccount を書く\n\n\na = SavingAccount("佐藤", 0.02)\na.deposit(1000)\na.add_interest()\nprint(a.owner, a.balance)\n',
        answer: 'class Account:\n    def __init__(self, owner):\n        self.owner = owner\n        self.balance = 0\n\n    def deposit(self, amount):\n        self.balance += amount\n\nclass SavingAccount(Account):\n    def __init__(self, owner, rate):\n        super().__init__(owner)\n        self.rate = rate\n\n    def add_interest(self):\n        self.balance += self.balance * self.rate\n\na = SavingAccount("佐藤", 0.02)\na.deposit(1000)\na.add_interest()\nprint(a.owner, a.balance)',
        explain: '`super().__init__(owner)` で親が `owner` と `balance` を用意し、子は自分だけの `rate` を足します。',
        hints: ['`def __init__(self, owner, rate):` の1行目で `super().__init__(owner)` を呼びます。', '`add_interest` は `self.balance += self.balance * self.rate` です。'],
        check: { out: true, tests: ['SavingAccount("a", 0.1).balance', '(lambda a: [a.deposit(200), a.add_interest(), a.balance][2])(SavingAccount("a", 0.5))'] },
        wrong: ['class Account:\n    def __init__(self, owner):\n        self.owner = owner\n        self.balance = 0\n    def deposit(self, amount):\n        self.balance += amount\nclass SavingAccount(Account):\n    def __init__(self, owner, rate):\n        self.owner = owner\n        self.rate = rate\n    def add_interest(self):\n        self.balance += self.balance * self.rate\na = SavingAccount("佐藤", 0.02)\na.deposit(1000)'],
      },
    },
    {
      heading: '実物を、関数のように呼ぶ',
      blocks: [
        '`__call__` というメソッドを書くと、実物に `( )` をつけて呼び出せるようになります。',
        { code: 'class Module:\n    def __call__(self, x):\n        return self.forward(x)\n\nclass Double(Module):\n    def forward(self, x):\n        return x * 2\n\nlayer = Double()\nprint(layer(5))', prints: '10' },
        'PyTorch では `forward` を書いておき、使うときは `model(x)` と呼びます。`model.forward(x)` と書かないのは、`__call__` の中で、ほかの大事な仕事もまとめてしているからです。',
        'これで部品がそろいました。最後に、部品を順につなぐ `Sequential` を作ります。',
      ],
      exercise: {
        id: 'sequential', title: '部品を順につなぐ',
        task: ['`Module` を継承した `Sequential` を作ってください。部品のリスト `layers` を受け取り、`forward(x)` では、前の部品の結果を次の部品に渡して、最後の結果を返します。', '例では、5 → 2倍して 10 → 3 を引いて 7 になります。'],
        start: 'class Module:\n    def __call__(self, x):\n        return self.forward(x)\n\nclass Double(Module):\n    def forward(self, x):\n        return x * 2\n\nclass Minus(Module):\n    def __init__(self, n):\n        self.n = n\n\n    def forward(self, x):\n        return x - self.n\n\n# ここに Sequential を書く\n\n\nmodel = Sequential([Double(), Minus(3)])\nprint(model(5))\n',
        answer: 'class Module:\n    def __call__(self, x):\n        return self.forward(x)\n\nclass Double(Module):\n    def forward(self, x):\n        return x * 2\n\nclass Minus(Module):\n    def __init__(self, n):\n        self.n = n\n\n    def forward(self, x):\n        return x - self.n\n\nclass Sequential(Module):\n    def __init__(self, layers):\n        self.layers = layers\n\n    def forward(self, x):\n        for layer in self.layers:\n            x = layer(x)\n        return x\n\nmodel = Sequential([Double(), Minus(3)])\nprint(model(5))',
        explain: '`x = layer(x)` のくり返しが、「層を重ねる」の正体です。`Sequential` 自身も `Module` なので、`Sequential` の中に `Sequential` を入れることもできます。',
        hints: ['`__init__` で `self.layers = layers` と覚えます。', '`for layer in self.layers:` の中で `x = layer(x)` とします。'],
        check: { out: true, tests: ['Sequential([Double(), Minus(3)])(5)', 'Sequential([])(4)', 'Sequential([Minus(1), Sequential([Double(), Double()])])(3)'] },
        wrong: ['class Module:\n    def __call__(self, x):\n        return self.forward(x)\nclass Double(Module):\n    def forward(self, x):\n        return x * 2\nclass Minus(Module):\n    def __init__(self, n):\n        self.n = n\n    def forward(self, x):\n        return x - self.n\nclass Sequential(Module):\n    def __init__(self, layers):\n        self.layers = layers\n    def forward(self, x):\n        for layer in self.layers:\n            y = layer(x)\n        return y\nmodel = Sequential([Double(), Minus(3)])\nprint(model(5))'],
      },
    },
  ],
  practice: [
    {
      id: 'shapes', level: 1, title: '図形の面積をまとめる',
      task: ['`Shape` を継承して、一辺 `a` を受け取る `Square` と、半径 `r` を受け取る `Circle` を作り、それぞれの `area( )` を書いてください。円周率は 3.14 とします。'],
      start: 'class Shape:\n    def area(self):\n        return 0\n\n    def describe(self):\n        return f"面積は{self.area():.1f}"\n\n\nfor shape in [Square(3), Circle(10)]:\n    print(shape.describe())\n',
      answer: 'class Shape:\n    def area(self):\n        return 0\n\n    def describe(self):\n        return f"面積は{self.area():.1f}"\n\nclass Square(Shape):\n    def __init__(self, a):\n        self.a = a\n\n    def area(self):\n        return self.a ** 2\n\nclass Circle(Shape):\n    def __init__(self, r):\n        self.r = r\n\n    def area(self):\n        return 3.14 * self.r ** 2\n\nfor shape in [Square(3), Circle(10)]:\n    print(shape.describe())',
      explain: '呼び出す側は、四角か丸かを気にせず `describe( )` と頼むだけです。これを多態性（ポリモーフィズム）といいます。',
      hints: ['それぞれに `__init__` と `area` を書きます。', '`describe` は親のものが使われます。'],
      check: { out: true, tests: ['Square(2).area()', 'Circle(1).area()', 'Square(2).describe()'] },
      wrong: ['class Shape:\n    def area(self):\n        return 0\n    def describe(self):\n        return f"面積は{self.area():.1f}"\nclass Square(Shape):\n    def __init__(self, a):\n        self.a = a\nclass Circle(Shape):\n    def __init__(self, r):\n        self.r = r\nfor shape in [Square(3), Circle(10)]:\n    print(shape.describe())'],
    },
    {
      id: 'dataset', level: 2, title: 'データの取り出し口',
      task: ['PyTorch の `Dataset` は、`len(d)` で件数、`d[i]` で i 番目を取り出せる部品です。これは `__len__(self)` と `__getitem__(self, i)` を書けば作れます。', '入力のリスト `x` と答えのリスト `y` を受け取り、`d[i]` で `(x[i], y[i])` の組を返すクラス `PairDataset` を作ってください。'],
      start: 'class PairDataset:\n    pass\n\nd = PairDataset([25, 40], [7, 10])\nprint(len(d))\nprint(d[1])\n',
      answer: 'class PairDataset:\n    def __init__(self, x, y):\n        self.x = x\n        self.y = y\n\n    def __len__(self):\n        return len(self.x)\n\n    def __getitem__(self, i):\n        return self.x[i], self.y[i]\n\nd = PairDataset([25, 40], [7, 10])\nprint(len(d))\nprint(d[1])',
      explain: '`len(d)` は `d.__len__()` を、`d[1]` は `d.__getitem__(1)` を呼び出します。前後に `__` がつくメソッドは、このように決まった書き方と結びついています。',
      hints: ['`__len__` は件数、`__getitem__` は組を返します。', '`return self.x[i], self.y[i]` です。'],
      check: { out: true, tests: ['len(PairDataset([1, 2, 3], [4, 5, 6]))', 'PairDataset([1, 2, 3], [4, 5, 6])[2]'] },
      wrong: ['class PairDataset:\n    def __init__(self, x, y):\n        self.x = x\n        self.y = y\n    def __len__(self):\n        return len(self.x)\n    def __getitem__(self, i):\n        return self.x[i]\nd = PairDataset([25, 40], [7, 10])\nprint(len(d))\nprint(d[1])'],
    },
    {
      id: 'dataloader', level: 3, title: '少しずつ取り出す',
      task: ['データを `size` 件ずつの小分け（ミニバッチ）にして返す関数 `batches` を作ってください。最後の余りも、短いまま返します。', '`batches([1, 2, 3, 4, 5], 2)` は `[[1, 2], [3, 4], [5]]` です。`data` には、`len( )` と `[i]` だけを使います。スライスは使えないとします（上の `PairDataset` のような部品でも動くように、という意味です）。'],
      start: 'def batches(data, size):\n    pass\n\nprint(batches([1, 2, 3, 4, 5], 2))\n',
      answer: 'def batches(data, size):\n    result = []\n    batch = []\n    for i in range(len(data)):\n        batch.append(data[i])\n        if len(batch) == size:\n            result.append(batch)\n            batch = []\n    if batch:\n        result.append(batch)\n    return result\n\nprint(batches([1, 2, 3, 4, 5], 2))',
      explain: '`if batch:` は「空でなければ」という意味です。これを書かないと、最後の半端な分が捨てられます。PyTorch の `DataLoader` も、この小分けをしてくれる部品です。',
      hints: ['ためる入れ物 `batch` を用意し、`size` 件になったら結果に足して空にします。', '最後に `batch` に残っているものを忘れずに。'],
      check: { out: true, tests: ['batches([1, 2, 3, 4, 5], 2)', 'batches([1, 2, 3, 4], 2)', 'batches([], 3)', 'batches([1], 5)'] },
      right: ['def batches(data, size):\n    return [[data[i] for i in range(s, min(s + size, len(data)))] for s in range(0, len(data), size)]\nprint(batches([1, 2, 3, 4, 5], 2))'],
      wrong: ['def batches(data, size):\n    result = []\n    batch = []\n    for i in range(len(data)):\n        batch.append(data[i])\n        if len(batch) == size:\n            result.append(batch)\n            batch = []\n    return result\nprint(batches([1, 2, 3, 4, 5], 2))'],
    },
  ],
  summary: [
    '`class 子(親):` で親の設計図を引きつぎ、違うところだけを書きます。',
    '子に `__init__` を書いたら、`super().__init__( )` で親の準備も呼びます。',
    '`__call__` があると `model(x)` と呼べます。層を重ねるとは、結果を次の層に渡し続けることです。',
  ],
  links: [
    { href: '/ai-ds/nn/perceptron', label: 'パーセプトロン', why: 'つなげる部品の中身' },
    { href: '/ai-ds/nn/activations', label: '活性化関数', why: 'ReLU と Leaky ReLU の違い' },
  ],
  next: 'Python の基本はこれで完成です。次回からは、数をまとめて高速に計算する NumPy に進みます。',
} satisfies Lesson;
