import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt } from '../../ai-ds/demos/shared';
import type { WorkshopLab } from './index';
import modelFile from './nextword-model.json';
import { CORPUS, MAX_WORDS, PHRASES, START, attend, countNext, nextWord, pick, softmax, type Model, type Option } from './nextword-math';
import { Bar, Choices, DataTable } from './parts';

// 課題6「次の言葉を選ぶ」's demos:
//   counter      the next word by counting ten sentences (lesson 1)
//   scores       softmax with three scores to move (lesson 2)
//   temperature  the same scores at other temperatures, and ten draws (lesson 3)
//   context      attention by hand: はし after ごはん or 川 (lesson 4)
//   writer       a real, very small model with attention, against counting (lesson 5)

const MODEL: Model = modelFile;
const percent = (p: number) => `${fmt(100 * p, p > 0 && p < 0.0995 ? 1 : 0)}%`;

function Options({ options, most = 5, picked }: { options: readonly Option[]; most?: number; picked?: string }) {
  return <div style={{ display: 'grid', gap: '.25rem' }}>
    {options.slice(0, most).map(({ word, p, count }) => <Bar key={word} label={count === undefined ? word : `${word}（${count}回）`} labelWidth={count === undefined ? undefined : '7.5em'} share={p} value={percent(p)} tone={word === picked ? 'accent' : 'muted'} strong={word === picked} />)}
  </div>;
}
const sentence = (words: readonly string[]) => (words.length === 0 ? '（まだ何もありません）' : words.join(' '));

function Counter() {
  const [words, setWords] = useState<readonly string[]>(['夜', 'は']);
  const last = words[words.length - 1] ?? START, over = last === '。' || words.length >= 8;
  const options = over ? [] : countNext(last);
  const add = () => setWords([...words, options[pick(options.map(o => o.p), Math.random())].word]);
  return <DemoCard title="数えるだけのAIに、文を書かせる">
    <details className={f.more}><summary>AIが読んだ10の文を見る</summary><p className={f.readout}>{CORPUS.map(s => <span key={s} className={f.line}>{s}</span>)}</p></details>
    <p className={f.status} aria-live="polite">{sentence(words)}</p>
    {over ? <p className={f.readout}>文が終わりました。</p> : <>
      <p className={f.readout}>{last === START ? '文の最初に来る言葉' : `「${last}」の次に来る言葉`}（10の文で数えた割合）</p>
      <Options options={options} most={8} />
    </>}
    <div className={f.row}>
      <button type="button" className={f.button} disabled={over} onClick={add}>次の言葉を選ばせる</button>
      <button type="button" className={f.button} onClick={() => setWords([])}>はじめから</button>
      <button type="button" className={f.button} onClick={() => setWords(['夜', 'は', '本', 'を'])}>「夜 は 本 を」から</button>
    </div>
  </DemoCard>;
}

const VERBS = ['食べる', '飲む', '読む'] as const;
function Scores() {
  const [scores, setScores] = useState<readonly number[]>([2, 1, 0]);
  const p = softmax(scores), e = scores.map(Math.exp), sum = e.reduce((s, v) => s + v, 0);
  return <DemoCard title="点数を、確率に変える">
    {VERBS.map((verb, i) => <DemoStepper key={verb} label={`「${verb}」の点数`} valueText={fmt(scores[i], 1)} min={-2} max={4} step={0.5} value={scores[i]} onChange={v => setScores(scores.map((old, j) => (j === i ? v : old)))} />)}
    <DataTable head={['言葉', '点数 z', 'eのz乗', '確率']} rows={VERBS.map((verb, i) => [verb, fmt(scores[i], 1), fmt(e[i]), fmt(p[i], 3)])} />
    <p className={f.readout}>eのz乗の合計は {fmt(sum)}。それぞれをこの合計で割ると、確率になります。</p>
    {VERBS.map((verb, i) => <Bar key={verb} label={verb} share={p[i]} value={percent(p[i])} />)}
    <div className={f.row}>
      <button type="button" className={f.button} onClick={() => setScores(scores.map(z => Math.min(4, z + 0.5)))} disabled={Math.max(...scores) >= 4}>全部に 0.5 を足す</button>
      <button type="button" className={f.button} onClick={() => setScores([2, 1, 0])}>はじめに戻す</button>
    </div>
  </DemoCard>;
}

