import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoMetrics, DemoStepper, MiniTable, Note, PlayerButtons, Segments, Status, TimeChart, f, useElementWidth, usePlayer } from '../kit';
import { CHECKPOINT, END, LEAVES, PAGES, SCAN, TXS, fate, search, type Fate, type Query } from './recovery-math';

// databases/recovery's demos. recover (step 3): move the moment of the power cut, and each transaction is rolled forward, rolled
// back or left alone. bplus (step 6): the pages read in a B+ tree, for one number and for a range along the leaves.

const WHAT: Record<Fate, string> = { none: '－', saved: '何もしない', redo: '進める', undo: '取り消す' };
const WAS: Record<Fate, string> = { none: '開始前', saved: 'コミット済み', redo: 'コミット済み', undo: '途中' };

function Recover() {
  const [crash, setCrash] = useState(8);
  const [points, setPoints] = useState<'off' | 'on'>('off');
  const checkpoint = points === 'on' ? CHECKPOINT : null, taken = checkpoint !== null && checkpoint <= crash;
  const fates = TXS.map(tx => fate(tx, crash, checkpoint)), names = (which: Fate) => TXS.filter((_, n) => fates[n] === which).map(tx => tx.name).join('と');
  const redo = names('redo'), undo = names('undo'), saved = names('saved');
  const status = [redo && `${redo}はコミット済みなので、日記を見てやり直します。`, undo && `${undo}は途中だったので、無かったことにします。`, saved && `${saved}は書き出しが済んでいるので、触りません。`].filter(Boolean).join('');
  return <DemoCard title="停電したら、どれを残す？">
    <DemoStepper label="停電" valueText={`時刻 ${crash} の直後`} min={1} max={END - 1} step={1} value={crash} onChange={setCrash} />
    <TimeChart end={END} now={crash + 0.5} label={`5つのトランザクションの時間の図。時刻 ${crash} の直後に停電`} rows={[
      ...TXS.map((tx, n) => ({ name: tx.name, spans: fates[n] === 'none' ? [] : [{ from: tx.start, to: Math.min(tx.commit ?? END, crash + 0.5), tone: fates[n] === 'redo' ? 'ok' as const : fates[n] === 'undo' ? 'bad' as const : 'dim' as const, text: fates[n] !== 'undo' ? '済' : crash + 0.5 - tx.start > 2 ? '途中' : undefined }] })),
      ...(checkpoint === null ? [] : [{ name: '書出し', spans: taken ? [{ from: checkpoint - 0.15, to: checkpoint + 0.15 }] : [] }]),
    ]} />
    <MiniTable label="再起動したあとにすること" head={['', '停電のとき', 'すること']} rows={TXS.map((tx, n) => [tx.name, WAS[fates[n]], WHAT[fates[n]]])}
      tone={(r, c) => c !== 2 ? undefined : fates[r] === 'redo' ? 'ok' : fates[r] === 'undo' ? 'bad' : 'dim'} />
    <Status>{status}</Status>
    <Segments label="まとめて書き出す" value={points} onChange={setPoints} options={[{ value: 'off', label: '書出しなし' }, { value: 'on', label: `時刻 ${CHECKPOINT} に書出し` }]} />
    <Note>{checkpoint === null ? '赤い線が停電です。棒の右端がコミットの時刻で、T4は最後まで終わりません。' : taken ? `時刻 ${CHECKPOINT} に、それまでの変更をすべてディスクの表へ書き出しました。やり直しのために日記を読むのは、そこから後ろだけで足ります。` : `停電が時刻 ${CHECKPOINT} より前なので、書出しはまだ行われていません。`}</Note>
  </DemoCard>;
}

