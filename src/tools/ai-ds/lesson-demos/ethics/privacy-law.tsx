import { useState, type CSSProperties, type ReactNode } from 'react';
import { DemoCard, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  CONSENT_SEED, MEMBERS, NAME_ONLY, NO_PROCESSING, RECOMMENDED, ageOf, consentBoxes, consentCards, groupSizes, oldNote, seededOrder, shown,
  type Processing, type SortCard,
} from './privacy-law-math';
import { useLang, type Lang } from '../lang';

// ethics/privacy-law's demos. third-party-sorter (step 2): cases of handing personal data to another company, sorted into
// "consent needed" or not. anonymize (step 4): twelve members' rows processed column by column, with how many share each
// combination. CardSorter is also used by ./guidelines.tsx and ./generative-ai-risks.tsx.

const JA = {
  tapBox: (n: number) => `このカードを置く箱をタップしてください（あと ${n} 枚）。`,
  boxes: '置く箱',
  correct: '✓ 正解', wrong: (label: string) => `✗ 違います（正しくは「${label}」）`, colon: '：',
  score: (n: number, right: number) => `${n} 枚中 ${right} 枚正解`,
  retry: 'やり直す',
  sorterTitle: '個人データを社外に渡す場面を振り分ける',
  name: '氏名', keep: '残す', drop: '削除',
  birth: '生年月日', asIs: 'そのまま', year: '年', decade: '年代',
  address: '住所', street: '番地まで', city: '市区町村', pref: '都道府県',
  amount: '購入額', band: '3区分にまとめる',
  noProcessing: '加工なし', nameOnly: '氏名を消しただけ', recommended: '推奨の加工',
  anonTitle: '列ごとに加工を選んで、同じ組合せの人数を見る',
  presets: 'プリセット',
  cap: '年代の扱い', cap90: '90歳以上を「90歳以上」にまとめる',
  capOnly: '年代の扱いは、生年月日が「年代」のときだけ選べます。',
  unique: (n: number) => `1人だけの行：${n} 件`,
  nameLeft: '氏名が残っています（匿名加工情報になりません）',
  table: '会員の表（横にスクロールできます）',
  heads: ['同じ組合せ', '氏名', '生年月日', '住所', '購入額'],
  alone: '1人だけ', people: (n: number) => `${n}人`,
  asOf: '年齢は2026年12月16日時点。購入額の3区分：5,000円未満／5,000円以上2万円未満／2万円以上（310,000円の外れ値も2万円以上に入る）。',
  stillNeeded: '赤い行が 0 になっても、ほかの情報と組み合わせた識別や復元ができないかの確認と、項目の公表も必要です。',
};
const T: Record<Lang, typeof JA> = {
  ja: JA,
  en: {
    tapBox: (n: number) => `Tap the box to put this card in (${n} left).`,
    boxes: 'Boxes',
    correct: '✓ Correct', wrong: (label: string) => `✗ Not quite (it goes in "${label}")`, colon: ': ',
    score: (n: number, right: number) => `${right} of ${n} correct`,
    retry: 'Try again',
    sorterTitle: 'Sort situations of handing personal data outside the company',
    name: 'Name', keep: 'Keep', drop: 'Delete',
    birth: 'Date of birth', asIs: 'As is', year: 'Year', decade: 'Age bracket',
    address: 'Address', street: 'Full address', city: 'City', pref: 'Prefecture',
    amount: 'Purchase amount', band: 'Group into 3 bands',
    noProcessing: 'No processing', nameOnly: 'Name deleted only', recommended: 'Recommended processing',
    anonTitle: 'Choose how to process each column and see how many people share each combination',
    presets: 'Presets',
    cap: 'Age brackets', cap90: 'Group 90+ as "90 and over"',
    capOnly: 'This can be chosen only when the date of birth is shown as "Age bracket".',
    unique: (n: number) => `Rows with only 1 person: ${n}`,
    nameLeft: 'Names remain (this is not anonymously processed information)',
    table: 'Members table (scrolls sideways)',
    heads: ['Same combination', 'Name', 'Date of birth', 'Address', 'Purchase amount'],
    alone: 'Only 1', people: (n: number) => `${n} people`,
    asOf: 'Ages as of December 16, 2026. The 3 purchase bands: under ¥5,000 / ¥5,000 to under ¥20,000 / ¥20,000 or more (the ¥310,000 outlier also falls in ¥20,000 or more).',
    stillNeeded: 'Even with 0 red rows, you still need to check that no one can be identified or restored by combining with other information, and to publish the items.',
  },
  zh: {
    tapBox: (n: number) => `请点击要放这张卡片的箱子（还剩 ${n} 张）。`,
    boxes: '放入的箱子',
    correct: '✓ 正确', wrong: (label: string) => `✗ 不对（正确的是“${label}”）`, colon: '：',
    score: (n: number, right: number) => `${n} 张中答对 ${right} 张`,
    retry: '重来',
    sorterTitle: '把向公司外部提供个人数据的场景分类',
    name: '姓名', keep: '保留', drop: '删除',
    birth: '出生日期', asIs: '原样', year: '年', decade: '年龄段',
    address: '住址', street: '到门牌号', city: '市区町村', pref: '都道府县',
    amount: '购买金额', band: '归为3档',
    noProcessing: '不加工', nameOnly: '只删除姓名', recommended: '推荐的加工',
    anonTitle: '为每一列选择加工方式，看看相同组合的人数',
    presets: '预设',
    cap: '年龄段处理', cap90: '把90岁以上合并为“90岁以上”',
    capOnly: '只有出生日期选为“年龄段”时，才能选择年龄段处理。',
    unique: (n: number) => `只有1人的行：${n} 行`,
    nameLeft: '姓名还保留着（不属于匿名加工信息）',
    table: '会员表（可以横向滚动）',
    heads: ['相同组合', '姓名', '出生日期', '住址', '购买金额'],
    alone: '仅1人', people: (n: number) => `${n}人`,
    asOf: '年龄按2026年12月16日计算。购买金额的3档：不足5,000日元／5,000日元以上、不足2万日元／2万日元以上（310,000日元的离群值也归入2万日元以上）。',
    stillNeeded: '即使红色的行变为 0，也还需要确认能否与其他信息组合起来识别或复原，并公布所含项目。',
  },
};

