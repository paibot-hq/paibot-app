import { useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { NEW_USER, NEW_USER_GENRE, addItem, addUser, collaborative, contentBased, declareGenre, genreText, hasNewItem, hasNewUser, initialMatrix, joinText, type Matrix, type Verdict } from './recommendation-math';

// ml/recommendation's demo. cold-start (step 4): a small rating matrix (U1-U4 × M1-M5, stars 1-5 with blanks, genre tags on the
// films). Tap a blank to see whether user-based collaborative filtering and content-based filtering can give it a score; add a
// new user (U5), a new film (M6, SF) or U5's chosen genre, and see which method still works.

const cell: CSSProperties = { border: '1px solid var(--line)', padding: 0, textAlign: 'center', height: 44, fontVariantNumeric: 'tabular-nums' };
const head: CSSProperties = { ...cell, fontWeight: 700, fontSize: '.85rem', background: 'color-mix(in srgb, var(--accent) 8%, transparent)' };

const JA = {
  title: '新規ユーザーや新規アイテムを足して、推薦できる方法を確かめる',
  colon: '：', can: '○ 計算できる', cannot: '× 計算できない', dash: '－',
  caption: '評価行列（★の数。－ は空欄）',
  rated: (user: string, item: string, r: number) => `${user} が ${item} に ★${r}`, blank: (user: string, item: string) => `${user} × ${item}（空欄）`,
  tags: 'ジャンルの札', tagSep: '／', declared: (user: string) => `${user} の申告`, none: 'まだありません',
  score: (user: string, item: string) => `${user} × ${item} の推薦スコア`,
  collab: '協調フィルタリング（ユーザーベース）', content: 'コンテンツベース',
  hint: '表の空欄（－）をタップすると、その組み合わせに2つの方法で推薦スコアを出せるかを表示します。',
  addUser: '新規ユーザーを追加', addItem: '新規アイテムを追加',
  choose: (user: string, genre: string) => `${user} が好きなジャンルを選ぶ（${genre}）`, reset: '最初に戻す',
};
const T: Record<Lang, typeof JA> = {
  ja: JA,
  en: {
    title: 'Add a new user or a new item and check which methods can still recommend',
    colon: ': ', can: '○ Can compute', cannot: '× Can\'t compute', dash: '–',
    caption: 'Rating matrix (number of ★; – is a blank)',
    rated: (user: string, item: string, r: number) => `${user} gave ${item} ★${r}`, blank: (user: string, item: string) => `${user} × ${item} (blank)`,
    tags: 'Genre tags', tagSep: ' / ', declared: (user: string) => `${user}'s stated genre`, none: 'None yet',
    score: (user: string, item: string) => `Recommendation score for ${user} × ${item}`,
    collab: 'Collaborative filtering (user-based)', content: 'Content-based',
    hint: 'Tap a blank (–) in the table to see whether the 2 methods can give that pair a recommendation score.',
    addUser: 'Add a new user', addItem: 'Add a new item',
    choose: (user: string, genre: string) => `${user} picks a favorite genre (${genre})`, reset: 'Reset',
  },
  zh: {
    title: '添加新用户或新物品，确认哪种方法能做出推荐',
    colon: '：', can: '○ 能计算', cannot: '× 无法计算', dash: '－',
    caption: '评分矩阵（★ 的个数。－ 为空白）',
    rated: (user: string, item: string, r: number) => `${user} 给 ${item} ★${r}`, blank: (user: string, item: string) => `${user} × ${item}（空白）`,
    tags: '类型标签', tagSep: '／', declared: (user: string) => `${user} 的申报`, none: '还没有',
    score: (user: string, item: string) => `${user} × ${item} 的推荐分数`,
    collab: '协同过滤（基于用户）', content: '基于内容',
    hint: '点按表中的空白（－），就会显示能否用 2 种方法为这个组合算出推荐分数。',
    addUser: '添加新用户', addItem: '添加新物品',
    choose: (user: string, genre: string) => `${user} 选择喜欢的类型（${genre}）`, reset: '恢复初始状态',
  },
};

function Line({ name, v }: { name: string; v: Verdict }) {
  const t = T[useLang()];
  return <span className={f.line}>
    <b>{name}</b>{t.colon}<span style={{ color: v.ok ? 'var(--success)' : 'var(--error)', fontWeight: 700 }}>{v.ok ? t.can : t.cannot}</span>
    <span className={f.line}>{v.reason}</span>
  </span>;
}

function ColdStart() {
  const lang = useLang(), t = T[lang];
  const [m, setM] = useState<Matrix>(initialMatrix);
  const [picked, setPicked] = useState<{ u: number; i: number } | null>(null);
  const newUser = hasNewUser(m), newItem = hasNewItem(m);
  const u5 = m.users.indexOf(NEW_USER), declared = u5 >= 0 ? m.declared[u5] : null;
  const valid = picked && picked.u < m.users.length && picked.i < m.items.length ? picked : null;

  return (
    <DemoCard title={t.title}>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', minWidth: 300, borderCollapse: 'collapse', tableLayout: 'fixed', fontSize: '.95rem' }}>
          <caption className={f.readout} style={{ textAlign: 'left', captionSide: 'top', paddingBottom: '.3rem' }}>{t.caption}</caption>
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
                if (r !== null) return <td key={i} style={cell} aria-label={t.rated(user, m.items[i], r)}>★{r}</td>;
                const on = valid?.u === u && valid?.i === i;
                return <td key={i} style={{ ...cell, outline: on ? '2px solid var(--accent)' : undefined, outlineOffset: -2 }}>
                  <button type="button" aria-pressed={on} aria-label={t.blank(user, m.items[i])} onClick={() => setPicked({ u, i })}
                    style={{ width: '100%', height: '100%', minHeight: 44, border: 0, background: on ? 'color-mix(in srgb, var(--accent) 15%, transparent)' : 'transparent', color: 'var(--accent)', font: 'inherit', cursor: 'pointer' }}>{t.dash}</button>
                </td>;
              })}
            </tr>)}
          </tbody>
        </table>
      </div>
      <p className={f.readout}>
        <b>{t.tags}</b>{t.colon}{m.items.map((name, i) => `${name} ${joinText(m.tags[i].map(g => genreText(g, lang)), lang)}`).join(t.tagSep)}
        {u5 >= 0 && <span className={f.line}><b>{t.declared(NEW_USER)}</b>{t.colon}{declared ? genreText(declared, lang) : t.none}</span>}
      </p>
      <p className={f.readout} aria-live="polite">
        {valid ? <>
          <span className={f.big}>{t.score(m.users[valid.u], m.items[valid.i])}</span>
          <Line name={t.collab} v={collaborative(m, valid.u, valid.i, lang)} />
          <Line name={t.content} v={contentBased(m, valid.u, valid.i, lang)} />
        </> : <span className={f.line}>{t.hint}</span>}
      </p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={newUser} onClick={() => { const next = addUser(m); setM(next); setPicked({ u: next.users.length - 1, i: 0 }); }}>{t.addUser}</button>
        <button type="button" className={f.button} disabled={newItem} onClick={() => { const next = addItem(m); setM(next); setPicked({ u: 0, i: next.items.length - 1 }); }}>{t.addItem}</button>
        <button type="button" className={f.button} disabled={!newUser || declared !== null} onClick={() => setM(declareGenre(m))}>{t.choose(NEW_USER, genreText(NEW_USER_GENRE, lang))}</button>
        <button type="button" className={f.button} onClick={() => { setM(initialMatrix()); setPicked(null); }}>{t.reset}</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'cold-start': () => <ColdStart />,
};
