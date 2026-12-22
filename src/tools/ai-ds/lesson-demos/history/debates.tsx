import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { DemoCard, figureStyles as f, useElementWidth, useReducedMotion } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import {
  FALLBACK, ITEMS, PRESETS, ROOM_INPUTS, ROOM_RULES, TIME_LIMIT, glossOf, planned, reply, runRobot, secondsPerItem, shapes,
  type Gloss, type Robot,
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

const ROOM_JA = {
  title: '中国語の部屋を、外と中から見る', viewGroup: '見る場所', outside: '外から見る', inside: '中から見る',
  picture: '部屋の絵。左に外の人、中央に壁と差し入れ口、右に中の人と規則集',
  outsider: '外の人', slot: '差し入れ口', book: '規則集', insider: '中の人', outsiderShort: '外の人', insiderShort: '中の人',
  whole: '部屋全体を囲む', systems: 'システム論的な反論：理解しているのはこの全体？', choose: '差し入れる文を選ぶ', notInBook: '規則集にない文',
  sent: '差し入れた文', came: '出てきた返事', outsiderSays: '「中国語がわかる人だ」', insiderSays: '「何の話かわからないが、規則どおりに返した」',
  bookNote: '（中の人が読めるのは、形についての指示だけ）',
  ruleInside: (a: ReactNode, b: ReactNode): ReactNode => <>この形の並び {a} が来たら、この形の並び {b} を返す</>,
  fallbackOutside: (out: ReactNode, gloss: string | null): ReactNode => <>どれにも合わなければ『{out}』（{gloss?.replace('。', '')}）を返す</>,
  fallbackInside: (out: ReactNode): ReactNode => <>どれにも合わなければ {out} を返す</>,
  lastLine: '一致する行がないので、最後の行が使われました。',
};
const ROOM_T: Record<Lang, typeof ROOM_JA> = {
  ja: ROOM_JA,
  en: {
    title: 'The Chinese room, seen from outside and inside', viewGroup: 'Viewpoint', outside: 'View from outside', inside: 'View from inside',
    picture: 'Picture of the room: the person outside on the left, the wall with a slot in the middle, the person inside and the rulebook on the right',
    outsider: 'Person outside', slot: 'Slot', book: 'Rulebook', insider: 'Person inside', outsiderShort: 'Outside', insiderShort: 'Inside',
    whole: 'Enclose the whole room', systems: 'The systems reply: is it this whole that understands?', choose: 'Choose a sentence to pass in', notInBook: 'A sentence not in the rulebook',
    sent: 'Sentence passed in', came: 'Reply that came out', outsiderSays: '"This person understands Chinese."', insiderSays: '"No idea what this is about, but I replied by the rules."',
    bookNote: ' (all the person inside can read are instructions about shapes)',
    ruleInside: (a, b) => <>If this row of shapes {a} comes in, return this row of shapes {b}</>,
    fallbackOutside: (out, gloss) => <>If none matches, return "{out}" ({gloss?.replace(/\.$/, '')})</>,
    fallbackInside: out => <>If none matches, return {out}</>,
    lastLine: 'No line matched, so the last line was used.',
  },
  zh: {
    title: '从外面和里面看中文屋', viewGroup: '观察的位置', outside: '从外面看', inside: '从里面看',
    picture: '房间的图。左边是外面的人，中间是墙和递入口，右边是里面的人和规则手册',
    outsider: '外面的人', slot: '递入口', book: '规则手册', insider: '里面的人', outsiderShort: '外面的人', insiderShort: '里面的人',
    whole: '框住整个房间', systems: '系统论式的反驳：在理解的是这个整体吗？', choose: '选择要递进去的句子', notInBook: '规则手册里没有的句子',
    sent: '递进去的句子', came: '递出来的回复', outsiderSays: '“这个人懂中文。”', insiderSays: '“不知道在说什么，但按规则回复了。”',
    bookNote: '（里面的人能读懂的，只有关于形状的指示）',
    ruleInside: (a, b) => <>如果来的是这一串形状 {a}，就返回这一串形状 {b}</>,
    fallbackOutside: out => <>都不符合时，返回“{out}”</>,
    fallbackInside: out => <>都不符合时，返回 {out}</>,
    lastLine: '没有相符的行，所以用了最后一行。',
  },
};

function ChineseRoom() {
  const lang = useLang(), t = ROOM_T[lang];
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
  // outside: the sentence, and its meaning under it (none in zh, where the sentence itself is read)
  const say = (text: string, g: Gloss) => { const gloss = glossOf(g, lang); return outside
    ? <span><span lang="zh-Hans" style={{ fontSize: '1.05rem' }}>{text}</span>{gloss !== null && <><br /><small style={{ color: 'var(--muted)' }}>{gloss}</small></>}</span>
    : <Shapes text={text} />; };

  return (
    <DemoCard title={t.title}>
      <div className={f.row} role="group" aria-label={t.viewGroup}>
        <button type="button" className={f.button} aria-pressed={outside} onClick={() => setView('outside')}>{t.outside}</button>
        <button type="button" className={f.button} aria-pressed={!outside} onClick={() => setView('inside')}>{t.inside}</button>
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.picture}>
          {/* the person outside */}
          <circle cx={w * 0.14} cy={48} r={14} className={f.sText} strokeWidth={2} />
          <path d={`M${w * 0.14},62 v40 M${w * 0.14 - 18},78 h36 M${w * 0.14},102 l-14,28 M${w * 0.14},102 l14,28`} className={f.sText} strokeWidth={2} />
          <text x={w * 0.14} y={h - 4} textAnchor="middle" className={f.tMuted}>{t.outsiderShort}</text>
          {/* the wall and its slot */}
          <rect x={wallX - 5} y={6} width={10} height={slotY - 14} className={f.fMuted} />
          <rect x={wallX - 5} y={slotY + 8} width={10} height={h - slotY - 22} className={f.fMuted} />
          <text x={wallX} y={h - 4} textAnchor="middle" className={f.tMuted}>{t.slot}</text>
          {/* the person inside and the rule book */}
          <circle cx={w * 0.64} cy={48} r={14} className={f.sText} strokeWidth={2} />
          <path d={`M${w * 0.64},62 v40 M${w * 0.64 - 18},78 h36 M${w * 0.64},102 l-14,28 M${w * 0.64},102 l14,28`} className={f.sText} strokeWidth={2} />
          <rect x={w * 0.76} y={70} width={w * 0.2} height={46} rx={3} className={lit !== null ? f.fAccent : f.fSoft} />
          <rect x={w * 0.76} y={70} width={w * 0.2} height={46} rx={3} className={f.sAccent} strokeWidth={1.5} />
          <text x={w * 0.86} y={98} textAnchor="middle" className={f.tText} style={lit !== null ? { fill: 'var(--surface)' } : undefined}>{t.book}</text>
          <text x={w * 0.72} y={h - 4} textAnchor="middle" className={f.tMuted}>{t.insiderShort}</text>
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
        <button type="button" className={f.button} aria-pressed={whole} onClick={() => setWhole(!whole)}>{whole ? '✓ ' : ''}{t.whole}</button>
      </div>
      {whole && <p className={f.status} data-tone="ok" aria-live="polite">{t.systems}</p>}
      <div className={f.readout}><b>{t.choose}</b></div>
      <div style={{ display: 'grid', gap: '.35rem', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}>
        {ROOM_INPUTS.map((x, i) => <button key={x.text} type="button" className={f.button} aria-pressed={input === i} onClick={() => send(i)} style={{ textAlign: 'left' }}>
          {i === ROOM_INPUTS.length - 1 ? <>{t.notInBook}<br /></> : null}
          {outside ? <><Zh>{x.text}</Zh>{glossOf(x.gloss, lang) !== null && <><br /><small style={{ color: 'var(--muted)' }}>{glossOf(x.gloss, lang)}</small></>}</> : <Shapes text={x.text} />}
        </button>)}
      </div>
      {sent && <div style={{ display: 'grid', gap: '.4rem', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }} aria-live="polite">
        <div style={box}><small style={{ color: 'var(--muted)' }}>{t.sent}</small><br />{say(sent.text, sent.gloss)}</div>
        <div style={{ ...box, borderColor: stage === 'out' ? 'var(--success)' : 'var(--line)' }}>
          <small style={{ color: 'var(--muted)' }}>{t.came}</small><br />{stage === 'out' ? say(answer!.out, answer!.outGloss) : <span style={{ color: 'var(--muted)' }}>…</span>}
        </div>
      </div>}
      {sent && stage === 'out' && <div style={{ display: 'grid', gap: '.4rem', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
        {outside
          ? <div style={{ ...box, borderColor: 'var(--accent)' }}><small style={{ color: 'var(--muted)' }}>{t.outsider}</small><br />{t.outsiderSays}</div>
          : <div style={{ ...box, borderColor: 'var(--accent)' }}><small style={{ color: 'var(--muted)' }}>{t.insider}</small><br />{t.insiderSays}</div>}
      </div>}
      <div className={f.readout}><b>{t.book}</b>{outside ? '' : t.bookNote}</div>
      <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '.3rem' }}>
        {ROOM_RULES.map((r, i) => <li key={r.in} style={{ ...box, borderColor: lit === i ? 'var(--accent)' : 'var(--line)', borderWidth: lit === i ? 2 : 1 }}>
          {outside ? <><Zh>{r.in}</Zh> → <Zh>{r.out}</Zh>{lang !== 'zh' && <><br /><small style={{ color: 'var(--muted)' }}>{glossOf(r.inGloss, lang)} → {glossOf(r.outGloss, lang)}</small></>}</>
            : t.ruleInside(<Shapes text={r.in} />, <Shapes text={r.out} />)}
        </li>)}
        <li style={{ ...box, borderColor: lit === -1 ? 'var(--accent)' : 'var(--line)', borderWidth: lit === -1 ? 2 : 1 }}>
          {outside ? t.fallbackOutside(<Zh>{FALLBACK.out}</Zh>, glossOf(FALLBACK.outGloss, lang))
            : t.fallbackInside(<Shapes text={FALLBACK.out} />)}
        </li>
      </ol>
      {lit === -1 && <p className={f.readout}>{t.lastLine}</p>}
    </DemoCard>
  );
}

const ROBOT_JA = {
  name: { r1: '1号：何も考えない', r2: '2号：副作用をすべて考える', r3: '3号：関係ないものを見分けて無視する', custom: 'あなたが選んだ確かめ方' } as Record<Robot, string>,
  success: '成功：バッテリーだけを降ろして運び出しました。あなたはどれが関係するかを知っていたから選べました。それを前もって決められないのがフレーム問題です。',
  bomb: '失敗：爆弾の項目を確かめずに出たので、ワゴンごと爆弾を持ち出しました。',
  timeout: (limit: number, robot: Robot) => `失敗：確かめる時間の合計が ${limit} 秒を超え、時間切れになりました${robot === 'r3' ? '（関係ないものの洗い出しに追われた）' : robot === 'r2' ? '（関係ない副作用まで考え込んだ）' : ''}。`,
  checking: (item: string, left: number) => `確かめ中：${item}（残り ${left} 秒）`,
  battery: 'バッテリー', title: 'ロボットに確かめさせる事柄を選んで、実行する', picture: (left: number) => `部屋とワゴンとロボットの絵。残り ${left} 秒`,
  room: '部屋', out: '外', timer: (left: number) => `${left}秒`, bombLabel: '爆弾', boom: '爆発', colon: '：',
  custom: (per: number) => `自分で選ぶときは、1項目 ${per} 秒で確かめます（4 秒は 3号の「関係ないか」の判定だけ）`,
  perItem: (per: number) => `1項目 ${per} 秒`, r3Note: '（「関係ないか」の判定）',
  planned: '予定の合計：', seconds: (n: number) => `${n} 秒`, limitNote: (limit: number) => `（制限 ${limit} 秒）。チェックを付けるだけではタイマーは減りません。`,
  legend: '行動の前に確かめる事柄', checked: '（確かめた）', again: 'もう一度実行', run: '実行', robots: 'ロボット',
};
const ROBOT_T: Record<Lang, typeof ROBOT_JA> = {
  ja: ROBOT_JA,
  en: {
    name: { r1: 'Robot 1: thinks about nothing', r2: 'Robot 2: thinks about every side effect', r3: 'Robot 3: tells irrelevant things apart and ignores them', custom: 'The checks you chose' },
    success: 'Success: it took only the battery off and carried it out. You could choose because you knew which one mattered. Not being able to decide that in advance is the frame problem.',
    bomb: 'Failure: it went out without checking the bomb item, so it carried out the bomb along with the wagon.',
    timeout: (limit, robot) => `Failure: the checks took more than ${limit} seconds in all, and it ran out of time${robot === 'r3' ? ' (busy listing the irrelevant things)' : robot === 'r2' ? ' (lost in thought over irrelevant side effects)' : ''}.`,
    checking: (item, left) => `Checking: ${item} (${left} s left)`,
    battery: 'Battery', title: 'Choose what the robot checks, then run it', picture: left => `A room with a wagon and a robot. ${left} s left`,
    room: 'Room', out: 'Outside', timer: left => `${left}s`, bombLabel: 'Bomb', boom: 'Boom!', colon: ': ',
    custom: per => `When you choose, each item takes ${per} s to check (4 s is only Robot 3's "is it irrelevant?" judgment)`,
    perItem: per => `${per} s per item`, r3Note: ' (the "is it irrelevant?" judgment)',
    planned: 'Planned total: ', seconds: n => `${n} s`, limitNote: limit => ` (limit ${limit} s). Ticking boxes alone doesn't run the timer down.`,
    legend: 'Things to check before acting', checked: ' (checked)', again: 'Run again', run: 'Run', robots: 'Robots',
  },
  zh: {
    name: { r1: '1 号：什么都不考虑', r2: '2 号：考虑所有副作用', r3: '3 号：分辨出无关的事情并加以忽略', custom: '你选择的检查方式' },
    success: '成功：只把电池卸下来搬了出去。你之所以能选对，是因为你知道哪件事有关。无法事先确定这一点，就是框架问题。',
    bomb: '失败：没有检查炸弹那一项就出去了，结果连推车带炸弹一起拿了出来。',
    timeout: (limit, robot) => `失败：检查时间合计超过了 ${limit} 秒，超时了${robot === 'r3' ? '（忙于列出无关的事情）' : robot === 'r2' ? '（连无关的副作用都想个不停）' : ''}。`,
    checking: (item, left) => `检查中：${item}（剩余 ${left} 秒）`,
    battery: '电池', title: '选择让机器人检查的事情，然后执行', picture: left => `房间、推车和机器人的图。剩余 ${left} 秒`,
    room: '房间', out: '外面', timer: left => `${left}秒`, bombLabel: '炸弹', boom: '爆炸', colon: '：',
    custom: per => `自己选择时，每项检查需要 ${per} 秒（4 秒只用于 3 号的“是否无关”判断）`,
    perItem: per => `每项 ${per} 秒`, r3Note: '（“是否无关”的判断）',
    planned: '预计合计：', seconds: n => `${n} 秒`, limitNote: limit => `（上限 ${limit} 秒）。只打勾不会让计时器减少。`,
    legend: '行动前要检查的事情', checked: '（已检查）', again: '再执行一次', run: '执行', robots: '机器人',
  },
};

function FrameRobot() {
  const lang = useLang(), t = ROBOT_T[lang];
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
    if (run.outcome === 'success') { status = t.success; tone = 'ok'; }
    else if (run.outcome === 'bomb') { status = t.bomb; tone = 'warn'; }
    else { status = t.timeout(TIME_LIMIT, robot); tone = 'warn'; }
  } else if (shown !== null) status = t.checking(ITEMS[current!][lang], timer);

  const w = Math.max(280, Math.min(width, 480)), h = 130, roomW = w - 110;
  const exploded = finished && run.outcome !== 'success';
  const batteryOut = finished && run.outcome === 'success';
  const wagonX = finished && run.outcome === 'bomb' ? w - 124 : 12;
  const battery = (x: number, tone: string) => <>
    <rect x={x} y={-6} width={62} height={24} rx={3} className={f.fSoft} /><rect x={x} y={-6} width={62} height={24} rx={3} className={tone} strokeWidth={1.5} />
    <text x={x + 31} y={11} textAnchor="middle" className={f.tText} style={{ fontSize: 11 }}>{t.battery}</text>
  </>;

  return (
    <DemoCard title={t.title}>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.picture(timer)}>
          <rect x={4} y={6} width={roomW} height={h - 12} rx={6} className={f.sMuted} strokeWidth={1.5} />
          <text x={12} y={22} className={f.tMuted}>{t.room}</text>
          <text x={roomW + 12} y={h - 10} className={f.tMuted}>{t.out}</text>
          <text x={w - 6} y={30} textAnchor="end" className={timer <= 8 ? f.tError : f.tText} style={{ fontSize: 24, fontWeight: 700 }}>{t.timer(timer)}</text>
          {/* the wagon: the battery and the bomb */}
          <g transform={`translate(${wagonX},64)`}>
            <rect x={0} y={20} width={116} height={10} rx={2} className={f.fMuted} />
            <circle cx={16} cy={38} r={6} className={f.fMuted} /><circle cx={100} cy={38} r={6} className={f.fMuted} />
            {!batteryOut && battery(2, f.sAccent)}
            <circle cx={94} cy={6} r={15} className={f.fText} style={exploded ? { fill: 'var(--error)' } : undefined} />
            <text x={94} y={10} textAnchor="middle" className={f.tText} style={{ fill: 'var(--surface)', fontSize: 11 }}>{t.bombLabel}</text>
            {exploded && <text x={94} y={-14} textAnchor="middle" className={f.tError}>{t.boom}</text>}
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
        <span className={f.line}><b>{t.name[robot]}</b>{t.colon}{robot === 'custom' ? t.custom(per) : t.perItem(per)}{robot === 'r3' ? t.r3Note : ''}</span>
        <span className={f.line}>{t.planned}<b>{t.seconds(plan)}</b>{t.limitNote(TIME_LIMIT)}</span>
      </p>
      <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: '.1rem' }}>
        <legend className={f.readout}>{t.legend}</legend>
        {ITEMS.map((item, i) => <label key={item.ja} style={{ display: 'flex', alignItems: 'center', gap: '.5rem', minHeight: 40,
          color: current === i ? 'var(--accent)' : 'var(--text)', fontWeight: current === i ? 700 : 400 }}>
          <input type="checkbox" checked={checks[i]} onChange={() => tick(i)} disabled={shown !== null && !finished} style={{ width: 22, height: 22, accentColor: 'var(--accent)' }} />
          {item[lang]}{doneItems.has(i) && <span style={{ color: 'var(--muted)' }}>{t.checked}</span>}
        </label>)}
      </fieldset>
      <p className={f.status} data-tone={tone} aria-live="polite">{status}</p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={shown !== null && !finished} onClick={start}>{finished ? t.again : t.run}</button>
      </div>
      <div className={`${f.row} ${f.strip}`} role="group" aria-label={t.robots}>
        {(['r1', 'r2', 'r3'] as const).map(r => <button key={r} type="button" className={f.button} aria-pressed={robot === r} onClick={() => load(r)}>{t.name[r]}</button>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'chinese-room': () => <ChineseRoom />,
  'frame-robot': () => <FrameRobot />,
};
