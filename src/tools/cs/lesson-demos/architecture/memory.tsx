import { useState, type ReactNode } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, MiniTable, Note, PlayerButtons, Segments, Status, f, useElementWidth, usePlayer, type Tone } from '../kit';
import { LINE, PLACES, SIZE, walkTime, walkTrace, writeTrace, type Order, type WalkState, type WriteRun, type WriteState } from './memory-math';

// architecture/memory's demos. walk (step 3): the same table summed by rows or by columns, through a cache of four or eight lines.
// write (step 5): the same writes with write-through and write-back, side by side: what the main memory holds, how often it is written.

function sayWalk(s: WalkState, order: Order, last: boolean) {
  if (s.hit === null) return `64個を${order === 'rows' ? '横' : '縦'}に足します。キャッシュは空です。`;
  if (last) return `足し終わりました。主記憶まで行ったのは ${s.misses} 回です。`;
  return `${s.row + 1}行 ${s.column + 1}列：${s.hit ? 'キャッシュにありました。' : '無いので主記憶へ。横の4個をまとめて運びます。'}`;
}

function Walk() {
  const [order, setOrder] = useState<Order>('rows');
  const [places, setPlaces] = useState(4);
  const states = walkTrace(order, places);
  const player = usePlayer(states.length, `${order} ${places}`);
  const s = states[player.at], looked = s.hits + s.misses;
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(260, Math.min(width, 380)), split = 10, size = (w - split - 4) / SIZE, tall = Math.min(size, 34), h = tall * SIZE + 4;
  const x = (column: number) => 2 + column * size + (column >= LINE ? split : 0), y = (row: number) => 2 + row * tall;
  return <DemoCard title="8行8列の表を、どの向きに足すか">
    <Segments label="足す向き" value={order} onChange={setOrder} options={[{ value: 'rows', label: '横に足す' }, { value: 'columns', label: '縦に足す' }]} />
    <Segments label="キャッシュの大きさ" value={places} onChange={setPlaces} options={[{ value: 4, label: 'まとまり4つ分' }, { value: 8, label: 'まとまり8つ分' }]} />
    <div ref={ref} className={f.svgWrap}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`8行8列の表。${looked}個を見て、ヒット ${s.hits} 回、ミス ${s.misses} 回`}>
        {Array.from({ length: SIZE * SIZE / LINE }, (_, line) => {
          const row = Math.floor(line * LINE / SIZE), column = line * LINE % SIZE, held = s.lines.includes(line);
          return <g key={line}>
            <rect x={x(column) + 1} y={y(row) + 2} width={size * LINE - 2} height={tall - 4} rx={5} className={held ? f.fSoft : undefined} style={held ? { fillOpacity: 0.24 } : { fill: 'var(--bg)' }} />
            <rect x={x(column) + 1} y={y(row) + 2} width={size * LINE - 2} height={tall - 4} rx={5} className={held ? f.sAccent : f.sLine} strokeWidth={held ? 2 : 1.2} />
          </g>;
        })}
        {s.seen.map((hit, at) => {
          const row = Math.floor(at / SIZE), column = at % SIZE, cx = x(column) + size / 2, cy = y(row) + tall / 2, now = row === s.row && column === s.column;
          return <g key={at}>
            {now && <rect x={x(column) + 3} y={y(row) + 4} width={size - 6} height={tall - 8} rx={4} className={f.sText} strokeWidth={2.5} />}
            {hit === null ? <circle cx={cx} cy={cy} r={1.8} className={f.fMuted} />
              : hit ? <circle cx={cx} cy={cy} r={5} className={f.sOk} strokeWidth={2.4} />
                : <path d={`M ${cx - 5} ${cy - 5} L ${cx + 5} ${cy + 5} M ${cx + 5} ${cy - 5} L ${cx - 5} ${cy + 5}`} className={f.sError} strokeWidth={2.8} />}
          </g>;
        })}
      </svg>
    </div>
    <MiniTable label="ここまでの成績" head={['ミス', 'ヒット率', '1個の平均']}
      rows={[[`${s.misses} 回`, looked ? `${Math.round(s.hits / looked * 100)}%` : '—', looked ? `${(walkTime(s) / looked).toFixed(1)} ナノ秒` : '—']]} />
    <Note>色のついた枠：いまキャッシュにあるまとまり（{s.lines.length} / {places}）。○：ヒット、×：ミス。いっぱいになると、しばらく使っていないものから追い出します。</Note>
    <Status tone={player.last ? (s.misses > 16 ? 'warn' : 'ok') : undefined}>{sayWalk(s, order, player.last)}</Status>
    <PlayerButtons player={player} unit="個" />
    <button type="button" className={f.button} disabled={player.last} onClick={() => player.go(player.at + SIZE)}>8個まとめて進む</button>
    <Note>キャッシュは1ナノ秒、主記憶まで行くと100ナノ秒として計算しています。</Note>
  </DemoCard>;
}

function sayWrite(s: WriteState, last: boolean) {
  if (!s.op) return 'キャッシュは2か所分で、いまは空。主記憶はどこも 0 です。';
  const { place, value } = s.op;
  const what = value === null ? `${place} を読みます。` : `${place} に ${value} を書きます。`;
  const out = s.evicted ? (s.evicted.written ? `場所を空けるため ${s.evicted.place} を追い出し、ライトバックはここで主記憶へ書き戻します。` : `場所を空けるため ${s.evicted.place} を追い出します（書き戻しは要りません）。`)
    : value === null ? '' : 'ライトスルーは主記憶にもすぐ書き、ライトバックはキャッシュだけに書きます。';
  return `${what}${out}${last ? 'これで終わりです。' : ''}`;
}

const Head = ({ children }: { children: ReactNode }) => <span style={{ whiteSpace: 'nowrap', fontSize: '.78rem' }}>{children}</span>;

function Write() {
  const [run, setRun] = useState<WriteRun>('same');
  const states = writeTrace(run);
  const player = usePlayer(states.length, run);
  const s = states[player.at];
  const cached = (place: string) => s.cache.find(entry => entry.place === place);
  const tone = (row: number, column: number): Tone | undefined => {
    if (row === PLACES.length) return column > 1 ? 'on' : undefined;
    const place = PLACES[row], entry = cached(place);
    if (column === 0) return s.op?.place === place ? 'now' : undefined;
    if (column === 1) return entry ? undefined : 'dim';
    return entry && (column === 2 ? s.through : s.back)[place] !== entry.value ? 'bad' : undefined;
  };
  return <DemoCard title="書き換えを、いつ主記憶に伝えるか">
    <Segments label="書き方" value={run} onChange={setRun} options={[{ value: 'same', label: '同じ場所を4回' }, { value: 'spread', label: '違う場所を1回ずつ' }]} />
    <MiniTable label="キャッシュと主記憶の中身" head={[<Head key="p">場所</Head>, <Head key="c">キャッシュ</Head>, <Head key="t">主記憶<br />スルー</Head>, <Head key="b">主記憶<br />バック</Head>]} tone={tone}
      rows={[...PLACES.map(place => [place, cached(place)?.value ?? '—', s.through[place], s.back[place]]), [<Head key="n">回数</Head>, '', s.throughWrites, s.backWrites]]} />
    <Note>赤いところは、キャッシュの新しい値がまだ伝わっていない場所です。いちばん下は、主記憶に書いた回数です。</Note>
    <Status>{sayWrite(s, player.last)}</Status>
    <PlayerButtons player={player} />
  </DemoCard>;
}

export const demos: LessonDemos = {
  'walk': Walk,
  'write': Write,
};
