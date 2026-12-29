import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoStepper, Note, Segments, Status, f, type Tone } from '../kit';
import { HOLES, MOST_CLOSED, copiesRisk, damage, leastDamage, percent, totalDamage } from './fundamentals-math';

// security/fundamentals' demos. copies (step 3): more copies are lost less and leaked more, until they are encrypted.
// holes (step 5): four threats over ten years; close two of the four holes and see what is left of the damage.

const paint: Partial<Record<Tone, string>> = { bad: 'var(--error)', ok: 'var(--success)', on: 'var(--accent)' };
// A named bar with its value at the right.
function Bar({ name, value, share, tone }: { name: string; value: string; share: number; tone: Tone }) {
  return <div style={{ display: 'grid', gap: '.2rem' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '.6rem', fontSize: '.9rem' }}>
      <span>{name}</span><b style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{value}</b>
    </div>
    <div style={{ height: 14, borderRadius: 4, background: 'color-mix(in srgb, var(--muted) 18%, transparent)' }}>
      <div style={{ width: `${Math.max(0, Math.min(1, share)) * 100}%`, height: '100%', borderRadius: 4, background: paint[tone] }} />
    </div>
  </div>;
}

function Copies() {
  const [n, setN] = useState(1);
  const [encrypted, setEncrypted] = useState(false);
  const { lost, leaked } = copiesRisk(n, encrypted);
  const status = encrypted
    ? n === 1 ? '写しが漏れても、鍵がなければ読めません。その代わり、鍵をなくすと自分も読めなくなります。'
      : '写しを増やしても、読まれる確率は低いままです。使えなくなる確率は、鍵をなくす 1% より下がりません。'
    : n === 1 ? '1か所だけなら、なくす確率も漏れる確率も 10% です。'
      : `全部なくす確率は ${percent(lost)} に下がりました。でも、どこかから漏れる確率は ${percent(leaked)} に上がりました。`;
  return <DemoCard title="写しを何か所に置く？">
    <Segments label="写しの置き方" value={encrypted ? 'locked' : 'plain'} onChange={v => setEncrypted(v === 'locked')} options={[{ value: 'plain', label: 'そのまま' }, { value: 'locked', label: '暗号化する' }]} />
    <DemoStepper label="置く場所の数" valueText={`${n} か所`} min={1} max={6} step={1} value={n} onChange={setN} />
    <Bar name="使えなくなる（可用性）" value={percent(lost)} share={lost} tone="on" />
    <Bar name="読まれてしまう（機密性）" value={percent(leaked)} share={leaked} tone="bad" />
    <Status tone={!encrypted && n > 1 ? 'warn' : undefined}>{status}</Status>
    <Note>どの場所も、互いに無関係に、10% の確率で写しをなくし、10% の確率で漏らすとします。暗号化したときの鍵は別の1か所に置き、なくす確率も漏れる確率も 1% とします。</Note>
  </DemoCard>;
}

function Holes() {
  const [closed, setClosed] = useState<number[]>([]);
  const left = totalDamage(closed), full = closed.length === MOST_CLOSED, best = full && left === leastDamage();
  const most = Math.max(...HOLES.map((_, at) => damage(at, [])));
  const toggle = (at: number) => setClosed(now => now.includes(at) ? now.filter(x => x !== at) : [...now, at]);
  const status = closed.length === 0 ? `何もしないと、10年で ${left}万円の損害です。どの2つをふさぎますか。`
    : !full ? `残りの損害は ${left}万円。あと1つふさげます。`
      : best ? `残りは ${left}万円。2つふさぐなら、これがいちばん損害の少ない組合せです。` : `残りは ${left}万円。もっと減らせる組合せがあります。`;
  return <DemoCard title={`ふさげる穴は、${MOST_CLOSED}つまで`}>
    <div style={{ display: 'grid', gap: '.9rem' }}>
      {HOLES.map((h, at) => {
        const shut = closed.includes(at), loss = damage(at, closed);
        return <div key={h.threat} style={{ display: 'grid', gap: '.35rem' }}>
          <Bar name={h.threat} value={`${loss}万円`} share={loss / most} tone="bad" />
          <Note>{h.times}回 × {h.each}万円{shut && '（起きても、穴がないので損害なし）'}</Note>
          <button type="button" className={f.button} aria-pressed={shut} disabled={full && !shut} onClick={() => toggle(at)} style={{ justifySelf: 'start', textAlign: 'left' }}>
            {shut ? 'ふさいだ' : 'ふさぐ'}：{h.hole}
          </button>
        </div>;
      })}
    </div>
    <Status tone={best ? 'ok' : full ? 'warn' : undefined}>{status}</Status>
    <div className={f.row}><button type="button" className={f.button} disabled={closed.length === 0} onClick={() => setClosed([])}>最初から</button></div>
    <Note>回数と損害は、10年間の見込みです。ふさいだ穴からは、損害がまったく出ないとします。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'copies': Copies,
  'holes': Holes,
};
