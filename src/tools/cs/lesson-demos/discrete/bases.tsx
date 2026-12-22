import { useState } from 'react';
import type { LessonDemos } from '../index';
import { Bits, DemoCard, DemoMetrics, MiniTable, Note, PlayerButtons, Segments, Status, f, usePlayer } from '../kit';
import { DECIMALS, bitsOf, digitsOf, doubling, hexOf, valueOf } from './bases-math';

// discrete/bases's demos. color (step 4): the eight bits of a colour's red, green or blue, in two groups of four, each a hex digit.
// doubling (step 6): a decimal turned into binary by doubling, which ends (0.625) or goes round for ever (0.1).

const CHANNELS = [{ value: 0, label: '赤' }, { value: 1, label: '緑' }, { value: 2, label: '青' }] as const;
const WEIGHTS = ['8', '4', '2', '1'];

function Color() {
  const [levels, setLevels] = useState([0, 153, 0]);
  const [channel, setChannel] = useState(0);
  const value = levels[channel], bits = bitsOf(value, 8), code = `#${levels.map(level => hexOf(level, 2)).join('')}`;
  const set = (next: number) => setLevels(levels.map((level, at) => at === channel ? next : level));
  const flip = (index: number) => set(valueOf(bits.map((bit, at) => at === index ? 1 - bit : bit)));
  const name = CHANNELS[channel].label;
  return <DemoCard title="スイッチで色コードを作る">
    <Segments label="動かす色" value={channel} onChange={setChannel} options={CHANNELS} />
    {[0, 4].map(from => {
      const four = bits.slice(from, from + 4), part = valueOf(four);
      return <div key={from} className={f.row} style={{ alignItems: 'end' }}>
        <Bits label={from === 0 ? '左の4桁' : '右の4桁'} bits={four} weights={WEIGHTS} onFlip={at => flip(from + at)} />
        <span className={f.readout} style={{ minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>＝ {part} → <b style={{ fontSize: '1.3rem', marginLeft: '.35em' }}>{hexOf(part, 1)}</b></span>
      </div>;
    })}
    {/* The colour is what the reader makes, not one of the page's own. */}
    <div role="img" aria-label={`色コード ${code} の色`} style={{ height: 56, borderRadius: 8, border: '1px solid var(--line)', background: code }} />
    <DemoMetrics items={[
      { label: `${name}の強さ（10進数）`, value: `${Math.floor(value / 16)}×16＋${value % 16}＝${value}` },
      { label: '色コード', value: code, accent: true },
    ]} />
    <Status tone={code === '#FF9900' ? 'ok' : undefined}>{code === '#FF9900' ? '赤の 1111 1111 が FF に縮まり、#FF9900 の橙色ができました。'
      : value === 255 ? `${name}は 1111 1111、つまり FF。これより強くはできません。` : `${name}の ${bits.slice(0, 4).join('')} ${bits.slice(4).join('')} は、16進数で ${hexOf(value, 2)} です。`}</Status>
    <div className={f.row}>
      <button type="button" className={f.button} onClick={() => set(255)}>{name}を全部つける</button>
      <button type="button" className={f.button} onClick={() => set(0)}>{name}を全部消す</button>
    </div>
  </DemoCard>;
}

function Doubling() {
  const [text, setText] = useState<string>('0.625');
  const run = doubling(text), { rows, scale, cycleFrom, cycleLength } = run;
  const player = usePlayer(rows.length + 1, text);
  const shown = rows.slice(0, player.at), row = shown.at(-1);
  const looped = cycleFrom !== null && cycleLength !== null && player.at >= cycleFrom + cycleLength;
  const cycle = looped ? digitsOf(run).slice(cycleFrom, cycleFrom + cycleLength) : '';
  const show = (x: number) => String(x / scale);
  let status = `${text} を2倍していきます。何桁で終わるか、予想してから進めてください。`;
  if (row) {
    status = `${show(row.before)} × 2 ＝ ${show(row.doubled)}。${row.digit} を取り出して、残りは ${show(row.rest)}。`;
    if (row.rest === 0) status = `残りが 0 になりました。${text} は、2進数では ${player.at}桁でぴったり終わります。`;
    else if (looped && cycleFrom !== null) status = player.at === cycleFrom + cycleLength! ? `残りが、前にも出た ${show(row.rest)} に戻りました。ここから先は ${cycle} のくり返しで、終わりません。` : `${status}${cycle} の2周目です。`;
  }
  return <DemoCard title="2倍して、整数の部分を取り出す">
    <Segments label="10進数の小数" value={text} onChange={setText} options={DECIMALS.map(value => ({ value, label: value }))} />
    <p className={f.status}>2進数：{row ? `0.${digitsOf(run, player.at)}${row.rest === 0 ? '' : '…'}` : '0.？'}</p>
    {row && <MiniTable label="2倍していく手順" head={['桁', '残り × 2', '取り出す', '次の残り']}
      rows={shown.map((r, at) => [`${at + 1}`, `${show(r.before)} × 2 ＝ ${show(r.doubled)}`, r.digit, show(r.rest)])}
      tone={(r, column) => column === 3 && looped && rows[r].rest === rows[cycleFrom! + cycleLength! - 1].rest ? 'bad' : r === player.at - 1 && column === 2 ? 'now' : undefined} />}
    <Status tone={row?.rest === 0 ? 'ok' : looped ? 'warn' : undefined}>{status}</Status>
    <PlayerButtons player={player} />
    {looped && <Note>色の付いた「次の残り」は同じ値です。同じ残りからは、いつも同じ数字が出てきます。</Note>}
  </DemoCard>;
}

export const demos: LessonDemos = {
  'color': Color,
  'doubling': Doubling,
};
