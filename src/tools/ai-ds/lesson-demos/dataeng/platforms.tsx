import { useState, type CSSProperties, type DragEvent } from 'react';
import { DemoCard, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  CARDS, MAX_BOXES, MAX_WORDS, STORES, feedback, mapPhase, place, reduce, score, shuffle, splitWords, storeOf, transported,
  type Pair, type Placement, type Store,
} from './platforms-math';

// dataeng/platforms' demos. where-to-store (step 1): eight cards to sort into OLTP, DWH, data mart and data lake, one card at
// a time (tap a box, or drag the card onto it), each placement judged. mapreduce (step 3): a word count over two nodes' documents, Map, shuffle
// and Reduce one stage at a time, with a combiner that cuts the pairs sent over the network.

const chip: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: '.3rem', padding: '.15rem .5rem', border: '1px solid var(--line)', borderRadius: 6,
  background: 'var(--bg)', fontSize: '.85rem', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap',
};
const panel: CSSProperties = { display: 'grid', gap: '.35rem', alignContent: 'start', padding: '.5rem', border: '1px solid var(--line)', borderRadius: 8, minWidth: 0 };

// The cards come one at a time (the next one in CARDS' order), above the boxes, so that on a phone the card, the boxes and
// the verdict are all in view together.
function WhereToStore() {
  const [placed, setPlaced] = useState<Placement[]>([]);
  const [last, setLast] = useState<Placement | null>(null);
  const left = CARDS.filter(c => !placed.some(p => p.card.id === c.id));
  const card = left[0] ?? null;
  const s = score(placed);
  const drop = (cardId: string | null, box: Store) => {
    const c = left.find(x => x.id === cardId);
    if (!c) return;
    const p = place(c, box);
    setPlaced([...placed, p]);
    setLast(p);
  };
  const reset = () => { setPlaced([]); setLast(null); };
  return (
    <DemoCard title="カードを1枚ずつ、合う箱に置く">
      {card
        ? <div style={{ display: 'grid', gap: '.3rem' }}>
          <p className={f.readout}>{placed.length + 1} / {CARDS.length} 枚目（残り {left.length} 枚）：箱をタップして置く</p>
          <div draggable onDragStart={(e: DragEvent) => e.dataTransfer.setData('text/plain', card.id)}
            style={{ ...panel, borderColor: 'var(--accent)', borderWidth: 2, fontSize: '.95rem', fontWeight: 700, lineHeight: 1.5 }}>{card.text}</div>
        </div>
        : <p className={f.readout}>すべてのカードを置きました。</p>}
      <p className={f.status} data-tone={last ? (last.correct ? 'ok' : 'warn') : undefined} aria-live="polite">
        {last ? feedback(last).map((line, i) => <span key={i} className={f.line}>{line}</span>) : 'このカードに合う保存場所の箱を選んでください。'}
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '.5rem' }}>
        {STORES.map(box => <div key={box.key} role="button" tabIndex={card ? 0 : -1} aria-disabled={!card}
          aria-label={card ? `「${card.text}」を${box.name}に置く` : box.name}
          onClick={() => drop(card?.id ?? null, box.key)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); drop(card?.id ?? null, box.key); } }}
          onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); drop(e.dataTransfer.getData('text/plain'), box.key); }}
          style={{ ...panel, minHeight: 88, cursor: card ? 'pointer' : 'default', borderColor: card ? 'var(--accent)' : 'var(--line)' }}>
          <b style={{ fontSize: '.9rem' }}>{box.name}</b>
          {placed.filter(p => p.box === box.key).map(p => <div key={p.card.id} style={{ fontSize: '.78rem', lineHeight: 1.45, color: p.correct ? 'var(--success)' : 'var(--error)' }}>
            {p.correct ? '○ ' : '× '}{p.card.text}
          </div>)}
        </div>)}
      </div>
      {s.done && <div className={f.row} style={{ alignItems: 'center' }}>
        <p className={f.status} data-tone={s.correct === s.placed ? 'ok' : undefined}>{s.placed} 枚中 {s.correct} 枚正解</p>
        <button type="button" className={f.button} onClick={reset}>やり直す</button>
      </div>}
      {!s.done && placed.length > 0 && <p className={f.readout}>{s.placed} 枚置いて {s.correct} 枚正解。「統合してためる」は DWH、「DWH から切り出す」はデータマートです。</p>}
      {placed.some(p => !p.correct) && <details className={f.more}>
        <summary>間違えたカードの正しい箱</summary>
        {placed.filter(p => !p.correct).map(p => <p key={p.card.id} className={f.readout}>{p.card.text} → <b>{storeOf(p.card.answer).name}</b></p>)}
      </details>}
    </DemoCard>
  );
}

const STAGES = ['入力', 'Map', 'シャッフル', 'Reduce'] as const;

