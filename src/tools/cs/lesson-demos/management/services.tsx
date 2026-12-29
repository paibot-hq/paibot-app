import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoStepper, Note, Segments, Status, f, useElementWidth } from '../kit';
import { DAYS, FIX, LETTERS, allowed, down, stops, type Policy, type Route } from './services-math';

// management/services's demos. policy (step 4): three ways to deal with an app that stops every six days, against the minutes the
// SLA allows. desk (step 6): sort what reaches the service desk.

const POLICIES: { value: Policy; label: string }[] = [{ value: 'restart', label: '毎回、再起動だけ' }, { value: 'hunt', label: '止めたまま原因を探す' }, { value: 'both', label: '再起動して、裏で原因を探す' }];
const LEVELS = [{ value: 99, label: '99%' }, { value: 99.9, label: '99.9%' }, { value: 99.95, label: '99.95%' }];

function PolicyDemo() {
  const [policy, setPolicy] = useState<Policy>('restart');
  const [level, setLevel] = useState(99.9);
  const [fix, setFix] = useState(FIX);
  const list = stops(policy, fix), total = down(list), limit = allowed(level), kept = total <= limit;
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(270, Math.min(width, 460)), base = 92, end = 90;
  const day = (d: number) => 10 + (d - 0.5) / DAYS * (w - 20), x = (minutes: number) => 6 + minutes / end * (w - 12);
  const mended = policy === 'hunt' ? list[0].day : policy === 'both' ? fix : null;
  const what = policy === 'restart' ? `${list.length}回とも10分で戻りましたが、原因はそのままなので、来月も止まります。`
    : policy === 'hunt' ? '2回目はありません。でも、原因が分かるまでの80分間、だれも注文できませんでした。'
      : fix >= 27 ? '原因を直すのが遅すぎて、今月は5回とも止まりました。' : `${fix}日目の夜に原因を直したので、停止は${list.length}回で終わりました。`;
  return <DemoCard title="6日ごとに止まるアプリ。どう付き合う？">
    <Segments label="止まったときの対応" value={policy} onChange={setPolicy} options={POLICIES} />
    {policy === 'both' && <DemoStepper label="原因を直した版を入れる日" valueText={`${fix} 日目の夜`} min={3} max={30} step={1} value={fix} onChange={setFix} />}
    <div ref={ref} className={f.svgWrap}><svg width={w} height={182} viewBox={`0 0 ${w} 182`} role="img" aria-label={`停止は${list.length}回、合わせて${total}分。約束の上限は${limit}分`}>
      {mended !== null && <rect x={day(mended)} y={base - 74} width={w - 10 - day(mended)} height={74} className={f.fSoft} />}
      {mended !== null && <text x={Math.min(day(mended) + 26, w - 92)} y={base - 58} className={f.tOk}>原因を直した</text>}
      <line x1={8} x2={w - 8} y1={base} y2={base} className={f.sMuted} strokeWidth={1.5} />
      {[1, 10, 20, 30].map(d => <text key={d} x={day(d)} y={base + 17} textAnchor="middle" className={f.tMuted}>{d}{d === 30 ? '日' : ''}</text>)}
      {list.map(stop => <g key={stop.day}>
        <rect x={day(stop.day) - 5} y={base - stop.minutes * 0.75} width={10} height={stop.minutes * 0.75} rx={2} style={{ fill: 'var(--error)' }} />
        <text x={day(stop.day)} y={base - stop.minutes * 0.75 - 5} textAnchor="middle" className={f.tError}>{stop.minutes}分</text>
      </g>)}
      <text x={6} y={134} className={f.tText}>止まった時間の合計 <tspan style={{ fontWeight: 700 }}>{total}分</tspan></text>
      <rect x={x(0)} y={142} width={w - 12} height={16} rx={3} className={f.sLine} />
      <rect x={x(0)} y={142} width={x(total) - x(0)} height={16} rx={3} className={kept ? f.fOk : undefined} style={kept ? undefined : { fill: 'var(--error)' }} />
      {limit <= end && <line x1={x(limit)} x2={x(limit)} y1={138} y2={162} className={f.sText} strokeWidth={2.5} />}
      <text x={limit <= end ? x(limit) : w - 6} y={177} textAnchor={limit <= end ? 'middle' : 'end'} className={f.tMuted}>{limit <= end ? `上限 ${limit}分` : `上限 ${limit}分は、ずっと右 →`}</text>
    </svg></div>
    <Status tone={kept ? 'ok' : 'warn'}>{what}{level}%の約束は{kept ? '守れました' : '破りました'}。</Status>
    <Segments label="約束する稼働率" value={level} onChange={setLevel} options={LEVELS} />
    <Note>赤い棒が停止で、高さが長さを表します。下の縦線が、約束の稼働率から決まる、ひと月に止まってよい上限です。</Note>
  </DemoCard>;
}

const ROUTES: { value: Route; label: string }[] = [{ value: 'incident', label: 'すぐ元に戻す' }, { value: 'request', label: '決まった依頼に応える' }, { value: 'problem', label: '原因を探す' }, { value: 'change', label: '変更を審査する' }];
const NAME: Record<Route, string> = { incident: 'インシデント管理', request: 'サービス要求', problem: '問題管理', change: '変更管理' };
function Desk() {
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState<Route | null>(null);
  const [right, setRight] = useState<boolean[]>([]);
  const letter = LETTERS[at], ok = picked === letter.route, last = at === LETTERS.length - 1;
  const pick = (route: Route) => {
    setPicked(route);
    if (right[at] === undefined) setRight([...right, route === letter.route]);
  };
  const go = (to: number) => { setAt(to); setPicked(null); if (to === 0) setRight([]); };
  return <DemoCard title="窓口に届いた6通を、振り分ける">
    <div style={{ border: '1px solid var(--line)', borderLeft: '4px solid var(--accent)', borderRadius: 8, padding: '.7rem .9rem', background: 'var(--bg)' }}>
      <small style={{ color: 'var(--muted)' }}>{at + 1}通目　{letter.from}から</small>
      <p style={{ margin: '.25rem 0 0', lineHeight: 1.7, minHeight: '3.4em' }}>「{letter.text}」</p>
    </div>
    <Segments label="どの仕事に回す？" value={picked} onChange={pick} options={ROUTES} />
    <Status tone={picked === null ? undefined : ok ? 'ok' : 'warn'}>{picked === null ? 'どの仕事に回しますか。' : ok ? `${NAME[letter.route]}です。${letter.why}` : `${NAME[picked]}の仕事ではなさそうです。困っているのか、頼みごとなのか、原因を知りたいのかを読み直してみてください。`}</Status>
    <div className={f.row}>
      <button type="button" className={f.button} disabled={!ok || last} onClick={() => go(at + 1)}>次の1通</button>
      <button type="button" className={f.button} disabled={at === 0 && picked === null} onClick={() => go(0)}>最初から</button>
    </div>
    <Note>{ok && last ? `6通の振り分けが終わりました。1回目で当てたのは${right.filter(Boolean).length}通です。` : '選び直してもかまいません。正しい仕事に回すと、次の1通へ進めます。'}</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'policy': PolicyDemo,
  'desk': Desk,
};
