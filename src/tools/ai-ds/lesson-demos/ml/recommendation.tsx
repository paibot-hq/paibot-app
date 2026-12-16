import { useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { NEW_USER, NEW_USER_GENRE, addItem, addUser, collaborative, contentBased, declareGenre, hasNewItem, hasNewUser, initialMatrix, type Matrix, type Verdict } from './recommendation-math';

// ml/recommendation's demo. cold-start (step 4): a small rating matrix (U1-U4 × M1-M5, stars 1-5 with blanks, genre tags on the
// films). Tap a blank to see whether user-based collaborative filtering and content-based filtering can give it a score; add a
// new user (U5), a new film (M6, SF) or U5's chosen genre, and see which method still works.

const cell: CSSProperties = { border: '1px solid var(--line)', padding: 0, textAlign: 'center', height: 44, fontVariantNumeric: 'tabular-nums' };
const head: CSSProperties = { ...cell, fontWeight: 700, fontSize: '.85rem', background: 'color-mix(in srgb, var(--accent) 8%, transparent)' };

function Line({ name, v }: { name: string; v: Verdict }) {
  return <span className={f.line}>
    <b>{name}</b>：<span style={{ color: v.ok ? 'var(--success)' : 'var(--error)', fontWeight: 700 }}>{v.ok ? '○ 計算できる' : '× 計算できない'}</span>
    <span className={f.line}>{v.reason}</span>
  </span>;
}

function ColdStart() {
  const [m, setM] = useState<Matrix>(initialMatrix);
  const [picked, setPicked] = useState<{ u: number; i: number } | null>(null);
  const newUser = hasNewUser(m), newItem = hasNewItem(m);
  const u5 = m.users.indexOf(NEW_USER), declared = u5 >= 0 ? m.declared[u5] : null;
  const valid = picked && picked.u < m.users.length && picked.i < m.items.length ? picked : null;

  return (
    <DemoCard title="新規ユーザーや新規アイテムを足して、推薦できる方法を確かめる">
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', minWidth: 300, borderCollapse: 'collapse', tableLayout: 'fixed', fontSize: '.95rem' }}>
          <caption className={f.readout} style={{ textAlign: 'left', captionSide: 'top', paddingBottom: '.3rem' }}>評価行列（★の数。－ は空欄）</caption>
          <thead>
            <tr>
              <td style={head} />
              {m.items.map(name => <th key={name} style={head} scope="col">{name}</th>)}
            </tr>
          </thead>
          <tbody>
            {m.users.map((user, u) => <tr key={user}>
              <th style={head} scope="row">{user}</th>
              {m.ratings[u].map((r, i) => {
                if (r !== null) return <td key={i} style={cell} aria-label={`${user} が ${m.items[i]} に ★${r}`}>★{r}</td>;
                const on = valid?.u === u && valid?.i === i;
                return <td key={i} style={{ ...cell, outline: on ? '2px solid var(--accent)' : undefined, outlineOffset: -2 }}>
                  <button type="button" aria-pressed={on} aria-label={`${user} × ${m.items[i]}（空欄）`} onClick={() => setPicked({ u, i })}
                    style={{ width: '100%', height: '100%', minHeight: 44, border: 0, background: on ? 'color-mix(in srgb, var(--accent) 15%, transparent)' : 'transparent', color: 'var(--accent)', font: 'inherit', cursor: 'pointer' }}>－</button>
                </td>;
              })}
            </tr>)}
          </tbody>
        </table>
      </div>
      <p className={f.readout}>
        <b>ジャンルの札</b>：{m.items.map((name, i) => `${name} ${m.tags[i].join('・')}`).join('／')}
        {u5 >= 0 && <span className={f.line}><b>{NEW_USER} の申告</b>：{declared ?? 'まだありません'}</span>}
      </p>
      <p className={f.readout} aria-live="polite">
        {valid ? <>
          <span className={f.big}>{m.users[valid.u]} × {m.items[valid.i]} の推薦スコア</span>
          <Line name="協調フィルタリング（ユーザーベース）" v={collaborative(m, valid.u, valid.i)} />
          <Line name="コンテンツベース" v={contentBased(m, valid.u, valid.i)} />
        </> : <span className={f.line}>表の空欄（－）をタップすると、その組み合わせに2つの方法で推薦スコアを出せるかを表示します。</span>}
      </p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={newUser} onClick={() => { const next = addUser(m); setM(next); setPicked({ u: next.users.length - 1, i: 0 }); }}>新規ユーザーを追加</button>
        <button type="button" className={f.button} disabled={newItem} onClick={() => { const next = addItem(m); setM(next); setPicked({ u: 0, i: next.items.length - 1 }); }}>新規アイテムを追加</button>
        <button type="button" className={f.button} disabled={!newUser || declared !== null} onClick={() => setM(declareGenre(m))}>{NEW_USER} が好きなジャンルを選ぶ（{NEW_USER_GENRE}）</button>
        <button type="button" className={f.button} onClick={() => { setM(initialMatrix()); setPicked(null); }}>最初に戻す</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'cold-start': () => <ColdStart />,
};