function PairChip({ p, showNode }: { p: Pair; showNode?: boolean }) {
  return <span style={chip}>({p.key}, {p.value}){showNode && <small style={{ color: 'var(--muted)' }}>ノード{p.node + 1}から</small>}</span>;
}

function MapReduce() {
  const [texts, setTexts] = useState(['犬 猫 犬', '猫 鳥 猫']);
  const [stage, setStage] = useState(0);
  const [combiner, setCombiner] = useState(false);
  const split = texts.map(t => splitWords(t));
  const docs = split.map(s => s.words);
  const empty = docs.every(d => d.length === 0);
  const at = empty ? 0 : stage;
  const mapped = mapPhase(docs, combiner);
  const boxes = shuffle(mapped);
  const totals = reduce(boxes);
  const moved = transported(mapped);
  const without = transported(mapPhase(docs, false));

  let status: string;
  if (empty) status = '入力がありません';
  else if (at === 0) status = '2つのノードに文書が分かれています。Map から始めます。';
  else if (at === 1) status = combiner ? `Map の後、各ノードで同じ単語をまとめました（コンバイナ）。運ぶ組は ${moved} 個です。` : `Map：単語ごとに（単語, 1）の組を作りました。全部で ${moved} 個です。`;
  else if (at === 2) status = `シャッフル：同じ単語の組を同じ Reduce の箱に集めました（ネットワークで運んだ組：${moved} 個）。`;
  else status = `Reduce：単語ごとに合計しました。${totals.slice(0, 3).map(t => `(${t.key}, ${t.total})`).join('・')}${totals.length > 3 ? ' など' : ''}`;

  const shownBoxes = boxes.slice(0, MAX_BOXES), hidden = boxes.length - shownBoxes.length;
  return (
    <DemoCard title="Map・シャッフル・Reduce を1段ずつ進める">
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.5rem' }}>
        {texts.map((t, i) => <div key={i} style={{ ...panel, flex: '1 1 200px' }}>
          <label style={{ display: 'grid', gap: '.2rem', fontSize: '.88rem', fontWeight: 700 }}>ノード{i + 1}の文書
            <input type="text" value={t} onChange={e => {
              const next = [...texts]; next[i] = e.target.value; setTexts(next);
              if (next.every(t => splitWords(t).words.length === 0)) setStage(0);
            }}
              style={{ minHeight: 44, padding: '0 .5rem', border: '1px solid var(--line)', borderRadius: 8, background: 'var(--bg)', color: 'var(--text)', font: 'inherit' }} />
          </label>
          <small style={{ color: 'var(--muted)' }}>単語は空白で区切ります（各 {MAX_WORDS} 語まで）{split[i].dropped > 0 && `。${split[i].dropped} 語は使いません`}</small>
          {at >= 1 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.3rem' }} aria-label={`ノード${i + 1}の Map の出力`}>
            {mapped[i].map((p, k) => <PairChip key={k} p={p} />)}
            {mapped[i].length === 0 && <small style={{ color: 'var(--muted)' }}>組なし</small>}
          </div>}
        </div>)}
      </div>
      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '.4rem', minHeight: 44, fontSize: '.92rem' }}>
        <input type="checkbox" checked={combiner} onChange={e => setCombiner(e.target.checked)} style={{ width: 22, height: 22 }} />
        コンバイナ（各ノードで先にまとめる）
      </label>
      <p className={f.readout}>ネットワークで運ぶ組：<b>{moved}</b> 個{combiner && `（コンバイナなしなら ${without} 個）`}</p>
      <div className={f.row}>
        {STAGES.slice(1).map((name, k) => <button key={name} type="button" className={f.button} aria-pressed={at === k + 1}
          disabled={empty || at !== k} onClick={() => setStage(k + 1)}>{name}</button>)}
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={empty || at === 0} onClick={() => setStage(at - 1)}>戻る</button>
        <button type="button" className={f.button} disabled={empty || at === 0} onClick={() => setStage(0)}>最初から</button>
      </div>
      <p className={f.status} data-tone={empty ? 'warn' : at === 3 ? 'ok' : undefined} aria-live="polite">{status}</p>
      {at >= 2 && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: '.45rem' }} aria-label="Reduce の箱">
        {shownBoxes.map((b, k) => <div key={b.key} style={panel}>
          <small style={{ color: 'var(--muted)' }}>Reduce の箱：{b.key}</small>
          {at === 2
            ? <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.3rem' }}>{b.pairs.map((p, n) => <PairChip key={n} p={p} showNode />)}</div>
            : <b style={{ fontSize: '1rem' }}>({b.key}, {totals[k].total})</b>}
        </div>)}
        {hidden > 0 && <div style={{ ...panel, color: 'var(--muted)', fontSize: '.88rem' }}>ほか {hidden} 語</div>}
      </div>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'where-to-store': () => <WhereToStore />,
  'mapreduce': () => <MapReduce />,
};
