import { useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { shuffled } from './bias-math';
import {
  KINDS, KIND_COUNT_LABEL, KIND_HINT, KIND_LABEL, SORT_FIRST_ORDER, OPEN_INITIAL, OPEN_PRESETS, SORT_CARDS, allCorrect, countCorrect, openDataMissing,
  type DataKind, type OpenDataState, type Placement,
} from './data-types-math';

// data/data-types' demos. sort-cards (step 0): tap a card, then one of the three box buttons that open right under it (or a
// box's own button), to sort eight cards into structured, semi-structured
// and unstructured data; open-data-check (step 4): three switches of a city's statistics against the guideline's definition.

const toneColor = { ok: 'var(--success)', ng: 'var(--error)', sel: 'var(--accent)', none: 'var(--line)' } as const;
const cardStyle = (tone: keyof typeof toneColor): CSSProperties => ({
  display: 'block', width: '100%', textAlign: 'left', minHeight: 44, padding: '.45rem .6rem', borderRadius: 8,
  border: `2px solid ${toneColor[tone]}`, background: 'var(--surface)', color: 'var(--text)', font: 'inherit', fontSize: '.9rem',
  cursor: 'pointer', lineHeight: 1.45,
});
const boxStyle: CSSProperties = { border: '1px dashed var(--line)', borderRadius: 10, padding: '.5rem', display: 'grid', gap: '.4rem' };
const stack: CSSProperties = { display: 'grid', gap: '.6rem' };

// What the demos say, in each language.
const JA = {
  chooserGroup: (card: string) => `「${card}」を入れる箱`,
  chooseBox: '入れる箱を選ぶ：',
  cancel: 'やめる',
  allRight: '全部正解',
  picked: (card: string) => `「${card}」を選びました。すぐ下のボタンで入れる箱を選んでください。`,
  start: 'カードを1枚押して選び、入れる箱を選んでください。',
  left: (n: number) => `あと ${n} 枚。入れたカードも、押して選べば別の箱へ移せます。`,
  fix: '赤い枠のカードを押して選び、正しい箱へ移してください。',
  sortTitle: 'カードを選んで、3つの箱に分ける',
  loose: 'まだ分けていないカード',
  box: (kind: string) => `${kind}データの箱`,
  putHere: 'この箱に入れる',
  empty: '（まだ入っていません）',
  right: '○ 正しい：',
  wrong: '× 違う：',
  count: (n: number) => `${n}件`,
  countNote: '（正しい箱に入ったカードだけを数えています）',
  restart: 'やり直す',
  openTitle: 'スイッチを切り替えて、オープンデータの定義を満たすか確かめる',
  city: 'ある市が公開した人口の統計データ',
  switches: { reuse: '二次利用', format: '形式', fee: '料金' },
  options: { any: '営利も非営利も可', nonprofit: '非営利のみ', csv: 'CSV', pdf: 'スキャン画像のPDF', free: '無償', paid: '有料' },
  open: '○ オープンデータ基本指針の定義を満たす',
  notOpen: '× オープンデータではない',
  allThree: '3つすべてが必要',
};
const T: Record<Lang, typeof JA> = {
  ja: JA,
  en: {
    chooserGroup: (card: string) => `Box for "${card}"`,
    chooseBox: 'Choose a box:',
    cancel: 'Cancel',
    allRight: 'All correct',
    picked: (card: string) => `You picked "${card}". Choose its box with the buttons right below it.`,
    start: 'Tap a card to pick it, then choose a box for it.',
    left: (n: number) => `${n} left. You can move a card you've placed to another box by tapping it.`,
    fix: 'Tap a card with a red border and move it to the right box.',
    sortTitle: 'Pick cards and sort them into 3 boxes',
    loose: 'Cards not yet sorted',
    box: (kind: string) => `${kind} data box`,
    putHere: 'Put it in this box',
    empty: '(empty so far)',
    right: '○ Right: ',
    wrong: '× Wrong: ',
    count: (n: number) => `${n}`,
    countNote: '(only cards in the right box are counted)',
    restart: 'Start over',
    openTitle: 'Flip the switches and check whether the data meets the definition of open data',
    city: 'Population statistics published by a city',
    switches: { reuse: 'Secondary use', format: 'Format', fee: 'Fee' },
    options: { any: 'Commercial and non-commercial', nonprofit: 'Non-commercial only', csv: 'CSV', pdf: 'PDF of scanned images', free: 'Free', paid: 'Paid' },
    open: '○ Meets the definition in the Basic Guidelines on Open Data',
    notOpen: '× Not open data',
    allThree: 'All 3 are required',
  },
  zh: {
    chooserGroup: (card: string) => `放入“${card}”的箱子`,
    chooseBox: '选择要放入的箱子：',
    cancel: '取消',
    allRight: '全部正确',
    picked: (card: string) => `已选择“${card}”。请用正下方的按钮选择要放入的箱子。`,
    start: '点击选择 1 张卡片，再选择要放入的箱子。',
    left: (n: number) => `还剩 ${n} 张。已放入的卡片，点击选中后也可以移到别的箱子。`,
    fix: '请点击红框的卡片，把它移到正确的箱子。',
    sortTitle: '选择卡片，分到 3 个箱子里',
    loose: '还没分类的卡片',
    box: (kind: string) => `${kind}数据的箱子`,
    putHere: '放入这个箱子',
    empty: '（还没有放入）',
    right: '○ 正确：',
    wrong: '× 不对：',
    count: (n: number) => `${n} 张`,
    countNote: '（只计算放入正确箱子的卡片）',
    restart: '重新开始',
    openTitle: '切换开关，确认是否满足开放数据的定义',
    city: '某市公开的人口统计数据',
    switches: { reuse: '二次利用', format: '格式', fee: '费用' },
    options: { any: '营利和非营利均可', nonprofit: '仅限非营利', csv: 'CSV', pdf: '扫描图像的 PDF', free: '免费', paid: '收费' },
    open: '○ 满足《开放数据基本指针》的定义',
    notOpen: '× 不是开放数据',
    allThree: '3 个条件都需要',
  },
};

// The three box buttons, right under the selected card, so that a phone need not scroll down to the boxes and back.
function Chooser({ card, current, onPut, onCancel }: { card: string; current?: DataKind; onPut: (kind: DataKind) => void; onCancel: () => void }) {
  const lang = useLang(), t = T[lang];
  return (
    <div role="group" aria-label={t.chooserGroup(card)} style={{ display: 'grid', gap: '.3rem', padding: '.4rem 0 .2rem' }}>
      <span className={f.readout}>{t.chooseBox}</span>
      <div className={f.row}>
        {KINDS.map(kind => <button key={kind} type="button" className={f.button} disabled={kind === current} onClick={() => onPut(kind)}>
          {KIND_LABEL[kind][lang]}
        </button>)}
        <button type="button" className={f.button} onClick={onCancel}>{t.cancel}</button>
      </div>
    </div>
  );
}

function SortCards() {
  const lang = useLang(), t = T[lang];
  const [placed, setPlaced] = useState<Placement>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [order, setOrder] = useState<number[]>(() => [...SORT_FIRST_ORDER]);
  const counts = countCorrect(placed);
  const done = allCorrect(placed);
  const cards = order.map(i => SORT_CARDS[i]);
  const loose = cards.filter(card => !placed[card.id]);
  const selectedCard = SORT_CARDS.find(card => card.id === selected);

  const put = (kind: DataKind) => {
    if (!selected) return;
    setPlaced({ ...placed, [selected]: kind });
    setSelected(null);
  };
  const pick = (id: string) => setSelected(selected === id ? null : id);
  const restart = () => { setPlaced({}); setSelected(null); setOrder(shuffled(SORT_CARDS.length, Math.random)); };
  const chooser = (id: string, label: string) => selected === id
    && <Chooser card={label} current={placed[id]} onPut={put} onCancel={() => setSelected(null)} />;

  const status = done ? t.allRight : selectedCard ? t.picked(selectedCard.label[lang])
    : loose.length === SORT_CARDS.length ? t.start
      : loose.length ? t.left(loose.length) : t.fix;

  return (
    <DemoCard title={t.sortTitle}>
      <p className={f.status} data-tone={done ? 'ok' : undefined} aria-live="polite">{status}</p>
      {loose.length > 0 && <div style={stack} aria-label={t.loose}>
        {loose.map(card => <div key={card.id}>
          <button type="button" style={cardStyle(selected === card.id ? 'sel' : 'none')}
            aria-pressed={selected === card.id} onClick={() => pick(card.id)}>{card.label[lang]}</button>
          {chooser(card.id, card.label[lang])}
        </div>)}
      </div>}
      {KINDS.map(kind => {
        const inside = cards.filter(card => placed[card.id] === kind);
        return <div key={kind} style={boxStyle}>
          <div><b>{t.box(KIND_LABEL[kind][lang])}</b><span className={f.readout}>{lang === 'en' ? ` (${KIND_HINT[kind][lang]})` : `（${KIND_HINT[kind][lang]}）`}</span></div>
          {selected && placed[selected] !== kind && <button type="button" className={f.button} onClick={() => put(kind)}>{t.putHere}</button>}
          {inside.length === 0 && <p className={f.readout}>{t.empty}</p>}
          {inside.map(card => {
            const ok = card.kind === kind;
            return <div key={card.id}>
              <button type="button" style={cardStyle(selected === card.id ? 'sel' : ok ? 'ok' : 'ng')}
                aria-pressed={selected === card.id} onClick={() => pick(card.id)}>
                {card.label[lang]}
                <span style={{ display: 'block', fontSize: '.84rem', color: ok ? 'var(--success)' : 'var(--error)' }}>
                  {ok ? t.right : t.wrong}{card.why[lang]}
                </span>
              </button>
              {chooser(card.id, card.label[lang])}
            </div>;
          })}
        </div>;
      })}
      <div className={f.readout}>
        {KINDS.map(kind => <div key={kind}>{KIND_COUNT_LABEL[kind][lang]}{lang === 'en' ? ': ' : '：'}<b>{t.count(counts[kind])}</b></div>)}
        <div>{t.countNote}</div>
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} onClick={restart}>{t.restart}</button>
      </div>
    </DemoCard>
  );
}

