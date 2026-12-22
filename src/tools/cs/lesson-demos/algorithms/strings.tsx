import { useMemo, useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, DemoMetrics, MiniTable, Note, PlayerButtons, Segments, Status, f, useElementWidth, usePlayer } from '../kit';
import { MATCHES, TWISTERS, countUnits, matchRun, mergePair, pairsOf, shiftTable, topOf, type MatchState, type Method } from './strings-math';

// algorithms/strings's demos. match (step 3): a word laid under a text, from the left or from its right end, one comparison a step.
// count (step 5): boxes counting the letters of a tongue twister, or its neighbouring pairs, the most frequent pair then made one unit.

// The text, and the word under it where it lies now.
function Laid({ text, pattern, state }: { text: string; pattern: string; state: MatchState }) {
  const [ref, width] = useElementWidth<HTMLDivElement>(280);
  const t = [...text], p = [...pattern], size = Math.min(34, Math.floor((width - 2) / t.length)), h = 34, w = size * t.length + 2;
  const font = Math.min(17, size * 0.78), mid = (k: number) => 1 + size * (k - 0.5);
  const tone = (j: number) => state.equal.includes(j) ? 'ok' : j === state.j ? 'bad' : null;
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={112} viewBox={`0 0 ${w} 112`} role="img" aria-label={`本文「${text}」の${state.start}文字目から「${pattern}」を重ねたところ`}>
      {t.map((c, k) => {
        const at = k + 1, j = at - state.start + 1, inside = j >= 1 && j <= p.length;
        return <g key={at} opacity={at < state.start ? 0.4 : 1}>
          <text x={mid(at)} y={11} textAnchor="middle" className={f.tMuted} style={{ fontSize: Math.min(11, size * 0.6) }}>{at}</text>
          <rect x={1 + size * k + 0.5} y={17} width={size - 1} height={h} rx={3} className={inside ? f.sAccent : f.sLine} strokeWidth={inside ? 2 : 1} />
          <text x={mid(at)} y={17 + h / 2 + font * 0.36} textAnchor="middle" className={f.tText} style={{ fontSize: font, fontWeight: 700 }}>{c}</text>
        </g>;
      })}
      {p.map((c, k) => {
        const j = k + 1, at = state.start + k, mark = tone(j);
        return <g key={j}>
          <rect x={1 + size * (at - 1) + 0.5} y={58} width={size - 1} height={h} rx={3} className={mark === 'ok' ? f.sOk : mark === 'bad' ? f.sError : f.sMuted} strokeWidth={mark ? 2.5 : 1.5} />
          <text x={mid(at)} y={58 + h / 2 + font * 0.36} textAnchor="middle" className={mark === 'ok' ? f.tOk : mark === 'bad' ? f.tError : f.tText} style={{ fontSize: font, fontWeight: 700 }}>{c}</text>
          {mark && <text x={mid(at)} y={107} textAnchor="middle" className={mark === 'ok' ? f.tOk : f.tError} style={{ fontSize: 13 }}>{mark === 'ok' ? '○' : '×'}</text>}
        </g>;
      })}
    </svg>
  </div>;
}

function Match() {
  const [id, setId] = useState<string>('news');
  const [method, setMethod] = useState<Method>('bm');
  const { text, pattern } = MATCHES.find(match => match.id === id) ?? MATCHES[0];
  const runs = useMemo(() => ({ naive: matchRun(text, pattern, 'naive'), bm: matchRun(text, pattern, 'bm') }), [text, pattern]);
  const states = runs[method];
  const player = usePlayer(states.length, `${id} ${method}`);
  const s = states[player.at], m = [...pattern].length, other = method === 'bm' ? 'naive' : 'bm';
  const total = `${method === 'bm' ? '左端から比べる方法' : '右端から比べる方法'}なら、${runs[other][runs[other].length - 1].compared}回です。`;
  const here = s.j === null ? '' : [...text][s.start + s.j - 2];
  let status = `本文の中から「${pattern}」を探します。「1手進む」で、1文字ずつ比べます。`;
  if (s.result === 'found') status = `「${pattern}」が${s.start}文字目から見つかりました。${total}`;
  else if (s.result === 'missing') status = `「${here}」と違い、もうずらす場所がありません。「${pattern}」は無いと分かりました。${total}`;
  else if (s.j !== null && s.same) status = `「${here}」どうしで同じ。${method === 'bm' ? '左' : '右'}の文字へ進みます。`;
  else if (s.j !== null) {
    status = method === 'naive' ? `「${here}」と違うので、右へ1つずらします。`
      : s.move === m ? `「${here}」と違います。右端に重なる「${s.by}」は、語の右端より前には無い文字なので、語の長さの${m}つ分ずらします。`
        : `「${here}」と違います。右端に重なる「${s.by}」に、語の右端より前にある「${s.by}」が重なるよう、${s.move}つずらします。`;
  }
  return <DemoCard title="語を重ねて、ずらして、探す">
    <Segments label="比べ方" value={method} onChange={setMethod} options={[{ value: 'naive', label: '左端から' }, { value: 'bm', label: '右端から' }]} />
    <Segments label="探す語" value={id} onChange={setId} options={MATCHES.map(match => ({ value: match.id, label: match.label }))} />
    <Laid text={text} pattern={pattern} state={s} />
    <Status tone={s.result === 'found' ? 'ok' : undefined}>{status}</Status>
    <DemoMetrics items={[{ label: '文字を比べた回数', value: `${s.compared} 回`, accent: true }, { label: '重ねた場所', value: `${s.places} か所` }]} />
    <PlayerButtons player={player} />
    {method === 'bm' && <MiniTable label="右端に重なった本文の文字ごとの、ずらす幅" head={['右端の文字', ...shiftTable(pattern).map(row => row.letter), 'ほか']}
      rows={[['ずらす幅', ...shiftTable(pattern).map(row => row.move), m]]} />}
  </DemoCard>;
}

