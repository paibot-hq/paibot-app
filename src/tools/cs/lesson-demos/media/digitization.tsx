import { useEffect, useMemo, useRef, useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoMetrics, DemoStepper, MiniTable, Note, Segments, Status, f, fmt, useElementWidth } from '../kit';
import { HEIGHT, METHODS, WIDTH, enough, folded, fullBytes, meanError, samples, scene, stepSize, unseen, waveAt, type Method, type Picture, type Share } from './digitization-math';

// media/digitization's demos. wave (step 2, and again in step 3): how often a wave is picked up and how fine its scale is, with the false
// slower wave that appears when it is picked up too seldom. photo (step 6): one picture cut to the same amount of data in three ways.

function Wave() {
  const [frequency, setFrequency] = useState(2);
  const [rate, setRate] = useState(16);
  const [bits, setBits] = useState(2);
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(260, Math.min(width, 560)), h = 190, pad = 10, mid = 88, tall = 74;
  const x = (t: number) => pad + t * (w - 2 * pad), y = (height: number) => mid - height * tall;
  const curve = (hz: number) => Array.from({ length: 241 }, (_, i) => `${i ? 'L' : 'M'} ${x(i / 240).toFixed(1)} ${y(waveAt(hz, i / 240)).toFixed(1)}`).join(' ');
  const dots = samples(frequency, rate, bits), ok = enough(frequency, rate), slow = unseen(frequency, rate) ? 0 : folded(frequency, rate), step = stepSize(bits);
  const worst = Math.max(...dots.map(dot => Math.abs(dot.height - dot.rounded)));
  const status = ok ? `1秒に${frequency}回ゆれる波を、${rate}回拾いました。2倍の${2 * frequency}回より多いので、波の形を取り戻せます。`
    : rate === 2 * frequency ? 'ちょうど2倍です。どの点も波の真ん中に当たり、ゆれが見えなくなりました（破線）。'
      : slow === 0 ? '拾う回数が足りません。どの点も波の真ん中に当たり、止まっているようにしか見えません（破線）。'
        : `拾う回数が足りません。同じ点を通る、1秒に${Math.abs(slow)}回のゆっくりした波（破線）に見えてしまいます。`;
  return <DemoCard title="波を、点と目盛りで書き取る">
    <div ref={ref} className={f.svgWrap}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`1秒間の波と、${rate}回拾った点`}>
        {bits <= 4 && Array.from({ length: 2 ** bits }, (_, level) => <line key={level} x1={pad} x2={w - pad} y1={y(-1 + (level + 0.5) * step)} y2={y(-1 + (level + 0.5) * step)} className={f.sLine} strokeWidth={1} />)}
        <path d={curve(frequency)} className={f.sMuted} strokeWidth={1.8} />
        {!ok && <path d={curve(slow)} className={`${f.sError} ${f.dash}`} strokeWidth={2.4} />}
        {dots.map(dot => <g key={dot.t}>
          <line x1={x(dot.t)} x2={x(dot.t)} y1={y(dot.height)} y2={y(dot.rounded)} className={f.sAccent} strokeWidth={1.5} />
          <circle cx={x(dot.t)} cy={y(dot.rounded)} r={rate > 28 ? 3 : 4.2} className={f.fAccent} />
        </g>)}
        <text x={pad} y={h - 6} className={f.tMuted}>0秒</text>
        <text x={w - pad} y={h - 6} textAnchor="end" className={f.tMuted}>1秒</text>
      </svg>
    </div>
    <Status tone={ok ? undefined : 'warn'}>{status}</Status>
    <DemoStepper label="波の速さ" valueText={`1秒に ${frequency} 回`} min={1} max={12} step={1} value={frequency} onChange={setFrequency} />
    <DemoStepper label="拾う回数" valueText={`1秒に ${rate} 回`} min={4} max={40} step={1} value={rate} onChange={setRate} />
    <DemoStepper label="目盛りの細かさ" valueText={`${bits} ビット（${2 ** bits} 段階）`} min={1} max={6} step={1} value={bits} onChange={setBits} />
    <DemoMetrics items={[
      { label: '1秒のデータ量', value: `${rate} × ${bits} = ${rate * bits} ビット`, accent: true },
      { label: '高さのずれ（最大。波の幅を2とする）', value: fmt(worst, 3) },
    ]} />
    <Note>灰色が元の波、点が書き取った値、点から出る短い線が目盛りに合わせたときのずれです。</Note>
  </DemoCard>;
}

