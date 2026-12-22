import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, MiniTable, Note, ProgramView, Segments, Status, f } from '../kit';
import { BOOKINGS, CHANGES, CONSTRAINTS, MEMBERS, START, TRIES, apply, changeSql, offenders, reception, violated, type Booking, type Change, type Constraint, type Theatre } from './sql-definitions-math';

// databases/sql-definitions' demos. guard (step 2): rows to put into a table whose constraints can be taken off and put back.
// window (step 5): changes to the tables beside a view of them and a copy made once.

const names: Record<Constraint, { label: string; why: string }> = {
  unique: { label: 'UNIQUE（席）', why: '同じ席の予約がもうある' },
  pk: { label: 'PRIMARY KEY（予約番号）', why: '同じ予約番号がもうある' },
  fk: { label: 'REFERENCES（会員）', why: 'その番号の会員はいない' },
  check: { label: 'CHECK（料金）', why: '料金が 0 以上でない' },
  notNull: { label: 'NOT NULL（会員）', why: '会員が空のまま' },
};
const columns = ['id', 'seat', 'member', 'price'];
const cellsOf = (b: Booking) => [b.id, b.seat, b.member ?? 'NULL', b.price];
const small = { fontSize: '.85rem', fontWeight: 600, color: 'var(--muted)' } as const;

function Guard() {
  const [on, setOn] = useState<readonly Constraint[]>(CONSTRAINTS);
  const [table, setTable] = useState<readonly Booking[]>(BOOKINGS);
  const [said, setSaid] = useState<{ text: string; tone?: 'ok' | 'warn' }>({ text: '行を1つ選んで、入れてみてください。' });
  const bad = CONSTRAINTS.map(c => offenders(table, c)), dirty = table.map((_, i) => bad.some(rows => rows[i]));
  const attempt = (row: Booking) => {
    const stops = violated(row, table, on), all = violated(row, table, CONSTRAINTS), say = `(${cellsOf(row).join(', ')})`;
    if (stops.length) { setSaid({ tone: 'ok', text: `${say} は入りません。${stops.map(c => `${names[c].why}ので、${names[c].label.split('（')[0]}`).join('、また')} が止めました。` }); return; }
    setTable([...table, row]);
    setSaid(all.length ? { tone: 'warn', text: `${say} が入ってしまいました。${all.map(c => names[c].why).join('、')}のに、見張る制約がありません。` } : { text: `${say} が入りました。どの約束も守っています。` });
  };
  const toggle = (c: Constraint) => {
    if (on.includes(c)) { setOn(on.filter(x => x !== c)); setSaid({ text: `${names[c].label}を外しました。困った行を、もう一度入れてみてください。` }); return; }
    const rows = offenders(table, c).filter(Boolean).length;
    if (rows) { setSaid({ tone: 'warn', text: `${names[c].label}は付け直せません。違反している行が、もう ${rows}行あるからです。先に行を片付ける必要があります。` }); return; }
    setOn([...on, c]);
    setSaid({ text: `${names[c].label}を付け直しました。` });
  };
  const reset = () => { setOn(CONSTRAINTS); setTable(BOOKINGS); setSaid({ text: '最初の3件に戻しました。' }); };
  return <DemoCard title="困った予約を、入れてみる">
    <span style={small}>入れてみる行</span>
    <div className={f.row}>{TRIES.map(({ name, row }) => <button key={name} type="button" className={f.button} style={{ paddingInline: '.6rem' }} onClick={() => attempt(row)}>{name}</button>)}</div>
    <Status tone={said.tone}>{said.text}</Status>
    <MiniTable compact label="bookings" head={columns} rows={table.map(cellsOf)} tone={row => dirty[row] ? 'bad' : undefined} />
    <Note>会員は {MEMBERS.map(m => `${m.id} ${m.name}`).join('、')} の3人です。</Note>
    <span style={small}>付いている制約（押すと外れる）</span>
    <div className={f.row}>{CONSTRAINTS.map(c => <button key={c} type="button" className={f.button} style={{ paddingInline: '.6rem' }} aria-pressed={on.includes(c)} onClick={() => toggle(c)}>{names[c].label}</button>)}</div>
    <div className={f.row}><button type="button" className={f.button} disabled={table === BOOKINGS && on.length === CONSTRAINTS.length} onClick={reset}>最初に戻す</button></div>
  </DemoCard>;
}

