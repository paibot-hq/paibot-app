import { useState, type CSSProperties, type ReactNode } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoStepper, MiniTable, Note, Segments, Status, f, fmt } from '../kit';
import { AWKWARD, DAYS, GLARE, LEVELS, PAIRS, PLAIN, TIMES, contrast, css, inGlare, inGrey, isGoal, pressAwkward, pressPlain, shade, words, type Awkward, type AwkwardKey, type Plain, type PlainKey, type Rgb } from './ui-math';

// media/ui's demos. booking (step 1): the same errand done on a screen that hides what it does and on one that says it, with the presses
// and slips of each. contrast (step 4): a text against its background, its contrast ratio, and the two seen outdoors or without colour.

// The screen being tried, framed apart from the demo's own controls.
function Screen({ title, children }: { title: string; children: ReactNode }) {
  return <div role="group" aria-label={title} style={{ border: '2px solid var(--muted)', borderRadius: 14, padding: '.8rem .75rem', display: 'grid', gap: '.7rem', background: 'var(--bg)' }}>
    <strong style={{ fontSize: '.92rem' }}>{title}</strong>{children}
  </div>;
}
const caption: CSSProperties = { margin: 0, fontSize: '.85rem', color: 'var(--muted)' };

function AwkwardScreen({ state, press }: { state: Awkward; press: (key: AwkwardKey) => void }) {
  const key = (value: AwkwardKey, label: string) => <button key={label} type="button" className={f.button} style={{ minWidth: 48 }} onClick={() => press(value)}>{label}</button>;
  return <Screen title="予約変更 SCR-04">
    <p style={caption}>日付コード <b style={{ color: 'var(--text)', fontSize: '1.05rem' }}>09{String(state.code).padStart(2, '0')}</b></p>
    <div className={f.row}>{key('+1', '+1')}{key('+10', '+10')}{key('C', 'C')}</div>
    <p style={caption}>区分 <b style={{ color: 'var(--text)', fontSize: '1.05rem' }}>{state.slot ?? '－'}</b></p>
    <div className={f.row}>{key(1, '1')}{key(2, '2')}{key(3, '3')}{key(4, '4')}</div>
    <div className={f.row}>{key('end', '終了')}{key('run', '実行')}</div>
    <p style={{ ...caption, color: 'var(--text)' }}>{state.line}</p>
  </Screen>;
}

function PlainScreen({ state, press }: { state: Plain; press: (key: PlainKey) => void }) {
  const ready = state.day !== null && state.time !== null, changed = state.note === 'done' || state.note === 'wrong';
  return <Screen title="予約の変更">
    <p style={caption}>いまの予約：<b style={{ color: 'var(--text)' }}>{words(state.booked)}</b></p>
    {changed
      ? <><p style={{ margin: 0, fontWeight: 700 }}>✓ {words(state.booked)}に変更しました</p>
        <div className={f.row}><button type="button" className={f.button} onClick={() => press('undo')}>変更を取り消す</button></div></>
      : <>
        <p style={caption}>新しい日にち</p>
        <Segments label="新しい日にち" value={state.day} onChange={day => press({ day })} options={DAYS.map(day => ({ value: day, label: `${day}日` }))} />
        <p style={caption}>新しい時刻</p>
        <Segments label="新しい時刻" value={state.time} onChange={time => press({ time })} options={TIMES.map((label, value) => ({ value, label }))} />
        <button type="button" className={f.button} disabled={!ready} onClick={() => press('change')} style={ready ? { background: 'var(--accent)', color: 'var(--surface)', borderColor: 'var(--accent)', fontWeight: 700 } : undefined}>
          {ready ? `${words({ day: state.day!, time: state.time! })}に変更する` : '日にちと時刻を選んでください'}
        </button>
      </>}
  </Screen>;
}

