import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, MiniTable, Note, PlayerButtons, Segments, Status, TimeChart, f, useElementWidth, usePlayer, type Tone } from '../kit';
import { BLOCKS, SECTORS, TRACKS, diskRun, raidLayout, recover, spent, usable, type DiskEvent, type Level, type Placing } from './storage-math';

// architecture/storage's demos. disk (step 1): four blocks in a row or scattered on a turning platter, a phase a step.
// raid (step 5): break disks of a RAID 0, 1 or 5 and see what can be worked out from the ones left.

const PHASES = [{ phase: 'seek', name: '腕', tone: 'bad' }, { phase: 'wait', name: '待ち', tone: 'dim' }, { phase: 'read', name: '読む', tone: 'ok' }] as const;

function sayDisk(events: readonly DiskEvent[], shown: number) {
  if (!shown) return '腕はいちばん外側にいます。4つのブロックを番号の順に読みます。';
  const e = events[shown - 1], ms = e.to - e.from;
  if (shown === events.length) return `4つ読み終わるまで ${e.to} ミリ秒。そのうち読んでいたのは ${spent(events, 'read')} ミリ秒だけです。`;
  return e.phase === 'seek' ? `${e.block + 1}番のある円まで腕を動かします（${ms} ミリ秒）。`
    : e.phase === 'wait' ? `${e.block + 1}番が腕の下に回ってくるまで待ちます（${ms} ミリ秒）。` : `${e.block + 1}番を読みます（${ms} ミリ秒）。`;
}

function Disk() {
  const [placing, setPlacing] = useState<Placing>('row');
  const events = diskRun(placing), end = events[events.length - 1].to;
  const player = usePlayer(events.length + 1, placing);
  const done = events.slice(0, player.at), last = done[done.length - 1], now = last?.to ?? 0, track = last?.track ?? 0;
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(240, Math.min(width, 300)), h = w * 0.9, cx = w / 2 - 14, cy = h / 2 + 4, outer = h / 2 - 12, ring = outer * 0.19;
  // The head stands above the centre; the platter turns under it, a sector a millisecond.
  const angle = (sector: number) => (sector - now) / SECTORS * 2 * Math.PI - Math.PI / 2;
  const middle = (t: number) => outer - (t + 0.5) * ring;
  const point = (r: number, a: number) => `${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`;
  const headY = cy - middle(track);
  return <DemoCard title="回る円盤から、4つのブロックを読む">
    <Segments label="ブロックの置き方" value={placing} onChange={setPlacing} options={[{ value: 'row', label: '続けて並べる' }, { value: 'scattered', label: '散らばらせる' }]} />
    <div ref={ref} className={f.svgWrap}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`4つの円に分かれた円盤。腕は外から ${track + 1} 番目の円の上`}>
        {Array.from({ length: TRACKS + 1 }, (_, t) => <circle key={t} cx={cx} cy={cy} r={outer - t * ring} className={f.sLine} strokeWidth={1.4} />)}
        {Array.from({ length: SECTORS }, (_, s) => <path key={s} d={`M ${point(outer - TRACKS * ring, angle(s))} L ${point(outer, angle(s))}`} className={f.sLine} strokeWidth={1.2} />)}
        {BLOCKS[placing].map((block, k) => {
          const r1 = outer - block.track * ring - 2, r2 = r1 - ring + 4, a = angle(block.sector) + 0.03, b = angle(block.sector + 1) - 0.03;
          const read = done.some(e => e.block === k && e.phase === 'read'), current = last?.block === k && !player.last;
          const [x, y] = point(middle(block.track), (a + b) / 2).split(' ').map(Number);
          return <g key={k}>
            <path d={`M ${point(r1, a)} A ${r1} ${r1} 0 0 1 ${point(r1, b)} L ${point(r2, b)} A ${r2} ${r2} 0 0 0 ${point(r2, a)} Z`} className={read ? f.fOk : f.fSoft} />
            <path d={`M ${point(r1, a)} A ${r1} ${r1} 0 0 1 ${point(r1, b)} L ${point(r2, b)} A ${r2} ${r2} 0 0 0 ${point(r2, a)} Z`} className={current ? f.sText : f.sAccent} strokeWidth={current ? 2.6 : 1.2} />
            <text x={x} y={y + 5} textAnchor="middle" className={f.tText} style={{ fontWeight: 700, ...(read && { fill: 'var(--surface)' }) }}>{k + 1}</text>
          </g>;
        })}
        <circle cx={cx} cy={cy} r={4} className={f.fMuted} />
        <path d={`M ${w - 12} ${h - 14} L ${w - 12} ${headY} L ${cx} ${headY}`} className={f.sError} strokeWidth={4} strokeLinejoin="round" opacity={0.75} />
        <circle cx={cx} cy={headY} r={5.5} className={f.sError} strokeWidth={3} />
      </svg>
    </div>
    <TimeChart label={`${now} ミリ秒まで。4つ読み終わるのは ${end} ミリ秒`} end={40} now={now} rows={PHASES.map(({ phase, name, tone }) => ({ name, spans: done.filter(e => e.phase === phase).map(e => ({ from: e.from, to: e.to, tone })) }))} />
    <Status tone={player.last ? (placing === 'row' ? 'ok' : 'warn') : undefined}>{sayDisk(events, player.at)}</Status>
    <PlayerButtons player={player} />
    <Note>赤い線が腕、先の丸が読み取るところ。円盤は8ミリ秒で1回転し、1ブロックを1ミリ秒で読みます。帯は、腕の移動、回転待ち、読む時間で、横軸はミリ秒です。</Note>
  </DemoCard>;
}

