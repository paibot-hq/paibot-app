import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoMetrics, Note, PressGrid, Segments, Status, f } from '../kit';
import { JOBS, LEAVERS, STAFF, alone, breaks, daysOpen, type Leaver } from './audit-math';

// management/audit's demos. evidence (step 2): ask, read the rule, or compare the records, and find the accounts that break the
// rule. duties (step 5): give four jobs to four people, and see what one of them could do alone.

type Way = 'ask' | 'rule' | 'record';
const date = (d: Leaver['stopped']) => d ? `${d[0]}/${d[1]}` : 'まだ使える';
function Evidence() {
  const [way, setWay] = useState<Way>('ask');
  const [marked, setMarked] = useState<string[]>([]);
  const [now, setNow] = useState<string | null>(null);
  const bad = LEAVERS.filter(breaks), found = bad.filter(p => marked.includes(p.name)).length, person = LEAVERS.find(p => p.name === now);
  const done = found === bad.length;
  const press = (p: Leaver) => { setNow(p.name); setMarked(marked.includes(p.name) ? marked : [...marked, p.name]); };
  const about = !person ? '' : !breaks(person) ? `${person.name}は${daysOpen(person) === 0 ? '退職した日' : '退職の翌日'}に止まっていて、規程どおりです。`
    : person.stopped ? `${person.name}のIDは、退職のあと${daysOpen(person)}日間、使える状態でした。規程違反です。` : `${person.name}のIDは、7/15の今も使えます。規程違反です。`;
  const status = way === 'ask' ? '話は聞けました。でも、本当に止めたかどうかは、まだ分かりません。'
    : way === 'rule' ? '決まりがあることは分かりました。守られているかどうかは、まだ分かりません。'
      : !person ? '規程と合わない人が、6人の中にいます。だれでしょう。' : `${about}${done ? `6人のうち${bad.length}人。これなら、だれに見せても同じ結論になります。` : ''}`;
  return <DemoCard title="「IDはちゃんと止めています」を確かめる">
    <Segments label="確かめ方" value={way} onChange={setWay} options={[{ value: 'ask', label: '担当者に聞く' }, { value: 'rule', label: '規程を読む' }, { value: 'record', label: '記録を突き合わせる' }]} />
    {way !== 'record' && <div style={{ border: '1px solid var(--line)', borderLeft: '4px solid var(--accent)', borderRadius: 8, padding: '.7rem .9rem', background: 'var(--bg)' }}>
      <small style={{ color: 'var(--muted)' }}>{way === 'ask' ? '担当者の話' : 'ID管理規程'}</small>
      <p style={{ margin: '.25rem 0 0', lineHeight: 1.7 }}>{way === 'ask' ? '「はい、辞めた人のIDは、すぐに止めていますよ」' : '「退職した人のIDは、退職日の翌日までに停止する」'}</p>
    </div>}
    {way === 'record' && <div role="group" aria-label="退職者と、IDを止めた日" style={{ display: 'grid', gap: '.4rem' }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.3fr', padding: '0 .8rem', fontSize: '.85rem', color: 'var(--muted)' }}><span>だれ</span><span>退職日</span><span>止めた日</span></div>
      {LEAVERS.map(p => {
        const seen = marked.includes(p.name), wrong = seen && breaks(p);
        return <button key={p.name} type="button" className={f.button} aria-pressed={now === p.name} onClick={() => press(p)}
          style={{ display: 'grid', alignItems: 'center', gridTemplateColumns: '1fr 1fr 1.3fr', textAlign: 'left', width: '100%', ...(seen && { borderLeft: `5px solid var(${wrong ? '--error' : '--success'})` }) }}>
          <span>{p.name}</span><span>{p.left[0]}/{p.left[1]}</span><span>{date(p.stopped)}</span>
        </button>;
      })}
    </div>}
    <Status tone={way === 'record' && person ? (breaks(person) ? 'warn' : 'ok') : undefined}>{status}</Status>
    <Note>{way === 'record' ? '退職日は人事の記録、止めた日はシステムの記録から取りました。あやしいと思う行を押してください。規程は「退職日の翌日までに停止」です。' : '3つの確かめ方を順に試して、手に入るものの違いを比べてください。'}</Note>
  </DemoCard>;
}

function Duties() {
  const [who, setWho] = useState<number[]>([0, 0, 0, 0]);
  const risks = alone(who), people = new Set(who).size;
  return <DemoCard title="4つの仕事を、だれに任せる？">
    <PressGrid label="仕事と担当者の表" rows={JOBS} columns={STAFF} corner=""
      cell={(job, person) => who[job] === person ? { text: '●', tone: 'on' } : {}} onPick={(job, person) => setWho(who.map((p, j) => j === job ? person : p))}
      name={(job, person) => `${JOBS[job]}を${STAFF[person]}さんに任せる${who[job] === person ? '（いまの担当）' : ''}`} />
    <DemoMetrics items={[{ label: '1人だけでできてしまう不正', value: `${risks.length} 通り`, accent: true }, { label: '担当している人', value: `${people} 人` }]} />
    <Status tone={risks.length ? 'warn' : 'ok'}>{risks.length ? `${STAFF[who[risks[0].jobs[0]]]}さん1人で、${risks[0].what}状態です。` : '1人だけでは、どの不正も最後までやり通せません。'}</Status>
    <Note>{risks.length ? '表を押して担当を変え、「1人だけでできてしまう不正」を0にしてみてください。' : 'ただし、2人が示し合わせれば、また破れます。どんな仕組みにも限界はあります。'}</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'evidence': Evidence,
  'duties': Duties,
};
