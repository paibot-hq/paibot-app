import { useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, MiniTable, Note, PlayerButtons, Segments, Status, f, usePlayer } from '../kit';
import { ATTEMPTS, PACKETS, decide, matches, outcome, rulesOf, type Action, type Attempt, type Measure, type Place, type Reach } from './defenses-math';

// security/defenses' demos. firewall (step 1): a packet held against the rules from the top, the first match deciding, and what
// becomes of five packets. layers (step 6): three measures to put in or leave out, and how far three attempts get.

const does: Record<Action, string> = { pass: '通す', drop: '止める' };
const done: Record<Action, string> = { pass: '通る', drop: '止まる' };

const whole = (text: string) => <span style={{ whiteSpace: 'nowrap' }}>{text}</span>;

function Firewall() {
  const [at, setAt] = useState(1);
  const [place, setPlace] = useState<Place>('last');
  const [rest, setRest] = useState<Action>('drop');
  const rules = rulesOf(place), packet = PACKETS[at], result = decide(rules, rest, packet);
  const length = (result.by ?? rules.length) + 2, player = usePlayer(length, `${at} ${place} ${rest}`);
  const row = player.at - 1, decided = player.last;
  const results = PACKETS.map(p => decide(rules, rest, p).action), right = results.filter((action, i) => action === PACKETS[i].want).length;
  let said = `「${packet.name}」の通信を、1行目から照らし合わせます。`;
  if (row >= 0) {
    const rule = rules[row];
    if (rule && !matches(rule, packet)) said = `${row + 1}行目は「${rule.text}」。当てはまらないので、次の行へ。`;
    else {
      const why = rule ? `${row + 1}行目に当てはまったので、ここで決まりです。` : 'どの行にも合わなかったので、「どれにも合わない」の決まりに従います。';
      said = `${why}${does[result.action]}。${result.action === packet.want ? '望みどおりです。' : packet.from === '迷惑' ? '止めるルールは下にあり、読まれませんでした。' : '開けたつもりのない窓口です。'}`;
    }
  }
  return <DemoCard title="ルール表を、上から読む門番">
    <Segments label="通信" value={at} onChange={setAt} options={PACKETS.map((p, value) => ({ value, label: p.name }))} />
    <MiniTable label="ルール表" head={['行', 'だれから→どこへ', '動作']} rows={[...rules.map((rule, i) => [i + 1, rule.text, whole(does[rule.action])]), ['他', 'どれにも合わない', whole(does[rest])]]}
      tone={r => r === row ? (decided ? (result.action === packet.want ? 'ok' : 'bad') : 'now') : r < row ? 'dim' : undefined} />
    <Status tone={!decided ? undefined : result.action === packet.want ? 'ok' : 'warn'}>{said}</Status>
    <PlayerButtons player={player} />
    <Note>止めるルールを足す場所</Note>
    <Segments label="止めるルールを足す場所" value={place} onChange={setPlace} options={[{ value: 'last', label: 'いちばん下' }, { value: 'first', label: 'いちばん上' }]} />
    <Note>どれにも合わない通信</Note>
    <Segments label="どれにも合わない通信" value={rest} onChange={setRest} options={[{ value: 'drop', label: '止める' }, { value: 'pass', label: '通す' }]} />
    <Cells from={null} label={`5つの通信の結果：望みどおりは${right}つ`} cells={PACKETS.map((p, i) => ({ text: p.name, mark: done[results[i]], tone: results[i] === p.want ? 'ok' : 'bad' }))} />
    <Note>赤は、望みと違う結果になる通信です。</Note>
  </DemoCard>;
}

const MEASURES: readonly { id: Measure; name: string }[] = [{ id: 'waf', name: 'WAF' }, { id: 'bind', name: 'プレースホルダ' }, { id: 'least', name: '最小権限' }];
const attempts: Record<Attempt, string> = { known: '知られた細工', novel: '新しい細工', stolen: '合言葉の流出' };
const reaches: Record<Reach, string> = { none: '届かない', items: '商品の表', all: '全部の表' };

function Layers() {
  const [on, setOn] = useState<Record<Measure, boolean>>({ waf: true, bind: false, least: false });
  const results = ATTEMPTS.map(attempt => outcome(attempt, on));
  const worst = results.filter(r => r.reach === 'all').length, some = results.filter(r => r.reach === 'items').length, count = MEASURES.filter(m => on[m.id]).length;
  const said = count === 0 ? '守りがありません。どの手口でも、全部の表に手が届きます。'
    : worst > 0 ? `${worst}つの手口が、全部の表まで届きます。${on.bind ? '合言葉を持った相手は、検索の画面を通りません。' : on.waf ? 'WAFは、知っている形しか止められません。' : ''}`
      : count === 3 || some === 1 ? `入口をすり抜けるのは${some}つだけ。それも、公開している商品の表までです。`
        : `${some}つの手口が入口をすり抜けますが、読まれるのは商品の表だけです。`;
  return <DemoCard title="対策を重ねて、抜け道をふさぐ">
    <div className={f.row} role="group" aria-label="入れる対策">
      {MEASURES.map(({ id, name }) => <button key={id} type="button" className={f.button} aria-pressed={on[id]} onClick={() => setOn(now => ({ ...now, [id]: !now[id] }))}>{name}</button>)}
    </div>
    <Note>押すたびに、入れたり外したりできます。</Note>
    <MiniTable compact label="3つの手口の結果" head={['手口', '止めたもの', '届く先']}
      rows={ATTEMPTS.map((attempt, i) => [whole(attempts[attempt]), results[i].by === 'waf' ? 'WAF' : results[i].by === 'bind' ? <>{whole('プレース')}{whole('ホルダ')}</> : 'なし', whole(reaches[results[i].reach])])}
      tone={(r, c) => c === 2 ? (results[r].reach === 'none' ? 'ok' : results[r].reach === 'all' ? 'bad' : 'on') : undefined} />
    <Status tone={worst ? 'warn' : 'ok'}>{said}</Status>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'firewall': Firewall,
  'layers': Layers,
};