const LEVELS = [{ value: '0', label: 'RAID 0' }, { value: '1', label: 'RAID 1' }, { value: '5', label: 'RAID 5' }] as const;

function sayRaid(level: Level, broken: readonly number[], saved: boolean) {
  const names = broken.map(k => `${k + 1}台目`).join('と');
  if (!broken.length) return 'どのディスクも動いています。番号を押して、1台壊してみてください（もう一度押すと直ります）。';
  if (!saved) return level === '0' ? `${names}が壊れました。写しもパリティも無いので、そこにあった分は戻せません。` : level === '1' ? '2台とも壊れました。写しも残っていません。' : `${names}が同時に壊れました。空欄が2つあると、偶数の約束だけでは決められません。`;
  if (level === '1') return `${names}が壊れましたが、もう1台に同じものがあります。`;
  const row = raidLayout(level)[0], rest = row.filter((_, k) => k !== broken[0]).map(cell => cell.bits);
  return `${names}が壊れましたが、残り3台から戻せます。1段目は ${rest.join('、')} の同じ桁どうしで 1 の個数を数え、偶数になるように補って ${row[broken[0]].bits} です。`;
}

function Raid() {
  const [level, setLevel] = useState<Level>('5');
  const [broken, setBroken] = useState<readonly number[]>([]);
  const layout = raidLayout(level), known = recover(level, broken), saved = known.every(row => row.every(bits => bits !== null));
  const tone = (row: number, disk: number): Tone | undefined => broken.includes(disk) ? (known[row][disk] === null ? 'bad' : 'ok') : layout[row][disk].parity ? 'on' : undefined;
  return <DemoCard title="ディスクを壊して、中身を取り戻す">
    <Segments label="方式" value={level} onChange={value => { setLevel(value); setBroken([]); }} options={LEVELS} />
    <div className={f.row} style={{ alignItems: 'center' }} role="group" aria-label="壊すディスク">
      <span style={{ fontSize: '.85rem' }}>壊す</span>
      {layout[0].map((_, disk) => <button key={disk} type="button" className={f.button} aria-pressed={broken.includes(disk)} aria-label={`${disk + 1}台目を壊す`}
        onClick={() => setBroken(list => list.includes(disk) ? list.filter(k => k !== disk) : [...list, disk].sort((a, b) => a - b))}>{disk + 1}</button>)}
    </div>
    <MiniTable label="各ディスクの中身" head={layout[0].map((_, disk) => <span key={disk} style={{ whiteSpace: 'nowrap' }}>{broken.includes(disk) ? `✕ ${disk + 1}` : `${disk + 1}台目`}</span>)} tone={tone}
      rows={known.map(row => row.map(bits => bits ?? '????'))} />
    <Note>{level === '5' ? '青いところがパリティ。横の1段ごとに、4台の同じ桁を集めると 1 の個数が偶数になるように決めてあります。' : level === '0' ? 'データを4台に順に分けて置いています。' : '2台に同じものを書いています。'}緑は、残りのディスクから戻せた中身です。</Note>
    <Status tone={!broken.length ? undefined : saved ? 'ok' : 'warn'}>{sayRaid(level, broken, saved)}</Status>
    <Note>1台が1Tバイトなら、{layout[0].length}台で使えるのは <b>{usable(level)}Tバイト</b> です。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'disk': Disk,
  'raid': Raid,
};
