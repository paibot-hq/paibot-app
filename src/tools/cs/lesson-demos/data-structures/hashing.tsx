import { useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, DemoMetrics, DemoStepper, MiniTable, Note, PlayerButtons, Segments, Status, f, useElementWidth, usePlayer, type Tone } from '../kit';
import { CROWD, GONE, KEYS, SHELVES, WANTED, averageLooks, crowdTable, hashTrace, home, type HashState, type Method, type Task } from './hashing-math';

// data-structures/hashing's demos. collide (step 5): five keys put on seven shelves, then looked for, by open addressing or by
// chaining; a key taken out carelessly hides another. crowd (step 6): a hundred shelves filling up, and the keys looked at.

const toneOf = (s: HashState): Tone => s.what === 'found' || s.what === 'put' || s.what === 'appended' ? 'ok' : s.what === 'missing' || s.what === 'removed' ? 'bad' : 'now';

function say(s: HashState, method: Method, task: Task, last: boolean) {
  const own = s.key === null ? 0 : home(s.key);
  switch (s.what) {
    case 'start': return task === 'insert' ? `${KEYS.join('、')} を、この順に入れます。置き場所は、7で割った余りの棚です。`
      : task === 'search' ? `${WANTED} を探します。7で割った余りは ${home(WANTED)} なので、${home(WANTED)}番の棚から見ます。` : `まず ${GONE} を消し、それから ${WANTED} を探します。`;
    case 'put': return s.at === own ? `${s.key} の余りは ${own}。${own}番の棚が空いているので、そこに入れます。` : `${s.at}番が空いていました。${s.key} をここに入れます。`;
    case 'appended': return `${s.key} の余りは ${own}。先客がいるので、${own}番の列の後ろにつなぎます。`;
    case 'full': return s.looked === 1 ? `${s.key} の余りは ${own}。しかし ${s.at}番には先客がいます。となりへ。` : `${s.at}番もふさがっています。さらにとなりへ。`;
    case 'other': return method === 'open' ? `${s.at}番は ${s.slots[s.at!]} で、${s.key} ではありません。次の棚へ。` : `${s.at}番の列の ${s.depth + 1}個目は ${s.chains[s.at!][s.depth]} です。次へ。`;
    case 'passed': return `${s.at}番には「削除済み」の印があります。止まらずに、次の棚へ。`;
    case 'removed': return `${GONE} を${s.at}番${method === 'open' ? `から消し、${s.slots[s.at!] === 'removed' ? '「削除済み」の印を残し' : '棚を空に戻し'}ました。` : 'の列から外しました。'}`;
    case 'found': return `${s.looked}個見て、${s.key} が見つかりました。`;
    case 'missing': return last && method === 'open' ? `${s.at}番が空なので「${s.key} は無い」と答えました。本当は ${s.slots.indexOf(s.key)}番にあります！` : `${s.key} は見つかりませんでした。`;
  }
}

function Chain({ keys, now }: { keys: readonly number[]; now: number | null }) {
  if (!keys.length) return <>空</>;
  return <>{keys.map((key, i) => <span key={key}>{i > 0 && ' → '}{i === now ? <b style={{ textDecoration: 'underline', textUnderlineOffset: 4 }}>{key}</b> : key}</span>)}</>;
}

function Collide() {
  const [method, setMethod] = useState<Method>('open');
  const [task, setTask] = useState<Task>('insert');
  const [mark, setMark] = useState(false);
  const states = hashTrace(method, task, mark);
  const player = usePlayer(states.length, `${method} ${task} ${mark}`);
  const s = states[player.at];
  return <DemoCard title="ぶつかった荷物の置き方と探し方">
    <Segments label="ぶつかったときの対策" value={method} onChange={setMethod} options={[{ value: 'open', label: 'となりの空きへ' }, { value: 'chain', label: '棚に列を作る' }]} />
    <Segments label="すること" value={task} onChange={setTask} options={[{ value: 'insert', label: '5個を入れる' }, { value: 'search', label: `${WANTED} を探す` }, { value: 'removed', label: `${GONE} を消して ${WANTED} を探す` }]} />
    {method === 'open' && task === 'removed' && <Segments label="消したあとの棚" value={mark ? 'mark' : 'empty'} onChange={value => setMark(value === 'mark')} options={[{ value: 'empty', label: '空に戻す' }, { value: 'mark', label: '印を残す' }]} />}
    {method === 'open'
      ? <Cells from={0} label="7つの棚（0番から6番）" cells={s.slots.map((slot, at) => ({ text: slot === null ? '\u00a0' : slot === 'removed' ? '済' : slot, tone: at === s.at ? toneOf(s) : slot === 'removed' ? 'dim' : undefined, mark: s.key !== null && at === home(s.key) ? '本来' : '' }))} />
      : <MiniTable label="棚ごとの列" head={['棚', '並んでいる荷物']} tone={r => r === s.at ? toneOf(s) : undefined}
        rows={Array.from({ length: SHELVES }, (_, at) => [`${at}番`, <Chain key={at} keys={s.chains[at]} now={at === s.at && s.what !== 'removed' ? s.depth : null} />])} />}
    <Status tone={s.what === 'found' ? 'ok' : s.what === 'missing' ? 'warn' : undefined}>{say(s, method, task, player.last)}</Status>
    <PlayerButtons player={player} />
  </DemoCard>;
}

const COLUMNS = 20;
function Crowd() {
  const [n, setN] = useState(50);
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const table = crowdTable(n), looks = averageLooks(n), moved = table.filter(x => x === 'moved').length;
  const w = Math.max(260, Math.min(width, 520)), size = w / COLUMNS, h = Math.ceil(CROWD / COLUMNS) * size;
  return <DemoCard title="100個の棚を埋めていく">
    <DemoStepper label="入れた荷物" valueText={`${n} 個（占有率 ${(n / CROWD).toFixed(2)}）`} min={5} max={95} step={5} value={n} onChange={setN} />
    <div ref={ref} className={f.svgWrap}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`100個の棚のうち ${n} 個が埋まり、そのうち ${moved} 個は自分の棚からずれた荷物`}>
        {table.map((slot, at) => {
          const x = at % COLUMNS * size + 1.5, y = Math.floor(at / COLUMNS) * size + 1.5, side = size - 3;
          return <g key={at}>
            <rect x={x} y={y} width={side} height={side} rx={2} className={slot === 'own' ? f.fAccent : f.sLine} strokeWidth={1.2} />
            {slot === 'moved' && <><rect x={x} y={y} width={side} height={side} rx={2} className={f.fSoft} /><path d={`M ${x + 2} ${y + 2} L ${x + side - 2} ${y + side - 2} M ${x + side - 2} ${y + 2} L ${x + 2} ${y + side - 2}`} className={f.sError} strokeWidth={2} /></>}
          </g>;
        })}
      </svg>
    </div>
    <Note>塗りつぶし：計算どおりの棚に入った荷物。×：ふさがっていて、となりへずれた荷物（{moved} 個）。</Note>
    <DemoMetrics items={[
      { label: 'となりの空きへ', value: `${looks.open.toFixed(1)} 個`, accent: true },
      { label: '棚に列を作る', value: `${looks.chain.toFixed(1)} 個` },
    ]} />
    <Note>数字は、入っている荷物を1つ探すときに見る個数の平均です。100個の棚にでたらめな番号の荷物を入れる実験を200回して求めました。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'collide': Collide,
  'crowd': Crowd,
};
