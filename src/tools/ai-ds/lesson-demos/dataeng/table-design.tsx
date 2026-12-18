import { useState, type CSSProperties } from 'react';
import { DemoCard, DemoMetrics, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import {
  DEPENDENCIES, INSERTS, MEMBERS, MEMBERS_DDL, SLIP, SLIP_COLUMNS, cellText, columnName, dependencyText, insertSql, joinBack, rowsToFix, schema,
  tableName, tryInsert,
  type Cell, type Relation, type Row,
} from './table-design-math';

// dataeng/table-design's demos. normalize (step 3): the order slip as one table, split by its functional dependencies into
// the 2nd normal form (orders, goods, order lines) and the 3rd (customers too), back again, or joined back to check; with the
// number of rows to fix when a name changes. insert-tester (step 5): seven INSERT statements against members' constraints,
// each run on the table as it starts: the row it adds (in the table), or the constraint that refuses it (under the button).

const code: CSSProperties = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '.8rem', lineHeight: 1.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' };
const sqlBox: CSSProperties = { ...code, margin: 0, padding: '.55rem .7rem', border: '1px solid var(--line)', borderRadius: 8, background: 'var(--bg)', color: 'var(--text)', fontSize: '.82rem' };
const th: CSSProperties = { textAlign: 'left', padding: '.2rem .25rem', borderBottom: '1px solid var(--line)', fontWeight: 600, whiteSpace: 'nowrap', verticalAlign: 'bottom' };
const td: CSSProperties = { padding: '.2rem .25rem', borderBottom: '1px solid var(--line)', whiteSpace: 'nowrap' };
const tableStyle: CSSProperties = { borderCollapse: 'collapse', fontSize: '.84rem', fontVariantNumeric: 'tabular-nums' };

const ja = {
  colon: '：', sep: '、', cols: (c: string) => `（${c}）`,
  odate: '（2026 年の月-日）',
  status: [
    '注文の伝票をそのまま1つにした表です（主キーは oid と code の組）。',
    '第2正規形：主キーの一部だけで決まる列（部分関数従属）を、注文・商品の表に分けました。',
    '第3正規形：主キーでない cid を介して決まる cname（推移的関数従属）を、顧客の表に分けました。',
  ],
  title: '関数従属の矢印をたどって、伝票の表を分ける',
  deps: '関数従属', split: '（分けた）',
  splitPartial: '部分関数従属を分ける', splitTransitive: '推移的関数従属を分ける', back: '戻る',
  fixCustomer: '顧客 C1 の名前を直す行', fixProduct: '商品 P1 の名前を直す行',
  legend: '下線は主キー、「→ 表名」はその表の主キーを参照する外部キーです。強調した行が、顧客 C1 の名前を直すときに書き換える行です。',
  closeJoin: '結合した表を閉じる', join: '結合して確かめる',
  joinedAll: 'すべての表を共通の列で結合', original: '元の表',
  same: (n: number) => `元の ${n} 行と同じになりました。分けても情報は失われていません。`,
  differs: '元の表と一致しません。',
  insertTitle: 'INSERT 文を押して、入るか拒まれるかを確かめる',
  ddl: '表の定義',
  refused: '（拒まれたので、行は増えていません）', placeholder: '（入った行はここに出ます）',
  howto: 'ボタンを押すと、最初の1行だけの表に対してその INSERT 文を実行します。結果はボタンのすぐ下に出ます。',
  inserted: (note: string | null) => `1行が入りました（表の緑の行）。${note ?? ''}`,
  rejected: (message: string) => `拒まれました。${message}`,
};
const T: Record<Lang, typeof ja> = {
  ja,
  en: {
    colon: ': ', sep: ', ', cols: c => ` (${c})`,
    odate: ' (month-day in 2026)',
    status: [
      'The order slip as a single table (the primary key is the pair oid and code).',
      'Second normal form: the columns determined by just part of the primary key (partial functional dependencies) were split out into the orders and products tables.',
      'Third normal form: cname, determined through cid, which is not the primary key (a transitive functional dependency), was split out into the customers table.',
    ],
    title: 'Follow the arrows of functional dependency and split the order slip table',
    deps: 'Functional dependencies', split: ' (split out)',
    splitPartial: 'Split out partial dependencies', splitTransitive: 'Split out transitive dependencies', back: 'Back',
    fixCustomer: "Rows to fix for customer C1's name", fixProduct: "Rows to fix for product P1's name",
    legend: 'Underlined columns are the primary key; "→ table" marks a foreign key that refers to that table\'s primary key. The highlighted rows are the ones you rewrite to fix customer C1\'s name.',
    closeJoin: 'Close the joined table', join: 'Join them back to check',
    joinedAll: 'All the tables joined on their common columns', original: 'The original table',
    same: n => `Same as the original ${n} rows. Splitting lost no information.`,
    differs: "Doesn't match the original table.",
    insertTitle: 'Press an INSERT statement and see whether it goes in or is rejected',
    ddl: 'Table definition',
    refused: '(Rejected, so no row was added)', placeholder: '(A row that goes in appears here)',
    howto: 'Pressing a button runs that INSERT statement on the table as it starts, with just its first row. The result appears right under the button.',
    inserted: note => `1 row went in (the green row in the table).${note ? ` ${note}` : ''}`,
    rejected: message => `Rejected. ${message}`,
  },
  zh: {
    colon: '：', sep: '、', cols: c => `（${c}）`,
    odate: '（2026 年的月-日）',
    status: [
      '把订单单据原样做成的 1 张表（主键是 oid 与 code 的组合）。',
      '第 2 范式：把只由主键的一部分决定的列（部分函数依赖）拆到了订单表和商品表中。',
      '第 3 范式：把经由非主键的 cid 决定的 cname（传递函数依赖）拆到了顾客表中。',
    ],
    title: '沿着函数依赖的箭头拆分单据表',
    deps: '函数依赖', split: '（已拆分）',
    splitPartial: '拆分部分函数依赖', splitTransitive: '拆分传递函数依赖', back: '返回',
    fixCustomer: '修改顾客 C1 名字的行数', fixProduct: '修改商品 P1 名字的行数',
    legend: '带下划线的是主键，“→ 表名”是引用该表主键的外键。突出显示的行，是修改顾客 C1 的名字时要改写的行。',
    closeJoin: '关闭连接后的表', join: '连接起来确认',
    joinedAll: '把所有表按共同的列连接', original: '原表',
    same: n => `与原来的 ${n} 行相同。拆分后信息没有丢失。`,
    differs: '与原表不一致。',
    insertTitle: '按下 INSERT 语句，确认能插入还是被拒绝',
    ddl: '表定义',
    refused: '（被拒绝了，所以行没有增加）', placeholder: '（插入的行会显示在这里）',
    howto: '按下按钮，就对只有最初 1 行的表执行该 INSERT 语句。结果显示在按钮正下方。',
    inserted: note => `插入了 1 行（表中绿色的行）。${note ?? ''}`,
    rejected: message => `被拒绝了。${message}`,
  },
};

const show = (v: Cell) => (v === null ? 'NULL' : typeof v === 'number' ? String(v).replace('-', '−') : v);
// The slip's dates are all in 2026: shown as month-day (04-01), so that the seven columns fit a phone without scrolling.
const showCell = (col: string, v: Cell, lang: Lang) => (col === 'odate' && typeof v === 'string' ? v.slice(5) : show(cellText(v, lang)));

function RelTable({ rel, highlight }: { rel: Relation; highlight?: (row: Row) => boolean }) {
  const lang = useLang(), t = T[lang];
  return <div style={{ display: 'grid', gap: '.2rem', minWidth: 0, maxWidth: '100%' }}>
    <div style={{ fontSize: '.85rem', fontWeight: 700 }}>{tableName(rel.name, lang)}<span style={{ color: 'var(--muted)', fontWeight: 400 }}>{t.cols(rel.columns.join(', '))}</span></div>
    <div style={{ overflowX: 'auto' }}>
      <table style={tableStyle}>
        <thead><tr>{rel.columns.map(c => {
          const fk = rel.fks.find(x => x.col === c);
          return <th key={c} style={th}>
            <span style={rel.key.includes(c) ? { textDecoration: 'underline', textUnderlineOffset: 3 } : undefined}>{c}</span>
            {fk && <span style={{ display: 'block', fontSize: '.72rem', color: 'var(--accent)', fontWeight: 700 }}>→ {tableName(fk.to, lang)}</span>}
          </th>;
        })}</tr></thead>
        <tbody>{rel.rows.map((row, i) => <tr key={i} style={highlight?.(row) ? { color: 'var(--accent)', fontWeight: 700 } : undefined}>
          {rel.columns.map(c => <td key={c} style={td}>{showCell(c, row[c], lang)}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
  </div>;
}

function Normalize() {
  const lang = useLang(), t = T[lang];
  const [stage, setStage] = useState(0);
  const [joined, setJoined] = useState(false);
  const rels = schema(stage);
  const back = joinBack(rels);
  const same = back.length === SLIP.length && back.every((r, i) => SLIP_COLUMNS.every(c => r[c] === SLIP[i][c]));
  const go = (s: number) => { setStage(s); setJoined(false); };
  const status = t.status[Math.min(stage, 2)];
  return (
    <DemoCard title={t.title}>
      <p className={f.readout}>{SLIP_COLUMNS.map(c => `${c}${t.colon}${columnName(c, lang)}${c === 'odate' ? t.odate : ''}`).join(t.sep)}</p>
      <div style={{ display: 'grid', gap: '.15rem' }} aria-label={t.deps}>
        {DEPENDENCIES.map(d => {
          const split = d.splitAt > 0 && stage >= d.splitAt;
          const dt = dependencyText(d, lang);
          return <div key={d.to.join()} className={f.readout} style={{ color: split ? 'var(--success)' : undefined }}>
            <b>{dt.arrow}</b>{t.colon}{dt.what}{split ? t.split : ''}
          </div>;
        })}
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={stage !== 0} onClick={() => go(1)}>{t.splitPartial}</button>
        <button type="button" className={f.button} disabled={stage !== 1} onClick={() => go(2)}>{t.splitTransitive}</button>
        <button type="button" className={f.button} disabled={stage === 0} onClick={() => go(stage - 1)}>{t.back}</button>
      </div>
      <p className={f.status} aria-live="polite">{status}</p>
      <DemoMetrics items={[
        { label: t.fixCustomer, value: String(rowsToFix(rels, 'cname', 'cid', 'C1')), accent: true },
        { label: t.fixProduct, value: String(rowsToFix(rels, 'pname', 'code', 'P1')) },
      ]} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.9rem 1.2rem', alignItems: 'flex-start' }}>
        {rels.map(r => <RelTable key={r.name} rel={r} highlight={row => row.cid === 'C1' && r.columns.includes('cname')} />)}
      </div>
      <p className={f.readout}>{t.legend}</p>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={joined} onClick={() => setJoined(!joined)}>{joined ? t.closeJoin : t.join}</button>
      </div>
      {joined && <>
        <RelTable rel={{ name: rels.length > 1 ? t.joinedAll : t.original, columns: SLIP_COLUMNS, key: [], fks: [], rows: back }} />
        <p className={f.status} data-tone={same ? 'ok' : 'warn'}>{same ? t.same(SLIP.length) : t.differs}</p>
      </>}
    </DemoCard>
  );
}

function InsertTester() {
  const lang = useLang(), t = T[lang];
  const [picked, setPicked] = useState<number | null>(null);
  const outcome = picked === null ? null : tryInsert(INSERTS[picked], MEMBERS, lang);
  const rows = outcome?.ok ? [...MEMBERS, outcome.row] : MEMBERS;
  return (
    <DemoCard title={t.insertTitle}>
      <pre style={sqlBox} aria-label={t.ddl}>{MEMBERS_DDL.replace('(id', '(\n  id').replace(/, (email|age|plan) /g, ',\n  $1 ').replace(/\);$/, '\n);')}</pre>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ ...tableStyle, width: '100%' }}>
          <thead><tr>{['id', 'email', 'age', 'plan'].map(c => <th key={c} style={th}>
            <span style={c === 'id' ? { textDecoration: 'underline', textUnderlineOffset: 3 } : undefined}>{c}</span></th>)}</tr></thead>
          <tbody>{rows.map((m, i) => {
            const added = i >= MEMBERS.length;
            return <tr key={m.id} style={added ? { color: 'var(--success)', fontWeight: 700 } : undefined}>
              {([m.id, m.email, m.age, m.plan] as Cell[]).map((v, k) => <td key={k} style={{ ...td, fontStyle: v === null ? 'italic' : undefined }}>{show(v)}</td>)}
            </tr>;
          })}
          {/* The second row is kept even when nothing was added, so that the buttons below never move under the finger. */}
          {!outcome?.ok && <tr><td colSpan={4} style={{ ...td, color: 'var(--muted)', fontSize: '.8rem' }}>
            {outcome ? t.refused : t.placeholder}</td></tr>}
          </tbody>
        </table>
      </div>
      <p className={f.readout}>{t.howto}</p>
      {/* The result goes right under the button pressed, so that it is in view wherever the button is on a phone. */}
      <div style={{ display: 'grid', gap: '.45rem' }}>
        {INSERTS.map((ins, i) => <div key={i} style={{ display: 'grid', gap: '.3rem' }}>
          <button type="button" className={f.button} aria-pressed={picked === i} onClick={() => setPicked(i)}
            style={{ textAlign: 'left', display: 'grid', gap: '.15rem' }}>
            <span style={{ fontWeight: 700, fontSize: '.88rem' }}>{i + 1}. {ins.label[lang]}</span>
            <span style={code}>{insertSql(ins)}</span>
          </button>
          {picked === i && outcome && <p className={f.status} data-tone={outcome.ok ? 'ok' : 'warn'} role="status">
            {outcome.ok ? t.inserted(outcome.note) : t.rejected(outcome.message)}
          </p>}
        </div>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'normalize': () => <Normalize />,
  'insert-tester': () => <InsertTester />,
};
