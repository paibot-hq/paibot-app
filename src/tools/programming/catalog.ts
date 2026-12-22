// The courses and their lessons, in order; the lessons themselves are in ./lessons (loaded only by the page that shows one).
// To add a language: a course here, its lessons, its engine in ./engines.ts, and its own check in the tests.
export type CourseId = 'python' | 'sql' | 'javascript' | 'typescript' | 'rust';
export interface LessonEntry { id: string; title: string; about: string }
export interface Course {
  id: CourseId;
  name: string;
  tagline: string;
  about: string;
  reaches: string; // where it leads
  playground?: { href: string; label: string };
  chapters: { title: string; lessons: LessonEntry[] }[];
}

const lesson = (id: string, title: string, about: string): LessonEntry => ({ id, title, about });

export const COURSES: readonly Course[] = [
  {
    id: 'python', name: 'Python', tagline: '1行目から、小さなAIを自分で書くところまで。',
    about: 'AIやデータ分析でいちばん使われている言語です。計算の1行から始めて、最後は家賃を予測するAIと小さなニューラルネットを自分で書きます。',
    reaches: 'NumPy・pandas・ニューラルネットの実装',
    playground: { href: '/code-runner', label: 'コード実行' },
    chapters: [
      { title: 'はじめの一歩', lessons: [
        lesson('first-line', 'はじめての1行', 'print と計算'),
        lesson('variables', '値に名前をつける', '変数と f文字列'),
        lesson('text', '文字をあつかう', '文字列と型の変換'),
        lesson('decide', '場合で動きを変える', 'if・elif・else'),
        lesson('lists', 'たくさんの値をならべる', 'リスト'),
        lesson('repeat', '同じことをくり返す', 'for'),
        lesson('until', '終わるまでくり返す', 'while と break'),
        lesson('dictionaries', '名前で引ける表を作る', '辞書'),
      ] },
      { title: '自分の道具を作る', lessons: [
        lesson('functions', '自分の命令を作る', '関数と return'),
        lesson('functions-more', '関数を使いこなす', '既定値・複数の戻り値・並べ替えのキー'),
        lesson('comprehensions', '1行でリストを作る', '内包表記'),
        lesson('errors', 'エラーと仲よくなる', '読み方と try'),
        lesson('classes', '部品の設計図を書く', 'クラスとメソッド'),
        lesson('classes-more', 'AIの部品の形を知る', '継承と __call__'),
      ] },
      { title: 'NumPy：数をまとめて計算する', lessons: [
        lesson('arrays', 'まとめて計算する', '配列と要素ごとの計算'),
        lesson('tables', '縦と横のある配列', 'shape・axis・条件での取り出し'),
        lesson('matmul', '層を1行で書く', '行列の積とブロードキャスト'),
      ] },
      { title: 'pandas：表をあつかう', lessons: [
        lesson('dataframe', '表から取り出す', '列・行の絞り込み・並べ替え'),
        lesson('groupby', 'グループごとにまとめる', 'groupby・merge・欠損'),
      ] },
      { title: 'AIを書く', lessons: [
        lesson('regression', '家賃を予測するAIを書く', '線形回帰と勾配降下法'),
        lesson('classification', '確率で答えるAIの部品', 'シグモイド・ソフトマックス・交差エントロピー'),
        lesson('network', '小さなニューラルネットを書く', '順伝播と逆伝播'),
      ] },
    ],
  },
  {
    id: 'sql', name: 'SQL', tagline: 'お店のデータに質問して、答えを取り出す。',
    about: 'データベースからデータを取り出す言葉です。小さなお店の売上を題材に、取り出す・まとめる・つなぐを順に練習し、最後はAIに渡すデータを作ります。',
    reaches: '集計・結合・窓関数・AIの学習データ作り',
    playground: { href: '/sql', label: 'SQL を試す' },
    chapters: [
      { title: '取り出す', lessons: [
        lesson('select', '表から取り出す', 'SELECT・FROM・別名・DISTINCT'),
        lesson('where', '欲しい行だけにする', 'WHERE'),
        lesson('order', 'ならべて上位を見る', 'ORDER BY・LIMIT'),
        lesson('calculate', '計算した列を作る', '計算・CASE'),
        lesson('null', '「空っぽ」のわな', 'NULL'),
      ] },
      { title: 'まとめる', lessons: [
        lesson('aggregate', '全体を1行にまとめる', 'COUNT・SUM・AVG'),
        lesson('group', 'グループごとに数える', 'GROUP BY と HAVING'),
      ] },
      { title: 'つなぐ', lessons: [
        lesson('join', '表と表をつなぐ', 'JOIN'),
        lesson('left-join', 'いない人を見つける', 'LEFT JOIN'),
      ] },
      { title: '使いこなす', lessons: [
        lesson('subquery', '答えを次の質問に使う', 'サブクエリと WITH'),
        lesson('window', '順位と累計を出す', '窓関数'),
        lesson('change', '表を作って書きかえる', 'CREATE・INSERT・UPDATE・DELETE'),
        lesson('features', 'AIに渡す表を作る', '1人1行の特徴量'),
      ] },
    ],
  },
  {
    id: 'javascript', name: 'JavaScript', tagline: 'ボタンが動くページから、AIに質問するページまで。',
    about: 'Webページを動かす言葉です。計算の1行から始めて、押すと変わるページを作り、最後はAIに質問して答えを表示するページを自分で書きます。',
    reaches: 'ページの操作・サーバーとのやりとり・AIチャット',
    playground: { href: '/code-runner', label: 'コード実行' },
    chapters: [
      { title: 'はじめの一歩', lessons: [
        lesson('first-line', 'はじめての1行', 'console.log と計算'),
        lesson('variables', '値に名前をつける', 'const・let・テンプレート文字列'),
        lesson('text', '文字と数をあつかう', '文字列・Number・toFixed'),
        lesson('decide', '場合で動きを変える', 'if・===・&& と ||'),
        lesson('arrays', 'たくさんの値をならべる', '配列'),
        lesson('repeat', '同じことをくり返す', 'for…of と while'),
        lesson('objects', '名前つきでまとめる', 'オブジェクト'),
      ] },
      { title: '関数とデータを使いこなす', lessons: [
        lesson('functions', '自分の命令を作る', '関数とアロー関数'),
        lesson('array-methods', 'くり返しを書かずに済ませる', 'map・filter・find'),
        lesson('sort-reduce', 'ならべて、まとめる', 'sort・reduce'),
        lesson('copy', '取り出しとコピー', '分割代入・スプレッド・?. と ??'),
        lesson('errors', 'エラーと仲よくなる', '読み方と try・throw'),
        lesson('classes', '部品の設計図を書く', 'クラスとクロージャ'),
      ] },
      { title: 'ページを動かす', lessons: [
        lesson('page', 'ページの文字を書きかえる', 'querySelector と textContent'),
        lesson('events', 'ボタンに反応する', 'addEventListener と状態'),
        lesson('input', '入力を受け取る', 'value と input イベント'),
        lesson('render', 'データから一覧を作る', 'createElement と描き直し'),
      ] },
      { title: '待つ、つなぐ', lessons: [
        lesson('async', '待っているあいだも止まらない', 'Promise と async・await'),
        lesson('fetch', 'サーバーからデータをもらう', 'fetch と JSON'),
        lesson('ai-chat', 'AIに質問するページを作る', '会話の記録と送受信'),
      ] },
    ],
  },
  {
    id: 'typescript', name: 'TypeScript', tagline: '動かす前に、まちがいを見つける。',
    about: 'JavaScriptに「型」を足した言葉です。値の種類を書いておくと、動かす前にまちがいを教えてくれます。JavaScriptのコースの続きで、最後はAIの返事を安全に受け取るコードを書きます。',
    reaches: 'ユニオン型・ジェネリクス・外から来たデータの検査',
    playground: { href: '/code-runner', label: 'コード実行' },
    chapters: [
      { title: '型の基本', lessons: [
        lesson('first-types', '値の種類を書く', '型注釈と推論'),
        lesson('functions', '関数に型をつける', '引数・戻り値・省略'),
        lesson('objects', 'データの形に名前をつける', 'type と配列の型'),
        lesson('unions', '「どれか」を型にする', 'リテラル型とユニオン型'),
        lesson('missing', '「ないかもしれない」に備える', 'undefined と絞り込み'),
      ] },
      { title: '型で設計する', lessons: [
        lesson('states', '状態を取りちがえない', '判別できるユニオンと never'),
        lesson('extend', '形を足す、守る', 'interface・readonly・Record'),
        lesson('generics', '中身を決めない型', 'ジェネリクス'),
        lesson('derive', '型から型を作る', 'keyof・typeof・Pick・Partial'),
      ] },
      { title: '外の世界とつなぐ', lessons: [
        lesson('unknown', '外から来たデータを確かめる', 'unknown と型ガード'),
        lesson('promises', '待つ処理に型をつける', 'Promise と Result'),
        lesson('ai-answer', 'AIの返事を安全に受け取る', '検査して、やり直す'),
      ] },
    ],
  },
  {
    id: 'rust', name: 'Rust', tagline: '「持ち主」を知って、速くて壊れないプログラムを書く。',
    about: '速さと安全さを両立させた言葉で、AIを動かす道具の中でもよく使われています。いちばんつまずきやすい「所有権」に5回かけてゆっくり進み、最後は文を番号に変える部品と、家賃を予測するAIを自分で書きます。',
    reaches: '所有権と借用・enum と Result・トレイト・AIの部品',
    chapters: [
      { title: 'はじめの一歩', lessons: [
        lesson('first-line', 'はじめてのプログラム', 'fn main と println!'),
        lesson('variables', '値に名前をつける', 'let と mut'),
        lesson('numbers', '数の種類を選ぶ', 'i32・f64・as・あふれ'),
        lesson('decide', '場合で動きを変える', 'if は値になる'),
        lesson('repeat', '同じことをくり返す', 'for・while・loop'),
        lesson('functions', '自分の命令を作る', '引数の型と戻り値'),
      ] },
      { title: '所有権：Rustのいちばん大事な考え方', lessons: [
        lesson('ownership', '値の持ち主は1人だけ', 'ムーブと clone'),
        lesson('pass', '関数に渡すと、持ち主が変わる', '渡す・返す・コピーされる型'),
        lesson('borrow', 'あげずに、貸す', '参照 &'),
        lesson('borrow-mut', '貸して、書きかえてもらう', '&mut と「書く人は1人」'),
        lesson('slices', '一部だけを借りる', '&str と &[T]'),
      ] },
      { title: 'データの形を作る', lessons: [
        lesson('vectors', 'たくさんの値をならべる', 'Vec'),
        lesson('structs', '名前つきでまとめる', 'struct と impl'),
        lesson('enums', '「どれか1つ」を型にする', 'enum と match'),
        lesson('option', '「ないかもしれない」を型にする', 'Option'),
        lesson('result', '失敗を、値として返す', 'Result と ?'),
        lesson('hashmap', '名前で引ける表を作る', 'HashMap'),
      ] },
      { title: '使いこなす', lessons: [
        lesson('iterators', 'くり返しを、つないで書く', 'iter・map・filter・collect'),
        lesson('traits', '「できること」に名前をつける', 'トレイトとジェネリクス'),
        lesson('lifetimes', '借りたものは、いつまで使える？', 'ライフタイム'),
        lesson('threads', '同時に動かしても壊れない', 'スレッド・move・Mutex'),
      ] },
      { title: 'AIの部品を書く', lessons: [
        lesson('tokens', '文を番号の列に変える', 'トークンと語彙'),
        lesson('learn', '家賃を予測するAIを書く', '勾配降下法'),
      ] },
    ],
  },
];

