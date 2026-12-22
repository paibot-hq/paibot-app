// English lessons (/english): six steps from the first words to about the end of high school, each a list of items in the order
// they are learned. Names are Japanese only, as the lessons are; each says what one can do with it (`title`), with the grammar's
// name beside it (`tag`). Display order and stable IDs only: the text is in ./data/<step>/<item>.json, read by ./content.server.ts.
//
// The steps follow the levels the Eiken Foundation publishes for its grades (step 1 is its "early junior high", 2 "middle of
// junior high", 3 "end of junior high", 4 "middle of high school", 5 "upper high school", 6 "end of high school"), as this
// site reads them. The pages do not name that test: its name is a registered trademark whose owner asks for permission first
// (docs/plans/english.md).

export type EnglishItemKind = 'grammar' | 'words' | 'talk' | 'read' | 'write';
export interface EnglishItem { id: string; kind: EnglishItemKind; title: string; tag: string }
export interface EnglishStep { id: string; n: number; title: string; description: string; items: readonly EnglishItem[] }

export const ENGLISH_NAME = '英語';
export const ENGLISH_BASE = '/english';
export const ENGLISH_PROGRESS = 'english';
export const KIND_LABELS: Record<EnglishItemKind, string> = { grammar: '文のしくみ', words: 'ことば', talk: '会話', read: '読む', write: '書く' };

const g = (id: string, title: string, tag: string): EnglishItem => ({ id, kind: 'grammar', title, tag });
const w = (id: string, title: string, tag: string): EnglishItem => ({ id, kind: 'words', title, tag });
const t = (id: string, title: string, tag: string): EnglishItem => ({ id, kind: 'talk', title, tag });
const r = (id: string, title: string, tag: string): EnglishItem => ({ id, kind: 'read', title, tag });
const wr = (id: string, title: string, tag: string): EnglishItem => ({ id, kind: 'write', title, tag });

