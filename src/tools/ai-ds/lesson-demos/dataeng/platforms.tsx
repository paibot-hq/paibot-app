import { useState, type CSSProperties, type DragEvent } from 'react';
import { DemoCard, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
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

const wja = {
  title: 'カードを1枚ずつ、合う箱に置く',
  progress: (n: number, of: number, left: number) => `${n} / ${of} 枚目（残り ${left} 枚）：箱をタップして置く`,
  allPlaced: 'すべてのカードを置きました。',
  prompt: 'このカードに合う保存場所の箱を選んでください。',
  put: (card: string, box: string) => `「${card}」を${box}に置く`,
  score: (placed: number, correct: number) => `${placed} 枚中 ${correct} 枚正解`,
  reset: 'やり直す',
  sofar: (placed: number, correct: number) => `${placed} 枚置いて ${correct} 枚正解。「統合してためる」は DWH、「DWH から切り出す」はデータマートです。`,
  missed: '間違えたカードの正しい箱',
};
const WT: Record<Lang, typeof wja> = {
  ja: wja,
  en: {
    title: 'Put the cards, one at a time, in the box they fit',
    progress: (n, of, left) => `Card ${n} / ${of} (${left} left): tap a box to place it`,
    allPlaced: 'All the cards are placed.',
    prompt: 'Choose the box of the storage place that fits this card.',
    put: (card, box) => `Put "${card}" in ${box}`,
    score: (placed, correct) => `${correct} of ${placed} correct`,
    reset: 'Start over',
    sofar: (placed, correct) => `${placed} placed, ${correct} correct. "Integrate and store" is the DWH; "cut out of the DWH" is a data mart.`,
    missed: 'The right boxes for the cards you got wrong',
  },
  zh: {
    title: '把卡片逐张放进合适的箱子',
    progress: (n, of, left) => `第 ${n} / ${of} 张（剩 ${left} 张）：点击箱子放入`,
    allPlaced: '所有卡片都已放好。',
    prompt: '请选择适合这张卡片的存储位置的箱子。',
    put: (card, box) => `把“${card}”放进“${box}”`,
    score: (placed, correct) => `${placed} 张中答对 ${correct} 张`,
    reset: '重新开始',
    sofar: (placed, correct) => `已放 ${placed} 张，答对 ${correct} 张。“整合并积累”是 DWH，“从 DWH 中切出”是数据集市。`,
    missed: '答错的卡片的正确箱子',
  },
};

// The cards come one at a time (the next one in CARDS' order), above the boxes, so that on a phone the card, the boxes and
// the verdict are all in view together.
function WhereToStore() {
  const lang = useLang(), t = WT[lang];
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
    <DemoCard title={t.title}>
      {card
        ? <div style={{ display: 'grid', gap: '.3rem' }}>
          <p className={f.readout}>{t.progress(placed.length + 1, CARDS.length, left.length)}</p>
          <div draggable onDragStart={(e: DragEvent) => e.dataTransfer.setData('text/plain', card.id)}
            style={{ ...panel, borderColor: 'var(--accent)', borderWidth: 2, fontSize: '.95rem', fontWeight: 700, lineHeight: 1.5 }}>{card.text[lang]}</div>
        </div>
        : <p className={f.readout}>{t.allPlaced}</p>}
      <p className={f.status} data-tone={last ? (last.correct ? 'ok' : 'warn') : undefined} aria-live="polite">
        {last ? feedback(last, lang).map((line, i) => <span key={i} className={f.line}>{line}</span>) : t.prompt}
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '.5rem' }}>
        {STORES.map(box => <div key={box.key} role="button" tabIndex={card ? 0 : -1} aria-disabled={!card}
          aria-label={card ? t.put(card.text[lang], box.name[lang]) : box.name[lang]}
          onClick={() => drop(card?.id ?? null, box.key)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); drop(card?.id ?? null, box.key); } }}
          onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); drop(e.dataTransfer.getData('text/plain'), box.key); }}
          style={{ ...panel, minHeight: 88, cursor: card ? 'pointer' : 'default', borderColor: card ? 'var(--accent)' : 'var(--line)' }}>
          <b style={{ fontSize: '.9rem' }}>{box.name[lang]}</b>
          {placed.filter(p => p.box === box.key).map(p => <div key={p.card.id} style={{ fontSize: '.78rem', lineHeight: 1.45, color: p.correct ? 'var(--success)' : 'var(--error)' }}>
            {p.correct ? '○ ' : '× '}{p.card.text[lang]}
          </div>)}
        </div>)}
      </div>
      {s.done && <div className={f.row} style={{ alignItems: 'center' }}>
        <p className={f.status} data-tone={s.correct === s.placed ? 'ok' : undefined}>{t.score(s.placed, s.correct)}</p>
        <button type="button" className={f.button} onClick={reset}>{t.reset}</button>
      </div>}
      {!s.done && placed.length > 0 && <p className={f.readout}>{t.sofar(s.placed, s.correct)}</p>}
      {placed.some(p => !p.correct) && <details className={f.more}>
        <summary>{t.missed}</summary>
        {placed.filter(p => !p.correct).map(p => <p key={p.card.id} className={f.readout}>{p.card.text[lang]} → <b>{storeOf(p.card.answer).name[lang]}</b></p>)}
      </details>}
    </DemoCard>
  );
}

