// The database of the SQL lessons: the sample shop of the SQL page (../sql/sample.ts, so what is learnt here can be tried on there),
// with a table of reviews, some of them without a score. Beside it, a shop with other rows: an exercise's answer is run on
// both, so that one that fits only the rows on the page does not pass.
import { sampleRows, sampleSql } from '../sql/sample.ts';

const REVIEWS: [number, number, number | null, string | null][] = [
  [1, 1, 5, 'あまくておいしい'], [2, 2, 4, null], [3, 7, null, '次も買います'], [2, 5, 3, 'ふつう'], [5, 3, 5, '箱で買いました'],
  [2, 9, null, null], [1, 6, 4, '香りがいい'], [5, 9, 2, 'とけていた'],
];
const literal = (value: string | number | null) => (value === null ? 'NULL' : typeof value === 'number' ? String(value) : `'${value.replace(/'/g, "''")}'`);
const reviews = (rows: typeof REVIEWS) => `CREATE TABLE reviews (id INTEGER PRIMARY KEY, customer_id INTEGER, product_id INTEGER, score INTEGER, comment TEXT);
INSERT INTO reviews VALUES ${rows.map((row, i) => `(${[i + 1, ...row].map(literal).join(', ')})`).join(', ')};`;

export const SHOP = `${sampleSql('ja')}\n${reviews(REVIEWS)}`;

export const OTHER_SHOP = `CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, category TEXT, price INTEGER);
CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT, city TEXT, joined_on TEXT);
CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER, product_id INTEGER, quantity INTEGER, ordered_on TEXT);
INSERT INTO products VALUES (1, 'りんご', '果物', 160), (2, 'バナナ', '果物', 95), (3, 'みかん', '果物', 200), (4, '牛乳', '飲み物', 100), (5, '緑茶', '飲み物', 150), (6, 'コーヒー', '飲み物', 390), (7, '食パン', 'パン', 185), (8, 'クロワッサン', 'パン', 210), (9, 'チョコレート', 'お菓子', 100), (10, 'ポテトチップス', 'お菓子', 140), (11, 'せんべい', 'お菓子', 250), (12, 'ぶどう', '果物', 480);
INSERT INTO customers VALUES (1, '佐藤', '大阪', '2025-03-31'), (2, '鈴木', '東京', '2025-07-01'), (3, '高橋', '東京', '2025-12-31'), (4, '田中', '福岡', '2026-01-01'), (5, '伊藤', '京都', '2025-06-15'), (6, '渡辺', '東京', '2025-04-20'), (7, '山本', '福岡', '2026-02-11');
INSERT INTO orders VALUES (1, 2, 12, 2, '2026-01-03'), (2, 2, 9, 5, '2026-01-31'), (3, 3, 1, 1, '2026-02-01'), (4, 1, 6, 4, '2026-02-08'), (5, 6, 8, 2, '2026-02-15'), (6, 3, 11, 3, '2026-02-28'), (7, 5, 7, 1, '2026-03-01'), (8, 2, 6, 1, '2026-03-07'), (9, 1, 3, 9, '2026-03-14'), (10, 6, 4, 6, '2026-03-20'), (11, 2, 2, 3, '2026-04-01'), (12, 5, 12, 5, '2026-04-05'), (13, 1, 1, 7, '2026-04-06'), (14, 3, 5, 2, '2026-04-11'), (15, 6, 1, 8, '2026-04-18'), (16, 2, 5, 1, '2026-02-20'), (17, 1, 7, 2, '2026-04-19');
${reviews([[2, 12, 5, '大きい'], [2, 9, null, null], [3, 1, 2, null], [1, 6, 4, 'こい'], [6, 8, null, 'さくさく'], [4, 7, 1, 'かたい'], [1, 3, 3, null]])}`;

const rows = sampleRows('ja');
export const SHOP_TABLES: { name: string; about: string; columns: [string, string][]; rows: (string | number | null)[][] }[] = [
  { name: 'products', about: '商品', columns: [['id', '番号'], ['name', '商品名'], ['category', '種類'], ['price', '値段（円）']], rows: rows.products },
  { name: 'customers', about: 'お客さん', columns: [['id', '番号'], ['name', '名前'], ['city', '街'], ['joined_on', '登録日']], rows: rows.customers },
  { name: 'orders', about: '注文', columns: [['id', '番号'], ['customer_id', '買った人の番号'], ['product_id', '商品の番号'], ['quantity', '個数'], ['ordered_on', '注文日']], rows: rows.orders },
  { name: 'reviews', about: '感想', columns: [['id', '番号'], ['customer_id', '書いた人の番号'], ['product_id', '商品の番号'], ['score', '点数（1〜5）'], ['comment', 'ひとこと']], rows: REVIEWS.map((row, i) => [i + 1, ...row]) },
];