export const ENGLISH_STEPS: readonly EnglishStep[] = [
  { id: 'step1', n: 1, title: 'はじめの英語', description: '自分のこと、好きなこと、今していることが言えるようになります。', items: [
    g('be-verb', '「わたしは〜です」と言う', 'am / is / are'),
    g('do-verbs', '「〜します」「〜が好き」と言う', 'like / play / have'),
    g('questions', 'たずねる、「ちがう」と言う', 'Are you…? / Do you…? / not'),
    g('third-person', '彼・彼女のふだんを言う', 'likes / plays / does'),
    g('nouns', '1つか、いくつかを言い分ける', 'a / an / -s'),
    g('pronouns', '「わたしの」「彼に」「これ」', 'my / him / this'),
    g('wh-questions', '何・だれ・どこ・いつをたずねる', 'what / who / where / when'),
    g('how-questions', 'いくつ・いくら・どうやってをたずねる', 'how'),
    g('can', 'できること、たのみごと、許可', 'can'),
    g('present-progressive', '今していることを言う', 'be + -ing'),
    g('imperatives', '「〜して」「〜しよう」と言う', 'Open… / Don’t… / Let’s…'),
    g('prepositions', '場所と時をくっつける', 'in / on / at'),
    w('home-words', '家と食べもののことば', '名詞'),
    w('town-words', '学校と町のことば', '名詞'),
    w('action-words', '1日の動きのことば', '動詞'),
    w('feeling-words', '天気・気分・ようすのことば', '形容詞'),
    w('number-words', '数・曜日・月・時こく', '数と日づけ'),
    t('replies', '短い会話で返事をする', 'あいさつと返事'),
  ] },
  { id: 'step2', n: 2, title: '昨日と明日の英語', description: '過去と未来、比べること、理由まで話せるようになります。短い文章も読みます。', items: [
    g('past-regular', '昨日したことを言う', '-ed / did'),
    g('past-irregular', '形が変わる動詞で過去を言う', 'went / had / was'),
    g('past-progressive', '「そのとき〜していた」と言う', 'was + -ing'),
    g('future', 'これからのことを言う', 'will / be going to'),
    g('must-have-to', '「〜しないと」と言う', 'must / have to'),
    g('polite-modals', 'ていねいにたのむ、すすめる', 'may / could / shall / should'),
    g('there-is', '「〜がある」と言う', 'there is / there are'),
    g('comparison', '2つを比べる、いちばんを言う', '-er / -est / more'),
    g('as-as', '「同じくらい」「より好き」と言う', 'as … as / better'),
    g('to-infinitive', '「〜したい」「〜するために」と言う', 'to + 動詞'),
    g('gerund', '「〜すること」を楽しむ', '-ing'),
    g('conjunctions', '文と文をつなぐ', 'when / if / because / that'),
    g('give-and-look', '人に物をあげる、〜に見える', 'give / show / look / become'),
    w('daily-words', '毎日の動詞をふやす', '動詞'),
    w('trip-words', '旅行と買い物のことば', '名詞と形容詞'),
    w('phrases', 'まとまりで覚える言い方', '熟語'),
    t('replies', '電話・道案内・お店の会話', '会話の返事'),
    r('notice', 'お知らせとポスターを読む', '掲示'),
    r('mail', 'メールを読む', 'Eメール'),
    r('story', '短い文章を読む', '説明文'),
  ] },
  { id: 'step3', n: 3, title: 'つながる英語', description: '経験、されたこと、くわしい説明まで1文で言えるようになります。自分の意見も書きます。', items: [
    g('perfect-experience', '「したことがある」「もうした」と言う', 'have + 過去分詞'),
    g('perfect-continuing', '「ずっと〜している」と言う', 'for / since / have been -ing'),
    g('passive', '「〜される」と言う', 'be + 過去分詞'),
    g('it-is-to', '「〜するのは…だ」と言う', 'It is … to / too … to'),
    g('ask-to', '人にしてほしいことを言う', 'want / ask / tell 人 to'),
    g('how-to', '「〜のしかた」「何を〜するか」', 'how to / what to'),
    g('relative-subject', '「〜する人」と説明する', 'who / which / that'),
    g('relative-object', '「わたしが〜した物」と説明する', 'the book I read'),
    g('participles', '1語か2語で名詞を説明する', '-ing / 過去分詞'),
    g('indirect-questions', '質問を文の中に入れる', 'I know where …'),
    g('make-and-call', '「AをBにする」「Bと呼ぶ」', 'make / call / keep'),
    g('comparison-more', '「だんだん」「ほかのどれより」と言う', 'than any other / 比較級 and 比較級'),
    g('tag-questions', '「〜だよね」とたしかめる', 'isn’t it? / Why don’t you…?'),
    w('people-words', '人と気持ちのことば', '名詞・形容詞'),
    w('world-words', '社会と自然のことば', '名詞・動詞'),
    w('phrases-1', '動詞とくっつくまとまり', '熟語 1'),
    w('phrases-2', '文をつなぐまとまり', '熟語 2'),
    t('replies', '気持ちのこもった返事をする', '会話の返事'),
    r('mail', '用件のあるメールを読む', 'Eメール'),
    r('story', '説明文を読む', '説明文'),
    wr('mail-reply', 'メールに返事を書く', 'Eメールの返事'),
    wr('opinion', '意見と理由を2つ書く', '意見文'),
  ] },
];

// The steps still to be made, listed as 準備中.
export const ENGLISH_PLANNED: readonly { n: number; title: string; description: string }[] = [
  { n: 4, title: 'くわしく話す英語', description: '「もし〜なら」、前後の関係、場面の説明を足していきます。' },
  { n: 5, title: '理由を組み立てる英語', description: '身近な社会の話題を読み、要約し、意見を組み立てます。' },
  { n: 6, title: '社会を語る英語', description: '社会の話題の長い文章を読み、自分の考えを筋道立てて書きます。' },
];

export const findStep = (id: string | undefined) => ENGLISH_STEPS.find(step => step.id === id);
export const findItem = (step: string | undefined, item: string | undefined) => findStep(step)?.items.find(entry => entry.id === item);
export const englishPath = (step?: string, item?: string, page?: 'drill' | 'quiz') =>
  [ENGLISH_BASE, step, item, page].filter(Boolean).join('/');