const panel: CSSProperties = { borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--line)', borderRadius: 8, padding: '.45rem .6rem', background: 'var(--surface)' };

// One card at a time (the first of those left, in a fixed shuffle), with the boxes' buttons and the verdict right under
// it, so that the card, where it goes and whether it was right stay together on a phone; the cards already placed stay
// listed in their boxes. Each placement is judged at once with its reason, the count when all are in; "やり直す" empties
// the boxes and deals the cards in the next shuffle. `seed` picks the first shuffle (one whose answers do not come in
// runs); `notes` are shown in the boxes all the time; `done` once every card is placed.
export function CardSorter<B extends string>({ title, boxes, cards, notes, done, seed = 0 }: {
  title: string; boxes: readonly { id: B; label: string }[]; cards: readonly SortCard<B>[];
  notes?: Partial<Record<B, string>>; done?: ReactNode; seed?: number;
}) {
  const t = T[useLang()];
  const [placed, setPlaced] = useState<Partial<Record<string, B>>>({});
  const [round, setRound] = useState(seed);
  const [last, setLast] = useState<string | null>(null);
  const order = seededOrder(cards, round);
  const waiting = order.filter(c => !placed[c.id]);
  const current = waiting[0] ?? null;
  const right = cards.filter(c => placed[c.id] === c.answer).length;
  const all = waiting.length === 0;
  const lastCard = last ? cards.find(c => c.id === last)! : null;
  const label = (id: B) => boxes.find(b => b.id === id)!.label;
  const put = (box: B) => { if (!current) return; setPlaced({ ...placed, [current.id]: box }); setLast(current.id); };
  const reset = () => { setPlaced({}); setLast(null); setRound(round + 1); };

  return (
    <DemoCard title={title}>
      {current && <>
        <p className={f.readout}>{t.tapBox(waiting.length)}</p>
        <div style={{ ...panel, borderColor: 'var(--accent)', borderWidth: 2 }}>
          {current.text}{current.sub && <><br /><small style={{ color: 'var(--muted)' }}>{current.sub}</small></>}
        </div>
        <div style={{ display: 'grid', gap: '.35rem', gridTemplateColumns: `repeat(auto-fit, minmax(${boxes.length > 2 ? 140 : 180}px, 1fr))` }} role="group" aria-label={t.boxes}>
          {boxes.map(b => <button key={b.id} type="button" className={f.button} onClick={() => put(b.id)} style={{ textAlign: 'left', fontWeight: 700 }}>{b.label}</button>)}
        </div>
      </>}
      <p className={f.status} data-tone={lastCard ? (placed[lastCard.id] === lastCard.answer ? 'ok' : 'warn') : undefined} aria-live="polite">
        {lastCard && <>{placed[lastCard.id] === lastCard.answer ? t.correct : t.wrong(label(lastCard.answer))}{t.colon}{lastCard.text}<br />
          <span style={{ fontWeight: 400 }}>{lastCard.why}</span></>}
      </p>
      {all && <div className={f.status} data-tone={right === cards.length ? 'ok' : 'warn'} aria-live="polite">
        {t.score(cards.length, right)}
        {right < cards.length && <ul style={{ fontWeight: 400, margin: '.3rem 0 0', paddingLeft: '1.2rem' }}>
          {cards.filter(c => placed[c.id] !== c.answer).map(c => <li key={c.id}>{c.text} → {label(c.answer)}</li>)}
        </ul>}
      </div>}
      {all && done}
      <div style={{ display: 'grid', gap: '.45rem', gridTemplateColumns: `repeat(auto-fit, minmax(${boxes.length > 2 ? 150 : 200}px, 1fr))` }}>
        {boxes.map(b => {
          const inBox = order.filter(c => placed[c.id] === b.id);
          return <div key={b.id} style={{ border: '1px dashed var(--line)', borderRadius: 8, padding: '.4rem', display: 'grid', gap: '.3rem', alignContent: 'start' }}>
            <b style={{ fontSize: '.9rem' }}>{b.label}</b>
            {notes?.[b.id] && <small style={{ color: 'var(--muted)' }}>{notes[b.id]}</small>}
            {inBox.map(c => {
              const ok = c.answer === b.id;
              return <div key={c.id} style={{ ...panel, borderColor: ok ? 'var(--success)' : 'var(--error)', fontSize: '.85rem' }}>
                <b style={{ color: ok ? 'var(--success)' : 'var(--error)' }}>{ok ? '✓' : '✗'}</b> {c.text}
              </div>;
            })}
          </div>;
        })}
      </div>
      <div className={f.row}><button type="button" className={f.button} onClick={reset}>{t.retry}</button></div>
    </DemoCard>
  );
}