// A picture drawn pixel for pixel, each a sharp square however large it is shown.
function Canvas({ picture, label }: { picture: Picture; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = ref.current?.getContext('2d');
    if (!context) return;
    const image = context.createImageData(picture.width, picture.height);
    for (let i = 0; i < picture.width * picture.height; i++) {
      for (let k = 0; k < 3; k++) image.data[i * 4 + k] = picture.data[i * 3 + k];
      image.data[i * 4 + 3] = 255;
    }
    context.putImageData(image, 0, 0);
  }, [picture]);
  return <canvas ref={ref} width={picture.width} height={picture.height} role="img" aria-label={label} style={{ display: 'block', width: '100%', maxWidth: 512, margin: '0 auto', aspectRatio: `${WIDTH} / ${HEIGHT}`, imageRendering: 'pixelated', borderRadius: 8 }} />;
}

const SHARES: { value: Share; label: string }[] = [{ value: 1, label: '全部' }, { value: 2, label: '1/2' }, { value: 4, label: '1/4' }, { value: 8, label: '1/8' }];
const WAYS: { value: Method; label: string }[] = [{ value: 'pixels', label: '画素を減らす' }, { value: 'colours', label: '色を減らす' }, { value: 'detail', label: '目立たない波を捨てる' }];
function Photo() {
  const [method, setMethod] = useState<Method>('pixels');
  const [share, setShare] = useState<Share>(4);
  const original = useMemo(scene, []);
  const made = useMemo(() => WAYS.map(way => { const picture = METHODS[way.value](original, share); return { ...way, picture, error: meanError(original, picture) }; }), [original, share]);
  const now = made.find(way => way.value === method)!, bytes = Math.round(fullBytes(WIDTH, HEIGHT, 24) / share), bits = 8 / share;
  const how = { pixels: `${now.picture.width}×${now.picture.height} 画素。1つのマスが大きくなりました。`, colours: `赤・緑・青が ${2 ** bits} 段階ずつ、全部で ${(2 ** (3 * bits)).toLocaleString('ja-JP')} 色です。`, detail: '8×8画素ごとに「細かさの違う波」に分け、量の小さい波を捨てました。' }[method];
  const best = made.reduce((a, b) => b.error < a.error ? b : a);
  const status = share === 1 ? `元の絵です。${WIDTH}×${HEIGHT} 画素で、1画素に24ビット。まだ何も減らしていません。` : how;
  return <DemoCard title="同じ量まで減らすなら、どれがきれい？">
    <Segments label="残すデータ量" value={share} onChange={setShare} options={SHARES} />
    <Segments label="減らし方" value={method} onChange={setMethod} options={WAYS} />
    <Canvas picture={now.picture} label={`湖と小屋の夕景。${share === 1 ? '元のまま' : now.label}`} />
    <Status tone={share > 1 && now === best ? 'ok' : undefined}>{status}</Status>
    <DemoMetrics items={[{ label: 'データ量', value: `${share === 1 ? '' : '約 '}${bytes.toLocaleString('ja-JP')} バイト`, accent: true }]} />
    {share > 1 && <MiniTable label="減らし方ごとの、元の絵とのずれ" head={['減らし方', '色のずれの平均']} rows={made.map(way => [way.label, fmt(way.error, 1)])} tone={(row, column) => made[row].value === method ? 'on' : made[row] === best && column === 1 ? 'ok' : undefined} />}
    <Note>ずれは、赤・緑・青の値（0〜255）が元の絵といくつ違うかの平均です。3つ目は、JPEG の考え方を単純にしたものです。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'wave': Wave,
  'photo': Photo,
};
