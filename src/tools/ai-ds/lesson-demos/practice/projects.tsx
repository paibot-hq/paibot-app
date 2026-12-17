import { useState, type CSSProperties } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { CURRENT_MISS, FP_RANGE, MISS_RANGE, RESULTS, judge, verdictText, type PocResult } from './projects-math';

// practice/projects' poc-gate demo (step 3): a visual-inspection PoC. Before it, the limits for the miss rate and the false
// alarm rate (or none); after it, one of three results opened: on to development when both are at or under the limits.
// Moving a limit after a result was opened is flagged.

const section: CSSProperties = { display: 'grid', gap: '.45rem', padding: '.6rem', border: '1px solid var(--line)', borderRadius: 8 };
const pct = (x: number) => `${fmt(x, 1)}%`;

function PocGate() {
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
    <DemoCard title="合格の基準を決めてから、PoC の結果を開く">
      <div style={section}>
        <b style={{ fontSize: '.92rem' }}>PoC の前：次に進む基準を決める</b>
        <p className={f.readout}>例：外観検査の自動化。いまの検査員の見逃し率は {pct(CURRENT_MISS)} です。</p>
        {!noCriteria && <>
          <p className={f.readout}>上限（この値以下なら合格）</p>
          <DemoStepper label="見逃し率" valueText={`≤ ${pct(miss)}`} min={MISS_RANGE.min} max={MISS_RANGE.max} step={MISS_RANGE.step} value={miss} onChange={x => move('miss', x)} />
          {changed.miss !== null && <small style={{ color: 'var(--error)', fontWeight: 700 }}>後から変更（結果を見る前は {pct(changed.miss)}）</small>}
          <DemoStepper label="過検出率" valueText={`≤ ${pct(fp)}`} min={FP_RANGE.min} max={FP_RANGE.max} step={FP_RANGE.step} value={fp} onChange={x => move('fp', x)} />
          {changed.fp !== null && <small style={{ color: 'var(--error)', fontWeight: 700 }}>後から変更（結果を見る前は {pct(changed.fp)}）</small>}
          <p className={f.readout}>過検出率は、良品を不良と判定してしまう割合です。</p>
        </>}
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '.4rem', minHeight: 44, fontSize: '.92rem' }}>
          <input type="checkbox" checked={noCriteria} disabled={started} onChange={e => setNoCriteria(e.target.checked)} style={{ width: 22, height: 22 }} />
          基準を決めずに始める
        </label>
        <div className={f.row}>
          <button type="button" className={f.button} disabled={started} onClick={() => setStarted(true)}>PoC を始める</button>
          {started && <button type="button" className={f.button} onClick={restart}>最初からやり直す</button>}
        </div>
      </div>

      {started && <div style={section}>
        <b style={{ fontSize: '.92rem' }}>PoC の後：結果を1枚開く</b>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.45rem' }}>
          {RESULTS.map(r => <button key={r.id} type="button" className={f.button} aria-pressed={open === r.id} aria-expanded={open === r.id}
            onClick={() => { setOpen(r.id); setSeen(true); }} style={{ flex: '1 1 150px', textAlign: 'left' }}>
            <b>結果 {r.id}</b>
            {open === r.id && <span style={{ display: 'block', fontSize: '.85rem' }}>見逃し率 {pct(r.miss)}・過検出率 {pct(r.fp)}</span>}
          </button>)}
        </div>
      </div>}

      <p className={f.status} data-tone={verdict ? (verdict.kind === 'go' ? 'ok' : 'warn') : undefined} aria-live="polite">
        {!started ? (noCriteria ? '基準を決めないまま始めると、結果が出ても判断できません。' : `基準：見逃し率 ${pct(miss)} 以下、過検出率 ${pct(fp)} 以下なら開発に進む`)
          : !opened ? '結果のカードを1枚開いてください。'
            : `結果 ${opened.id}：${verdictText(verdict!)}`}
      </p>
      {opened && criteria && <p className={f.readout}>
        見逃し率 {pct(opened.miss)}（上限 {pct(criteria.miss)}）、過検出率 {pct(opened.fp)}（上限 {pct(criteria.fp)}）。上限と等しければ合格です。
      </p>}
      {later && <p className={f.status} data-tone="warn">結果を見てから基準を変えると、都合のよい判断になりがちです。</p>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'poc-gate': () => <PocGate />,
};