function ThirdPartySorter() {
  const lang = useLang();
  return <CardSorter title={T[lang].sorterTitle} boxes={consentBoxes(lang)} cards={consentCards(lang)} seed={CONSENT_SEED} />;
}

type Opt<K extends keyof Processing> = { value: Processing[K]; label: string };
type Words = typeof JA;
const choices = (t: Words): { key: Exclude<keyof Processing, 'cap90'>; label: string; opts: Opt<keyof Processing>[] }[] => [
  { key: 'name', label: t.name, opts: [{ value: 'keep', label: t.keep }, { value: 'drop', label: t.drop }] },
  { key: 'birth', label: t.birth, opts: [{ value: 'date', label: t.asIs }, { value: 'year', label: t.year }, { value: 'decade', label: t.decade }] },
  { key: 'address', label: t.address, opts: [{ value: 'street', label: t.street }, { value: 'city', label: t.city }, { value: 'pref', label: t.pref }] },
  { key: 'amount', label: t.amount, opts: [{ value: 'raw', label: t.asIs }, { value: 'band', label: t.band }] },
];
const presets = (t: Words): { label: string; p: Processing }[] => [
  { label: t.noProcessing, p: NO_PROCESSING }, { label: t.nameOnly, p: NAME_ONLY }, { label: t.recommended, p: RECOMMENDED },
];
const same = (a: Processing, b: Processing) => a.name === b.name && a.birth === b.birth && a.address === b.address && a.amount === b.amount && a.cap90 === b.cap90;
const cell: CSSProperties = { padding: '.3rem .45rem', borderBottom: '1px solid var(--line)', whiteSpace: 'nowrap', textAlign: 'left' };

