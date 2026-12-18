import { useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { STAGES as STAGES_JA, START, allDone, decide, stageStates, stages, stoppedAt, type Decision, type StageState } from './contracts-math';

// ethics/contracts's staged-dev (step 1): the four stages of the exploratory, staged way (assessment → PoC → development →
// further training), each decided on before the next; or, switched, the same four steps ordered all at once.

// 'declined': the last stage (further training) stopped. That is an ordinary choice, not a failure: no red, its own label.
type Shown = StageState | 'declined';
const COLOR: Record<Shown, string> = { done: 'var(--success)', active: 'var(--accent)', stopped: 'var(--error)', skipped: 'var(--line)', waiting: 'var(--line)', declined: 'var(--line)' };
const JA = {
  label: { done: '完了', active: '実施中', stopped: '中止', skipped: '中止したので行わない', waiting: '未着手', declined: '追加学習はしない' } as Record<Shown, string>,
  stagedStop: 'ここで止めたので、残りの費用はかからない',
  cont: '運用しながら、新しいデータで追加学習を繰り返す',
  delegation: '契約の性質：準委任型が実態に合うとされる（性能を事前に保証しにくいため）',
  goLast: '続ける', go: '見込みあり → 次へ', stopLast: 'やめる', stop: '見込みなし → 中止',
  allDone: (cont: string) => `${cont}。すべての段階を終えました。`,
  declinedStatus: '追加学習はやめました。ここまでの成果で運用します。',
  stagedStatus: (name: string, stop: string) => `${name}で止めました。${stop}。`,
  lumpPoc: '全体を発注済みで、性能が出ないことをめぐって争いになりやすい',
  lumpLater: (name: string) => `全体を発注済みなので、${name}で止めると、残りの工程の扱いをめぐって争いになりやすい`,
  title: '段階ごとに結果を見て、進むか止めるかを決める',
  approach: '進め方', staged: '探索的段階型', lump: '一括発注',
  contract: '契約：', lumpContract: '全工程をまとめて1つ',
  step: (i: number, name: string) => `工程 ${i}：${name}`,
  lumpNo: '一括発注で「見込みなし」', stagedSame: '段階型で同じ選択をしたとき',
  now: (name: string, staged: boolean) => `いまは「${name}」を${staged ? '実施しています' : '進めています'}。`,
  restart: '最初から',
};
const T: Record<Lang, typeof JA> = {
  ja: JA,
  en: {
    label: { done: 'Done', active: 'Under way', stopped: 'Stopped', skipped: 'Not done (stopped earlier)', waiting: 'Not started', declined: 'No additional training' },
    stagedStop: 'Stopping here means no further costs',
    cont: 'Keep running it and repeat additional training with new data',
    delegation: 'Type of contract: a quasi-mandate type is said to fit the reality (performance is hard to guarantee in advance)',
    goLast: 'Continue', go: 'Promising → next', stopLast: 'Stop', stop: 'Not promising → stop',
    allDone: (cont: string) => `${cont}. All stages are complete.`,
    declinedStatus: 'You decided against additional training. You run it with the results so far.',
    stagedStatus: (name: string, stop: string) => `You stopped at ${name}. ${stop}.`,
    lumpPoc: 'The whole thing has already been ordered, so a dispute over the missing performance is likely',
    lumpLater: (name: string) => `The whole thing has already been ordered, so stopping at ${name} is likely to cause a dispute over the remaining work`,
    title: 'See each stage\'s results and decide whether to go on or stop',
    approach: 'Approach', staged: 'Exploratory multi-stage', lump: 'Order it all at once',
    contract: 'Contract: ', lumpContract: 'one for all the work',
    step: (i: number, name: string) => `Step ${i}: ${name}`,
    lumpNo: '"Not promising" with an all-at-once order', stagedSame: 'The same choice with the staged approach',
    now: (name: string, staged: boolean) => `${staged ? 'Now doing' : 'Now working on'}: "${name}".`,
    restart: 'Start over',
  },
  zh: {
    label: { done: '完成', active: '进行中', stopped: '中止', skipped: '已中止，不再进行', waiting: '未开始', declined: '不做追加学习' },
    stagedStop: '在这里停下，后面的费用就不会产生',
    cont: '一边运营，一边用新数据反复进行追加学习',
    delegation: '合同性质：一般认为准委任型更符合实际情况（因为性能难以事先保证）',
    goLast: '继续', go: '有希望 → 下一步', stopLast: '不做了', stop: '没希望 → 中止',
    allDone: (cont: string) => `${cont}。所有阶段都已完成。`,
    declinedStatus: '决定不做追加学习，用目前的成果来运营。',
    stagedStatus: (name: string, stop: string) => `在${name}阶段停下了。${stop}。`,
    lumpPoc: '已经整体发包，容易因性能达不到而发生争议',
    lumpLater: (name: string) => `已经整体发包，如果在${name}阶段停下，容易因剩余工序如何处理而发生争议`,
    title: '看每个阶段的结果，决定继续还是停下',
    approach: '推进方式', staged: '探索式分阶段型', lump: '整体打包发包',
    contract: '合同：', lumpContract: '全部工序合成1份',
    step: (i: number, name: string) => `工序 ${i}：${name}`,
    lumpNo: '整体打包发包时“没希望”', stagedSame: '分阶段型做同样选择时',
    now: (name: string, staged: boolean) => `现在正在${staged ? '进行' : '推进'}“${name}”。`,
    restart: '从头开始',
  },
};

function StagedDev() {
  const lang = useLang();
  const t = T[lang];
  const STAGES = stages(lang);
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
      <button type="button" className={f.button} onClick={() => choose(i, 'go')}>{last ? t.goLast : t.go}</button>
      <button type="button" className={f.button} onClick={() => choose(i, 'stop')}>{last ? t.stopLast : t.stop}</button>
    </div>;
  };
  const tone = (s: Shown): CSSProperties => ({
    borderWidth: s === 'active' || s === 'stopped' || s === 'done' ? 2 : 1, borderStyle: 'solid', borderColor: COLOR[s], borderRadius: 8, padding: '.5rem .6rem',
    background: 'var(--surface)', opacity: s === 'skipped' || s === 'waiting' ? 0.5 : 1, display: 'grid', gap: '.3rem', alignContent: 'start',
  });
  const badge = (s: Shown) => <small style={{ color: COLOR[s] === 'var(--line)' ? 'var(--muted)' : COLOR[s], fontWeight: 700 }}>{t.label[s]}</small>;

  let status: string | null = null, warn = false;
  if (complete) status = t.allDone(t.cont);
  else if (stop === STAGES.length - 1) status = t.declinedStatus;
  else if (stop >= 0 && mode === 'staged') status = t.stagedStatus(STAGES[stop].name, t.stagedStop);
  else if (stop >= 0) {
    warn = true;
    status = stop === 1 ? t.lumpPoc : t.lumpLater(STAGES[stop].name);
  }

  return (
    <DemoCard title={t.title}>
      <div className={f.row} role="group" aria-label={t.approach}>
        <button type="button" className={f.button} aria-pressed={mode === 'staged'} onClick={() => setModeTo('staged')}>{t.staged}</button>
        <button type="button" className={f.button} aria-pressed={mode === 'lump'} onClick={() => setModeTo('lump')}>{t.lump}</button>
      </div>
      <div ref={wrapRef}>
        {mode === 'staged' ? <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '.45rem', gridTemplateColumns: wide ? 'repeat(4, 1fr)' : '1fr' }}>
          {STAGES.map((s, i) => <li key={STAGES_JA[i].name} style={tone(states[i])}>
            <div><b>{i + 1}. {s.name}</b> {badge(states[i])}</div>
            <div style={{ fontSize: '.88rem' }}>{s.purpose}</div>
            <div style={{ fontSize: '.88rem' }}>{t.contract}<b>{s.contract}</b></div>
            {s.delegation && <small style={{ color: 'var(--muted)' }}>{t.delegation}</small>}
            {buttons(i)}
            {states[i] === 'stopped' && i < STAGES.length - 1 && <div style={{ color: 'var(--success)', fontWeight: 700, fontSize: '.88rem' }}>{t.stagedStop}</div>}
            {complete && i === STAGES.length - 1 && <div style={{ color: 'var(--success)', fontWeight: 700, fontSize: '.88rem' }}>{t.cont}</div>}
          </li>)}
        </ol> : <div style={{ ...tone(stop >= 0 && stop < STAGES.length - 1 ? 'stopped' : complete || stop === STAGES.length - 1 ? 'done' : 'active') }}>
          <div><b>{t.lump}</b>{lang === 'ja' ? '　' : ' '}<span style={{ fontSize: '.88rem' }}>{t.contract}<b>{t.lumpContract}</b></span></div>
          <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '.35rem', gridTemplateColumns: wide ? 'repeat(4, 1fr)' : '1fr' }}>
            {STAGES.map((s, i) => <li key={STAGES_JA[i].name} style={{ ...tone(states[i]), borderStyle: 'dashed' }}>
              <div><b>{t.step(i + 1, s.name)}</b> {badge(states[i])}</div>
              <div style={{ fontSize: '.88rem' }}>{s.purpose}</div>
              {buttons(i)}
            </li>)}
          </ol>
        </div>}
      </div>
      {mode === 'lump' && warn
        ? <div style={{ display: 'grid', gap: '.4rem', gridTemplateColumns: wide ? '1fr 1fr' : '1fr' }} aria-live="polite">
          <div style={{ border: '2px solid var(--error)', borderRadius: 8, padding: '.5rem .6rem' }}>
            <small style={{ color: 'var(--muted)' }}>{t.lumpNo}</small><br /><b style={{ color: 'var(--error)' }}>{status}</b>
          </div>
          <div style={{ border: '2px solid var(--success)', borderRadius: 8, padding: '.5rem .6rem' }}>
            <small style={{ color: 'var(--muted)' }}>{t.stagedSame}</small><br /><b style={{ color: 'var(--success)' }}>{t.stagedStop}</b>
          </div>
        </div>
        : <p className={f.status} data-tone={status ? 'ok' : undefined} aria-live="polite">{status ?? t.now(STAGES[Math.max(0, states.indexOf('active'))].name, mode === 'staged')}</p>}
      <div className={f.row}><button type="button" className={f.button} onClick={() => setDecisions([...START])}>{t.restart}</button></div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'staged-dev': () => <StagedDev />,
};
