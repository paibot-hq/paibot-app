import { useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, DemoMetrics, DemoStepper, Note, PlayerButtons, Segments, Status, f, useElementWidth, usePlayer, type Cell } from '../kit';
import { FULL, NIGHTS, PATHS, PLACES, TREE, backupSize, partsOf, restore, walkPath, written, type Method, type WalkState } from './files-math';

// os/files' demos. walk (step 2): a path followed one name at a time from the current folder over a small tree.
// backup (step 5): a week of nightly backups, the disk that breaks, and which of them bring the files back.

const nameOf = (path: string) => path === '/' ? 'ルート' : path.slice(path.lastIndexOf('/') + 1);

function sayWalk(states: readonly WalkState[], at: number, parts: readonly string[]) {
  const s = states[at];
  if (s.part === null) return parts[0] === '/' ? '「/」で始まるので、どこにいても、いちばん上から探します。' : `いまいる ${nameOf(s.at)} から探し始めます。`;
  const part = parts[s.part], before = nameOf(states[at - 1].at);
  if (s.result === 'missing') return `${nameOf(s.at)} の中に「${part}」はありません。「ファイルが見つかりません」になります。`;
  if (s.result === 'found') return `${before} の中に「${part}」がありました。`;
  return part === '/' ? 'まず、いちばん上のルートへ。' : part === '..' ? `「..」は1つ上。${before} から ${nameOf(s.at)} へ上がります。` : `${before} の中の「${part}」へ入ります。`;
}

function Walk() {
  const [place, setPlace] = useState<string>(PLACES[0]);
  const [path, setPath] = useState<string>(PATHS[0]);
  const parts = partsOf(path), states = walkPath(place, path);
  const player = usePlayer(states.length, `${place} ${path}`);
  const s = states[player.at];
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(240, Math.min(width, 420)), row = 28, step = 20, h = TREE.length * row + 4;
  const y = (k: number) => 2 + k * row;
  // The folder an entry is in: its line goes up to it.
  const parent = (k: number) => { for (let j = k - 1; j >= 0; j--) if (TREE[j].depth === TREE[k].depth - 1) return j; return 0; };
  const cells: Cell[] = parts.map((part, k) => ({ text: part, tone: s.part === null || k > s.part ? undefined : k < s.part ? 'dim' : s.result === 'missing' ? 'bad' : s.result === 'found' ? 'ok' : 'now' }));
  return <DemoCard title="パスを、1語ずつたどる">
    <Segments label="いまいる場所" value={place} onChange={setPlace} options={PLACES.map(value => ({ value, label: `${nameOf(value)}にいる` }))} />
    <Segments label="パス" value={path} onChange={setPath} options={PATHS.map(value => ({ value, label: value }))} />
    <div ref={ref} className={f.svgWrap}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`フォルダの木。いま ${s.at} にいます`}>
        {TREE.map((e, k) => {
          const x = 8 + e.depth * step, here = e.path === s.at, start = e.path === place;
          return <g key={e.path}>
            {here && <rect x={x - 6} y={y(k) + 1} width={w - x + 2} height={row - 2} rx={5} className={s.result === 'found' ? f.fOk : f.fSoft} style={s.result === 'found' ? { fillOpacity: 0.18 } : undefined} />}
            {here && <rect x={x - 6} y={y(k) + 1} width={w - x + 2} height={row - 2} rx={5} className={s.result === 'missing' ? f.sError : s.result === 'found' ? f.sOk : f.sAccent} strokeWidth={2} />}
            {k > 0 && <path d={`M ${x - step + 7} ${y(parent(k)) + row - 5} V ${y(k) + row / 2} H ${x - 7}`} className={f.sLine} strokeWidth={1.5} />}
            {e.folder ? <path d={`M ${x} ${y(k) + 8} h 5 l 2 2 h 7 v 10 h -14 Z`} className={f.fAccent} /> : <rect x={x + 1.5} y={y(k) + 7} width={10} height={13} rx={1.5} className={f.sMuted} strokeWidth={1.5} />}
            <text x={x + 19} y={y(k) + 19} className={f.tText}>{e.name === '/' ? '/（ルート）' : e.name}</text>
            {start && <text x={w - 8} y={y(k) + 19} textAnchor="end" className={f.tAccent}>いまいる</text>}
          </g>;
        })}
      </svg>
    </div>
    <Cells from={null} label="たどるパス" cells={cells} />
    <Status tone={s.result === 'found' ? 'ok' : s.result === 'missing' ? 'warn' : undefined}>{sayWalk(states, player.at, parts)}</Status>
    <PlayerButtons player={player} />
  </DemoCard>;
}

