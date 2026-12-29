import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, Note, Segments, Status, f } from '../kit';
import { GOALS, ITEMS, TOPICS, done, feed, kinds, lean, met, spare, type ItemId } from './ethics-math';

// strategy/ethics's demos. collect (step 3): choose what a shopping app asks for, and see what it can do and what a leak would
// tell. bubble (step 5): a feed of six that follows what is pressed, with or without other topics mixed in.

const EVERYTHING = ITEMS.map(i => i.id);

function Collect() {
  const [chosen, setChosen] = useState<readonly ItemId[]>(EVERYTHING);
  const toggle = (id: ItemId) => setChosen(chosen.includes(id) ? chosen.filter(x => x !== id) : ITEMS.map(i => i.id).filter(x => x === id || chosen.includes(x)));
  const extra = spare(chosen), missing = GOALS.filter(g => !met(g, chosen)), leaks = ITEMS.filter(i => chosen.includes(i.id));
  const status = missing.length ? `減らしすぎです。「${missing[0].label}」ができません。`
    : lean(chosen) ? `${chosen.length}つで足りました。集めていない情報は、漏れることもありません。`
      : extra.length ? `4つともできますが、まだ減らせます（いま${chosen.length}つ）。`
        : 'あと一歩。年齢の確認に、生年月日まで要るでしょうか。';
  return <DemoCard title="買い物アプリは、何を聞けば足りる？">
    <Note>押すと、集める・集めないが切り替わります。4つのことが全部できるまま、できるだけ減らしてください。</Note>
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '.4rem' }} role="group" aria-label="集める情報">
      {ITEMS.map(i => <button key={i.id} type="button" className={f.button} style={{ padding: '.35rem .3rem', fontSize: '.92rem' }} aria-pressed={chosen.includes(i.id)} onClick={() => toggle(i.id)}>{i.label}</button>)}
    </div>
    <div style={{ display: 'grid', gap: '.2rem', fontSize: '.92rem' }} role="group" aria-label="アプリができること">
      {GOALS.map(g => { const ok = met(g, chosen); return <span key={g.id} style={{ color: ok ? 'var(--text)' : 'var(--error)' }}><b style={{ color: ok ? 'var(--success)' : 'var(--error)' }}>{ok ? '○' : '×'}</b> {g.label}</span>; })}
    </div>
    <Status tone={missing.length ? 'warn' : lean(chosen) ? 'ok' : undefined}>{status}</Status>
    <div style={{ border: '1.5px solid var(--line)', borderRadius: 8, padding: '.5rem .65rem', background: 'color-mix(in srgb, var(--error) 7%, var(--bg))', fontSize: '.88rem', lineHeight: 1.6 }}>
      <b>もし漏れたら</b>
      <ul style={{ margin: 0, paddingLeft: '1.1rem' }}>{leaks.length ? leaks.map(i => <li key={i.id}>{i.leak}</li>) : <li>漏れるものがありません</li>}</ul>
    </div>
    <div className={f.row}><button type="button" className={f.button} disabled={chosen.length === ITEMS.length} onClick={() => setChosen(EVERYTHING)}>最初から</button></div>
    {done(chosen) && lean(chosen) && <Note>住所があれば、近くの店は出せます。現在地を記録し続ける必要はありません。</Note>}
  </DemoCard>;
}

function Bubble() {
  const [presses, setPresses] = useState<readonly number[]>([]);
  const [mix, setMix] = useState<'off' | 'on'>('off');
  const shown = feed(presses, mix === 'on'), now = kinds(shown);
  const history = Array.from({ length: presses.length + 1 }, (_, n) => kinds(feed(presses.slice(0, n), mix === 'on')));
  const full = presses.length >= 8, last = presses.length ? TOPICS[presses[presses.length - 1]] : null;
  return <DemoCard title="押したものに似た話題が増える">
    <Note>読みたい記事を1つ押すと、おすすめの6つが入れ替わります。</Note>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '.4rem' }} role="group" aria-label="おすすめの記事">
      {shown.map((t, i) => <button key={i} type="button" className={f.button} style={{ minHeight: 58, padding: '.2rem', fontWeight: 700, background: presses.includes(t) ? 'color-mix(in srgb, var(--accent) 16%, var(--bg))' : undefined }} disabled={full} onClick={() => setPresses([...presses, t])}>{TOPICS[t]}</button>)}
    </div>
    <Status tone={now === 1 ? 'warn' : undefined}>{!last ? 'はじめは、6つとも違う話題です。'
      : now === 1 ? `${presses.length}回押しただけで、${last}の話題しか出なくなりました。`
        : `${last}を押しました。いま見えている話題は${now}種類です。`}</Status>
    <div style={{ display: 'grid', gap: '.25rem' }}>
      <span style={{ fontSize: '.85rem', color: 'var(--muted)', fontWeight: 600 }}>1回押すごとの、話題の種類の数</span>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(9, 1fr)', gap: 4, alignItems: 'end', height: 78 }} role="img" aria-label={`種類の数：${history.join('、')}`}>
        {Array.from({ length: 9 }, (_, n) => <span key={n} style={{ display: 'grid', justifyItems: 'center', fontSize: '.75rem', fontVariantNumeric: 'tabular-nums', color: 'var(--muted)' }}>
          {history[n] !== undefined && <><b style={{ color: 'var(--text)' }}>{history[n]}</b><span style={{ width: '100%', height: history[n] * 9, borderRadius: 3, background: history[n] === 1 ? 'var(--error)' : 'var(--accent)' }} /></>}
        </span>)}
      </div>
    </div>
    <Segments label="おすすめの作り方" value={mix} onChange={setMix} options={[{ value: 'off', label: '好みだけで選ぶ' }, { value: 'on', label: '2つは別の話題にする' }]} />
    <div className={f.row}><button type="button" className={f.button} disabled={!presses.length} onClick={() => setPresses([])}>最初から</button></div>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'collect': Collect,
  'bubble': Bubble,
};
