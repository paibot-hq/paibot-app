import { useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  KINDS, KIND_COUNT_LABEL, KIND_LABEL, OPEN_INITIAL, OPEN_PRESETS, SORT_CARDS, allCorrect, countCorrect, openDataMissing,
  type DataKind, type OpenDataState, type Placement,
} from './data-types-math';

// data/data-types' demos. sort-cards (step 0): tap a card, then a box, to sort eight cards into structured, semi-structured
// and unstructured data; open-data-check (step 4): three switches of a city's statistics against the guideline's definition.

const toneColor = { ok: 'var(--success)', ng: 'var(--error)', sel: 'var(--accent)', none: 'var(--line)' } as const;
const cardStyle = (tone: keyof typeof toneColor): CSSProperties => ({
  display: 'block', width: '100%', textAlign: 'left', minHeight: 44, padding: '.45rem .6rem', borderRadius: 8,
  border: `2px solid ${toneColor[tone]}`, background: 'var(--surface)', color: 'var(--text)', font: 'inherit', fontSize: '.9rem',
  cursor: 'pointer', lineHeight: 1.45,
});
const boxStyle: CSSProperties = { border: '1px dashed var(--line)', borderRadius: 10, padding: '.5rem', display: 'grid', gap: '.4rem' };
const stack: CSSProperties = { display: 'grid', gap: '.6rem' };

function SortCards() {
  const [placed, setPlaced] = useState<Placement>({});
  const [selected, setSelected] = useState<string | null>(null);
  const counts = countCorrect(placed);
  const done = allCorrect(placed);
  const loose = SORT_CARDS.filter(card => !placed[card.id]);
  const selectedCard = SORT_CARDS.find(card => card.id === selected);

  const put = (kind: DataKind) => {
    if (!selected) return;
    setPlaced({ ...placed, [selected]: kind });
    setSelected(null);
  };
  const pick = (id: string) => setSelected(selected === id ? null : id);

  const status = done ? '全部正解' : selectedCard ? `「${selectedCard.label}」を選びました。入れる箱を押してください。`
    : loose.length === SORT_CARDS.length ? 'カードを1枚押して選び、入れる箱を押してください。'
      : loose.length ? `あと ${loose.length} 枚。入れたカードも、押して選べば別の箱へ移せます。` : '赤い枠のカードを押して選び、正しい箱へ移してください。';

  return (
    <DemoCard title="カードを選んで、3つの箱に分ける">
      <p className={f.status} data-tone={done ? 'ok' : undefined} aria-live="polite">{status}</p>
      {loose.length > 0 && <div style={stack} aria-label="まだ分けていないカード">
        {loose.map(card => <button key={card.id} type="button" style={cardStyle(selected === card.id ? 'sel' : 'none')}
          aria-pressed={selected === card.id} onClick={() => pick(card.id)}>{card.label}</button>)}
      </div>}
      {KINDS.map(kind => {
        const inside = SORT_CARDS.filter(card => placed[card.id] === kind);
        return <div key={kind} style={boxStyle}>
          <button type="button" className={f.button} disabled={!selected} onClick={() => put(kind)}>
            {KIND_LABEL[kind]}データの箱{selected ? 'に入れる' : ''}
          </button>
          {inside.length === 0 && <p className={f.readout}>（まだ入っていません）</p>}
          {inside.map(card => {
            const ok = card.kind === kind;
            return <button key={card.id} type="button" style={cardStyle(selected === card.id ? 'sel' : ok ? 'ok' : 'ng')}
              aria-pressed={selected === card.id} onClick={() => pick(card.id)}>
              {card.label}
              <span style={{ display: 'block', fontSize: '.84rem', color: ok ? 'var(--success)' : 'var(--error)' }}>
                {ok ? '○ 正しい：' : '× 違う：'}{card.why}
              </span>
            </button>;
          })}
        </div>;
      })}
      <div className={f.readout}>
        {KINDS.map(kind => <div key={kind}>{KIND_COUNT_LABEL[kind]}：<b>{counts[kind]}件</b></div>)}
        <div>（正しい箱に入ったカードだけを数えています）</div>
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} onClick={() => { setPlaced({}); setSelected(null); }}>やり直す</button>
      </div>
    </DemoCard>
  );
}

const SWITCHES = [
  { key: 'reuse', label: '二次利用', options: [['any', '営利も非営利も可'], ['nonprofit', '非営利のみ']] },
  { key: 'format', label: '形式', options: [['csv', 'CSV'], ['pdf', 'スキャン画像のPDF']] },
  { key: 'fee', label: '料金', options: [['free', '無償'], ['paid', '有料']] },
] as const;

function OpenDataCheck() {
  const [state, setState] = useState<OpenDataState>(OPEN_INITIAL);
  const missing = openDataMissing(state);
  const same = (s: OpenDataState) => s.reuse === state.reuse && s.format === state.format && s.fee === state.fee;
  return (
    <DemoCard title="スイッチを切り替えて、オープンデータの定義を満たすか確かめる">
      <div className={f.row}>
        {OPEN_PRESETS.map(preset => <button key={preset.label} type="button" className={f.button} aria-pressed={same(preset.state)}
          onClick={() => setState(preset.state)}>{preset.label}</button>)}
      </div>
      <div style={{ ...boxStyle, borderStyle: 'solid' }}>
        <b>ある市が公開した人口の統計データ</b>
        {SWITCHES.map(sw => <div key={sw.key} role="group" aria-label={sw.label} style={{ display: 'grid', gap: '.25rem' }}>
          <span className={f.readout}>{sw.label}</span>
          <div className={f.row}>
            {sw.options.map(([value, text]) => <button key={value} type="button" className={f.button} aria-pressed={state[sw.key] === value}
              onClick={() => setState({ ...state, [sw.key]: value })}>{text}</button>)}
          </div>
        </div>)}
      </div>
      <div aria-live="polite">
        {missing.length === 0
          ? <p className={f.status} data-tone="ok">○ オープンデータ基本指針の定義を満たす</p>
          : <>
            <p className={f.status} data-tone="warn">× オープンデータではない</p>
            <ul style={{ margin: '.2rem 0 0', paddingLeft: '1.2rem', color: 'var(--error)' }}>
              {missing.map(text => <li key={text}>{text}</li>)}
            </ul>
          </>}
      </div>
      <p className={f.readout} style={{ fontSize: '.8rem' }}>3つすべてが必要</p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'sort-cards': () => <SortCards />,
  'open-data-check': () => <OpenDataCheck />,
};
