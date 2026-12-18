// The cards of business/use-cases' demos (./use-cases.tsx), apart so that the tests can check them
// (../../use-cases-demo.test.mjs).
import type { Lang } from '../lang';

// type-sort: twelve cases, two of each of the six types of use. The types are kept in Japanese as ids; USE_TYPE_TEXT shows them.
export const USE_TYPES = ['予測', '検知', '識別', '最適化', '推薦', '自動化'] as const;
export type UseType = (typeof USE_TYPES)[number];
export const USE_TYPE_TEXT: Record<UseType, Record<Lang, string>> = {
  予測: { ja: '予測', en: 'Prediction', zh: '预测' },
  検知: { ja: '検知', en: 'Detection', zh: '检测' },
  識別: { ja: '識別', en: 'Recognition', zh: '识别' },
  最適化: { ja: '最適化', en: 'Optimization', zh: '优化' },
  推薦: { ja: '推薦', en: 'Recommendation', zh: '推荐' },
  自動化: { ja: '自動化', en: 'Automation', zh: '自动化' },
};
export interface TypeCard { text: Record<Lang, string>; answer: UseType; output: Record<Lang, string> }
export const TYPE_CARDS: readonly TypeCard[] = [
  {
    text: { ja: '農家が、気象データから今年の収穫量を見積もる。', en: "A farmer estimates this year's harvest from weather data.", zh: '农户根据气象数据估算今年的收成。' },
    answer: '予測',
    output: { ja: '出力は将来の量（収穫量）', en: 'The output is a future quantity (the harvest)', zh: '输出是未来的数量（收成）' },
  },
  {
    text: { ja: '店舗と商品ごとの来週の販売数を見積もって、発注に使う。', en: "Estimate next week's sales of each product at each store, and use them for ordering.", zh: '估算各门店各商品下周的销量，用于订货。' },
    answer: '予測',
    output: { ja: '出力は将来の量（来週の販売数）', en: "The output is a future quantity (next week's sales)", zh: '输出是未来的数量（下周的销量）' },
  },
  {
    text: { ja: 'カードの取引から、いつもと違う利用を見つける。', en: 'Find unusual use in card transactions.', zh: '从信用卡交易中找出与平时不同的使用。' },
    answer: '検知',
    output: { ja: '出力は「いつもと違う」という印（不正の疑いがある取引）', en: 'The output is a flag saying "unusual" (transactions suspected of fraud)', zh: '输出是“与平时不同”的标记（疑似欺诈的交易）' },
  },
  {
    text: { ja: '工場のセンサの値から、いつもと違う動きの設備を見つける。', en: 'Find equipment that behaves unusually, from factory sensor readings.', zh: '根据工厂传感器的数值，找出运行与平时不同的设备。' },
    answer: '検知',
    output: { ja: '出力は「いつもと違う」という印（異常の疑いがある設備）', en: 'The output is a flag saying "unusual" (equipment suspected of a fault)', zh: '输出是“与平时不同”的标记（疑似异常的设备）' },
  },
  {
    text: { ja: '製品画像を、良品と不良品に分ける。', en: 'Sort product images into good and defective.', zh: '把产品图像分为良品和不良品。' },
    answer: '識別',
    output: { ja: '出力は画像の種類（良品か不良品か）', en: 'The output is the kind of image (good or defective)', zh: '输出是图像的类别（良品还是不良品）' },
  },
  {
    text: { ja: '問い合わせメールを、内容の種類ごとに分ける。', en: 'Sort inquiry emails by the kind of content.', zh: '把咨询邮件按内容类别分类。' },
    answer: '識別',
    output: { ja: '出力は文章の種類（問い合わせの分類）', en: 'The output is the kind of text (the category of the inquiry)', zh: '输出是文本的类别（咨询的分类）' },
  },
  {
    text: {
      ja: 'トラックの台数と荷物の届け先から、最も少ない台数で回れる配車を決める。',
      en: 'From the number of trucks and the delivery addresses, decide the dispatch plan that covers them with the fewest trucks.',
      zh: '根据卡车数量和货物的送达地址，决定用最少的车辆就能送完的配车方案。',
    },
    answer: '最適化',
    output: { ja: '出力は条件の中で最も良い計画（配車）', en: 'The output is the best plan under the conditions (the dispatch plan)', zh: '输出是约束条件下的最佳计划（配车）' },
  },
  {
    text: { ja: '荷物量に合わせて、人員の配置を決める。', en: 'Decide staff assignments to match the volume of packages.', zh: '根据货物量决定人员配置。' },
    answer: '最適化',
    output: { ja: '出力は条件の中で最も良い計画（人員の配置）', en: 'The output is the best plan under the conditions (the staff assignments)', zh: '输出是约束条件下的最佳计划（人员配置）' },
  },
  {
    text: { ja: '購買履歴から、会員に合う商品を表示する。', en: 'Show products that suit a member, based on their purchase history.', zh: '根据购买记录，展示适合会员的商品。' },
    answer: '推薦',
    output: { ja: '出力はその会員に合う商品の候補', en: 'The output is candidate products that suit that member', zh: '输出是适合该会员的商品候选' },
  },
  {
    text: { ja: '動画サービスが、視聴履歴から次に見る作品の候補を並べる。', en: 'A video service lists candidates for what to watch next, from the viewing history.', zh: '视频服务根据观看记录，列出接下来要看的作品候选。' },
    answer: '推薦',
    output: { ja: '出力はその利用者に合う作品の候補', en: 'The output is candidate titles that suit that user', zh: '输出是适合该用户的作品候选' },
  },
  {
    text: {
      ja: '毎月決まった形式の請求データを、会計システムへ転記する作業をソフトウェアが代わりに行う。',
      en: 'Software takes over the work of copying billing data, in the same format every month, into the accounting system.',
      zh: '由软件代替人工，把每月格式固定的账单数据转录到会计系统中。',
    },
    answer: '自動化',
    output: { ja: '出力は作業そのもの（転記）', en: 'The output is the work itself (the copying)', zh: '输出是作业本身（转录）' },
  },
  {
    text: { ja: '物流倉庫で、決まった手順のピッキング作業をロボットが行う。', en: 'In a logistics warehouse, robots do picking work that follows a fixed procedure.', zh: '在物流仓库中，由机器人完成按固定步骤进行的拣货作业。' },
    answer: '自動化',
    output: { ja: '出力は作業そのもの（ピッキング）', en: 'The output is the work itself (picking)', zh: '输出是作业本身（拣货）' },
  },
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

// model-sort: six descriptions, one of each business model. The models are kept in Japanese as ids; MODEL_TEXT shows them.
export const MODELS = ['売り切り', 'サブスクリプション', '従量課金・モノのサービス化', 'プラットフォーム', 'シェアリング', 'フリーミアム'] as const;
export type Model = (typeof MODELS)[number];
export const MODEL_TEXT: Record<Model, Record<Lang, string>> = {
  売り切り: { ja: '売り切り', en: 'One-time sale', zh: '一次性卖断' },
  サブスクリプション: { ja: 'サブスクリプション', en: 'Subscription', zh: '订阅制' },
  '従量課金・モノのサービス化': { ja: '従量課金・モノのサービス化', en: 'Usage-based pricing / servitization', zh: '按量计费·产品服务化' },
  プラットフォーム: { ja: 'プラットフォーム', en: 'Platform', zh: '平台' },
  シェアリング: { ja: 'シェアリング', en: 'Sharing', zh: '共享' },
  フリーミアム: { ja: 'フリーミアム', en: 'Freemium', zh: '免费增值' },
};
export interface ModelCard { text: Record<Lang, string>; answer: Model; data: Record<Lang, string> }
export const MODEL_CARDS: readonly ModelCard[] = [
  {
    text: {
      ja: '建設機械にセンサを付けて提供し、稼働した時間に応じて料金を受け取る。',
      en: 'Provide construction machines fitted with sensors, and charge according to the hours they run.',
      zh: '为工程机械装上传感器后提供给客户，按运行的时间收取费用。',
    },
    answer: '従量課金・モノのサービス化',
    data: { ja: '稼働データが料金の根拠と保守の計画に使われる。', en: 'The operating data is used as the basis for the charges and to plan maintenance.', zh: '运行数据被用作收费的依据和维护的计划。' },
  },
  {
    text: { ja: '動画を月額定額で見放題にする。', en: 'Offer unlimited videos for a flat monthly fee.', zh: '以每月固定费用无限观看视频。' },
    answer: 'サブスクリプション',
    data: {
      ja: '視聴データが、解約を防ぐためのおすすめや作品選びに使われる。',
      en: 'The viewing data is used for recommendations that prevent cancellations, and for choosing titles.',
      zh: '观看数据被用于防止解约的推荐和作品的选择。',
    },
  },
  {
    text: { ja: 'フリマアプリで出品者と購入者を仲介し、手数料を受け取る。', en: 'A flea-market app connects sellers and buyers, and takes a fee.', zh: '二手交易 App 撮合卖家和买家，收取手续费。' },
    answer: 'プラットフォーム',
    data: {
      ja: '取引のデータが、出品者と購入者の組み合わせや不正の見張りに使われる。',
      en: 'The transaction data is used to match sellers with buyers, and to watch for fraud.',
      zh: '交易数据被用于匹配卖家和买家，以及监控欺诈。',
    },
  },
  {
    text: {
      ja: '使っていない自家用車を、空いている時間だけ他人に貸して使ってもらう。',
      en: "Lend your own car to other people, only for the hours you aren't using it.",
      zh: '把闲置的私家车只在空闲时段借给他人使用。',
    },
    answer: 'シェアリング',
    data: {
      ja: '空き時間と利用のデータが、貸し手と借り手の組み合わせや料金に使われる。',
      en: 'The data on free hours and use is used to match lenders with borrowers, and to set prices.',
      zh: '空闲时间和使用的数据被用于匹配出借方和借用方，以及定价。',
    },
  },
  {
    text: { ja: '基本機能は無料で、高度な機能だけ有料にする。', en: 'Basic features are free; only advanced features cost money.', zh: '基本功能免费，只有高级功能收费。' },
    answer: 'フリーミアム',
    data: {
      ja: '無料の利用者の使い方のデータが、有料にしたくなる機能の見極めに使われる。',
      en: 'The data on how free users use it is used to find the features that make people want to pay.',
      zh: '免费用户使用方式的数据被用于判断哪些功能会让人想付费。',
    },
  },
  {
    text: { ja: '製品を販売した時点で取引が完了する。', en: 'The transaction is complete once the product is sold.', zh: '产品售出时交易即告完成。' },
    answer: '売り切り',
    data: {
      ja: '販売で取引が終わるので、データは主に次の製品の企画に使われる。',
      en: 'The transaction ends with the sale, so the data is used mainly to plan the next product.',
      zh: '交易随售出而结束，所以数据主要用于下一款产品的企划。',
    },
  },
];
export const SHARING_AS_PLATFORM_TEXT: Record<Lang, string> = {
  ja: '貸し借りの場を運営する会社はプラットフォームでもあります。ここで問うているのは、使っていない資産を貸すという稼ぎ方です',
  en: "A company that runs a place for lending and borrowing is also a platform. What's asked here is the way of earning: lending out assets that aren't being used",
  zh: '运营借贷场所的公司也是平台。这里问的是出借闲置资产这种赚钱方式',
};
export const SHARING_AS_PLATFORM = SHARING_AS_PLATFORM_TEXT.ja;

// The note shown before the card's use of data: only for the sharing card answered "platform".
export const modelNote = (card: ModelCard, chosen: Model, lang: Lang = 'ja') =>
  card.answer === 'シェアリング' && chosen === 'プラットフォーム' ? SHARING_AS_PLATFORM_TEXT[lang] : null;

// The indices 0..n−1 shuffled (Fisher-Yates) with `random`.
export function shuffled(n: number, random: () => number) {
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