function BookingDemo() {
  const [which, setWhich] = useState<'awkward' | 'plain'>('awkward');
  const [awkward, setAwkward] = useState(AWKWARD);
  const [plain, setPlain] = useState(PLAIN);
  const done = { awkward: isGoal(awkward.booked), plain: isGoal(plain.booked) };
  const status = which === 'awkward' ? {
    start: '用件：歯医者の予約を、9月12日の午後3時に変えてください。', going: '用件：9月12日の午後3時に変える。どのボタンが何をするか、分かりますか。',
    wrong: `画面は「処理済」としか言いませんが、実は${words(awkward.booked)}の予約になっています。やり直してください。`,
    lost: '「終了」は、保存せずに入力を全部消すボタンでした。最初からです。', refused: '「E-21」は、区分を選んでいないという意味でした。画面には書いてありません。',
    done: '9月12日の午後3時になりました。画面だけを見て、できたと確信できますか。',
  }[awkward.note] : {
    start: '同じ用件です。予約を、9月12日の午後3時に変えてください。', going: '選んだ内容が、ボタンの言葉にそのまま出ます。', wrong: '用件とは違う日時ですが、画面に出ているのですぐ気づけます。取り消せます。',
    back: '元の予約に戻りました。選び直せます。', done: 'できました。何がどう変わったかが、画面に書いてあります。',
  }[plain.note];
  const good = (which === 'awkward' ? awkward : plain).note === 'done', bad = which === 'awkward' ? ['wrong', 'lost', 'refused'].includes(awkward.note) : plain.note === 'wrong';
  return <DemoCard title="同じ用件を、2つの画面で">
    <Segments label="使う画面" value={which} onChange={setWhich} options={[{ value: 'awkward', label: '画面A' }, { value: 'plain', label: '画面B' }]} />
    <Status tone={good ? 'ok' : bad ? 'warn' : undefined}>{status}</Status>
    {which === 'awkward' ? <AwkwardScreen state={awkward} press={key => setAwkward(s => pressAwkward(s, key))} /> : <PlainScreen state={plain} press={key => setPlain(s => pressPlain(s, key))} />}
    <MiniTable label="2つの画面での成績" head={['あなたの成績', '画面A', '画面B']} rows={[
      ['用件は', done.awkward ? '済んだ' : 'まだ', done.plain ? '済んだ' : 'まだ'], ['押した回数', awkward.presses, plain.presses], ['間違い', awkward.slips, plain.slips],
    ]} tone={(row, column) => row === 0 && column > 0 && done[column === 1 ? 'awkward' : 'plain'] ? 'ok' : undefined} />
    <div className={f.row}><button type="button" className={f.button} onClick={() => { setAwkward(AWKWARD); setPlain(PLAIN); }}>両方とも最初から</button></div>
  </DemoCard>;
}

type Look = 'plain' | 'glare' | 'grey';
function Contrast() {
  const [pair, setPair] = useState(0);
  const [percent, setPercent] = useState(0);
  const [look, setLook] = useState<Look>('plain');
  const { text, back } = PAIRS[pair], letters = shade(text, percent);
  const seen = (color: Rgb) => look === 'glare' ? inGlare(color, GLARE) : look === 'grey' ? inGrey(color) : color;
  const own = contrast(letters, back), ratio = contrast(letters, back, look === 'glare' ? GLARE : 0);
  // The ratio is cut, not rounded: 4.499 does not reach 4.5.
  const shown = (x: number) => fmt(Math.floor(x * 100) / 100);
  const passed = LEVELS.filter(level => own >= level.least).length;
  const status = look === 'glare' ? `日なたでは、画面に映り込む光が文字にも背景にも足され、比は ${shown(own)} から ${shown(ratio)} に下がります。`
    : look === 'grey' ? (own < 1.5 ? '色をなくすと、文字がほとんど消えました。明るさの差が、ほぼないからです。' : own < 3 ? '色をなくすと、残るのは明るさの差だけです。差が小さいので、読みにくいままです。' : own < 4.5 ? '色をなくしても、大きな文字なら読めます。本文には、明るさの差が少し足りません。' : '色をなくしても読めます。明るさの差が十分にあるからです。')
      : passed === 0 ? '明るさの差が小さすぎます。文字の色を、明るいほうか暗いほうへ動かしてみてください。'
        : passed === 1 ? '大きな文字ならよいのですが、本文には足りません。' : passed === 2 ? '本文の基準を満たしました。' : '厳しいほうの基準も満たしています。';
  const sample: CSSProperties = { background: css(seen(back)), color: css(seen(letters)), borderRadius: 10, padding: '.9rem 1rem', display: 'grid', gap: '.35rem', border: '1px solid var(--line)' };
  return <DemoCard title="その文字、読めますか">
    <Segments label="文字と背景の色" value={pair} onChange={value => { setPair(value); setPercent(0); }} options={PAIRS.map(({ name }, value) => ({ value, label: name }))} />
    <div style={sample} role="img" aria-label={`${PAIRS[pair].name}の見本`}>
      <span style={{ fontSize: '1.55rem', fontWeight: 700, lineHeight: 1.4 }}>本日のお知らせ</span>
      <span style={{ fontSize: '.95rem', lineHeight: 1.6 }}>午後3時から点検のため、エレベーターが止まります。</span>
    </div>
    <Segments label="見え方" value={look} onChange={setLook} options={[{ value: 'plain', label: 'ふつう' }, { value: 'glare', label: '日なた' }, { value: 'grey', label: '色なし' }]} />
    <Status tone={look === 'plain' ? (passed >= 2 ? 'ok' : 'warn') : undefined}>{status}</Status>
    <DemoStepper label="文字の色" valueText={percent === 0 ? '元のまま' : percent > 0 ? `${percent}％ 暗く` : `${-percent}％ 明るく`} min={-100} max={100} step={5} value={percent} onChange={setPercent} />
    <MiniTable label="コントラスト比と基準" head={['使う所', '必要', `いまは ${shown(own)}`]} rows={LEVELS.map(level => [level.name, `${level.least}`, own >= level.least ? '○ 足りる' : '× 不足'])} tone={(row, column) => column === 2 ? (own >= LEVELS[row].least ? 'ok' : 'bad') : undefined} />
    <Note>比は、いちばん明るい白と黒で21、同じ明るさどうしで1です。「大きな文字」は、太字なら約18.5ピクセル、ふつうの太さなら24ピクセルから上をいいます。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'booking': BookingDemo,
  'contrast': Contrast,
};