function Anonymize() {
  const lang = useLang(), t = T[lang], CHOICES = choices(t), PRESETS = presets(t);
  const [p, setP] = useState<Processing>(NO_PROCESSING);
  const sizes = groupSizes(p);
  const unique = sizes.filter(n => n === 1).length;
  const set = <K extends keyof Processing>(key: K, value: Processing[K]) => setP({ ...p, [key]: value });
  const seg = (on: boolean, label: string, onClick: () => void, disabled = false) =>
    <button key={label} type="button" className={f.button} aria-pressed={on} disabled={disabled} onClick={onClick} style={{ padding: '.3rem .6rem' }}>{label}</button>;

  const note = oldNote(p, MEMBERS, lang);

  return (
    <DemoCard title={t.anonTitle}>
      <div className={`${f.row} ${f.strip}`} role="group" aria-label={t.presets}>
        {PRESETS.map(x => seg(same(p, x.p), x.label, () => setP(x.p)))}
      </div>
      <div style={{ display: 'grid', gap: '.35rem' }}>
        {CHOICES.map(c => <div key={c.key} role="group" aria-label={c.label} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '.3rem' }}>
          <span style={{ minWidth: '4.5em', fontSize: '.9rem' }}>{c.label}</span>
          {c.opts.map(o => seg(p[c.key] === o.value, o.label, () => set(c.key, o.value as never)))}
        </div>)}
        <div role="group" aria-label={t.cap} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '.3rem' }}>
          <span style={{ minWidth: '4.5em', fontSize: '.9rem' }}>{t.cap}</span>
          {seg(!p.cap90, t.asIs, () => set('cap90', false), p.birth !== 'decade')}
          {seg(p.cap90, t.cap90, () => set('cap90', true), p.birth !== 'decade')}
        </div>
        {p.birth !== 'decade' && <small style={{ color: 'var(--muted)' }}>{t.capOnly}</small>}
      </div>
      <p className={f.status} data-tone={unique === 0 && p.name === 'drop' ? 'ok' : 'warn'} aria-live="polite">
        {t.unique(unique)}
        {p.name === 'keep' && <><br />{t.nameLeft}</>}
      </p>
      <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }} tabIndex={0} aria-label={t.table}>
        <table style={{ borderCollapse: 'collapse', fontSize: '.85rem', minWidth: '100%' }}>
          <thead><tr>{t.heads.map(h => <th key={h} style={{ ...cell, color: 'var(--muted)', fontWeight: 600 }}>{h}</th>)}</tr></thead>
          <tbody>
            {MEMBERS.map((m, i) => {
              const s = shown(m, p, lang), alone = sizes[i] === 1, old = note !== null && ageOf(m.birth) >= 90;
              const tone: CSSProperties = alone ? { background: 'color-mix(in srgb, var(--error) 12%, transparent)' } : {};
              return <tr key={m.street} style={tone}>
                <td style={{ ...cell, color: alone ? 'var(--error)' : 'var(--text)', fontWeight: alone ? 700 : 400 }}>{alone ? t.alone : t.people(sizes[i])}</td>
                <td style={{ ...cell, color: p.name === 'drop' ? 'var(--muted)' : 'var(--text)' }}>{s.name}</td>
                <td style={cell}>{s.birth}{old && ' ※'}</td>
                <td style={cell}>{s.address}</td>
                <td style={cell}>{s.amount}</td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>
      {note && <p className={f.readout}>{note}</p>}
      <p className={f.readout}>{t.asOf}</p>
      <p className={f.readout}>{t.stillNeeded}</p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'third-party-sorter': () => <ThirdPartySorter />,
  'anonymize': () => <Anonymize />,
};
