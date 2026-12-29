import { useState, type ReactNode } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoMetrics, MiniTable, Note, Segments, Status, f } from '../kit';
import { GRAY, LAYOUTS, NAMES, PHOTOS, SPLIT, WHOLE, bitAt, lettersOf, simplest, type Group } from './logic-math';

// discrete/logic's demos. filter (step 3): two conditions over the four kinds of photo, side by side, to see whether they are the
// same one. kmap (step 6): a Karnaugh map of four letters to fill in; its shortest sum of products, one group at a time.

const options = (conditions: readonly { label: string }[]) => conditions.map(({ label }, value) => ({ value, label }));

// A word that is not broken over two lines in a narrow column.
const Whole = ({ children }: { children: ReactNode }) => <span style={{ whiteSpace: 'nowrap' }}>{children}</span>;
function Filter() {
  const [left, setLeft] = useState(0);
  const [right, setRight] = useState(0);
  const rows = PHOTOS.map(photo => ({ photo, a: WHOLE[left].keeps(photo), b: SPLIT[right].keeps(photo) }));
  const differ = rows.filter(row => row.a !== row.b).map(row => `「${row.photo.name}」`);
  return <DemoCard title="2つの条件は、同じ写真を残すか">
    <Note>条件1：全体を打ち消す</Note>
    <Segments label="条件1" value={left} onChange={setLeft} options={options(WHOLE)} />
    <Note>条件2：それぞれを打ち消してつなぐ</Note>
    <Segments label="条件2" value={right} onChange={setRight} options={options(SPLIT)} />
    <Note>1 は残る写真、0 は残らない写真です。</Note>
    <MiniTable label="写真の種類ごとの結果（1は残る、0は残らない）" head={['写真', <Whole key="1">条件1</Whole>, <Whole key="2">条件2</Whole>, <Whole key="same">比較</Whole>]}
      rows={rows.map(({ photo, a, b }) => [photo.name, a ? '1' : '0', b ? '1' : '0', <Whole key="same">{a === b ? '同じ' : '違う'}</Whole>])}
      tone={(r, column) => column === 0 ? undefined : column === 3 ? (rows[r].a === rows[r].b ? 'ok' : 'bad') : (column === 1 ? rows[r].a : rows[r].b) ? 'on' : undefined} />
    <Status tone={differ.length ? 'warn' : 'ok'}>{differ.length ? `${differ.join('と')}の写真で食い違うので、別の条件です。` : '4通りすべてで一致しました。言い方が違うだけで、同じ条件です。'}</Status>
  </DemoCard>;
}

const Bar = ({ children }: { children: ReactNode }) => <span style={{ textDecoration: 'overline' }}>{children}</span>;
function Product({ group }: { group: Group }) {
  const letters = group.literals.flatMap((literal, i) => literal === null ? [] : [{ name: NAMES[i], literal }]);
  if (letters.length === 0) return <>1</>;
  return <>{letters.map(({ name, literal }, i) => <span key={name}>{i > 0 && '・'}{literal ? name : <Bar>{name}</Bar>}</span>)}</>;
}

const two = (value: number) => `${Math.floor(value / 2)}${value % 2}`;

function KarnaughMap() {
  const [ones, setOnes] = useState<readonly boolean[]>(LAYOUTS[0].ones);
  const [picked, setPicked] = useState(0);
  const groups = simplest(ones), at = Math.min(picked, groups.length - 1), group: Group | undefined = groups[at];
  const count = ones.filter(Boolean).length, layout = LAYOUTS.findIndex(({ ones: cells }) => cells.every((one, cell) => one === ones[cell]));
  const show = (next: readonly boolean[]) => { setOnes(next); setPicked(0); };
  const gone = group ? NAMES.filter((_, i) => group.literals[i] === null) : [];
  const kept = group ? NAMES.flatMap((name, i) => group.literals[i] === null ? [] : [`${name} は ${group.literals[i]}`]) : [];
  const status = !group ? '1 のマスがないので、式は 0 です。マスを押して1を置いてください。'
    : kept.length === 0 ? '全部のマスが1です。どの文字もどちらでもよいので、式は 1 になります。'
      : gone.length === 0 ? `隣に1がなく、1個だけの囲みです。${kept.join('、')}。どの文字も消えません。`
        : `囲んだ${group.cells.length}個では、${kept.join('、')} で共通です。${gone.join(' と ')} は 0 も 1 もあるので消えます。`;
  return <DemoCard title="1を置いて、まとめて囲む">
    <Segments label="置き方の見本" value={layout} onChange={index => show(LAYOUTS[index].ones)} options={options(LAYOUTS)} />
    <table aria-label="カルノー図" style={{ borderCollapse: 'separate', borderSpacing: 3, width: 'fit-content', margin: '0 auto', fontVariantNumeric: 'tabular-nums' }}>
      <thead><tr><th scope="col" className={f.readout}>AB / CD</th>{GRAY.map(cd => <th key={cd} scope="col" className={f.readout}>{two(cd)}</th>)}</tr></thead>
      <tbody>{GRAY.map(ab => <tr key={ab}>
        <th scope="row" className={f.readout}>{two(ab)}</th>
        {GRAY.map(cd => {
          const cell = ab * 4 + cd, inside = group?.cells.includes(cell);
          return <td key={cd} style={{ padding: 0 }}>
            <button type="button" className={f.button} aria-label={`${NAMES.map((name, i) => `${name}＝${bitAt(cell, i)}`).join('、')} のマス、いま ${ones[cell] ? 1 : 0}${inside ? '、選んだ囲みの中' : ''}`}
              style={{ width: 48, padding: 0, fontWeight: ones[cell] ? 700 : 400, ...(ones[cell] ? {} : { color: 'var(--muted)' }), ...(inside && { borderColor: 'var(--success)', background: 'color-mix(in srgb, var(--success) 26%, var(--bg))', boxShadow: 'inset 0 0 0 1px var(--success)' }) }}
              onClick={() => show(ones.map((one, k) => k === cell ? !one : one))}>{ones[cell] ? 1 : 0}</button>
          </td>;
        })}
      </tr>)}</tbody>
    </table>
    <p className={f.readout}><b style={{ fontSize: '1.05rem', lineHeight: 1.9 }}>F ＝ {groups.length === 0 ? '0' : groups.map((g, i) => <span key={i}>{i > 0 && ' ＋ '}<Product group={g} /></span>)}</b></p>
    {groups.length > 1 && <div className={f.row} role="group" aria-label="囲みを選ぶ">
      {groups.map((g, i) => <button key={i} type="button" className={f.button} aria-pressed={i === at} onClick={() => setPicked(i)}><Product group={g} /></button>)}
    </div>}
    <Status>{status}</Status>
    <DemoMetrics items={[
      { label: '1のマスを1つずつ書いた式', value: `${count * NAMES.length} 文字` },
      { label: 'まとめた式', value: `${lettersOf(groups)} 文字`, accent: true },
    ]} />
    <Note>緑が、選んでいる囲みです。端と端もつながっています。最も短い式が何通りかあるときは、そのうちの1つを出します。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'filter': Filter,
  'kmap': KarnaughMap,
};