export const PROGRAMMING_NAME = 'プログラミング';
export const PROGRAMMING_BASE = '/programming';
export const PROGRAMMING_PROGRESS = 'programming'; // lib/practice-progress.ts, "<course>/<lesson>/<exercise>"
export const coursePath = (course: string, lesson?: string) => `${PROGRAMMING_BASE}/${course}${lesson ? `/${lesson}` : ''}`;
export const findCourse = (id: string | undefined) => COURSES.find(course => course.id === id) ?? null;
export const lessonsOf = (course: Course) => course.chapters.flatMap(chapter => chapter.lessons);

// Textbook pages and the lessons that write the same thing in code (./links.tsx); each lesson links back in its `links`.
export const TEXTBOOK_LESSONS: Record<string, readonly (readonly [CourseId, string])[]> = {
  '/ai-ds/dataeng/sql-basics': [['sql', 'select'], ['sql', 'where'], ['sql', 'order']],
  '/ai-ds/dataeng/sql-aggregation': [['sql', 'aggregate'], ['sql', 'group']],
  '/ai-ds/dataeng/sql-joins': [['sql', 'join'], ['sql', 'left-join']],
  '/ai-ds/data/features': [['sql', 'features']],
  '/ai-ds/data/preprocessing': [['python', 'groupby']],
  '/ai-ds/linalg/matrices': [['python', 'tables'], ['python', 'matmul']],
  '/ai-ds/info/cross-entropy': [['python', 'classification']],
};
