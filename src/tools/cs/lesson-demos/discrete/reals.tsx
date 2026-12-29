import { useState } from 'react';
import type { LessonDemos } from '../index';
import { Bits, Cells, DemoCard, DemoMetrics, MiniTable, PlayerButtons, Segments, Status, f, usePlayer, type Cell } from '../kit';
import { BIAS, EXPONENT_BITS, FRACTION_BITS, additions, bitsOfHalf, gapOf, kindOf, nearestHalf, nextHalf, partsOf, trueSum, valueOf, type Half } from './reals-math';

// discrete/reals's demos. half (step 3): the sixteen bits of a half-precision number to flip, its value and the gap to the next one.
// order (step 6): 1000 and ten small numbers on a calculator with four digits, the big one first or last.

const plain = (x: number) => {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN（数ではない）';
  const size = Math.abs(x), text = size !== 0 && size < 0.0001 ? `約 ${size.toFixed(10).replace(/0+$/, '')}` : `${size}`;
  return x < 0 || Object.is(x, -0) ? (text.startsWith('約') ? text.replace('約 ', '約 −') : `−${text}`) : text;
};

const PRESETS = [{ value: 1, label: '1' }, { value: 0.1, label: '0.1' }, { value: 6.5, label: '6.5' }, { value: 2048, label: '2048' }, { value: 65504, label: '最大の数' }] as const;
const POWERS = Array.from({ length: EXPONENT_BITS }, (_, i) => `${2 ** (EXPONENT_BITS - 1 - i)}`);
const PARTS = Array.from({ length: FRACTION_BITS }, (_, i) => `1/${2 ** (i + 1)}`);

function HalfPrecision() {
  const [half, setHalf] = useState<Half>(() => nearestHalf(1));
  const [preset, setPreset] = useState<number | null>(1);
  const bits = bitsOfHalf(half), value = valueOf(half), kind = kindOf(half), gap = gapOf(half);
  const flip = (index: number) => { setHalf(partsOf(bits.map((bit, at) => at === index ? 1 - bit : bit))); setPreset(null); };
  const fraction = bits.slice(1 + EXPONENT_BITS).join('').replace(/0+$/, '') || '0', sign = half.sign ? '−' : '＋';
  const formula = kind === 'normal' ? `${sign}(1.${fraction})₂ × 2 の ${`${half.exponent - BIAS}`.replace('-', '−')} 乗`
    : kind === 'subnormal' ? `${sign}(0.${fraction})₂ × 2 の −14 乗` : kind === 'zero' ? 'すべて0は、特別に 0 と決めてあります' : '指数部がすべて1は、特別な値です';
  let status = `指数部 ${half.exponent} から 15 を引いて ${`${half.exponent - BIAS}`.replace('-', '−')} 乗。値は ${plain(value)} です。`;
  if (kind === 'infinity') status = '表せる最大の数を超えました。無限大として扱います。';
  else if (kind === 'nan') status = '「数ではない」という印です。0 ÷ 0 のような計算の結果に使います。';
  else if (kind === 'zero') status = '先頭の1を補わず、0 を表します。';
  else if (kind === 'subnormal') status = `0 にごく近い数では、先頭の1を補いません。値は ${plain(value)} です。`;
  else if (preset === 0.1) status = `いちばん近い数は ${plain(value)} です。0.1 ちょうどは、どうビットを並べても書けません。`;
  else if (value === 2048) status = '2048 の次は 2050 です。2049 は書けません。';
  return <DemoCard title="16ビットで小数を作る">
    <Segments label="数を選ぶ" value={preset} onChange={x => { setPreset(x); setHalf(nearestHalf(x)); }} options={PRESETS} />
    {([['符号部', 0, 1, ['＋−']], ['指数部', 1, EXPONENT_BITS, POWERS], ['仮数部', 1 + EXPONENT_BITS, FRACTION_BITS, PARTS]] as const).map(([name, from, count, weights]) =>
      <div key={name}>
        <p className={f.readout}><b>{name}</b>（{count}ビット）</p>
        <Bits label={name} bits={bits.slice(from, from + count)} weights={weights} onFlip={at => flip(from + at)} />
      </div>)}
    <p className={f.readout}><b>{formula}</b></p>
    <DemoMetrics items={[
      { label: '値', value: plain(value), accent: true },
      { label: '次の数（0から遠いほう）までの間隔', value: gap === null ? 'なし' : plain(gap) },
    ]} />
    <Status tone={kind === 'infinity' || kind === 'nan' || preset === 0.1 ? 'warn' : undefined}>{status}</Status>
    <div className={f.row}>
      <button type="button" className={f.button} disabled={gap === null} onClick={() => { setHalf(nextHalf(half)); setPreset(null); }}>次の数へ進む</button>
    </div>
  </DemoCard>;
}

const tenths = (x: number) => x % 10 === 0 ? `${x / 10}` : (x / 10).toFixed(1);

function Order() {
  const [order, setOrder] = useState<'big-first' | 'small-first'>('big-first');
  const [small, setSmall] = useState(4);
  const rows = additions(small, order), player = usePlayer(rows.length + 1, `${order} ${small}`);
  const row = player.at === 0 ? null : rows[player.at - 1], truth = trueSum(small);
  const numbers = [rows[0].sum, ...rows.map(r => r.added)];
  const cells: Cell[] = numbers.map((x, at) => ({ text: tenths(x), tone: at === player.at && row ? 'now' : at <= player.at ? 'dim' : undefined }));
  const shown = rows.slice(Math.max(0, player.at - 3), player.at);
  const total = row ? row.kept : numbers[0];
  let status = `${tenths(numbers[0])} から始めて、左から順に足していきます。`;
  if (row) {
    status = row.exact === row.kept ? `${tenths(row.sum)} ＋ ${tenths(row.added)} ＝ ${tenths(row.kept)}。4桁に収まるので、ずれません。`
      : `${tenths(row.sum)} ＋ ${tenths(row.added)} ＝ ${tenths(row.exact)} を4桁に丸めて ${tenths(row.kept)}。`;
    if (player.last) status = total === truth ? `答えは ${tenths(total)}。本当の答えとぴったり一致しました。` : `答えは ${tenths(total)}。本当の答え ${tenths(truth)} と ${tenths(Math.abs(truth - total))} もずれました。`;
  }
  return <DemoCard title="4桁の電卓で、1000 と小さな数を足す">
    <Segments label="足す順番" value={order} onChange={setOrder} options={[{ value: 'big-first', label: '大きい数から' }, { value: 'small-first', label: '小さい数から' }]} />
    <Segments label="小さな数" value={small} onChange={setSmall} options={[{ value: 4, label: '0.4 を10回' }, { value: 6, label: '0.6 を10回' }]} />
    <Cells cells={cells} from={null} label="足す数（左から順に）" />
    <DemoMetrics items={[
      { label: '電卓の表示', value: tenths(total), accent: true },
      { label: '本当の答え（全部足したとき）', value: tenths(truth) },
    ]} />
    {shown.length > 0 && <MiniTable label="直前の計算" head={['計算', '丸める前', '丸めた後']} rows={shown.map(r => [`${tenths(r.sum)} ＋ ${tenths(r.added)}`, tenths(r.exact), tenths(r.kept)])}
      tone={(r, column) => column === 2 && shown[r].exact !== shown[r].kept ? 'bad' : undefined} />}
    <Status tone={player.last ? (total === truth ? 'ok' : 'warn') : undefined}>{status}</Status>
    <PlayerButtons player={player} />
  </DemoCard>;
}

export const demos: LessonDemos = {
  'half': HalfPrecision,
  'order': Order,
};