function CountBoxes() {
  const [id, setId] = useState<string>('scroll');
  const [unit, setUnit] = useState<'letter' | 'pair'>('letter');
  const [merged, setMerged] = useState<readonly string[]>([]);
  const text = (TWISTERS.find(twister => twister.id === id) ?? TWISTERS[0]).text;
  const pair = unit === 'pair';
  const tokens = merged.reduce<string[]>((now, key) => mergePair(now, key), [...text]);
  const units = pair ? pairsOf(tokens) : tokens;
  const player = usePlayer(units.length + 1, `${id} ${unit} ${merged.join(' ')}`);
  const read = player.at, counts = countUnits(units, read), top = topOf(counts), last = units[read - 1];
  const show = (key: string) => key.replace('|', '');
  const done = player.last && top !== null, worth = pair && done && top.times >= 2;
  const reset = () => setMerged([]);
  let status = pair ? '隣り合う2つを組にして、左から順に数えます。' : '左から1文字ずつ読み、その文字の箱に1を足します。';
  if (done) {
    status = pair ? (worth ? `いちばん多い組は「${show(top.key)}」で${top.times}回。まとめて1つの単位にしてみましょう。` : `2回以上出る組はもうありません。${[...text].length}文字が${tokens.length}個の単位にまとまりました。`)
      : `読み終わりました。いちばん多いのは「${top.key}」で${top.times}回です。`;
  } else if (read > 0) {
    const times = counts.find(count => count.key === last)?.times ?? 0;
    status = times === 1 ? `「${show(last)}」は初めて出たので、新しい箱を1にします。` : `「${show(last)}」の箱に1を足して、${times}になりました。`;
  }
  return <DemoCard title="早口言葉を数える">
    <Segments label="早口言葉" value={id} onChange={next => { setId(next); reset(); }} options={TWISTERS.map(twister => ({ value: twister.id, label: twister.label }))} />
    <Segments label="数えるもの" value={unit} onChange={next => { setUnit(next); reset(); }} options={[{ value: 'letter', label: '1文字ずつ' }, { value: 'pair', label: '隣どうしの組' }]} />
    <Cells label={merged.length ? `いまの単位（${tokens.length}個）` : `読む文字（${tokens.length}文字）`} from={null}
      cells={tokens.map((token, k) => ({ text: token, tone: read > 0 && !player.last && (k === read - 1 || (pair && k === read)) ? 'now' : [...token].length > 1 ? 'on' : k < read - 1 && !player.last ? 'dim' : undefined }))} />
    <Cells label="数えた箱" from={null} empty="まだ空です" cells={counts.map(count => ({ text: show(count.key), mark: `${count.times}`, tone: done && count.key === top.key ? 'ok' : !player.last && count.key === last ? 'now' : undefined }))} />
    <Status tone={done ? 'ok' : undefined}>{status}</Status>
    <PlayerButtons player={player} />
    {pair && <div className={f.row}>
      <button type="button" className={f.button} disabled={!worth} onClick={() => { if (top) setMerged([...merged, top.key]); }}>いちばん多い組をまとめる</button>
      <button type="button" className={f.button} disabled={merged.length === 0} onClick={reset}>まとめる前に戻す</button>
    </div>}
    {pair && <Note>同じ回数の組が並んだら、先に出てきたほうを選びます。</Note>}
  </DemoCard>;
}

export const demos: LessonDemos = {
  'match': Match,
  'count': CountBoxes,
};
