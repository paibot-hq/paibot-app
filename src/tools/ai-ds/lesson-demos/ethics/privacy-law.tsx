import { useState, type CSSProperties, type ReactNode } from 'react';
import { DemoCard, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  CONSENT_BOXES, CONSENT_CARDS, MEMBERS, NAME_ONLY, NO_PROCESSING, RECOMMENDED, ageOf, groupSizes, shown,
  type Processing, type SortCard,
} from './privacy-law-math';

// ethics/privacy-law's demos. third-party-sorter (step 2): cases of handing personal data to another company, sorted into
// "consent needed" or not. anonymize (step 4): twelve members' rows processed column by column, with how many share each
// combination. CardSorter is also used by ./guidelines.tsx and ./generative-ai-risks.tsx.

const panel: CSSProperties = { borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--line)', borderRadius: 8, padding: '.45rem .6rem', background: 'var(--surface)' };
const cardButton: CSSProperties = { ...panel, display: 'block', width: '100%', textAlign: 'left', minHeight: 44, color: 'var(--text)', font: 'inherit', fontSize: '.9rem', cursor: 'pointer' };

// Cards tapped, then put in a box by tapping it; each placement is judged at once with its reason, the count when all are
// in; "やり直す" empties the boxes. `notes` are shown under the boxes all the time; `done` once every card is placed.
export function CardSorter<B extends string>({ title, boxes, cards, notes, done }: {
  title: string; boxes: readonly { id: B; label: string }[]; cards: readonly SortCard<B>[];
  notes?: Partial<Record<B, string>>; done?: ReactNode;
}) {
  const [placed, setPlaced] = useState<Partial<Record<string, B>>>({});
  const [picked, setPicked] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);
  const waiting = cards.filter(c => !placed[c.id]);
  const right = cards.filter(c => placed[c.id] === c.answer).length;
  const all = waiting.length === 0;
  const lastCard = last ? cards.find(c => c.id === last)! : null;
  const put = (box: B) => { if (!picked) return; setPlaced({ ...placed, [picked]: box }); setLast(picked); setPicked(null); };
  const reset = () => { setPlaced({}); setPicked(null); setLast(null); };

  return (
    <DemoCard title={title}>
      {!all && <>
        <p className={f.readout}>{picked ? '置く箱をタップしてください。' : 'カードをタップしてから、箱をタップします。'}</p>
        <div style={{ display: 'grid', gap: '.35rem' }}>
          {waiting.map(c => <button key={c.id} type="button" aria-pressed={picked === c.id} onClick={() => setPicked(picked === c.id ? null : c.id)}
            style={{ ...cardButton, borderColor: picked === c.id ? 'var(--accent)' : 'var(--line)', borderWidth: picked === c.id ? 2 : 1 }}>
            {c.text}{c.sub && <><br /><small style={{ color: 'var(--muted)' }}>{c.sub}</small></>}
          </button>)}
        </div>
      </>}
      <p className={f.status} data-tone={lastCard ? (placed[lastCard.id] === lastCard.answer ? 'ok' : 'warn') : undefined} aria-live="polite">
        {lastCard && <>{placed[lastCard.id] === lastCard.answer ? '✓ 正解' : `✗ 違います（正しくは「${boxes.find(b => b.id === lastCard.answer)!.label}」）`}<br />
          <span style={{ fontWeight: 400 }}>{lastCard.why}</span></>}
      </p>
      <div style={{ display: 'grid', gap: '.45rem', gridTemplateColumns: `repeat(auto-fit, minmax(${boxes.length > 2 ? 150 : 200}px, 1fr))` }}>
        {boxes.map(b => {
          const inBox = cards.filter(c => placed[c.id] === b.id);
          return <div key={b.id} style={{ border: '1px dashed var(--line)', borderRadius: 8, padding: '.4rem', display: 'grid', gap: '.3rem', alignContent: 'start' }}>
            <button type="button" className={f.button} disabled={!picked} onClick={() => put(b.id)} style={{ textAlign: 'left', fontWeight: 700 }}>{b.label}</button>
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
      {all && <div className={f.status} data-tone={right === cards.length ? 'ok' : 'warn'} aria-live="polite">
        {cards.length} 枚中 {right} 枚正解
        {right < cards.length && <ul style={{ fontWeight: 400, margin: '.3rem 0 0', paddingLeft: '1.2rem' }}>
          {cards.filter(c => placed[c.id] !== c.answer).map(c => <li key={c.id}>{c.text} → {boxes.find(b => b.id === c.answer)!.label}</li>)}
        </ul>}
      </div>}
      {all && done}
      <div className={f.row}><button type="button" className={f.button} onClick={reset}>やり直す</button></div>
    </DemoCard>
  );
}

function ThirdPartySorter() {
  return <CardSorter title="個人データを社外に渡す場面を振り分ける" boxes={CONSENT_BOXES} cards={CONSENT_CARDS} />;
}

type Opt<K extends keyof Processing> = { value: Processing[K]; label: string };
const CHOICES: { key: Exclude<keyof Processing, 'cap90'>; label: string; opts: Opt<keyof Processing>[] }[] = [
  { key: 'name', label: '氏名', opts: [{ value: 'keep', label: '残す' }, { value: 'drop', label: '削除' }] },
  { key: 'birth', label: '生年月日', opts: [{ value: 'date', label: 'そのまま' }, { value: 'year', label: '年' }, { value: 'decade', label: '年代' }] },
  { key: 'address', label: '住所', opts: [{ value: 'street', label: '番地まで' }, { value: 'city', label: '市区町村' }, { value: 'pref', label: '都道府県' }] },
  { key: 'amount', label: '購入額', opts: [{ value: 'raw', label: 'そのまま' }, { value: 'band', label: '3区分にまとめる' }] },
];
const PRESETS: { label: string; p: Processing }[] = [
  { label: '加工なし', p: NO_PROCESSING }, { label: '氏名を消しただけ', p: NAME_ONLY }, { label: '推奨の加工', p: RECOMMENDED },
];
const same = (a: Processing, b: Processing) => a.name === b.name && a.birth === b.birth && a.address === b.address && a.amount === b.amount && a.cap90 === b.cap90;
const cell: CSSProperties = { padding: '.3rem .45rem', borderBottom: '1px solid var(--line)', whiteSpace: 'nowrap', textAlign: 'left' };

function Anonymize() {
  const [p, setP] = useState<Processing>(NO_PROCESSING);
  const sizes = groupSizes(p);
  const unique = sizes.filter(n => n === 1).length;
  const set = <K extends keyof Processing>(key: K, value: Processing[K]) => setP({ ...p, [key]: value });
  const seg = (on: boolean, label: string, onClick: () => void, disabled = false) =>
    <button key={label} type="button" className={f.button} aria-pressed={on} disabled={disabled} onClick={onClick} style={{ padding: '.3rem .6rem' }}>{label}</button>;

  // The side note for the two oldest members when decades leave each alone.
  const oldNote = (i: number) => {
    const age = ageOf(MEMBERS[i].birth);
    if (p.birth !== 'decade' || age < 90) return null;
    if (p.cap90) return sizes[i] > 1 ? '90歳以上にまとめたので、92歳と105歳の2人が同じ組' : null;
    return sizes[i] === 1 ? `${age}歳は「${Math.floor(age / 10) * 10}代」で1人だけ。「90歳以上にまとめる」で2人が同じ組に` : null;
  };

  return (
    <DemoCard title="列ごとに加工を選んで、同じ組合せの人数を見る">
      <div className={`${f.row} ${f.strip}`} role="group" aria-label="プリセット">
        {PRESETS.map(x => seg(same(p, x.p), x.label, () => setP(x.p)))}
      </div>
      <div style={{ display: 'grid', gap: '.35rem' }}>
        {CHOICES.map(c => <div key={c.key} role="group" aria-label={c.label} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '.3rem' }}>
          <span style={{ minWidth: '4.5em', fontSize: '.9rem' }}>{c.label}</span>
          {c.opts.map(o => seg(p[c.key] === o.value, o.label, () => set(c.key, o.value as never)))}
        </div>)}
        <div role="group" aria-label="年代の扱い" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '.3rem' }}>
          <span style={{ minWidth: '4.5em', fontSize: '.9rem' }}>年代の扱い</span>
          {seg(!p.cap90, 'そのまま', () => set('cap90', false), p.birth !== 'decade')}
          {seg(p.cap90, '90歳以上を「90歳以上」にまとめる', () => set('cap90', true), p.birth !== 'decade')}
        </div>
        {p.birth !== 'decade' && <small style={{ color: 'var(--muted)' }}>年代の扱いは、生年月日が「年代」のときだけ選べます。</small>}
      </div>
      <p className={f.status} data-tone={unique === 0 ? 'ok' : 'warn'} aria-live="polite">
        1人だけの行：{unique} 件
        {p.name === 'keep' && <><br />氏名が残っています（匿名加工情報になりません）</>}
      </p>
      <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }} tabIndex={0} aria-label="会員の表（横にスクロールできます）">
        <table style={{ borderCollapse: 'collapse', fontSize: '.85rem', minWidth: '100%' }}>
          <thead><tr>{['氏名', '生年月日', '住所', '購入額', '同じ組合せ'].map(h => <th key={h} style={{ ...cell, color: 'var(--muted)', fontWeight: 600 }}>{h}</th>)}</tr></thead>
          <tbody>
            {MEMBERS.map((m, i) => {
              const s = shown(m, p), alone = sizes[i] === 1, note = oldNote(i);
              const tone: CSSProperties = alone ? { background: 'color-mix(in srgb, var(--error) 12%, transparent)' } : {};
              return <tr key={m.street} style={tone}>
                <td style={{ ...cell, color: p.name === 'drop' ? 'var(--muted)' : 'var(--text)' }}>{s.name}</td>
                <td style={cell}>{s.birth}</td>
                <td style={cell}>{s.address}</td>
                <td style={cell}>{s.amount}</td>
                <td style={{ ...cell, color: alone ? 'var(--error)' : 'var(--text)', fontWeight: alone ? 700 : 400 }}>
                  {sizes[i]}人{alone && '（1人だけ）'}{note && <div style={{ fontWeight: 400, color: 'var(--muted)', whiteSpace: 'normal', minWidth: '14em' }}>{note}</div>}
                </td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>
      <p className={f.readout}>年齢は2026年12月16日時点。購入額の3区分：5,000円未満／5,000円以上2万円未満／2万円以上（310,000円の外れ値も2万円以上に入る）。</p>
      <p className={f.readout}>赤い行が 0 になっても、ほかの情報と組み合わせた識別や復元ができないかの確認と、項目の公表も必要です。</p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'third-party-sorter': () => <ThirdPartySorter />,
  'anonymize': () => <Anonymize />,
};
