import { useMemo, useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, DemoMetrics, DemoStepper, Note, PlayerButtons, Segments, Status, usePlayer, type Cell } from '../kit';
import { WORK, months, points, rework, showings, sprints, type Item } from './processes-math';

// software-engineering/processes's demos. feedback (step 2): twelve months of work, how often the customer sees it, and what a change of
// their wish costs. sprint (step 4): two sprints, an event a step; a wish that comes in the middle waits in the backlog or is pushed in.

function Feedback() {
  const [every, setEvery] = useState(12);
  const [changes, setChanges] = useState<'yes' | 'no'>('yes');
  const [month, setMonth] = useState(4);
  const changed = changes === 'yes' ? month : null, again = rework(every, changed), seen = month + again - 1;
  const cells: Cell[] = months(every, changed).map(cell => ({
    text: cell.kind === 'waste' ? '×' : cell.kind === 'redo' ? '直' : '○', tone: cell.kind === 'waste' ? 'bad' : cell.kind === 'redo' ? 'now' : 'ok', mark: cell.shown ? '見せる' : '',
  }));
  return <DemoCard title="見せる間隔と、作り直しの量">
    <Segments label="客に見せる間隔" value={every} onChange={setEvery} options={[{ value: 12, label: '最後に1回' }, { value: 6, label: '6か月ごと' }, { value: 3, label: '3か月ごと' }, { value: 1, label: '毎月' }]} />
    <Segments label="客の望み" value={changes} onChange={setChanges} options={[{ value: 'yes', label: '望みが途中で変わる' }, { value: 'no', label: '変わらない' }]} />
    {changes === 'yes' && <DemoStepper label="望みが変わるのは" valueText={`${month}か月目`} min={1} max={WORK} step={1} value={month} onChange={setMonth} />}
    <Cells cells={cells} label="1マスが1か月（○ 使える、× むだになった、直 作り直し）" />
    <DemoMetrics items={[{ label: '客に見せる回数', value: `${showings(every)} 回` }, { label: '作り直し', value: `${again} か月ぶん`, accent: true }, { label: '完成', value: `${WORK + again} か月目` }]} />
    <Status tone={again > 3 ? 'warn' : 'ok'}>{changed === null ? `望みが変わらなければ、作り直しは出ません。見せる回数の少なさは、むしろ手間の節約です。`
      : again === 1 ? `${seen}か月目の終わりに見せて、すぐ気づけました。むだは1か月ぶんです。`
        : `気づいたのは、${seen}か月目の終わりに見せたとき。${month}か月目から作った ${again}か月ぶんがむだになりました。`}</Status>
  </DemoCard>;
}

function List({ name, items, empty }: { name: string; items: readonly Item[]; empty: string }) {
  return <Cells label={`${name}（合計 ${points(items)}）`} from={null} empty={empty} cells={items.map(item => ({ text: `${item.name} ${item.points}`, tone: item.fresh ? 'now' : undefined }))} />;
}

function Sprint() {
  const [push, setPush] = useState<'wait' | 'push'>('wait');
  const states = useMemo(() => sprints(push === 'push'), [push]);
  const player = usePlayer(states.length, push), s = states[player.at];
  return <DemoCard title="注文アプリを2スプリントで">
    <Segments label="途中で来た要望は" value={push} onChange={setPush} options={[{ value: 'wait', label: '要望は一覧に入れる' }, { value: 'push', label: '要望を割り込ませる' }]} />
    <Note><b>{s.event}</b></Note>
    <List name="ほしいものの一覧" items={s.product} empty="なし" />
    <List name="今回やること" items={s.sprint} empty="いまは空" />
    <List name="できあがり" items={s.done} empty="まだない" />
    <Status tone={s.tone}>{s.say}</Status>
    <PlayerButtons player={player} />
  </DemoCard>;
}

export const demos: LessonDemos = {
  'feedback': Feedback,
  'sprint': Sprint,
};