const SWITCHES = [
  { key: 'reuse', options: ['any', 'nonprofit'] },
  { key: 'format', options: ['csv', 'pdf'] },
  { key: 'fee', options: ['free', 'paid'] },
] as const;

function OpenDataCheck() {
  const lang = useLang(), t = T[lang];
  const [state, setState] = useState<OpenDataState>(OPEN_INITIAL);
  const missing = openDataMissing(state, lang);
  const same = (s: OpenDataState) => s.reuse === state.reuse && s.format === state.format && s.fee === state.fee;
  return (
    <DemoCard title={t.openTitle}>
      <div className={f.row}>
        {OPEN_PRESETS.map(preset => <button key={preset.label.ja} type="button" className={f.button} aria-pressed={same(preset.state)}
          onClick={() => setState(preset.state)}>{preset.label[lang]}</button>)}
      </div>
      <div style={{ ...boxStyle, borderStyle: 'solid' }}>
        <b>{t.city}</b>
        {SWITCHES.map(sw => <div key={sw.key} role="group" aria-label={t.switches[sw.key]} style={{ display: 'grid', gap: '.25rem' }}>
          <span className={f.readout}>{t.switches[sw.key]}{lang === 'en' ? ': ' : '：'}<b>{t.options[state[sw.key]]}</b></span>
          <div className={f.row}>
            {sw.options.map(value => <button key={value} type="button" className={f.button} aria-pressed={state[sw.key] === value}
              onClick={() => setState({ ...state, [sw.key]: value })}>{state[sw.key] === value ? `✓ ${t.options[value]}` : t.options[value]}</button>)}
          </div>
        </div>)}
      </div>
      <div aria-live="polite">
        {missing.length === 0
          ? <p className={f.status} data-tone="ok">{t.open}</p>
          : <>
            <p className={f.status} data-tone="warn">{t.notOpen}</p>
            <ul style={{ margin: '.2rem 0 0', paddingLeft: '1.2rem', color: 'var(--error)' }}>
              {missing.map(text => <li key={text}>{text}</li>)}
            </ul>
          </>}
      </div>
      <p className={f.readout} style={{ fontSize: '.8rem' }}>{t.allThree}</p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'sort-cards': () => <SortCards />,
  'open-data-check': () => <OpenDataCheck />,
};