const mja = {
  stages: ['入力', 'Map', 'シャッフル', 'Reduce'],
  docs: ['犬 猫 犬', '猫 鳥 猫'],
  fromNode: (n: number) => `ノード${n}から`,
  empty: '入力がありません',
  start: '2つのノードに文書が分かれています。Map から始めます。',
  combined: (n: number) => `Map の後、各ノードで同じ単語をまとめました（コンバイナ）。運ぶ組は ${n} 個です。`,
  mapped: (n: number) => `Map：単語ごとに（単語, 1）の組を作りました。全部で ${n} 個です。`,
  shuffled: (n: number) => `シャッフル：同じ単語の組を同じ Reduce の箱に集めました（ネットワークで運んだ組：${n} 個）。`,
  reduced: (list: string[], more: boolean) => `Reduce：単語ごとに合計しました。${list.join('・')}${more ? ' など' : ''}`,
  title: 'Map・シャッフル・Reduce を1段ずつ進める',
  doc: (n: number) => `ノード${n}の文書`,
  split: (max: number, dropped: number) => `単語は空白で区切ります（各 ${max} 語まで）${dropped > 0 ? `。${dropped} 語は使いません` : ''}`,
  mapOut: (n: number) => `ノード${n}の Map の出力`,
  noPairs: '組なし',
  combiner: 'コンバイナ（各ノードで先にまとめる）',
  moved: ['ネットワークで運ぶ組：', ' 個'],
  without: (n: number) => `（コンバイナなしなら ${n} 個）`,
  back: '戻る', restart: '最初から',
  boxes: 'Reduce の箱', box: (key: string) => `Reduce の箱：${key}`,
  hidden: (n: number) => `ほか ${n} 語`,
};
const MT: Record<Lang, typeof mja> = {
  ja: mja,
  en: {
    stages: ['Input', 'Map', 'Shuffle', 'Reduce'],
    docs: ['dog cat dog', 'cat bird cat'],
    fromNode: n => `from node ${n}`,
    empty: 'No input',
    start: 'The documents are split across 2 nodes. Start with Map.',
    combined: n => `After Map, each node combined its identical words (combiner). ${n} pairs to send.`,
    mapped: n => `Map: made a (word, 1) pair for each word, ${n} in all.`,
    shuffled: n => `Shuffle: gathered the pairs of the same word into the same Reduce box (pairs sent over the network: ${n}).`,
    reduced: (list, more) => `Reduce: totaled each word. ${list.join(', ')}${more ? ' and more' : ''}`,
    title: 'Step through Map, Shuffle and Reduce one stage at a time',
    doc: n => `Node ${n}'s document`,
    split: (max, dropped) => `Separate words with spaces (up to ${max} words each)${dropped > 0 ? `. ${dropped} words are left out` : ''}`,
    mapOut: n => `Node ${n}'s Map output`,
    noPairs: 'No pairs',
    combiner: 'Combiner (each node combines first)',
    moved: ['Pairs sent over the network: ', ''],
    without: n => ` (${n} without the combiner)`,
    back: 'Back', restart: 'Back to start',
    boxes: 'Reduce boxes', box: key => `Reduce box: ${key}`,
    hidden: n => `${n} more words`,
  },
  zh: {
    stages: ['输入', 'Map', 'Shuffle', 'Reduce'],
    docs: ['狗 猫 狗', '猫 鸟 猫'],
    fromNode: n => `来自节点 ${n}`,
    empty: '没有输入',
    start: '文档分在 2 个节点上。从 Map 开始。',
    combined: n => `Map 之后，各节点先把相同的单词合并了（Combiner）。要传输的对有 ${n} 个。`,
    mapped: n => `Map：为每个单词生成了（单词, 1）对，共 ${n} 个。`,
    shuffled: n => `Shuffle：把相同单词的对汇集到同一个 Reduce 箱子里（通过网络传输的对：${n} 个）。`,
    reduced: (list, more) => `Reduce：按单词求了合计。${list.join('、')}${more ? ' 等' : ''}`,
    title: '逐段推进 Map、Shuffle、Reduce',
    doc: n => `节点 ${n} 的文档`,
    split: (max, dropped) => `单词用空格分隔（每个最多 ${max} 个）${dropped > 0 ? `。有 ${dropped} 个单词不使用` : ''}`,
    mapOut: n => `节点 ${n} 的 Map 输出`,
    noPairs: '没有对',
    combiner: 'Combiner（各节点先合并）',
    moved: ['通过网络传输的对：', ' 个'],
    without: n => `（不用 Combiner 时为 ${n} 个）`,
    back: '返回', restart: '回到开头',
    boxes: 'Reduce 箱子', box: key => `Reduce 箱子：${key}`,
    hidden: n => `另有 ${n} 个单词`,
  },
};

