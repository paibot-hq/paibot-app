import { useState, type CSSProperties } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { type Lang, useLang } from '../lang';
import { CURRENT_MISS, FP_RANGE, MISS_RANGE, RESULTS, judge, verdictText, type PocResult } from './projects-math';

// practice/projects' poc-gate demo (step 3): a visual-inspection PoC. Before it, the limits for the miss rate and the false
// alarm rate (or none); after it, one of three results opened: on to development when both are at or under the limits.
// Moving a limit after a result was opened is flagged.

const JA = {
  title: '合格の基準を決めてから、PoC の結果を開く',
  before: 'PoC の前：次に進む基準を決める',
  example: (p: string) => `例：外観検査の自動化。いまの検査員の見逃し率は ${p} です。`,
  limits: '上限（この値以下なら合格）',
  miss: '見逃し率',
  fp: '過検出率',
  changed: (p: string) => `後から変更（結果を見る前は ${p}）`,
  fpNote: '過検出率は、良品を不良と判定してしまう割合です。',
  noCriteria: '基準を決めずに始める',
  start: 'PoC を始める',
  restart: '最初からやり直す',
  after: 'PoC の後：結果を1枚開く',
  result: (id: string) => `結果 ${id}`,
  rates: (miss: string, fp: string) => `見逃し率 ${miss}・過検出率 ${fp}`,
  noCriteriaStatus: '基準を決めないまま始めると、結果が出ても判断できません。',
  criteria: (miss: string, fp: string) => `基準：見逃し率 ${miss} 以下、過検出率 ${fp} 以下なら開発に進む`,
  openOne: '結果のカードを1枚開いてください。',
  verdict: (id: string, v: string) => `結果 ${id}：${v}`,
  detail: (miss: string, missMax: string, fp: string, fpMax: string) => `見逃し率 ${miss}（上限 ${missMax}）、過検出率 ${fp}（上限 ${fpMax}）。上限と等しければ合格です。`,
  later: '結果を見てから基準を変えると、都合のよい判断になりがちです。',
};
const T: Record<Lang, typeof JA> = {
  ja: JA,
  en: {
    title: 'Set the pass criteria first, then open the PoC results',
    before: 'Before the PoC: set the criteria for moving on',
    example: (p: string) => `Example: automating visual inspection. The inspectors' miss rate today is ${p}.`,
    limits: 'Limits (pass at or below these values)',
    miss: 'Miss rate',
    fp: 'False-alarm rate',
    changed: (p: string) => `Changed afterwards (${p} before you saw the results)`,
    fpNote: 'The false-alarm rate is the share of good items wrongly judged defective.',
    noCriteria: 'Start without criteria',
    start: 'Start the PoC',
    restart: 'Start over',
    after: 'After the PoC: open one result',
    result: (id: string) => `Result ${id}`,
    rates: (miss: string, fp: string) => `Miss rate ${miss} · false-alarm rate ${fp}`,
    noCriteriaStatus: "If you start without criteria, you can't decide even when the results are in.",
    criteria: (miss: string, fp: string) => `Criteria: go ahead with development if the miss rate is ${miss} or less and the false-alarm rate is ${fp} or less`,
    openOne: 'Open one of the result cards.',
    verdict: (id: string, v: string) => `Result ${id}: ${v}`,
    detail: (miss: string, missMax: string, fp: string, fpMax: string) => `Miss rate ${miss} (limit ${missMax}), false-alarm rate ${fp} (limit ${fpMax}). A value equal to its limit passes.`,
    later: 'Changing the criteria after seeing the results tends to lead to a self-serving decision.',
  },
  zh: {
    title: '先定好合格标准，再打开 PoC 的结果',
    before: 'PoC 之前：定好进入下一步的标准',
    example: (p: string) => `例：外观检测的自动化。目前检测员的漏检率是 ${p}。`,
    limits: '上限（不超过这个值就合格）',
    miss: '漏检率',
    fp: '误检率',
    changed: (p: string) => `事后修改（看结果之前是 ${p}）`,
    fpNote: '误检率是把良品误判为不良的比例。',
    noCriteria: '不定标准就开始',
    start: '开始 PoC',
    restart: '从头再来',
    after: 'PoC 之后：打开 1 张结果卡',
    result: (id: string) => `结果 ${id}`,
    rates: (miss: string, fp: string) => `漏检率 ${miss}，误检率 ${fp}`,
    noCriteriaStatus: '不定标准就开始的话，即使有了结果也无法判断。',
    criteria: (miss: string, fp: string) => `标准：漏检率不超过 ${miss}、误检率不超过 ${fp}，就进入开发`,
    openOne: '请打开 1 张结果卡。',
    verdict: (id: string, v: string) => `结果 ${id}：${v}`,
    detail: (miss: string, missMax: string, fp: string, fpMax: string) => `漏检率 ${miss}（上限 ${missMax}），误检率 ${fp}（上限 ${fpMax}）。等于上限也算合格。`,
    later: '看了结果再改标准，容易做出对自己有利的判断。',
  },
};

