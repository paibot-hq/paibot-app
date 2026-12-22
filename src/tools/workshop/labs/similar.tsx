import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt } from '../../ai-ds/demos/shared';
import type { WorkshopLab } from './index';
import { Arrow, Bar, Choices, DataTable, Plot, type PlotScale } from './parts';
import embeddings from './similar-embeddings.json';
import { CANDIDATES, FOOD, TEXTS, TRAVEL, WANTED, cosine, dot, length, sharedWords, toVector, type Vector } from './similar-math';

// 課題5「似ている文章を探す」's demos:
//   search   an FAQ searched by words, and by meaning with a real model's numbers (lesson 1)
//   vectors  a text as an arrow: how many words about food, how many about travel (lesson 2)
//   dots     inner products favour long texts (lesson 3)
//   angle    the cosine: turn an arrow, stretch it (lesson 4)
//   ranking  the three texts of lesson 3 again, by cosine (lesson 4)
//   map      thirteen sentences on the model's map of meaning (lesson 5)

const { faq: FAQ, queries: QUERIES, cosines: COSINES, sentences: SENTENCES, similar: SIMILAR } = embeddings;

function Search() {
  const [q, setQ] = useState(0);
  const [mode, setMode] = useState<'word' | 'meaning'>('word');
  const question = QUERIES[q];
  const hits = FAQ.map((title, i) => ({ title, cos: COSINES[q][i], shared: sharedWords(question, title) }))
    .sort((a, b) => (mode === 'word' ? b.shared.length - a.shared.length : b.cos - a.cos));
  const found = mode === 'word' ? hits.filter(h => h.shared.length > 0) : hits.slice(0, 3);
  return <DemoCard title="お店の「よくある質問」を探す">
    <Choices label="質問" options={QUERIES.map((text, i) => [text, i] as const)} isPicked={v => v === q} onPick={setQ} />
    <Choices label="探し方" options={[['同じ言葉で探す', 'word'], ['意味の近さで探す', 'meaning']] as const} isPicked={v => v === mode} onPick={setMode} />
    <p className={f.status} aria-live="polite">「{question}」　→　{found.length === 0 ? '見つかりませんでした' : `「${found[0].title}」`}</p>
    {mode === 'word' && found.length > 0 && <p className={f.readout}>同じ言葉：{found[0].shared.join('、')}</p>}
    {mode === 'meaning' && found.map((h, i) => <Bar key={h.title} label={h.title} labelWidth="9em" share={Math.max(0, h.cos)} value={fmt(h.cos)} strong={i === 0} tone={i === 0 ? 'accent' : 'muted'} />)}
    <p className={f.readout}>{mode === 'meaning' ? '数は「意味の近さ」で、1 に近いほど近い意味です。本物の言語AIで計算した値です。' : `探している質問集：${FAQ.join(' / ')}`}</p>
  </DemoCard>;
}

const FRAME = { xLabel: '食べ物の言葉の数', yLabel: '旅の言葉の数' } as const;
const arrow = ({ X, Y }: PlotScale, at: Vector, tone: 'accent' | 'ok' | 'error' | 'muted' | 'text') => <Arrow x1={X(0)} y1={Y(0)} x2={X(at[0])} y2={Y(at[1])} tone={tone} />;

function Vectors() {
  const [text, setText] = useState<string>(TEXTS[0]);
  const at = toVector(text), shown = at.map(v => Math.min(5, v)) as [number, number];
  return <DemoCard title="文章を、矢印に変える">
    <Choices label="文章" options={TEXTS.map(t => [t, t] as const)} isPicked={v => v === text} onPick={setText} />
    <input type="text" value={text} onChange={event => setText(event.target.value)} aria-label="自分の文章"
      style={{ width: '100%', boxSizing: 'border-box', minHeight: 44, padding: '.35rem .6rem', border: '1px solid var(--line)', borderRadius: 8, background: 'var(--bg)', color: 'var(--text)', font: 'inherit', fontSize: 16 }} />
    <Plot {...FRAME} label={`ベクトル (${at.join(', ')}) の矢印`} x={[0, 5.3]} y={[0, 5.3]} xTicks={[0, 1, 2, 3, 4, 5]} yTicks={[0, 1, 2, 3, 4, 5]} square maxHeight={300}
      over={({ X, Y }) => <circle cx={X(shown[0])} cy={Y(shown[1])} r={5} className={f.fAccent} />}>
      {scale => arrow(scale, shown, 'accent')}
    </Plot>
    <p className={f.status} aria-live="polite">（食べ物 {at[0]}、旅 {at[1]}）　矢印の長さ {fmt(length(at))}</p>
    <p className={f.readout}>食べ物の言葉：{FOOD.join('、')}<br />旅の言葉：{TRAVEL.join('、')}</p>
  </DemoCard>;
}

