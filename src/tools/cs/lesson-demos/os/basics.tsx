import { useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, DemoMetrics, Note, PlayerButtons, Segments, Status, f, useElementWidth, usePlayer, type Cell } from '../kit';
import { ACTS, FRESH, TEXT, crash, flush, held, journey, put, type Act, type Lane, type Stop } from './basics-math';

// os/basics's demos. gate (step 4): what becomes of four things an app tries, with and without the CPU's two modes.
// buffer (step 5): a line written letter by letter, asking the kernel each time or a buffer at a time; the app can be killed on the way.

const LANES: readonly { lane: Lane; name: string }[] = [{ lane: 'app', name: 'アプリ' }, { lane: 'kernel', name: 'カーネル' }, { lane: 'disk', name: 'ディスク' }];

// The way of a request through the three layers, left to right; what is to come is not drawn.
function Way({ stops, at, modes }: { stops: readonly Stop[]; at: number; modes: boolean }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(250, Math.min(width, 520)), left = 72, rowH = 54, top = 4, wall = 14, h = top + 3 * rowH + wall + 4;
  const y = (lane: Lane) => top + rowH / 2 + (lane === 'app' ? 0 : lane === 'kernel' ? rowH + wall : 2 * rowH + wall);
  const x = (k: number) => left + 26 + k * (w - left - 48) / 4;
  const color = (stop: Stop) => stop.end === 'bad' ? 'var(--error)' : stop.end === 'ok' ? 'var(--success)' : 'var(--accent)';
  const shown = stops.slice(0, at + 1);
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${shown.map(stop => LANES.find(({ lane }) => lane === stop.lane)!.name).join('、')}の順に進みました`}>
      <rect x={1} y={top} width={w - 2} height={rowH} rx={8} className={f.sLine} strokeWidth={1.5} />
      <rect x={1} y={top + rowH + wall} width={w - 2} height={2 * rowH} rx={8} className={f.fSoft} />
      <line x1={0} x2={w} y1={top + rowH + wall / 2} y2={top + rowH + wall / 2} className={modes ? f.sText : f.sLine} strokeWidth={modes ? 3 : 1.5} strokeDasharray={modes ? undefined : '3 5'} />
      {LANES.map(({ lane, name }) => <text key={lane} x={10} y={y(lane) + 5} className={f.tText} style={{ fontWeight: 600 }}>{name}</text>)}
      {shown.slice(1).map((stop, k) => <line key={k} x1={x(k)} y1={y(shown[k].lane)} x2={x(k + 1)} y2={y(stop.lane)} strokeWidth={3} style={{ stroke: color(stop) }} />)}
      {shown.map((stop, k) => <g key={k}>
        <circle cx={x(k)} cy={y(stop.lane)} r={k === at ? 14 : 11} strokeWidth={2.5} style={{ fill: k === at ? color(stop) : 'var(--surface)', stroke: color(stop) }} />
        <text x={x(k)} y={y(stop.lane) + 4.5} textAnchor="middle" className={f.tText} style={{ fontWeight: 700, fill: k === at ? 'var(--surface)' : 'var(--text)' }}>{k + 1}</text>
      </g>)}
    </svg>
  </div>;
}

function Gate() {
  const [act, setAct] = useState<Act>('read');
  const [modes, setModes] = useState(true);
  const stops = journey(act, modes), player = usePlayer(stops.length, `${act} ${modes}`), now = stops[player.at];
  return <DemoCard title="アプリの望みは、どこまで届く？">
    <Segments label="アプリがしたいこと" value={act} onChange={setAct} options={ACTS} />
    <Way stops={stops} at={player.at} modes={modes} />
    <Note>いまのモード：<b>{now.mode === null ? '区別がない' : now.mode === 'user' ? 'ユーザーモード' : 'カーネルモード'}</b></Note>
    <Status tone={now.end === 'bad' ? 'warn' : now.end ? 'ok' : undefined}>{now.text}</Status>
    <PlayerButtons player={player} />
    <Segments label="CPUのモード" value={modes ? 'on' : 'off'} onChange={value => setModes(value === 'on')} options={[{ value: 'on', label: 'モードの区別あり' }, { value: 'off', label: '区別なし' }]} />
  </DemoCard>;
}

function Buffer() {
  const [size, setSize] = useState(8);
  const [w, setW] = useState(FRESH);
  const lost = w.state === 'crashed' ? held(w) : 0, dead = w.state === 'crashed', all = w.written === TEXT.length;
  const cells: Cell[] = Array.from({ length: size }, (_, k) => k < held(w) ? { text: TEXT[w.saved + k], tone: dead ? 'bad' : 'on' } : { text: '', tone: 'dim' });
  const status = dead ? (lost ? `入れ物の ${lost}文字が、アプリと一緒に消えました。ファイルには「${TEXT.slice(0, w.saved).join('')}」だけが残っています。` : 'アプリは止まりましたが、カーネルに渡した分は残っています。')
    : w.written === 0 ? '「1文字書く」を押してください。' : held(w) === 0 ? (all ? `16文字すべてを、${w.calls}回のシステムコールで渡しました。` : `${size === 1 ? '1文字ごとに' : 'ここまでの分を'}カーネルに渡しました。`)
      : all ? `書く文字はもうありません。入れ物に残った ${held(w)}文字を渡しましょう。` : `入れ物に ${held(w)}文字。まだカーネルには頼んでいません。`;
  const renew = (next: number) => { setSize(next); setW(FRESH); };
  return <DemoCard title="1文字ずつか、まとめてか">
    <Segments label="ためる量" value={size} onChange={renew} options={[{ value: 1, label: 'ためない' }, { value: 4, label: '4文字' }, { value: 8, label: '8文字' }]} />
    {size > 1 && <Cells cells={cells} from={null} label="アプリの中の入れ物" />}
    <Cells cells={TEXT.slice(0, w.saved).map((text, k) => ({ text, tone: k >= w.saved - w.last && !dead ? 'ok' : undefined }))} from={null} label="カーネルに渡って、ファイルに入った分" empty="まだ何もありません" />
    <Status tone={dead ? (lost ? 'warn' : 'ok') : all && held(w) === 0 ? 'ok' : undefined}>{status}</Status>
    <div className={f.row}>
      <button type="button" className={f.button} disabled={dead || all} onClick={() => setW(x => put(x, size))}>1文字書く</button>
      <button type="button" className={f.button} disabled={dead || held(w) === 0} onClick={() => setW(flush)}>残りを渡す</button>
      <button type="button" className={f.button} disabled={dead || w.written === 0} onClick={() => setW(crash)}>アプリが突然止まる</button>
      <button type="button" className={f.button} disabled={w === FRESH} onClick={() => setW(FRESH)}>最初から</button>
    </div>
    <DemoMetrics items={[{ label: 'アプリが書いた文字', value: `${w.written} / ${TEXT.length}` }, { label: 'システムコール', value: `${w.calls} 回`, accent: true }]} />
  </DemoCard>;
}

export const demos: LessonDemos = {
  'gate': Gate,
  'buffer': Buffer,
};
