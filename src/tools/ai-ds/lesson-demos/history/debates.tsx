import { useEffect, useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f, useElementWidth, useReducedMotion } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  FALLBACK, ITEMS, PRESETS, ROOM_INPUTS, ROOM_RULES, TIME_LIMIT, planned, reply, runRobot, secondsPerItem, shapes,
  type Robot,
} from './debates-math';

// history/debates's demos. chinese-room (step 2): the same exchange seen from outside the room (meaning) and inside it
// (shapes and a rule book). frame-robot (step 5): Dennett's robot, checking things before taking the battery out of a room
// with a bomb on the same wagon; 30 seconds.

const box: CSSProperties = { borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--line)', borderRadius: 8, padding: '.45rem .6rem', background: 'var(--surface)' };
const glyph: CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '1.7em', height: '1.7em',
  border: '1px solid var(--muted)', borderRadius: 4, margin: '0 2px 2px 0', fontSize: '.9rem', background: 'var(--surface)', color: 'var(--text)' };

// A string as the inside person sees it: shape cards, one a character.
// lang: the characters are Chinese (simplified), so that they are drawn in one Chinese face and read as Chinese.
const Shapes = ({ text }: { text: string }) => <span lang="zh-Hans">{shapes(text).map((ch, i) => <span key={i} style={glyph}>{ch}</span>)}</span>;
const Zh = ({ children }: { children: string }) => <span lang="zh-Hans">{children}</span>;

type Stage = 'idle' | 'in' | 'rule' | 'out';