const SKY = { words: ['青い', '広い', '高い', 'おいしい'], scores: [3, 2, 1, -1] };
function Temperature() {
  const [t, setT] = useState(1);
  const [drawn, setDrawn] = useState<readonly string[]>([]);
  const p = softmax(SKY.scores, t);
  return <DemoCard title="温度を変えて、10回選ばせる">
    <p className={f.readout}>「今日の空は、とても ___」</p>
    {SKY.words.map((word, i) => <Bar key={word} label={word} share={p[i]} value={percent(p[i])} />)}
    <DemoStepper label="温度 T" valueText={fmt(t, 1)} min={0.1} max={3} step={0.1} value={t} onChange={v => { setT(v); setDrawn([]); }} />
    <div className={f.row}>
      <Choices label="温度を選ぶ" options={[['0.2', 0.2], ['1', 1], ['3', 3]] as const} isPicked={v => v === t} onPick={v => { setT(v); setDrawn([]); }} />
      <button type="button" className={f.button} onClick={() => setDrawn(Array.from({ length: 10 }, () => SKY.words[pick(p, Math.random())]))}>10回選ばせる</button>
    </div>
    <p className={f.status} aria-live="polite">{drawn.length === 0 ? '「10回選ばせる」を押すと、確率のとおりにくじを引きます。' : drawn.join('、')}</p>
  </DemoCard>;
}

function Context() {
  const [at, setAt] = useState(0);
  const words = PHRASES[at], { scores, weights, mixed } = attend(words, 'はし');
  const food = mixed[0] > mixed[1];
  return <DemoCard title="「はし」が、まわりの言葉を見る">
    <Choices label="文" options={PHRASES.map((phrase, i) => [`${phrase.join('')}…`, i] as const)} isPicked={v => v === at} onPick={setAt} />
    <DataTable head={['見る相手', '内積', '重み']} rows={words.map((word, i) => [word, fmt(scores[i], 0), percent(weights[i])])} />
    {words.map((word, i) => <Bar key={word} label={word} share={weights[i]} value={percent(weights[i])} />)}
    <p className={f.readout}>重みのとおりに混ぜると：(1, 1) → ({fmt(mixed[0])}, {fmt(mixed[1])})</p>
    <p className={f.status} aria-live="polite">{food ? '「食べること」に大きく寄った → 箸' : '「道や川」に大きく寄った → 橋'}</p>
  </DemoCard>;
}

type Reader = 'counting' | 'attention';
function Writer() {
  const [words, setWords] = useState<readonly string[]>(['夜', 'は', '本', 'を']);
  const [reader, setReader] = useState<Reader>('attention');
  const last = words[words.length - 1] ?? START, over = last === '。' || words.length >= MAX_WORDS;
  const ai = nextWord(MODEL, words.slice(0, MAX_WORDS - 1));
  const options = reader === 'attention' ? ai.options : countNext(last, MODEL.sentences);
  const looks = reader === 'attention' ? ai.looks : [START, ...words].map((_, i) => (i === words.length ? 1 : 0));
  return <DemoCard title="文全体を見るAIと、1つ前だけを見るAI">
    <Choices label="書かせるAI" options={[['attention のあるAI', 'attention'], ['1つ前だけ数えるAI', 'counting']] as const} isPicked={v => v === reader} onPick={setReader} />
    <p className={f.readout}>色がはっきりした言葉ほど、強く見ています。</p>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
      {[START, ...words].map((word, i) => <span key={i} style={{ position: 'relative', padding: '.3rem .6rem', borderRadius: 6, border: '1px solid var(--line)', overflow: 'hidden' }}>
        {!over && <span aria-hidden="true" style={{ position: 'absolute', inset: 0, background: 'var(--accent)', opacity: 0.45 * looks[i] }} />}
        <span style={{ position: 'relative' }}>{word}</span>
      </span>)}
    </div>
    {over ? <p className={f.status}>文が完成しました。</p> : <>
      <p className={f.status} aria-live="polite">次に来そうな言葉：「{options[0].word}」（{percent(options[0].p)}）</p>
      <Options options={options.filter(o => o.p >= 0.005)} picked={options[0].word} />
    </>}
    <div className={f.row}>
      <button type="button" className={f.button} disabled={over} onClick={() => setWords([...words, options[pick(options.map(o => o.p), Math.random())].word])}>次の言葉を選ばせる</button>
      <button type="button" className={f.button} onClick={() => setWords([])}>はじめから</button>
    </div>
    <Choices label="書き出しを選ぶ" options={[['夜 は 本 を', '夜 は 本 を'], ['猫 は 新聞 を', '猫 は 新聞 を'], ['朝 は お茶 を', '朝 は お茶 を']] as const} isPicked={v => v === words.join(' ')} onPick={v => setWords(v.split(' '))} />
  </DemoCard>;
}

export const lab: WorkshopLab = {
  demos: { counter: Counter, scores: Scores, temperature: Temperature, context: Context, writer: Writer },
  Preview: () => <div style={{ display: 'grid', gap: '.4rem', padding: '.4rem' }}>
    <p className={f.readout}>「今日の空は、とても ___」</p>
    {softmax(SKY.scores).map((p, i) => <Bar key={SKY.words[i]} label={SKY.words[i]} share={p} value={percent(p)} />)}
  </div>,
};