const section: CSSProperties = { display: 'grid', gap: '.45rem', padding: '.6rem', border: '1px solid var(--line)', borderRadius: 8 };
const pct = (x: number) => `${fmt(x, 1)}%`;

function PocGate() {
  const lang = useLang(), t = T[lang];
  const [miss, setMiss] = useState(MISS_RANGE.start);
  const [fp, setFp] = useState(FP_RANGE.start);
  const [noCriteria, setNoCriteria] = useState(false);
  const [started, setStarted] = useState(false);
  const [open, setOpen] = useState<PocResult['id'] | null>(null);
  const [seen, setSeen] = useState(false); // a result has been opened
  const [changed, setChanged] = useState<{ miss: number | null; fp: number | null }>({ miss: null, fp: null }); // the value before a later change

  const criteria = noCriteria ? null : { miss, fp };
  const opened = RESULTS.find(r => r.id === open) ?? null;
  const verdict = opened ? judge(opened, criteria) : null;
  const later = changed.miss !== null || changed.fp !== null;

  const move = (which: 'miss' | 'fp', x: number) => {
    if (seen && changed[which] === null) setChanged({ ...changed, [which]: which === 'miss' ? miss : fp });
    (which === 'miss' ? setMiss : setFp)(x);
  };
  const restart = () => {
    setMiss(MISS_RANGE.start); setFp(FP_RANGE.start); setNoCriteria(false); setStarted(false); setOpen(null); setSeen(false); setChanged({ miss: null, fp: null });
  };

  return (
    <DemoCard title={t.title}>
      <div style={section}>
        <b style={{ fontSize: '.92rem' }}>{t.before}</b>
        <p className={f.readout}>{t.example(pct(CURRENT_MISS))}</p>
        {!noCriteria && <>
          <p className={f.readout}>{t.limits}</p>
          <DemoStepper label={t.miss} valueText={`≤ ${pct(miss)}`} min={MISS_RANGE.min} max={MISS_RANGE.max} step={MISS_RANGE.step} value={miss} onChange={x => move('miss', x)} />
          {changed.miss !== null && <small style={{ color: 'var(--error)', fontWeight: 700 }}>{t.changed(pct(changed.miss))}</small>}
          <DemoStepper label={t.fp} valueText={`≤ ${pct(fp)}`} min={FP_RANGE.min} max={FP_RANGE.max} step={FP_RANGE.step} value={fp} onChange={x => move('fp', x)} />
          {changed.fp !== null && <small style={{ color: 'var(--error)', fontWeight: 700 }}>{t.changed(pct(changed.fp))}</small>}
          <p className={f.readout}>{t.fpNote}</p>
        </>}
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '.4rem', minHeight: 44, fontSize: '.92rem' }}>
          <input type="checkbox" checked={noCriteria} disabled={started} onChange={e => setNoCriteria(e.target.checked)} style={{ width: 22, height: 22 }} />
          {t.noCriteria}
        </label>
        <div className={f.row}>
          <button type="button" className={f.button} disabled={started} onClick={() => setStarted(true)}>{t.start}</button>
          {started && <button type="button" className={f.button} onClick={restart}>{t.restart}</button>}
        </div>
      </div>

      {started && <div style={section}>
        <b style={{ fontSize: '.92rem' }}>{t.after}</b>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.45rem' }}>
          {RESULTS.map(r => <button key={r.id} type="button" className={f.button} aria-pressed={open === r.id} aria-expanded={open === r.id}
            onClick={() => { setOpen(r.id); setSeen(true); }} style={{ flex: '1 1 150px', textAlign: 'left' }}>
            <b>{t.result(r.id)}</b>
            {open === r.id && <span style={{ display: 'block', fontSize: '.85rem' }}>{t.rates(pct(r.miss), pct(r.fp))}</span>}
          </button>)}
        </div>
      </div>}

      <p className={f.status} data-tone={verdict ? (verdict.kind === 'go' ? 'ok' : 'warn') : undefined} aria-live="polite">
        {!started ? (noCriteria ? t.noCriteriaStatus : t.criteria(pct(miss), pct(fp)))
          : !opened ? t.openOne
            : t.verdict(opened.id, verdictText(verdict!, lang))}
      </p>
      {opened && criteria && <p className={f.readout}>
        {t.detail(pct(opened.miss), pct(criteria.miss), pct(opened.fp), pct(criteria.fp))}
      </p>}
      {later && <p className={f.status} data-tone="warn">{t.later}</p>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'poc-gate': () => <PocGate />,
};