const changeNames: Record<Change, string> = { insert: '予約を足す', seat: '席を変える', rename: '林さんが改姓', cancel: '予約を消す' };
const COPY = reception(START);

function Window() {
  const [noWhere, setNoWhere] = useState(false);
  const [theatre, setTheatre] = useState<Theatre>(START);
  const [last, setLast] = useState<{ sql: string; text: string; tone?: 'ok' | 'warn' } | null>(null);
  const view = reception(theatre);
  const run = (change: Change) => {
    const { theatre: next, changed, error } = apply(theatre, change, noWhere), forgot = noWhere && change !== 'insert';
    setTheatre(next);
    const table = change === 'rename' ? 'members' : 'bookings', did = change === 'insert' ? '足しました' : change === 'cancel' ? '消しました' : '書き換えました';
    setLast({
      sql: changeSql(change, noWhere),
      tone: error ? 'warn' : forgot && changed > 1 ? 'warn' : undefined,
      text: error === 'pk' ? '104番の予約はもうあります。PRIMARY KEY に反するので、エラーになりました。'
        : error === 'unique' ? (forgot ? '全部の席を B2 にしようとして、UNIQUE に反しました。文ごとエラーになり、1行も変わっていません。' : '席 B2 はもう使われています。UNIQUE に反するので、エラーになりました。')
          : changed === 0 ? `${noWhere ? '表に行が無い' : '条件に合う行が無い'}ので、0行でした。エラーにはなりません。`
            : `${table} の ${changed}行を${did}。${forgot && changed > 1 ? 'WHERE が無いので、全部の行が対象です。' : ''}ビューには、すぐ映っています。`,
    });
  };
  const reset = () => { setTheatre(START); setLast(null); };
  return <DemoCard title="元の表を変えると、窓の景色は？">
    <Segments label="WHERE" value={noWhere ? 1 : 0} onChange={value => setNoWhere(value === 1)} options={[{ value: 0, label: 'WHERE を付ける' }, { value: 1, label: 'WHERE を忘れる' }]} />
    <div className={f.row}>{CHANGES.map(change => <button key={change} type="button" className={f.button} style={{ paddingInline: '.6rem' }} onClick={() => run(change)}>{changeNames[change]}</button>)}</div>
    {last && <ProgramView code={last.sql} />}
    <Status tone={last?.tone}>{last?.text ?? 'ボタンを押すと、元の表に SQL を1つ実行します。'}</Status>
    <span style={small}>元の表 bookings（会員：{theatre.members.map(m => `${m.id} ${m.name}`).join('、')}）</span>
    {theatre.bookings.length ? <MiniTable compact label="bookings" head={columns} rows={theatre.bookings.map(cellsOf)} /> : <Note>0行です。</Note>}
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.8rem 1.4rem', alignItems: 'flex-start' }}>
      {[{ name: 'ビュー', rows: view, tone: undefined }, { name: '最初にとった写し', rows: COPY, tone: 'bad' as const }].map(({ name, rows, tone }) => <div key={name} style={{ display: 'grid', gap: '.25rem' }}>
        <span style={small}>{name}</span>
        {rows.length ? <MiniTable compact label={name} head={['seat', 'name']} rows={rows} tone={row => tone && !view.some(now => now[0] === rows[row][0] && now[1] === rows[row][1]) ? tone : undefined} /> : <Note>0行です。</Note>}
      </div>)}
    </div>
    <Note>写しの色の付いた行は、もう元の表と合っていません。</Note>
    <div className={f.row}><button type="button" className={f.button} disabled={!last} onClick={reset}>最初に戻す</button></div>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'guard': Guard,
  'window': Window,
};
