// The data behind data/data-types' demos (./data-types.tsx), apart so that the tests can check them
// (../../data-types-demo.test.mjs).

// sort-cards: eight cards of a mail-order company's data, sorted by their shape.
export type DataKind = 'structured' | 'semi' | 'unstructured';
export const KINDS: readonly DataKind[] = ['structured', 'semi', 'unstructured'];
export const KIND_LABEL: Record<DataKind, string> = { structured: '構造化', semi: '半構造化', unstructured: '非構造化' };
// The counts under the boxes, in the boxes' order.
export const KIND_COUNT_LABEL: Record<DataKind, string> = {
  structured: 'そのまま集計できる（構造化）',
  semi: '表の形に直せば集計できる（半構造化）',
  unstructured: '数値への変換が要る（非構造化）',
};

// What each box means, under its name (the step has not yet taught the words).
export const KIND_HINT: Record<DataKind, string> = {
  structured: 'そのまま集計できる',
  semi: '表の形に直せば集計できる',
  unstructured: '数値への変換が要る',
};

export interface SortCard { id: string; label: string; kind: DataKind; why: string }
export const SORT_CARDS: readonly SortCard[] = [
  { id: 'orders', label: '注文テーブル（注文ID・商品ID・数量・金額）', kind: 'structured', why: '注文ID・数量・金額などの列と型が、すべての行で決まっている表' },
  { id: 'staff', label: '人事テーブル（社員ID・部署・入社年・基本給）', kind: 'structured', why: '社員ID・部署・入社年・基本給の列が決まった表で、そのまま並べ替えや集計ができる' },
  { id: 'stock', label: '関係データベースの在庫テーブル', kind: 'structured', why: '関係データベースの表は、列と型を先に決めてから行を入れる' },
  { id: 'mail', label: '問い合わせメールの本文', kind: 'unstructured', why: '自由な文章で、どこに何が書かれるかが決まっていない' },
  { id: 'photo', label: '商品の写真', kind: 'unstructured', why: '画素値の並びでも、どの画素が何を表すかは画像ごとに違う' },
  { id: 'voice', label: 'コールセンターの通話音声', kind: 'unstructured', why: '音の波形の数値の並びで、何が話されたかは変換しないと分からない' },
  { id: 'json', label: '商品APIのJSON（商品ごとに項目が違い、入れ子あり）', kind: 'semi', why: 'キーで項目は示されるが、商品ごとに項目が違い入れ子もあるので、列は固定されていない' },
  { id: 'xml', label: 'アプリのXMLログ', kind: 'semi', why: 'タグで項目は区切られているが、表のような決まった列はない' },
];

// The order the cards are shown in at first: fixed (the same on the server and in the browser) and mixed, so that the cards of
// one box do not sit together. "やり直す" shuffles.
export const SORT_FIRST_ORDER = [6, 0, 4, 7, 2, 3, 1, 5];

export type Placement = Partial<Record<string, DataKind>>;

// How many cards sit in their right box, by box; wrong ones are not counted.
export function countCorrect(placed: Placement) {
  const counts: Record<DataKind, number> = { structured: 0, semi: 0, unstructured: 0 };
  for (const card of SORT_CARDS) if (placed[card.id] === card.kind) counts[card.kind] += 1;
  return counts;
}
export const allCorrect = (placed: Placement) => SORT_CARDS.every(card => placed[card.id] === card.kind);

// open-data-check: the three conditions of the national basic guideline on open data.
export interface OpenDataState { reuse: 'any' | 'nonprofit'; format: 'csv' | 'pdf'; fee: 'free' | 'paid' }
export const OPEN_INITIAL: OpenDataState = { reuse: 'nonprofit', format: 'pdf', fee: 'free' };
export const OPEN_PRESETS: readonly { label: string; state: OpenDataState }[] = [
  { label: 'CSVで無償・商用可', state: { reuse: 'any', format: 'csv', fee: 'free' } },
  { label: '有料のCSV', state: { reuse: 'any', format: 'csv', fee: 'paid' } },
  { label: '無償の画像PDF', state: { reuse: 'any', format: 'pdf', fee: 'free' } },
  { label: '非営利のみのCSV', state: { reuse: 'nonprofit', format: 'csv', fee: 'free' } },
];

// The conditions not met, in the switches' order (empty: open data).
export function openDataMissing(s: OpenDataState) {
  const missing: string[] = [];
  if (s.reuse !== 'any') missing.push('営利目的の二次利用ができない');
  if (s.format !== 'csv') missing.push('機械判読に適さない');
  if (s.fee !== 'free') missing.push('無償ではない');
  return missing;
}
