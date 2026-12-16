import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { ITEMS, allowed, leaves, product, type Kind } from './arrangements-math';

// counting/arrangements's demo. tree (step 0): the tree diagram of the ways to line up r of n people or cards, a branch
// for each choice at each place; with cards, "no 0 in front" greys out the branches that start with 0. Tap a leaf to
// light up the path to it.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
const BADGE = { ja: '動かして体感', en: 'Try it', zh: '动手试试' };
function Card({ lang, title, children }: { lang: Lang; title: string; children: ReactNode }) {
  return <section className={demoStyles.card} aria-label={title}>
    <div className={demoStyles.head}><span className={demoStyles.badge}>{BADGE[lang]}</span><h3>{title}</h3></div>
    {children}
  </section>;
}

const T = {
  title: { ja: '樹形図で並べ方を数える', en: 'Count the arrangements with a tree diagram', zh: '用树状图数排法' },
  people: { ja: '人（A, B, C, D）', en: 'People (A, B, C, D)', zh: '人（A, B, C, D）' },
  cards: { ja: 'カード（0, 1, 2, 3）', en: 'Cards (0, 1, 2, 3)', zh: '卡片（0, 1, 2, 3）' },
  n: { ja: 'もとの数 n', en: 'Things n', zh: '总数 n' },
  r: { ja: '並べる個数 r', en: 'Places r', zh: '排列个数 r' },
  less: (lang: Lang, s: string) => ({ ja: `${s}を1減らす`, en: `Decrease ${s} by 1`, zh: `${s}减 1` })[lang],
  more: (lang: Lang, s: string) => ({ ja: `${s}を1増やす`, en: `Increase ${s} by 1`, zh: `${s}加 1` })[lang],
  noZero: { ja: '0 を先頭に置かない', en: 'No 0 in front', zh: '0 不放在首位' },
  tooMany: {
    ja: '4つから3つ以上を並べる樹形図は枝が 12 をこえるので、ここでは描きません',
    en: 'A tree for 3 or more of 4 has over 12 branches, so it is not drawn here',
    zh: '从 4 个中排 3 个以上的树状图枝杈超过 12 个，这里不画',
  },
  ways: (lang: Lang, k: number) => ({ ja: `${k} 通り`, en: `${k} ways`, zh: `${k} 种` })[lang],
  all: (lang: Lang, k: number) => ({ ja: `並べ方は全部で ${k} 通り`, en: `${k} arrangements in all`, zh: `排法一共有 ${k} 种` })[lang],
  dropped: (lang: Lang, k: number) => ({ ja: `先頭が 0 の ${k} 通りを除きました`, en: `The ${k} starting with 0 are left out`, zh: `去掉了首位是 0 的 ${k} 种` })[lang],
  tap: { ja: '枝の先をタップすると、そこへの道すじが太くなります。', en: 'Tap the end of a branch to light up the path to it.', zh: '点按枝杈的末端，通向它的路径会变粗。' },
};

const W = 360, ROW = 26, X0 = 14;

