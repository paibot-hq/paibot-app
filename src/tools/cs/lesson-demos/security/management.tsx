import { useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, DemoMetrics, MiniTable, Note, Segments, Status, f } from '../kit';
import { ACCEPTED, BUDGET, RISKS, SCENES, level, plan, respond, type Way } from './management-math';

// security/management's demos. treat (step 3): a treatment for each of the clinic's four risks, all to come under the line within the
// budget. incident (step 5): three choices in the night, each with what it leads to, then the whole path beside the best one.

const names: Record<Way, string> = { reduce: '減らす', avoid: '避ける', share: '分け合う', accept: '受け入れる' };

function Treat() {
  const [ways, setWays] = useState<readonly Way[]>(RISKS.map(() => 'accept'));
  const [at, setAt] = useState(0);
  const { levels, cost, over, done } = plan(ways), risk = RISKS[at], chosen = risk.ways[ways[at]], before = level(risk.before);
  const verdict = done ? `予算の中で、全部が${ACCEPTED}点以下になりました。残った点は、知ったうえで受け入れます。`
    : cost > BUDGET ? `予算を ${cost - BUDGET}万円 超えています。${over ? '' : '点は足りているので、費用の軽い手を探しましょう。'}`
      : `${ACCEPTED}点を超える心配ごとが、まだ${over}つあります。`;
  return <DemoCard title={`予算${BUDGET}万円で、全部を${ACCEPTED}点以下に`}>
    <Segments label="心配ごと" value={at} onChange={setAt} options={RISKS.map((r, value) => ({ value, label: r.name }))} />
    <Note>「{risk.name}」への手（いま {before}点）</Note>
    <Segments label="手" value={ways[at]} onChange={way => setWays(now => now.map((w, i) => i === at ? way : w))} options={(['reduce', 'avoid', 'share', 'accept'] as const).map(value => ({ value, label: names[value] }))} />
    <Note>{chosen.does}。{levels[at] === before ? `${chosen.cost ? `${chosen.cost}万円かけても、` : ''}${before}点のままです。` : `${chosen.cost}万円で、${before}点が ${levels[at]}点になります。`}</Note>
    <MiniTable label="4つの心配ごと" compact head={['心配ごと', '手', '点', '万円']} rows={RISKS.map((r, i) => [r.name, names[ways[i]], levels[i], r.ways[ways[i]].cost])}
      tone={(r, c) => c === 2 ? (levels[r] > ACCEPTED ? 'bad' : 'ok') : r === at && c === 0 ? 'on' : undefined} />
    <DemoMetrics items={[{ label: '費用の合計', value: `${cost}万円` }, { label: `${ACCEPTED}点を超えるもの`, value: `${over}つ`, accent: true }]} />
    <Status tone={done ? 'ok' : cost > BUDGET ? 'warn' : undefined}>{verdict}</Status>
  </DemoCard>;
}

const MACHINES = ['受付', '会計', '院長', '診察', '検査', '記録'];
const led: Record<string, string> = {
  isolate: '広がりは、受付の1台で止まりました。メモリの手がかりも残っています。',
  off: '広がりは止まりました。ただ、メモリに残っていた手がかりは、電源と一緒に消えました。',
  ask: '返事を待つ間に広がり、4台のファイルが開けなくなりました。あわてて、全部のケーブルを抜きました。',
  call: '院長と、契約している専門の会社が動き出しました。記録した時刻が、調べる範囲をしぼります。',
  delete: '片づけたつもりが、感染の跡まで消してしまいました。どこから入られたのか、追えません。',
  wait: '朝まで、だれも動けませんでした。調べ始めるのも、患者への連絡も遅れます。',
};

function Incident() {
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const scene = chosen.length, end = scene === SCENES.length, now = respond(chosen), best = respond(['isolate', 'call', 'fix']);
  const last = chosen.at(-1);
  const situation = scene === 0 ? '深夜2時。受付のパソコンで、ファイルの名前が次々と変わっています。まず、どうしますか。'
    : scene === 1 ? `${led[last!]}次は？`
      : scene === 2 ? `${led[last!]}${now.trace ? '調べると、入口は盗まれたパスワードでした。' : '入口がはっきりしないので、全部を疑うしかありません。'}どう戻しますか。`
        : now.again ? '戻した翌日、同じ入口からまた入られました。最初からやり直しです。'
          : now.days === best.days ? '入口をふさいでから戻し、翌日には診療を再開できました。いちばん傷の浅い道です。'
            : `入口をふさいでから戻しました。再開は ${now.days}日後です。もっと短くする道があります。`;
  return <DemoCard title="深夜2時、3つの選択">
    <Cells from={null} label={`場面 ${Math.min(scene + 1, SCENES.length)} / ${SCENES.length}：医院のパソコン`} cells={MACHINES.map((text, i) => ({ text, tone: i < now.infected ? 'bad' : 'ok' }))} />
    <Status tone={!end ? undefined : now.days === best.days ? 'ok' : 'warn'}>{situation}</Status>
    {!end && <div className={f.row} role="group" aria-label="行動">
      {SCENES[scene].choices.map(choice => <button key={choice.id} type="button" className={f.button} onClick={() => setChosen([...chosen, choice.id])}>{choice.label}</button>)}
    </div>}
    {end && <MiniTable label="結果" head={['', 'あなた', '最短の道']} rows={[
      ['影響した機器', `${now.infected}台`, `${best.infected}台`],
      ['手がかり', now.trace ? '残った' : '消えた', '残った'],
      ['また侵入', now.again ? 'された' : 'なし', 'なし'],
      ['診療の再開', `${now.days}日後`, `${best.days}日後`],
    ]} tone={(r, c) => c !== 1 ? undefined : [now.infected === best.infected, now.trace, !now.again, now.days === best.days][r] ? 'ok' : 'bad'} />}
    <div className={f.row}>
      <button type="button" className={f.button} disabled={scene === 0} onClick={() => setChosen(chosen.slice(0, -1))}>1つ戻る</button>
      <button type="button" className={f.button} disabled={scene === 0} onClick={() => setChosen([])}>最初から</button>
    </div>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'treat': Treat,
  'incident': Incident,
};
