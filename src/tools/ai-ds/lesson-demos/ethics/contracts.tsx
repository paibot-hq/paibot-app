import { useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { STAGES, START, allDone, decide, stageStates, stoppedAt, type Decision, type StageState } from './contracts-math';

// ethics/contracts's staged-dev (step 1): the four stages of the exploratory, staged way (assessment → PoC → development →
// further training), each decided on before the next; or, switched, the same four steps ordered all at once.

// 'declined': the last stage (further training) stopped. That is an ordinary choice, not a failure: no red, its own label.
type Shown = StageState | 'declined';
const COLOR: Record<Shown, string> = { done: 'var(--success)', active: 'var(--accent)', stopped: 'var(--error)', skipped: 'var(--line)', waiting: 'var(--line)', declined: 'var(--line)' };
const LABEL: Record<Shown, string> = { done: '完了', active: '実施中', stopped: '中止', skipped: '中止したので行わない', waiting: '未着手', declined: '追加学習はしない' };
const STAGED_STOP = 'ここで止めたので、残りの費用はかからない';
const CONTINUE = '運用しながら、新しいデータで追加学習を繰り返す';
const DELEGATION = '契約の性質：準委任型が実態に合うとされる（性能を事前に保証しにくいため）';

function StagedDev() {
  const [mode, setMode] = useState<'staged' | 'lump'>('staged');
  const [decisions, setDecisions] = useState<Decision[]>([...START]);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const states: Shown[] = stageStates(decisions).map((s, i) => (s === 'stopped' && i === STAGES.length - 1 ? 'declined' : s));
  const stop = stoppedAt(decisions), complete = allDone(decisions);
  const wide = width >= 560;
  const setModeTo = (m: 'staged' | 'lump') => { setMode(m); setDecisions([...START]); };
  const choose = (i: number, d: 'go' | 'stop') => setDecisions(decide(decisions, i, d));

  const buttons = (i: number) => {
    if (states[i] !== 'active') return null;
    const last = i === STAGES.length - 1;
    return <div className={f.row}>
      <button type="button" className={f.button} onClick={() => choose(i, 'go')}>{last ? '続ける' : '見込みあり → 次へ'}</button>
      <button type="button" className={f.button} onClick={() => choose(i, 'stop')}>{last ? 'やめる' : '見込みなし → 中止'}</button>
    </div>;
  };
  const tone = (s: Shown): CSSProperties => ({
    borderWidth: s === 'active' || s === 'stopped' || s === 'done' ? 2 : 1, borderStyle: 'solid', borderColor: COLOR[s], borderRadius: 8, padding: '.5rem .6rem',
    background: 'var(--surface)', opacity: s === 'skipped' || s === 'waiting' ? 0.5 : 1, display: 'grid', gap: '.3rem', alignContent: 'start',
  });
  const badge = (s: Shown) => <small style={{ color: COLOR[s] === 'var(--line)' ? 'var(--muted)' : COLOR[s], fontWeight: 700 }}>{LABEL[s]}</small>;

  let status: string | null = null, warn = false;
  if (complete) status = `${CONTINUE}。すべての段階を終えました。`;
  else if (stop === STAGES.length - 1) status = '追加学習はやめました。ここまでの成果で運用します。';
  else if (stop >= 0 && mode === 'staged') status = `${STAGES[stop].name}で止めました。${STAGED_STOP}。`;
  else if (stop >= 0) {
    warn = true;
    status = stop === 1 ? '全体を発注済みで、性能が出ないことをめぐって争いになりやすい'
      : `全体を発注済みなので、${STAGES[stop].name}で止めると、残りの工程の扱いをめぐって争いになりやすい`;
  }

  return (
    <DemoCard title="段階ごとに結果を見て、進むか止めるかを決める">
      <div className={f.row} role="group" aria-label="進め方">
        <button type="button" className={f.button} aria-pressed={mode === 'staged'} onClick={() => setModeTo('staged')}>探索的段階型</button>
        <button type="button" className={f.button} aria-pressed={mode === 'lump'} onClick={() => setModeTo('lump')}>一括発注</button>
      </div>
      <div ref={wrapRef}>
        {mode === 'staged' ? <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '.45rem', gridTemplateColumns: wide ? 'repeat(4, 1fr)' : '1fr' }}>
          {STAGES.map((s, i) => <li key={s.name} style={tone(states[i])}>
            <div><b>{i + 1}. {s.name}</b> {badge(states[i])}</div>
            <div style={{ fontSize: '.88rem' }}>{s.purpose}</div>
            <div style={{ fontSize: '.88rem' }}>契約：<b>{s.contract}</b></div>
            {s.delegation && <small style={{ color: 'var(--muted)' }}>{DELEGATION}</small>}
            {buttons(i)}
            {states[i] === 'stopped' && i < STAGES.length - 1 && <div style={{ color: 'var(--success)', fontWeight: 700, fontSize: '.88rem' }}>{STAGED_STOP}</div>}
            {complete && i === STAGES.length - 1 && <div style={{ color: 'var(--success)', fontWeight: 700, fontSize: '.88rem' }}>{CONTINUE}</div>}
          </li>)}
        </ol> : <div style={{ ...tone(stop >= 0 && stop < STAGES.length - 1 ? 'stopped' : complete || stop === STAGES.length - 1 ? 'done' : 'active') }}>
          <div><b>一括発注</b>　<span style={{ fontSize: '.88rem' }}>契約：<b>全工程をまとめて1つ</b></span></div>
          <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '.35rem', gridTemplateColumns: wide ? 'repeat(4, 1fr)' : '1fr' }}>
            {STAGES.map((s, i) => <li key={s.name} style={{ ...tone(states[i]), borderStyle: 'dashed' }}>
              <div><b>工程 {i + 1}：{s.name}</b> {badge(states[i])}</div>
              <div style={{ fontSize: '.88rem' }}>{s.purpose}</div>
              {buttons(i)}
            </li>)}
          </ol>
        </div>}
      </div>
      {mode === 'lump' && warn
        ? <div style={{ display: 'grid', gap: '.4rem', gridTemplateColumns: wide ? '1fr 1fr' : '1fr' }} aria-live="polite">
          <div style={{ border: '2px solid var(--error)', borderRadius: 8, padding: '.5rem .6rem' }}>
            <small style={{ color: 'var(--muted)' }}>一括発注で「見込みなし」</small><br /><b style={{ color: 'var(--error)' }}>{status}</b>
          </div>
          <div style={{ border: '2px solid var(--success)', borderRadius: 8, padding: '.5rem .6rem' }}>
            <small style={{ color: 'var(--muted)' }}>段階型で同じ選択をしたとき</small><br /><b style={{ color: 'var(--success)' }}>{STAGED_STOP}</b>
          </div>
        </div>
        : <p className={f.status} data-tone={status ? 'ok' : undefined} aria-live="polite">{status ?? `いまは「${STAGES[Math.max(0, states.indexOf('active'))].name}」を${mode === 'staged' ? '実施しています' : '進めています'}。`}</p>}
      <div className={f.row}><button type="button" className={f.button} onClick={() => setDecisions([...START])}>最初から</button></div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'staged-dev': () => <StagedDev />,
};