const METHODS: Record<Method, string> = { differential: '差分', incremental: '増分' };
const BROKEN = 2;

function Backup() {
  const [method, setMethod] = useState<Method>('differential');
  const [last, setLast] = useState(NIGHTS.length - 1);
  const [broken, setBroken] = useState<'none' | 'one'>('none');
  const bad = broken === 'one' ? BROKEN : null, r = restore(method, last, bad);
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(240, Math.min(width, 420)), size = w / NIGHTS.length, tall = 110, top = 24, h = top + tall + 48;
  const lost = r.state < last;
  return <DemoCard title="戻すのに、どれが要る？">
    <Segments label="方式" value={method} onChange={setMethod} options={(['differential', 'incremental'] as const).map(value => ({ value, label: METHODS[value] }))} />
    <DemoStepper label="ディスクが壊れた日" valueText={`${[...NIGHTS, '土'][last + 1]}曜の昼`} min={0} max={NIGHTS.length - 1} step={1} value={last} onChange={setLast} />
    <div ref={ref} className={f.svgWrap}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`復元に使うのは${r.used.map(k => NIGHTS[k]).join('、')}曜のバックアップ`}>
        {NIGHTS.map((day, k) => {
          const made = k <= last, value = backupSize(method, k), high = value / FULL * tall, x = k * size + 5, y = top + tall - high, used = r.used.includes(k), dead = made && k === bad;
          return <g key={day}>
            {made && <rect x={x} y={y} width={size - 10} height={high} rx={3} className={used ? f.fAccent : f.fSoft} />}
            {made && !used && <rect x={x} y={y} width={size - 10} height={high} rx={3} className={dead ? f.sError : f.sMuted} strokeWidth={1.2} />}
            {made && <text x={x + size / 2 - 5} y={y - 6} textAnchor="middle" className={used ? f.tAccent : f.tMuted}>{value}</text>}
            {dead && <path d={`M ${x + 3} ${top + tall - 9 - high / 2} l 18 18 m 0 -18 l -18 18`} transform={`translate(${size / 2 - 17} 0)`} className={f.sError} strokeWidth={3} />}
            <text x={x + size / 2 - 5} y={top + tall + 17} textAnchor="middle" className={f.tText}>{day}</text>
            <text x={x + size / 2 - 5} y={top + tall + 35} textAnchor="middle" className={dead ? f.tError : used ? f.tAccent : f.tMuted}>{!made ? '' : k === 0 ? '全部' : METHODS[method]}</text>
          </g>;
        })}
        <line x1={0} y1={top + tall} x2={w} y2={top + tall} className={f.sMuted} strokeWidth={1.2} />
      </svg>
    </div>
    <DemoMetrics items={[
      { label: '復元に読む数', value: `${r.used.length} 個`, accent: true },
      { label: 'ここまでに書いた量', value: `${written(method, last)} Gバイト` },
    ]} />
    <Status tone={lost ? 'warn' : 'ok'}>{`${r.used.map(k => NIGHTS[k]).join('、')}曜の${r.used.length > 1 ? '順に' : '分を'}戻すと、${NIGHTS[r.state]}曜の夜の状態になります。${lost ? `${NIGHTS[r.state + 1]}曜からの変更は戻せません。` : ''}`}</Status>
    <Segments label="読めないバックアップ" value={broken} onChange={setBroken} options={[{ value: 'none', label: '全部読める' }, { value: 'one', label: `${NIGHTS[BROKEN]}曜の分が読めない` }]} />
    <Note>日曜の夜に全部（{FULL} Gバイト）を写し、ほかの日の夜は変わった分だけを写します。毎日 10 Gバイトずつ、別々のファイルが変わるとします。濃い棒が、復元に使う分です。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'walk': Walk,
  'backup': Backup,
};