const QUERIES: { value: string; label: string; query: Query }[] = [
  { value: 'one', label: '47 を探す', query: { kind: 'one', key: 47 } },
  { value: 'none', label: '18（無い数）', query: { kind: 'one', key: 18 } },
  { value: 'range', label: '20〜30 を全部', query: { kind: 'range', from: 20, to: 30 } },
];
function Bplus() {
  const [which, setWhich] = useState('one');
  const looks = search(QUERIES.find(q => q.value === which)!.query);
  const player = usePlayer(looks.length + 1, which);
  const seen = looks.slice(0, player.at), now = seen.at(-1);
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(270, Math.min(width, 440)), slot = w / LEAVES.length, h = 30;
  const wide = (id: string) => id.startsWith('l') ? slot - 9 : 58;
  const middle = (id: string): number => {
    const leaf = LEAVES.findIndex(p => p.id === id);
    if (leaf >= 0) return slot * (leaf + 0.5);
    const children = PAGES.find(p => p.id === id)!.children!;
    return (middle(children[0]) + middle(children[children.length - 1])) / 2;
  };
  const top = (id: string) => id === 'root' ? 4 : id.startsWith('i') ? 68 : 132;
  const read = (id: string) => seen.some(look => look.id === id);
  // Two reads one after the other: a branch down, or the link to the next leaf.
  const went = (a: string, b: string) => seen.some((look, n) => look.id === a && seen[n + 1]?.id === b);
  return <DemoCard title="根から葉へ、何ページ読む？">
    <Segments label="探すもの" value={which} onChange={setWhich} options={QUERIES} />
    <div ref={ref} className={f.svgWrap}><svg width={w} height={172} viewBox={`0 0 ${w} 172`} role="img" aria-label={`B+木。読んだページは ${seen.length} 枚`}>
      {PAGES.flatMap(p => (p.children ?? []).map((child, n) => <line key={child} x1={middle(p.id) + (n - (p.children!.length - 1) / 2) * 20} y1={top(p.id) + h} x2={middle(child)} y2={top(child)} className={went(p.id, child) ? f.sAccent : f.sMuted} strokeWidth={went(p.id, child) ? 3.5 : 1.5} />))}
      {LEAVES.slice(1).map((leaf, n) => <line key={leaf.id} x1={slot * (n + 1) - 5} x2={slot * (n + 1) + 5} y1={top('l1') + h / 2} y2={top('l1') + h / 2} className={went(LEAVES[n].id, leaf.id) ? f.sAccent : f.sMuted} strokeWidth={went(LEAVES[n].id, leaf.id) ? 4 : 2} />)}
      {PAGES.map(p => {
        const x = middle(p.id), hits = seen.find(look => look.id === p.id)?.hits ?? [];
        return <g key={p.id}>
          <rect x={x - wide(p.id) / 2} y={top(p.id)} width={wide(p.id)} height={h} rx={5} className={p.id === now?.id ? f.sAccent : read(p.id) ? f.sText : f.sMuted} style={{ fill: 'var(--surface)' }} strokeWidth={p.id === now?.id ? 3.5 : read(p.id) ? 2 : 1.3} />
          {p.keys.map((key, n) => {
            const at = x + (n - (p.keys.length - 1) / 2) * (p.children ? 24 : Math.min(22, wide(p.id) / 2 - 1));
            return <text key={key} x={at} y={top(p.id) + 20} textAnchor="middle" className={hits.includes(key) ? f.tOk : read(p.id) ? f.tText : f.tMuted} style={{ fontWeight: hits.includes(key) ? 700 : 600, ...(!p.children && { fontSize: 11.5 }) }}>{key}</text>;
          })}
        </g>;
      })}
    </svg></div>
    <Status tone={player.last ? 'ok' : undefined}>{now ? now.text : 'いちばん上の根から読み始めます。どの枝へ下りるでしょう。'}</Status>
    <PlayerButtons player={player} />
    <DemoMetrics items={[{ label: '木で読んだページ', value: `${seen.length} 枚`, accent: true }, { label: '索引なしなら、表を最大', value: `${SCAN} 枚` }]} />
    <Note>上の2段は道しるべで、12個の数はすべて、いちばん下の葉にあります。行そのものを取り出すには、葉に書かれた場所のページを、さらに読みます。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'recover': Recover,
  'bplus': Bplus,
};
