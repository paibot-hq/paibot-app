import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, MiniTable, Note, PlayerButtons, Segments, Status, f, usePlayer } from '../kit';
import { COLUMNS, HEAD, ROWS, anomaly, compared, contradiction, settledBy, type Change, type Form } from './normalization-math';

// databases/normalization's demos. anomaly (step 1): the same three changes on one sheet and on the split tables. dependency
// (step 3, again in step 4): choose the left side and the right side, and two rows of the table contradict "left settles right" or not.

function Anomaly() {
  const [form, setForm] = useState<Form>('one');
  const [change, setChange] = useState<Change>('price');
  const states = anomaly(form, change);
  const player = usePlayer(states.length, `${form} ${change}`);
  const state = states[player.at];
  return <DemoCard title="1枚の表と、分けた表">
    <Segments label="表の形" value={form} onChange={setForm} options={[{ value: 'one', label: '1枚の表' }, { value: 'split', label: '分けた表' }]} />
    <Segments label="起きたこと" value={change} onChange={setChange} options={[{ value: 'price', label: '値上げ' }, { value: 'delete', label: '記録を消す' }, { value: 'join', label: '入会' }]} />
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.6rem 1rem', alignItems: 'flex-start' }}>
      {state.sheets.map(sheet => <div key={sheet.name} style={{ display: 'grid', gap: '.2rem', minWidth: 0 }}>
        <Note><b>{sheet.name}</b></Note>
        <MiniTable compact label={sheet.name} head={sheet.head} rows={sheet.rows} tone={(r, c) => sheet.marks[`${r} ${c}`]} />
      </div>)}
    </div>
    <Status tone={state.tone}>{state.text}</Status>
    <PlayerButtons player={player} />
  </DemoCard>;
}

function Dependency() {
  const [left, setLeft] = useState<number[]>([0]);
  const [right, setRight] = useState(2);
  const names = left.map(c => COLUMNS[c]).join('と');
  const pair = contradiction(left, right), rule = settledBy(left).includes(right), inside = left.includes(right);
  const same = pair && left.map(c => ROWS[pair[0]][c]).join('・');
  let status = '左の列を1つ以上選んでください。', tone: 'ok' | 'warn' | undefined;
  if (left.length > 0) {
    if (inside) status = `${COLUMNS[right]}は左にも入っているので、決まるのは当たり前です。`;
    else if (pair) { status = `決まりません。${names}が同じ ${same} なのに、${COLUMNS[right]}は ${ROWS[pair[0]][right]} と ${ROWS[pair[1]][right]} です。`; tone = 'warn'; }
    else if (rule) { status = `決まります。${names} → ${COLUMNS[right]}。`; tone = 'ok'; }
    else status = `この5行では食い違いません。でも、${names}が決まれば${COLUMNS[right]}も決まる、という約束はありません。`;
  }
  const whole = settledBy(left).length === COLUMNS.length;
  return <DemoCard title="左が決まれば、右も決まる？">
    <div style={{ display: 'grid', gap: '.35rem' }}>
      <Note><b>左の列</b>（いくつでも選べます）</Note>
      <div className={f.row} role="group" aria-label="左の列">{COLUMNS.map((name, c) =>
        <button key={name} type="button" className={f.button} aria-pressed={left.includes(c)} onClick={() => setLeft(left.includes(c) ? left.filter(x => x !== c) : [...left, c].sort((a, b) => a - b))}>{name}</button>)}</div>
      <Note><b>右の列</b>（1つ）</Note>
      <Segments label="右の列" value={right} onChange={setRight} options={COLUMNS.map((label, value) => ({ value, label }))} />
    </div>
    <MiniTable compact label="視聴記録" head={HEAD} rows={ROWS} tone={(r, c) => {
      if (pair && !inside && pair.includes(r)) return left.includes(c) ? 'on' : c === right ? 'bad' : undefined;
      return left.includes(c) ? 'on' : c === right && left.length > 0 && !pair ? (rule ? 'ok' : undefined) : undefined;
    }} />
    <Status tone={tone}>{status}</Status>
    <Note>{left.length === 0 ? '' : whole ? `${names}が決まれば、残りの列がすべて決まります。${left.length === 1 || left.every(c => settledBy(left.filter(x => x !== c)).length < COLUMNS.length) ? 'どれか1つを外すと決まらなくなるので、むだがありません。' : 'ただし、外しても困らない列が混ざっています。'}`
      : compared(left) ? `${names}だけで決まる列：${settledBy(left).filter(c => !left.includes(c)).map(c => COLUMNS[c]).join('、') || 'ありません'}。` : `${names}が同じ行は、この5行には1組もありません。`}</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'anomaly': Anomaly,
  'dependency': Dependency,
};