const TONES = ['ok', 'error', 'muted'] as const;
function Dots() {
  const [at, setAt] = useState(0);
  const c = CANDIDATES[at];
  return <DemoCard title="内積で比べてみる">
    <p className={f.readout}>探したいもの：「{WANTED.name}」（{WANTED.at.join(', ')}）に似た文章</p>
    <Plot {...FRAME} label="探したい文章と、比べる3つの文章の矢印" x={[0, 6]} y={[0, 9.6]} xTicks={[0, 2, 4, 6]} yTicks={[0, 3, 6, 9]} square maxHeight={330}>
      {scale => <>{CANDIDATES.map((item, i) => <g key={item.name} opacity={i === at ? 1 : 0.3}>{arrow(scale, item.at, TONES[i])}</g>)}{arrow(scale, WANTED.at, 'accent')}</>}
    </Plot>
    <Choices label="比べる文章" options={CANDIDATES.map((item, i) => [item.name, i] as const)} isPicked={v => v === at} onPick={setAt} />
    <p className={f.status} aria-live="polite">内積：{WANTED.at[0]} × {c.at[0]} + {WANTED.at[1]} × {c.at[1]} = {dot(WANTED.at, c.at)}{at === 0 && '（矢印は、探したい文とぴったり重なっています）'}</p>
    <DataTable head={['文章', '内積']} marked={at} rows={CANDIDATES.map(item => [item.name, dot(WANTED.at, item.at)])} />
  </DemoCard>;
}

function Angle() {
  const [degrees, setDegrees] = useState(30);
  const [size, setSize] = useState(2);
  const a: Vector = [3, 0], radians = degrees * Math.PI / 180;
  const b: Vector = [size * Math.cos(radians), size * Math.sin(radians)];
  return <DemoCard title="矢印を回す、のばす">
    <Plot label={`${degrees}度ひらいた2本の矢印`} x={[-4.3, 4.3]} y={[-0.6, 4.3]} square maxHeight={260}>
      {scale => <>
        <line x1={scale.X(-4.3)} x2={scale.X(4.3)} y1={scale.Y(0)} y2={scale.Y(0)} className={f.sLine} />
        <line x1={scale.X(0)} x2={scale.X(0)} y1={scale.Y(-0.6)} y2={scale.Y(4.3)} className={f.sLine} />
        {arrow(scale, a, 'accent')}{arrow(scale, b, 'ok')}
      </>}
    </Plot>
    <p className={f.readout}>内積 {fmt(dot(a, b))} ÷（長さ {fmt(length(a), 0)} × 長さ {fmt(length(b), 1)}）</p>
    <p className={f.status} aria-live="polite">コサイン = {fmt(cosine(a, b))}{degrees === 0 ? '（同じ向き）' : degrees === 90 ? '（直角）' : degrees === 180 ? '（正反対）' : ''}</p>
    <DemoStepper label="ひらいた角度" valueText={`${degrees}度`} min={0} max={180} step={5} bump={15} value={degrees} onChange={setDegrees} />
    <DemoStepper label="緑の矢印の長さ" valueText={fmt(size, 1)} min={0.5} max={4} step={0.5} value={size} onChange={setSize} />
  </DemoCard>;
}

