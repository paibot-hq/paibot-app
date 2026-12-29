import { useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, DemoMetrics, MiniTable, Note, PressGrid, Segments, Status, f, type Cell } from '../kit';
import { BASE, CHANGES, CULPRITS, MINE, START, YOURS, merge, middle, suspects, tryVersion, type From, type Search } from './maintenance-math';

// software-engineering/maintenance's demos. merge (step 2): two people change the lines of the same notice, and the changes are put
// together line by line. bisect (step 3): which of sixteen changes broke the program, found by trying versions.

const NONE = BASE.map(() => false);
const SOURCE: Record<From, string> = { base: 'そのまま', mine: '葵さん', yours: '蓮さん', both: '2人とも', conflict: '衝突' };

function Merge() {
  const [mine, setMine] = useState<readonly boolean[]>([false, true, false, false, false]);
  const [yours, setYours] = useState<readonly boolean[]>([false, false, false, true, false]);
  const merged = merge(mine, yours), conflicts = merged.flatMap(({ from }, k) => from === 'conflict' ? [k + 1] : []);
  const flip = (list: readonly boolean[], at: number) => list.map((on, k) => k === at ? !on : on);
  return <DemoCard title="2人の直しを、1つに合わせる">
    <Note>元のお知らせの、どの行を直しますか。押すと、その人が直した行になります。</Note>
    <PressGrid label="直した行" corner="行" rows={BASE.map((_, k) => `${k + 1}`)} columns={['葵さん', '蓮さん']}
      cell={(r, c) => { const on = c === 0 ? mine[r] : yours[r]; return { text: on ? (c === 0 ? MINE : YOURS)[r] : '直さない', tone: on ? (merged[r].from === 'conflict' ? 'bad' : 'on') : 'dim' }; }}
      name={(r, c) => `${r + 1}行目を、${c === 0 ? '葵' : '蓮'}さんが直すかどうか`} onPick={(r, c) => c === 0 ? setMine(list => flip(list, r)) : setYours(list => flip(list, r))} />
    <MiniTable label="合わせた結果" head={['行', '合わせた結果', 'だれの直し']} rows={merged.map(({ text, from }, k) => [k + 1, text ?? '？', SOURCE[from]])}
      tone={(row, column) => column === 0 ? undefined : merged[row].from === 'conflict' ? 'bad' : merged[row].from === 'base' ? undefined : 'ok'} />
    <Status tone={conflicts.length ? 'warn' : 'ok'}>{conflicts.length ? `${conflicts.join('、')}行目は、2人が別々の内容に直しています。どちらにするかは、人が決めます。`
      : merged.every(({ from }) => from === 'base') ? 'まだ、だれも直していません。' : 'ぶつかる行はありません。直した内容は、すべて残りました。'}</Status>
    <div className={f.row}><button type="button" className={f.button} onClick={() => { setMine(NONE); setYours(NONE); }}>全部元に戻す</button></div>
  </DemoCard>;
}

function Bisect() {
  const [culprit, setCulprit] = useState<number>(CULPRITS[0]);
  const [search, setSearch] = useState<Search>(START);
  const left = suspects(search), done = left === 1, last = search.tried.at(-1);
  const pick = (version: number) => setSearch(s => tryVersion(s, version, culprit));
  const cells: Cell[] = Array.from({ length: CHANGES }, (_, k) => {
    const n = k + 1;
    return { text: n <= search.good ? '○' : done && n === search.bad ? '犯' : n >= search.bad ? '×' : '？', tone: n <= search.good ? 'ok' : done && n === search.bad ? 'on' : n >= search.bad ? 'bad' : undefined, mark: search.tried.includes(n) ? '試した' : '' };
  });
  return <DemoCard title="16個の変更から、犯人を探す">
    <Segments label="事件" value={culprit} onChange={next => { setCulprit(next); setSearch(START); }} options={CULPRITS.map((value, k) => ({ value, label: `事件${k + 1}` }))} />
    <Note>変更1の前は動いていて、変更16のあとは動きません。変更の番号を押すと、そこまで戻して試せます。</Note>
    <Cells cells={cells} label="○ 動く、× 動かない、？ まだ分からない" onPick={at => pick(at + 1)} />
    <DemoMetrics items={[{ label: '試した回数', value: `${search.tried.length} 回`, accent: true }, { label: '疑わしい変更', value: `${left} 個` }]} />
    <Status tone={done ? 'ok' : undefined}>{done ? `変更${search.bad - 1}までは動き、変更${search.bad}で動かなくなりました。犯人は変更${search.bad}です。`
      : last === undefined ? '好きなところを試すか、「真ん中を試す」を押してください。'
        : last === search.good ? `変更${last}の時点では動きました。犯人は、それより後です。` : `変更${last}の時点で、もう動きません。犯人は、変更${last}か、それより前です。`}</Status>
    <div className={f.row}>
      <button type="button" className={f.button} disabled={done} onClick={() => pick(middle(search))}>真ん中を試す</button>
      <button type="button" className={f.button} disabled={!search.tried.length} onClick={() => setSearch(START)}>最初から</button>
    </div>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'merge': Merge,
  'bisect': Bisect,
};
