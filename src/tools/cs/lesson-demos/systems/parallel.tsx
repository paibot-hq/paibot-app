import { useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, DemoMetrics, DemoStepper, MiniTable, Note, Segments, Status, TimeChart } from '../kit';
import { COPIES, JOB, NEW, OLD, canRead, canWrite, copiesAt, limitOf, readings, shared, type Moment } from './parallel-math';

// systems/parallel's demos. workers (steps 1 and 2): a job shared by twice as many people each time, of which a part cannot be shared.
// quorum (steps 5 and 6): three copies of a number; how many a write waits for, how many a read asks, and a line that is cut.

const PERCENTS = [50, 80, 90, 95, 99] as const;
const times = (x: number) => `${Number(x.toFixed(x < 10 ? 2 : 1))}`;

function Workers() {
  const [percent, setPercent] = useState(90);
  const [power, setPower] = useState(1);
  const rows = Array.from({ length: power + 1 }, (_, k) => shared(percent, 2 ** k)), last = rows[power], limit = limitOf(percent);
  const status = power === 0 ? `1人なら${JOB}分。このうち${last.alone}分は、1人でしか進められません。`
    : `${last.people}人で${times(last.total)}分。速さは${times(last.speedup)}倍です。${last.alone / last.total > 0.9 ? '残った時間のほとんどが、手分けできない部分です。' : ''}`;
  return <DemoCard title="人数を2倍、2倍と増やしてみる">
    <Segments label="手分けできる割合" value={percent} onChange={setPercent} options={PERCENTS.map(value => ({ value, label: `${value}%` }))} />
    <DemoStepper label="人数" valueText={`${last.people} 人`} min={0} max={10} step={1} value={power} onChange={setPower} />
    <TimeChart label={rows.map(row => `${row.people}人なら${times(row.total)}分`).join('、')} end={JOB} unit="分"
      rows={rows.map(row => ({ name: `${row.people}人`, spans: [{ from: 0, to: row.alone, tone: 'bad' as const }, { from: row.alone, to: row.total, tone: 'ok' as const }] }))} />
    <Note>選んだ割合は、全体のうち手分けできる部分です。赤は手分けできない部分、緑は手分けできる部分。横軸は終わるまでの分です。</Note>
    <Status>{status}</Status>
    <DemoMetrics items={[{ label: 'いまの速さ', value: `${times(last.speedup)} 倍`, accent: true }, { label: '何人いても越えられない速さ', value: `${times(limit)} 倍` }]} />
  </DemoCard>;
}

const COUNTS = [1, 2, 3] as const;
const caption = { fontSize: '.85rem', minWidth: '7.5em' } as const;

function Quorum() {
  const [w, setW] = useState(1);
  const [r, setR] = useState(1);
  const [cut, setCut] = useState<'on' | 'off'>('on');
  const [moment, setMoment] = useState<Moment>('after');
  const s = { w, r, cut: cut === 'off' }, writes = canWrite(s), reads = canRead(s), values = copiesAt(moment, s), found = readings(moment, s);
  const stale = moment !== 'before' && writes ? found.filter(x => x.seen === OLD).length : 0;
  const status = moment === 'before' ? `まだ誰も「いいね」を押していません。どの写しも${OLD}です。`
    : !writes ? `${w}つに届くまで待つ約束なのに、Cに届きません。書込みは完了できず、止まったままです。`
      : !reads ? `${r}つに問い合わせる約束なのに、Cが答えません。最新かどうか確かめられず、読出しは止まったままです。`
        : moment === 'later' ? (s.cut ? 'AとBには行き渡りました。通信が戻るまで、Cは古いままです。' : `全部の写しに行き渡り、どこを読んでも${NEW}です。これが結果整合性の「やがてそろう」です。`)
          : stale ? `書く${w}＋読む${r}は${w + r}で、写しの数3を超えていません。古い${OLD}しか見えない組が、${stale}通りあります。`
            : w + r > 3 ? `書く${w}＋読む${r}は${w + r}で、写しの数3より大きい。どの組で読んでも、新しい${NEW}に必ず出会います。` : `いまはたまたま、どの組でも${NEW}が見えます。`;
  const choice = (label: string, value: number, set: (value: number) => void) => <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '.5rem' }}>
    <span style={caption}>{label}</span><Segments label={label} value={value} onChange={set} options={COUNTS.map(x => ({ value: x, label: `${x}` }))} />
  </div>;
  return <DemoCard title="3つの写しの、いくつに確かめる？">
    {choice('書くとき待つ数', w, setW)}
    {choice('読むとき見る数', r, setR)}
    <Segments label="時点" value={moment} onChange={setMoment} options={[{ value: 'before', label: '書く前' }, { value: 'after', label: '書いた直後' }, { value: 'later', label: 'しばらく後' }]} />
    <Cells label="それぞれの写しにある「いいね」の数" from={null} cells={COPIES.map((name, k) => ({
      text: `${name}：${values[k]}`, tone: s.cut && k === 2 ? 'bad' as const : values[k] === NEW ? 'ok' as const : undefined, mark: s.cut && k === 2 ? '通信なし' : values[k] === NEW ? '新しい' : moment === 'before' ? '' : '古い',
    }))} />
    {found.length > 0 && <MiniTable label="読む組と、見える値" head={['読む組', '見える値']} rows={found.map(x => [x.group.map(k => COPIES[k]).join('と'), x.seen])}
      tone={(row, column) => column === 0 || moment === 'before' || !writes ? undefined : found[row].seen === NEW ? 'ok' : 'bad'} />}
    <Status tone={moment === 'before' ? undefined : !writes || !reads || stale ? 'warn' : 'ok'}>{status}</Status>
    <Segments label="Cとの通信" value={cut} onChange={setCut} options={[{ value: 'on', label: 'つながっている' }, { value: 'off', label: 'Cとの通信を切る' }]} />
    <Note>「いいね」が押されて、{OLD}から{NEW}になるところです。約束した数の写しに書けた瞬間が「書いた直後」で、残りの写しにはあとから届きます。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'workers': Workers,
  'quorum': Quorum,
};
