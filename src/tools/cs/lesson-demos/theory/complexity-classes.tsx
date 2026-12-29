import { useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, DemoMetrics, GraphView, Note, Segments, Status, f, type Tone } from '../kit';
import { FRIENDS, THREE, TWO, clashes, follow, linesAmong, strangers, tryAll, type Groups } from './complexity-classes-math';

// theory/complexity-classes' demos. groups (step 2): people put into two or three groups by hand; checking looks at each line once,
// searching may have to go through every way. picture (step 5): the same choice answers two problems, in two pictures of one group.

const TONES: Record<number, Tone | undefined> = { 1: 'on', 2: 'ok', 3: 'now' };
const PUZZLES = { two: { people: TWO, count: 2 }, three: { people: THREE, count: 3 } };

function GroupsDemo() {
  const [which, setWhich] = useState<'two' | 'three'>('two');
  const [groups, setGroups] = useState<Groups>({});
  const [found, setFound] = useState<string | null>(null);
  const { people, count } = PUZZLES[which], bad = clashes(people, groups), left = people.names.filter(name => !groups[name]).length;
  const put = (name: string) => { setGroups({ ...groups, [name]: ((groups[name] ?? 0) + 1) % (count + 1) }); setFound(null); };
  const solve = () => {
    if (which === 'two') {
      const { groups: made, order } = follow(people);
      setGroups(made);
      setFound(`A を1班に決めると、線をたどって ${order.slice(1).join('、')} の順に全員が決まりました。試し直しは0回です。`);
    } else {
      const { groups: made, tried } = tryAll(people, count);
      if (made) setGroups(made);
      setFound(`分け方を順に試し、${tried.toLocaleString('ja-JP')}通り目で見つかりました。`);
    }
  };
  const cell = (name: string) => groups[name] ? `${name}${groups[name]}` : name;
  return <DemoCard title="線で結ばれた2人は、別の班に">
    <Segments label="班の数" value={which} onChange={value => { setWhich(value); setGroups({}); setFound(null); }} options={[{ value: 'two', label: '2つの班に' }, { value: 'three', label: '3つの班に' }]} />
    <GraphView nodes={people.names.map(id => ({ id, label: cell(id), x: people.at[id][0], y: people.at[id][1], tone: TONES[groups[id]] }))}
      edges={people.lines.map(line => ({ from: line[0], to: line[1], tone: bad.includes(line) ? 'bad' as const : undefined }))} height={250} label={`8人と、同じ班にできない組の線。ぶつかっている線は ${bad.length} 本`} onPick={put} />
    <Cells from={null} label={`押すたびに 1班${count === 3 ? '、2班、3班' : '、2班'}、未定と変わります`} cells={people.names.map(name => ({ text: cell(name), tone: TONES[groups[name]] }))} onPick={i => put(people.names[i])} />
    <Status tone={bad.length ? 'warn' : left ? undefined : 'ok'}>{bad.length ? `${bad.map(line => [...line].join('と')).join('、')}が同じ班です。` : left ? `ぶつかりはありません。あと ${left} 人です。` : `完成です。線 ${people.lines.length} 本を1本ずつ見るだけで、正しいと確かめられます。`}</Status>
    <div className={f.row}>
      <button type="button" className={f.button} onClick={solve}>{which === 'two' ? '線をたどる' : '総当たりで探す'}</button>
      <button type="button" className={f.button} onClick={() => { setGroups({}); setFound(null); }}>やりなおす</button>
    </div>
    <Note>{found ?? (which === 'two' ? 'まず自分で分けてみてください。1人を決めると、その相手はどうなるでしょう。' : '同じように進めてみてください。今度は、1人を決めても相手に2通りの行き先が残ります。')}</Note>
    <DemoMetrics items={[
      { label: '確かめるとき見る線', value: `${people.lines.length} 本` },
      { label: '8人の分け方の総数', value: `${(count ** people.names.length).toLocaleString('ja-JP')} 通り`, accent: true },
    ]} />
  </DemoCard>;
}

const GOAL = 4;
function Picture() {
  const [view, setView] = useState<'know' | 'not'>('know');
  const [chosen, setChosen] = useState<readonly string[]>(['A', 'C']);
  const know = view === 'know', people = know ? FRIENDS : strangers(FRIENDS), lit = linesAmong(people, chosen);
  const pairs = chosen.length * (chosen.length - 1) / 2, all = linesAmong(FRIENDS, chosen).length === pairs, done = all && chosen.length === GOAL;
  const press = (name: string) => setChosen(chosen.includes(name) ? chosen.filter(c => c !== name) : [...chosen, name].sort());
  const tone = (name: string): Tone | undefined => chosen.includes(name) ? (done ? 'ok' : 'on') : undefined;
  const counted = know ? `選んだ ${chosen.length} 人の組は ${pairs} 組、そのうち線があるのは ${lit.length} 組です。` : `選んだ ${chosen.length} 人の間にある線は ${lit.length} 本です。`;
  const verdict = done ? (know ? 'どの2人も線で結ばれた4人が見つかりました。' : '線が1本も無い4人が見つかりました。')
    : chosen.length < 2 ? '2人以上を選んでください。' : all ? (know ? 'いまのところ、全員が知り合いです。' : 'いまのところ、線は1本もありません。') : know ? '知り合いでない組が混じっています。' : '線で結ばれた組が混じっています。';
  return <DemoCard title="線を裏返すと、別の問題になる">
    <Segments label="線の意味" value={view} onChange={setView} options={[{ value: 'know', label: '線＝知り合い' }, { value: 'not', label: '線＝知り合いでない' }]} />
    <Note>{know ? '探すもの：どの2人も線で結ばれている4人' : '探すもの：どの2人も線で結ばれていない4人'}</Note>
    <GraphView nodes={people.names.map(id => ({ id, x: people.at[id][0], y: people.at[id][1], tone: tone(id) }))}
      edges={people.lines.map(line => ({ from: line[0], to: line[1], tone: lit.includes([...line].sort().join('')) ? (know ? 'on' as const : 'bad' as const) : undefined }))} height={250} label={`7人のグラフ。${counted}`} onPick={press} />
    <Cells from={null} label="押して選ぶ・外す" cells={people.names.map(name => ({ text: name, tone: tone(name) }))} onPick={i => press(people.names[i])} />
    <Status tone={done ? 'ok' : undefined}>{counted}{verdict}</Status>
    <Note>人を選んだまま線の意味を切り替えてください。片方で正しい4人は、もう片方でもそのまま正解です。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'groups': GroupsDemo,
  'picture': Picture,
};