function PairChip({ p, showNode }: { p: Pair; showNode?: boolean }) {
  const t = MT[useLang()];
  return <span style={chip}>({p.key}, {p.value}){showNode && <small style={{ color: 'var(--muted)' }}>{t.fromNode(p.node + 1)}</small>}</span>;
}

function MapReduce() {
  const t = MT[useLang()];
  const [texts, setTexts] = useState(() => [...t.docs]);
  const [stage, setStage] = useState(0);
  const [combiner, setCombiner] = useState(false);
  const split = texts.map(x => splitWords(x));
  const docs = split.map(s => s.words);
  const empty = docs.every(d => d.length === 0);
  const at = empty ? 0 : stage;
  const mapped = mapPhase(docs, combiner);
  const boxes = shuffle(mapped);
  const totals = reduce(boxes);
  const moved = transported(mapped);
  const without = transported(mapPhase(docs, false));

  let status: string;
  if (empty) status = t.empty;
  else if (at === 0) status = t.start;
  else if (at === 1) status = combiner ? t.combined(moved) : t.mapped(moved);
  else if (at === 2) status = t.shuffled(moved);
  else status = t.reduced(totals.slice(0, 3).map(x => `(${x.key}, ${x.total})`), totals.length > 3);

  const shownBoxes = boxes.slice(0, MAX_BOXES), hidden = boxes.length - shownBoxes.length;
  return (
    <DemoCard title={t.title}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.5rem' }}>
        {texts.map((text, i) => <div key={i} style={{ ...panel, flex: '1 1 200px' }}>
          <label style={{ display: 'grid', gap: '.2rem', fontSize: '.88rem', fontWeight: 700 }}>{t.doc(i + 1)}
            <input type="text" value={text} onChange={e => {
              const next = [...texts]; next[i] = e.target.value; setTexts(next);
              if (next.every(x => splitWords(x).words.length === 0)) setStage(0);
            }}
              style={{ minHeight: 44, padding: '0 .5rem', border: '1px solid var(--line)', borderRadius: 8, background: 'var(--bg)', color: 'var(--text)', font: 'inherit' }} />
          </label>
          <small style={{ color: 'var(--muted)' }}>{t.split(MAX_WORDS, split[i].dropped)}</small>
          {at >= 1 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.3rem' }} aria-label={t.mapOut(i + 1)}>
            {mapped[i].map((p, k) => <PairChip key={k} p={p} />)}
            {mapped[i].length === 0 && <small style={{ color: 'var(--muted)' }}>{t.noPairs}</small>}
          </div>}
        </div>)}
      </div>
      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '.4rem', minHeight: 44, fontSize: '.92rem' }}>
        <input type="checkbox" checked={combiner} onChange={e => setCombiner(e.target.checked)} style={{ width: 22, height: 22 }} />
        {t.combiner}
      </label>
      <p className={f.readout}>{t.moved[0]}<b>{moved}</b>{t.moved[1]}{combiner && t.without(without)}</p>
      <div className={f.row}>
        {t.stages.slice(1).map((name, k) => <button key={name} type="button" className={f.button} aria-pressed={at === k + 1}
          disabled={empty || at !== k} onClick={() => setStage(k + 1)}>{name}</button>)}
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={empty || at === 0} onClick={() => setStage(at - 1)}>{t.back}</button>
        <button type="button" className={f.button} disabled={empty || at === 0} onClick={() => setStage(0)}>{t.restart}</button>
      </div>
      <p className={f.status} data-tone={empty ? 'warn' : at === 3 ? 'ok' : undefined} aria-live="polite">{status}</p>
      {at >= 2 && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: '.45rem' }} aria-label={t.boxes}>
        {shownBoxes.map((b, k) => <div key={b.key} style={panel}>
          <small style={{ color: 'var(--muted)' }}>{t.box(b.key)}</small>
          {at === 2
            ? <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.3rem' }}>{b.pairs.map((p, n) => <PairChip key={n} p={p} showNode />)}</div>
            : <b style={{ fontSize: '1rem' }}>({b.key}, {totals[k].total})</b>}
        </div>)}
        {hidden > 0 && <div style={{ ...panel, color: 'var(--muted)', fontSize: '.88rem' }}>{t.hidden(hidden)}</div>}
      </div>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'where-to-store': () => <WhereToStore />,
  'mapreduce': () => <MapReduce />,
};