function Tree() {
  const lang = useLang();
  const [kind, setKind] = useState<Kind>('people');
  const [n, setN] = useState(3);
  const [r, setR] = useState(3);
  const [noZero, setNoZero] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const items = ITEMS[kind];
  const zeroRule = kind === 'cards' && noZero && r > 1;
  const ok = allowed(n, r);
  const all = ok ? leaves(n, r) : [];
  const prod = product(n, r, zeroRule);
  const blocked = (path: number[]) => zeroRule && path[0] === 0;
  const H = Math.max(all.length, 1) * ROW + 12;
  const colW = r === 1 ? 120 : 320 / r;
  const colX = (k: number) => X0 + (k + 1) * colW * 0.72;

  // Each node (a path prefix) sits at the middle of the leaves under it.
  const leafY = (i: number) => 6 + i * ROW + ROW / 2;
  const groups = new Map<string, { path: number[]; depth: number; first: number; last: number }>();
  all.forEach((path, i) => {
    for (let d = 1; d <= r; d++) {
      const key = path.slice(0, d).join(',');
      const g = groups.get(key);
      if (g) g.last = i; else groups.set(key, { path: path.slice(0, d), depth: d, first: i, last: i });
    }
  });
  const nodes = new Map([...groups].map(([key, g]) => [key, { path: g.path, depth: g.depth, y: (leafY(g.first) + leafY(g.last)) / 2 }]));
  const rootY = all.length ? (leafY(0) + leafY(all.length - 1)) / 2 : H / 2;
  const on = (path: number[]) => picked !== null && all[picked].slice(0, path.length).join(',') === path.join(',');
  const leafText = (path: number[]) => path.map(i => items[i]).join(kind === 'cards' && !zeroRule ? '・' : '');

  const step = (set: (v: number) => void, v: number) => { set(v); setPicked(null); };
  const counter = (label: string, value: number, canDown: boolean, canUp: boolean, down: () => void, up: () => void) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: '.4rem' }}>
      <span style={{ minWidth: '7em' }}>{label} = <b>{value}</b></span>
      <button type="button" className={f.button} style={{ minHeight: 44 }} aria-label={T.less(lang, label)} disabled={!canDown} onClick={down}>−</button>
      <button type="button" className={f.button} style={{ minHeight: 44 }} aria-label={T.more(lang, label)} disabled={!canUp} onClick={up}>＋</button>
    </div>
  );
  const nUpBlocked = n < 4 && !allowed(n + 1, r);
  const rUpBlocked = r < n && !allowed(n, r + 1);
  const key = (i: number) => (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPicked(i); } };

  return (
    <Card lang={lang} title={T.title[lang]}>
      <div className={f.row} role="group">
        {(['people', 'cards'] as const).map(k => <button key={k} type="button" className={f.button} aria-pressed={kind === k}
          onClick={() => { setKind(k); setPicked(null); }}>{T[k][lang]}</button>)}
      </div>
      {ok && <div className={f.svgWrap}>
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ maxWidth: W }} role="group" aria-label={T.all(lang, prod.total)}>
          <circle cx={X0} cy={rootY} r={3} className={f.fText} />
          {[...nodes.values()].map(nd => {
            const parent = nd.depth === 1 ? null : nodes.get(nd.path.slice(0, -1).join(','))!;
            const px = nd.depth === 1 ? X0 : colX(nd.depth - 2) + 10, py = parent ? parent.y : rootY;
            const x = colX(nd.depth - 1), gray = blocked(nd.path), hot = on(nd.path) && !gray;
            return <g key={nd.path.join(',')}>
              <line x1={px} y1={py} x2={x - 10} y2={nd.y} className={hot ? f.sAccent : gray ? f.sLine : f.sMuted} strokeWidth={hot ? 3.5 : 1.4} />
              <text x={x} y={nd.y + 6} textAnchor="middle" className={hot ? f.tAccent : gray ? f.tMuted : f.tText} style={{ fontSize: 16, fontWeight: hot ? 700 : 400, opacity: gray ? 0.5 : 1 }}>{items[nd.path[nd.depth - 1]]}</text>
              {gray && nd.depth === 1 && <text x={x + 14} y={nd.y + 5} className={f.tError} style={{ fontSize: 14 }}>×</text>}
            </g>;
          })}
          {all.map((path, i) => {
            const gray = blocked(path), hot = picked === i && !gray;
            const x = colX(r - 1) + 26;
            return <g key={i} role="button" tabIndex={gray ? -1 : 0} aria-pressed={hot} aria-label={leafText(path)} style={{ cursor: gray ? 'default' : 'pointer' }}
              onClick={() => !gray && setPicked(i)} onKeyDown={gray ? undefined : key(i)}>
              <rect x={x - 6} y={leafY(i) - ROW / 2} width={W - x} height={ROW} fill="transparent" />
              <text x={x} y={leafY(i) + 6} className={hot ? f.tAccent : gray ? f.tMuted : f.tText}
                style={{ fontSize: 16, fontWeight: hot ? 700 : 400, opacity: gray ? 0.5 : 1, textDecoration: gray ? 'line-through' : undefined }}>{leafText(path)}</text>
            </g>;
          })}
        </svg>
      </div>}
      <p className={f.readout} aria-live="polite">
        {!ok ? <span className={f.warnLine}>{T.tooMany[lang]}</span> : r === 1
          ? <span className={f.big}>{T.ways(lang, prod.total)}</span>
          : <>
              <span className={f.big}>{prod.factors.join(' × ')} = {prod.total}</span>
              <span className={f.line}>{T.all(lang, prod.total)}</span>
              {zeroRule && <span className={f.line}>{T.dropped(lang, prod.dropped)}</span>}
            </>}
      </p>
      {ok && <p className={f.readout}>{T.tap[lang]}</p>}
      {(nUpBlocked || rUpBlocked) && ok && <p className={f.readout}>{T.tooMany[lang]}</p>}
      <div style={{ display: 'grid', gap: '.4rem' }}>
        {counter(T.n[lang], n, n > 2, n < 4 && !nUpBlocked,
          () => { step(setN, n - 1); if (r > n - 1) setR(n - 1); },
          () => step(setN, n + 1))}
        {counter(T.r[lang], r, r > 1, r < n && !rUpBlocked, () => step(setR, r - 1), () => step(setR, r + 1))}
      </div>
      {kind === 'cards' && <label style={{ display: 'inline-flex', alignItems: 'center', gap: '.35rem', minHeight: 44, opacity: r === 1 ? 0.5 : 1 }}>
        <input type="checkbox" checked={noZero} disabled={r === 1} onChange={e => { setNoZero(e.target.checked); setPicked(null); }} /> {T.noZero[lang]}
      </label>}
    </Card>
  );
}

export const demos: LessonDemos = {
  'tree': () => <Tree />,
};