function Ranking() {
  const [by, setBy] = useState<'dot' | 'cosine'>('dot');
  const value = (at: Vector) => (by === 'dot' ? dot(WANTED.at, at) : cosine(WANTED.at, at));
  const order = [...CANDIDATES].sort((a, b) => value(b.at) - value(a.at));
  const top = value(order[0].at);
  return <DemoCard title="並べ方を変えると、順位が変わる">
    <p className={f.readout}>「{WANTED.name}」に似ている順</p>
    <Choices label="並べ方" options={[['内積で並べる', 'dot'], ['コサインで並べる', 'cosine']] as const} isPicked={v => v === by} onPick={setBy} />
    {order.map((item, i) => <Bar key={item.name} label={<>{i + 1}. {item.name}</>} labelWidth="10em" share={value(item.at) / top} value={fmt(value(item.at), by === 'dot' ? 0 : 2)} strong={i === 0} tone={i === 0 ? 'accent' : 'muted'} />)}
    <p className={f.status} aria-live="polite">1位：{order[0].name}</p>
  </DemoCard>;
}

const GROUP_NAMES = [['食べ物', -0.35, 0.5], ['天気', 0.46, 0.4], ['お金', 0.02, -0.7]] as const;
const GROUP_TONE: Record<string, string> = { 食べ物: f.fAccent, 天気: f.fOk, お金: f.fMuted, '?': f.fText };
function MeaningMap({ picked, near, onPick }: { picked?: number; near?: number; onPick?: (at: number) => void }) {
  return <Plot label="13の短い文を、意味の近さで並べた地図" x={[-0.72, 0.72]} y={[-0.72, 0.56]} ratio={0.8} maxHeight={420}
    over={({ X, Y }) => <>
      {GROUP_NAMES.map(([name, x, y]) => <text key={name} x={X(x)} y={Y(y)} textAnchor="middle" className={f.tText}>{name}</text>)}
      {picked !== undefined && near !== undefined && <line x1={X(SENTENCES[picked].at[0])} y1={Y(SENTENCES[picked].at[1])} x2={X(SENTENCES[near].at[0])} y2={Y(SENTENCES[near].at[1])} className={f.sAccent} strokeWidth={2} />}
      {SENTENCES.filter(s => s.group === '?').map(s => <text key={s.text} x={X(s.at[0])} y={Y(s.at[1]) + 24} textAnchor="middle" className={f.tText}>金魚</text>)}
      {SENTENCES.map((s, i) => <circle key={s.text} cx={X(s.at[0])} cy={Y(s.at[1])} r={i === picked ? 10 : 7} className={GROUP_TONE[s.group]} style={onPick && { cursor: 'pointer' }} onClick={onPick && (() => onPick(i))} />)}
    </>} />;
}
function MapDemo() {
  const [picked, setPicked] = useState(0);
  const near = SIMILAR[picked].map((cos, i) => ({ cos, i })).filter(({ i }) => i !== picked).sort((a, b) => b.cos - a.cos).slice(0, 3);
  return <DemoCard title="意味の地図：近い意味は、近くにある">
    <MeaningMap picked={picked} near={near[0].i} onPick={setPicked} />
    <p className={f.readout}>青は食べ物、緑は天気、灰色はお金。「金魚」の文だけ、色をつけていません。点を押すか、下から選んでください。</p>
    <Choices label="文を選ぶ" options={SENTENCES.map((s, i) => [s.text, i] as const)} isPicked={v => v === picked} onPick={setPicked} />
    <p className={f.status} aria-live="polite">「{SENTENCES[picked].text}」にいちばん近い文は「{SENTENCES[near[0].i].text}」</p>
    {near.map(({ cos, i }) => <Bar key={i} label={SENTENCES[i].text} labelWidth="10em" share={Math.max(0, cos)} value={fmt(cos)} />)}
    <p className={f.readout}>384個の数を2つに縮めて描いた地図なので、点の近さは目安です。棒の数が、縮める前のコサインです。</p>
  </DemoCard>;
}

export const lab: WorkshopLab = {
  demos: { search: Search, vectors: Vectors, dots: Dots, angle: Angle, ranking: Ranking, map: MapDemo },
  Preview: () => <MeaningMap />,
};