function ChineseRoom() {
  const [view, setView] = useState<'outside' | 'inside'>('outside');
  const [input, setInput] = useState<number | null>(null);
  const [stage, setStage] = useState<Stage>('idle');
  const [whole, setWhole] = useState(false);
  const reduced = useReducedMotion();
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const outside = view === 'outside';
  const sent = input === null ? null : ROOM_INPUTS[input];
  const answer = sent ? reply(sent.text) : null;

  // The slip goes in through the slot, the rule book's line lights, the reply comes out (at once with less motion).
  useEffect(() => {
    if (stage === 'idle' || stage === 'out') return;
    const timer = setTimeout(() => setStage(stage === 'in' ? 'rule' : 'out'), 650);
    return () => clearTimeout(timer);
  }, [stage]);
  const send = (i: number) => { setInput(i); setStage(reduced ? 'out' : 'in'); };

  const w = Math.max(280, Math.min(width, 480)), h = 150, wallX = w * 0.42, slotY = 70;
  const slipX = stage === 'in' ? wallX - 18 : stage === 'rule' ? w * 0.62 : stage === 'out' ? w * 0.16 : -100;
  const lit = stage === 'rule' || stage === 'out' ? answer!.rule : null;
  const say = (text: string, ja: string) => outside
    ? <span><span lang="zh-Hans" style={{ fontSize: '1.05rem' }}>{text}</span><br /><small style={{ color: 'var(--muted)' }}>{ja}</small></span>
    : <Shapes text={text} />;

  return (
    <DemoCard title="中国語の部屋を、外と中から見る">
      <div className={f.row} role="group" aria-label="見る場所">
        <button type="button" className={f.button} aria-pressed={outside} onClick={() => setView('outside')}>外から見る</button>
        <button type="button" className={f.button} aria-pressed={!outside} onClick={() => setView('inside')}>中から見る</button>
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label="部屋の絵。左に外の人、中央に壁と差し入れ口、右に中の人と規則集">
          {/* the person outside */}
          <circle cx={w * 0.14} cy={48} r={14} className={f.sText} strokeWidth={2} />
          <path d={`M${w * 0.14},62 v40 M${w * 0.14 - 18},78 h36 M${w * 0.14},102 l-14,28 M${w * 0.14},102 l14,28`} className={f.sText} strokeWidth={2} />
          <text x={w * 0.14} y={h - 4} textAnchor="middle" className={f.tMuted}>外の人</text>
          {/* the wall and its slot */}
          <rect x={wallX - 5} y={6} width={10} height={slotY - 14} className={f.fMuted} />
          <rect x={wallX - 5} y={slotY + 8} width={10} height={h - slotY - 22} className={f.fMuted} />
          <text x={wallX} y={h - 4} textAnchor="middle" className={f.tMuted}>差し入れ口</text>
          {/* the person inside and the rule book */}
          <circle cx={w * 0.64} cy={48} r={14} className={f.sText} strokeWidth={2} />
          <path d={`M${w * 0.64},62 v40 M${w * 0.64 - 18},78 h36 M${w * 0.64},102 l-14,28 M${w * 0.64},102 l14,28`} className={f.sText} strokeWidth={2} />
          <rect x={w * 0.76} y={70} width={w * 0.2} height={46} rx={3} className={lit !== null ? f.fAccent : f.fSoft} />
          <rect x={w * 0.76} y={70} width={w * 0.2} height={46} rx={3} className={f.sAccent} strokeWidth={1.5} />
          <text x={w * 0.86} y={98} textAnchor="middle" className={f.tText} style={lit !== null ? { fill: 'var(--surface)' } : undefined}>規則集</text>
          <text x={w * 0.72} y={h - 4} textAnchor="middle" className={f.tMuted}>中の人</text>
          {whole && <>
            <rect x={wallX + 12} y={4} width={w - wallX - 16} height={h - 24} rx={10} className={`${f.sAccent} ${f.dash}`} strokeWidth={2} />
          </>}
          {/* the slip of paper */}
          {stage !== 'idle' && <g style={{ transform: `translate(${slipX}px, ${slotY - 10}px)`, transition: reduced ? undefined : 'transform .6s ease' }}>
            <rect width={36} height={20} rx={2} className={f.fSoft} />
            <rect width={36} height={20} rx={2} className={stage === 'out' ? f.sOk : f.sAccent} strokeWidth={1.5} />
            <path d="M6,7 h24 M6,13 h18" className={f.sMuted} />
          </g>}
        </svg>
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={whole} onClick={() => setWhole(!whole)}>{whole ? '✓ ' : ''}部屋全体を囲む</button>
      </div>
      {whole && <p className={f.status} data-tone="ok" aria-live="polite">システム論的な反論：理解しているのはこの全体？</p>}
      <div className={f.readout}><b>差し入れる文を選ぶ</b></div>
      <div style={{ display: 'grid', gap: '.35rem', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}>
        {ROOM_INPUTS.map((x, i) => <button key={x.text} type="button" className={f.button} aria-pressed={input === i} onClick={() => send(i)} style={{ textAlign: 'left' }}>
          {i === ROOM_INPUTS.length - 1 ? <>規則集にない文<br /></> : null}
          {outside ? <><Zh>{x.text}</Zh><br /><small style={{ color: 'var(--muted)' }}>{x.ja}</small></> : <Shapes text={x.text} />}
        </button>)}
      </div>
      {sent && <div style={{ display: 'grid', gap: '.4rem', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }} aria-live="polite">
        <div style={box}><small style={{ color: 'var(--muted)' }}>差し入れた文</small><br />{say(sent.text, sent.ja)}</div>
        <div style={{ ...box, borderColor: stage === 'out' ? 'var(--success)' : 'var(--line)' }}>
          <small style={{ color: 'var(--muted)' }}>出てきた返事</small><br />{stage === 'out' ? say(answer!.out, answer!.outJa) : <span style={{ color: 'var(--muted)' }}>…</span>}
        </div>
      </div>}
      {sent && stage === 'out' && <div style={{ display: 'grid', gap: '.4rem', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
        {outside
          ? <div style={{ ...box, borderColor: 'var(--accent)' }}><small style={{ color: 'var(--muted)' }}>外の人</small><br />「中国語がわかる人だ」</div>
          : <div style={{ ...box, borderColor: 'var(--accent)' }}><small style={{ color: 'var(--muted)' }}>中の人</small><br />「何の話かわからないが、規則どおりに返した」</div>}
      </div>}
      <div className={f.readout}><b>規則集</b>{outside ? '' : '（中の人が読めるのは、形についての指示だけ）'}</div>
      <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '.3rem' }}>
        {ROOM_RULES.map((r, i) => <li key={r.in} style={{ ...box, borderColor: lit === i ? 'var(--accent)' : 'var(--line)', borderWidth: lit === i ? 2 : 1 }}>
          {outside ? <><Zh>{r.in}</Zh> → <Zh>{r.out}</Zh><br /><small style={{ color: 'var(--muted)' }}>{r.inJa} → {r.outJa}</small></>
            : <>この形の並び <Shapes text={r.in} /> が来たら、この形の並び <Shapes text={r.out} /> を返す</>}
        </li>)}
        <li style={{ ...box, borderColor: lit === -1 ? 'var(--accent)' : 'var(--line)', borderWidth: lit === -1 ? 2 : 1 }}>
          {outside ? <>どれにも合わなければ『<Zh>{FALLBACK.out}</Zh>』（{FALLBACK.outJa.replace('。', '')}）を返す</>
            : <>どれにも合わなければ <Shapes text={FALLBACK.out} /> を返す</>}
        </li>
      </ol>
      {lit === -1 && <p className={f.readout}>一致する行がないので、最後の行が使われました。</p>}
    </DemoCard>
  );
}

const ROBOT_NAME: Record<Robot, string> = { r1: '1号：何も考えない', r2: '2号：副作用をすべて考える', r3: '3号：関係ないものを見分けて無視する', custom: 'あなたが選んだ確かめ方' };

function FrameRobot() {
  const [robot, setRobot] = useState<Robot>('r1');
  const [checks, setChecks] = useState<boolean[]>([...PRESETS.r1]);
  const [shown, setShown] = useState<number | null>(null); // items of the run shown so far (null: not run)
  const reduced = useReducedMotion();
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const run = runRobot(checks, robot);
  const per = secondsPerItem(robot), plan = planned(checks, robot);
  const finished = shown !== null && shown >= run.stopAt;

  // Fast-forward: one check every 0.5 s.
  useEffect(() => {
    if (shown === null || shown >= run.stopAt) return;
    const timer = setTimeout(() => setShown(shown + 1), 500);
    return () => clearTimeout(timer);
  }, [shown, run.stopAt]);

  const load = (r: Exclude<Robot, 'custom'>) => { setRobot(r); setChecks([...PRESETS[r]]); setShown(null); };
  const tick = (i: number) => { const next = [...checks]; next[i] = !next[i]; setChecks(next); setRobot('custom'); setShown(null); };
  const start = () => setShown(reduced ? run.stopAt : 0);

  const timer = shown === null || shown === 0 ? TIME_LIMIT : run.left[shown - 1];
  const current = shown !== null && !finished ? run.order[shown] : null;
  const doneItems = new Set(shown === null ? [] : run.order.slice(0, shown));

  let status = '', tone: 'ok' | 'warn' | undefined;
  if (finished) {
    if (run.outcome === 'success') { status = '成功：バッテリーだけを降ろして運び出しました。あなたはどれが関係するかを知っていたから選べました。それを前もって決められないのがフレーム問題です。'; tone = 'ok'; }
    else if (run.outcome === 'bomb') { status = '失敗：爆弾の項目を確かめずに出たので、ワゴンごと爆弾を持ち出しました。'; tone = 'warn'; }
    else { status = `失敗：確かめる時間の合計が ${TIME_LIMIT} 秒を超え、時間切れになりました${robot === 'r3' ? '（関係ないものの洗い出しに追われた）' : robot === 'r2' ? '（関係ない副作用まで考え込んだ）' : ''}。`; tone = 'warn'; }
  } else if (shown !== null) status = `確かめ中：${ITEMS[current!]}（残り ${timer} 秒）`;

  const w = Math.max(280, Math.min(width, 480)), h = 130, roomW = w - 110;
  const exploded = finished && run.outcome !== 'success';
  const batteryOut = finished && run.outcome === 'success';
  const wagonX = finished && run.outcome === 'bomb' ? w - 124 : 12;
  const battery = (x: number, tone: string) => <>
    <rect x={x} y={-6} width={62} height={24} rx={3} className={f.fSoft} /><rect x={x} y={-6} width={62} height={24} rx={3} className={tone} strokeWidth={1.5} />
    <text x={x + 31} y={11} textAnchor="middle" className={f.tText} style={{ fontSize: 11 }}>バッテリー</text>
  </>;

  return (
    <DemoCard title="ロボットに確かめさせる事柄を選んで、実行する">
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`部屋とワゴンとロボットの絵。残り ${timer} 秒`}>
          <rect x={4} y={6} width={roomW} height={h - 12} rx={6} className={f.sMuted} strokeWidth={1.5} />
          <text x={12} y={22} className={f.tMuted}>部屋</text>
          <text x={roomW + 12} y={h - 10} className={f.tMuted}>外</text>
          <text x={w - 6} y={30} textAnchor="end" className={timer <= 8 ? f.tError : f.tText} style={{ fontSize: 24, fontWeight: 700 }}>{timer}秒</text>
          {/* the wagon: the battery and the bomb */}
          <g transform={`translate(${wagonX},64)`}>
            <rect x={0} y={20} width={116} height={10} rx={2} className={f.fMuted} />
            <circle cx={16} cy={38} r={6} className={f.fMuted} /><circle cx={100} cy={38} r={6} className={f.fMuted} />
            {!batteryOut && battery(2, f.sAccent)}
            <circle cx={94} cy={6} r={15} className={f.fText} style={exploded ? { fill: 'var(--error)' } : undefined} />
            <text x={94} y={10} textAnchor="middle" className={f.tText} style={{ fill: 'var(--surface)', fontSize: 11 }}>爆弾</text>
            {exploded && <text x={94} y={-14} textAnchor="middle" className={f.tError}>爆発</text>}
          </g>
          {batteryOut && <g transform={`translate(${roomW + 20},64)`}>{battery(0, f.sOk)}</g>}
          {/* the robot */}
          <g transform={`translate(${roomW - 40},52)`}>
            <rect x={0} y={0} width={30} height={26} rx={4} className={f.sText} strokeWidth={2} />
            <circle cx={9} cy={11} r={3} className={f.fText} /><circle cx={21} cy={11} r={3} className={f.fText} />
            <rect x={4} y={28} width={22} height={24} rx={3} className={f.sText} strokeWidth={2} />
            {current !== null && <text x={10} y={-6} className={f.tAccent}>？</text>}
          </g>
        </svg>
      </div>
      <p className={f.readout}>
        <span className={f.line}><b>{ROBOT_NAME[robot]}</b>：{robot === 'custom' ? `自分で選ぶときは、1項目 ${per} 秒で確かめます（4 秒は 3号の「関係ないか」の判定だけ）` : `1項目 ${per} 秒`}{robot === 'r3' ? '（「関係ないか」の判定）' : ''}</span>
        <span className={f.line}>予定の合計：<b>{plan} 秒</b>（制限 {TIME_LIMIT} 秒）。チェックを付けるだけではタイマーは減りません。</span>
      </p>
      <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: '.1rem' }}>
        <legend className={f.readout}>行動の前に確かめる事柄</legend>
        {ITEMS.map((item, i) => <label key={item} style={{ display: 'flex', alignItems: 'center', gap: '.5rem', minHeight: 40,
          color: current === i ? 'var(--accent)' : 'var(--text)', fontWeight: current === i ? 700 : 400 }}>
          <input type="checkbox" checked={checks[i]} onChange={() => tick(i)} disabled={shown !== null && !finished} style={{ width: 22, height: 22, accentColor: 'var(--accent)' }} />
          {item}{doneItems.has(i) && <span style={{ color: 'var(--muted)' }}>（確かめた）</span>}
        </label>)}
      </fieldset>
      <p className={f.status} data-tone={tone} aria-live="polite">{status}</p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={shown !== null && !finished} onClick={start}>{finished ? 'もう一度実行' : '実行'}</button>
      </div>
      <div className={`${f.row} ${f.strip}`} role="group" aria-label="ロボット">
        {(['r1', 'r2', 'r3'] as const).map(r => <button key={r} type="button" className={f.button} aria-pressed={robot === r} onClick={() => load(r)}>{ROBOT_NAME[r]}</button>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'chinese-room': () => <ChineseRoom />,
  'frame-robot': () => <FrameRobot />,
};
