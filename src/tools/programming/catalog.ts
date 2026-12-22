// The courses and their lessons, in order; the lessons themselves are in ./lessons (loaded only by the page that shows one).
// To add a language: a course here, its lessons, its engine in ./engines.ts, and its own check in the tests.
export type CourseId = 'python' | 'sql';
export interface LessonEntry { id: string; title: string; about: string }
export interface Course {
  id: CourseId;
  name: string;
  tagline: string;
  about: string;
  reaches: string; // where it leads
  playground: { href: string; label: string };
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
        lesson('select', '表から取り出す', 'SELECT と FROM'),
        lesson('where', '欲しい行だけにする', 'WHERE'),
        lesson('order', 'ならべて上位を見る', 'ORDER BY・LIMIT・DISTINCT'),
        lesson('calculate', '計算した列を作る', '別名・計算・CASE'),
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
];

// Shown as 準備中.
export const COURSES_PLANNED = [
  { name: 'JavaScript と TypeScript', about: 'Webページを動かす言葉と、型をつけて安全にした言葉' },
  { name: 'Rust', about: '速さと安全さを両立させた言葉' },
] as const;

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
