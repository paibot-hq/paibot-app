// The cards of business/use-cases' demos (./use-cases.tsx), apart so that the tests can check them
// (../../use-cases-demo.test.mjs).

// type-sort: twelve cases, two of each of the six types of use.
export const USE_TYPES = ['予測', '検知', '識別', '最適化', '推薦', '自動化'] as const;
export type UseType = (typeof USE_TYPES)[number];
export interface TypeCard { text: string; answer: UseType; output: string }
export const TYPE_CARDS: readonly TypeCard[] = [
  { text: '農家が、気象データから今年の収穫量を見積もる。', answer: '予測', output: '出力は将来の量（収穫量）' },
  { text: '店舗と商品ごとの来週の販売数を見積もって、発注に使う。', answer: '予測', output: '出力は将来の量（来週の販売数）' },
  { text: 'カードの取引から、いつもと違う利用を見つける。', answer: '検知', output: '出力は「いつもと違う」という印（不正の疑いがある取引）' },
  { text: '工場のセンサの値から、いつもと違う動きの設備を見つける。', answer: '検知', output: '出力は「いつもと違う」という印（異常の疑いがある設備）' },
  { text: '製品画像を、良品と不良品に分ける。', answer: '識別', output: '出力は画像の種類（良品か不良品か）' },
  { text: '問い合わせメールを、内容の種類ごとに分ける。', answer: '識別', output: '出力は文章の種類（問い合わせの分類）' },
  { text: 'トラックの台数と荷物の届け先から、最も少ない台数で回れる配車を決める。', answer: '最適化', output: '出力は条件の中で最も良い計画（配車）' },
  { text: '荷物量に合わせて、人員の配置を決める。', answer: '最適化', output: '出力は条件の中で最も良い計画（人員の配置）' },
  { text: '購買履歴から、会員に合う商品を表示する。', answer: '推薦', output: '出力はその会員に合う商品の候補' },
  { text: '動画サービスが、視聴履歴から次に見る作品の候補を並べる。', answer: '推薦', output: '出力はその利用者に合う作品の候補' },
  { text: '毎月決まった形式の請求データを、会計システムへ転記する作業をソフトウェアが代わりに行う。', answer: '自動化', output: '出力は作業そのもの（転記）' },
  { text: '物流倉庫で、決まった手順のピッキング作業をロボットが行う。', answer: '自動化', output: '出力は作業そのもの（ピッキング）' },
];
// The first round's order: the types mixed, no two of a type in a row. "もう一度" shuffles.
export const TYPE_FIRST_ORDER = [0, 4, 2, 6, 8, 10, 3, 1, 5, 9, 7, 11];

// How many of each type were answered right, from the answers given card by card (index → the type chosen).
export function typeScores(answers: Readonly<Record<number, UseType>>) {
  return USE_TYPES.map(type => {
    const cards = TYPE_CARDS.map((card, i) => ({ card, i })).filter(({ card }) => card.answer === type);
    return { type, total: cards.length, right: cards.filter(({ i }) => answers[i] === type).length };
  });
}

// model-sort: six descriptions, one of each business model.
export const MODELS = ['売り切り', 'サブスクリプション', '従量課金・モノのサービス化', 'プラットフォーム', 'シェアリング', 'フリーミアム'] as const;
export type Model = (typeof MODELS)[number];
export interface ModelCard { text: string; answer: Model; data: string }
export const MODEL_CARDS: readonly ModelCard[] = [
  { text: '建設機械にセンサを付けて提供し、稼働した時間に応じて料金を受け取る。', answer: '従量課金・モノのサービス化', data: '稼働データが料金の根拠と保守の計画に使われる。' },
  { text: '動画を月額定額で見放題にする。', answer: 'サブスクリプション', data: '視聴データが、解約を防ぐためのおすすめや作品選びに使われる。' },
  { text: 'フリマアプリで出品者と購入者を仲介し、手数料を受け取る。', answer: 'プラットフォーム', data: '取引のデータが、出品者と購入者の組み合わせや不正の見張りに使われる。' },
  { text: '使っていない自家用車を、空いている時間だけ他人に貸して使ってもらう。', answer: 'シェアリング', data: '空き時間と利用のデータが、貸し手と借り手の組み合わせや料金に使われる。' },
  { text: '基本機能は無料で、高度な機能だけ有料にする。', answer: 'フリーミアム', data: '無料の利用者の使い方のデータが、有料にしたくなる機能の見極めに使われる。' },
  { text: '製品を販売した時点で取引が完了する。', answer: '売り切り', data: '販売で取引が終わるので、データは主に次の製品の企画に使われる。' },
];
export const SHARING_AS_PLATFORM = '貸し借りの場を運営する会社はプラットフォームでもあります。ここで問うているのは、使っていない資産を貸すという稼ぎ方です';

// The note shown before the card's use of data: only for the sharing card answered "platform".
export const modelNote = (card: ModelCard, chosen: Model) =>
  card.answer === 'シェアリング' && chosen === 'プラットフォーム' ? SHARING_AS_PLATFORM : null;

// The indices 0..n−1 shuffled (Fisher-Yates) with `random`.
export function shuffled(n: number, random: () => number) {
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
