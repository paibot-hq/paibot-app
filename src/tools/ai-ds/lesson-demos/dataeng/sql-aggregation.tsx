import { useState, type CSSProperties } from 'react';
import { DemoCard, DemoStepper, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { AGGS, aggShow, aggText, groupSales, sqlText, type Agg, type Sale } from './sql-aggregation-math';

// dataeng/sql-aggregation's demos. group-steps (step 1): the six rows of sales, gathered into one box per shop (GROUP BY),
// each box shrinking to "shop · aggregate" (SELECT), stage by stage, with the aggregate switchable. group-steps-having
// (step 4): the same with WHERE and HAVING between, and their thresholds; what WHERE or HAVING leaves out stays, faded (its
// mark not). Moving a threshold brings the stage up to WHERE or HAVING if it was before it.

type Stage = 'FROM' | 'WHERE' | 'GROUP BY' | 'HAVING' | 'SELECT';

const sqlBox: CSSProperties = {
  margin: 0, padding: '.6rem .7rem', border: '1px solid var(--line)', borderRadius: 8, background: 'var(--bg)', color: 'var(--text)',
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '.85rem', lineHeight: 1.6, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
};
const card: CSSProperties = {
  display: 'flex', alignItems: 'center', gap: '.5rem', padding: '.25rem .55rem', border: '1px solid var(--line)', borderRadius: 6,
  background: 'var(--bg)', fontSize: '.88rem', fontVariantNumeric: 'tabular-nums',
};
const box: CSSProperties = { display: 'grid', gap: '.3rem', padding: '.45rem', border: '1.5px solid var(--accent)', borderRadius: 8 };
// What WHERE or HAVING left out is faded, but not its mark: the mark is what says why, so it keeps its full contrast.
const faded: CSSProperties = { opacity: .45 };
const mark = (tone: 'where' | 'having'): CSSProperties => ({
  fontSize: '.75rem', fontWeight: 700, padding: '0 .4rem', borderRadius: 4, whiteSpace: 'nowrap',
  border: `1.5px ${tone === 'where' ? 'dashed var(--text)' : 'solid var(--error)'}`, color: tone === 'where' ? 'var(--text)' : 'var(--error)',
});

// A row of sales. out: WHERE left it out (faded, with the mark); dim: its group was left out by HAVING (faded, no mark).
function RowCard({ sale, out, dim }: { sale: Sale; out?: boolean; dim?: boolean }) {
  const fade = out || dim ? faded : undefined;
  return <div style={card}>
    <span style={{ color: 'var(--muted)', ...fade }}>id {sale.id}</span><span style={fade}>{sale.shop}</span>
    <span style={{ marginLeft: 'auto', ...fade }}>{sale.amount}</span>
    {out && <span style={mark('where')}>WHERE で除外</span>}
  </div>;
}

function GroupSteps({ having }: { having: boolean }) {
  const stages: Stage[] = having ? ['FROM', 'WHERE', 'GROUP BY', 'HAVING', 'SELECT'] : ['FROM', 'GROUP BY', 'SELECT'];
  const [at, setAt] = useState(0);
  const [agg, setAgg] = useState<Agg>(having ? 'COUNT' : 'MAX');
  const [minAmount, setMinAmount] = useState(0);
  const [minCount, setMinCount] = useState(1);
  const g = groupSales(agg, having ? minAmount : 0, having ? minCount : 1);
  const stage = stages[at];
  const grouped = at >= stages.indexOf('GROUP BY');
  const havingDone = having && at >= stages.indexOf('HAVING');
  const whereDone = having && at >= stages.indexOf('WHERE');
  const selected = stage === 'SELECT';
  const left = g.rows.filter(r => !r.kept);
  // Moving the WHERE or HAVING threshold before that stage brings the stage there, so that the cards change with it.
  const reach = (s: Stage) => setAt(a => Math.max(a, stages.indexOf(s)));

  let status: string;
  if (grouped && g.groups.length === 0) status = 'WHERE で全部の行が除かれたので、グループなし（0行）';
  else if (stage === 'FROM') status = `表 sales の ${g.rows.length} 行`;
  else if (stage === 'WHERE') status = `WHERE amount >= ${minAmount}：${g.rows.length - left.length} 行が残り、${left.length} 行を除外`;
  else if (stage === 'GROUP BY') status = `shop の値ごとに ${g.groups.length} つのグループ`;
  else if (stage === 'HAVING') status = `HAVING COUNT(*) >= ${minCount}：${g.result.length} グループが残る`;
  else status = `結果は ${g.result.length} 行（グループごとに1行）`;

  return (
    <DemoCard title={having ? 'WHERE と HAVING のしきい値を動かし、段階ごとに見る' : '段階ボタンを押して、行がグループにまとまる様子を見る'}>
      <pre style={sqlBox} aria-label="組み立てた SQL">{sqlText(agg, having ? { minAmount, minCount } : null)}</pre>
      <div className={f.row} role="group" aria-label="段階">
        {stages.map((s, i) => <button key={s} type="button" className={f.button} aria-pressed={i === at} onClick={() => setAt(i)}>{i + 1}. {s}</button>)}
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={at === 0} onClick={() => setAt(at - 1)}>戻る</button>
        <button type="button" className={f.button} disabled={at === stages.length - 1} onClick={() => setAt(at + 1)}>次の段階へ</button>
      </div>
      <p className={f.status} data-tone={grouped && g.result.length === 0 ? 'warn' : undefined} aria-live="polite">{status}</p>

      <div style={{ display: 'grid', gap: '.45rem' }} aria-label="行とグループ">
        {!grouped && g.rows.map(({ sale, kept }) => <RowCard key={sale.id} sale={sale} out={whereDone && !kept} />)}
        {grouped && g.groups.map(group => {
          const out = havingDone && !group.kept;
          const fade = out ? faded : undefined;
          return <div key={group.shop} style={{ ...box, ...(out ? { borderColor: 'var(--error)', borderStyle: 'dashed' } : null) }}>
            {selected
              ? <div style={{ ...card, border: 'none', fontWeight: 700, fontSize: '.95rem' }}>
                <span style={fade}>{group.shop}</span><span style={{ color: 'var(--muted)', fontWeight: 400, ...fade }}>{aggText(agg)} =</span>
                <span style={fade}>{aggShow(agg, group.value)}</span>
                {out && <span style={{ ...mark('having'), marginLeft: 'auto' }}>HAVING で除外</span>}
              </div>
              : <>
                <div style={{ display: 'flex', gap: '.5rem', alignItems: 'center', fontSize: '.85rem', fontWeight: 700 }}>
                  <span style={fade}>{group.shop}</span><span style={{ color: 'var(--muted)', fontWeight: 400, ...fade }}>{group.count} 件</span>
                  {out && <span style={{ ...mark('having'), marginLeft: 'auto' }}>HAVING で除外（COUNT(*) = {group.count}）</span>}
                </div>
                {group.rows.map(sale => <RowCard key={sale.id} sale={sale} dim={out} />)}
              </>}
          </div>;
        })}
        {grouped && left.length > 0 && <div style={{ display: 'grid', gap: '.3rem' }}>
          {left.map(({ sale }) => <RowCard key={sale.id} sale={sale} out />)}
        </div>}
      </div>
      {selected && g.result.length > 0 && <p className={f.readout}>グループの順番は ORDER BY がないので保証されません（ここでは最初に出てきた順）。</p>}

      <div className={f.row} role="group" aria-label="集計関数">
        {AGGS.map(a => <button key={a} type="button" className={f.button} aria-pressed={a === agg} onClick={() => setAgg(a)}>{aggText(a)}</button>)}
      </div>
      {agg === 'AVG' && <p className={f.readout}>AVG は小数第1位まで表示しています。</p>}
      {having && <>
        <p className={f.readout}>WHERE は金額 amount、HAVING は件数 COUNT(*) のしきい値です。</p>
        <DemoStepper label="WHERE" valueText={`≥ ${minAmount}`} min={0} max={1500} step={100} value={minAmount}
          onChange={x => { setMinAmount(x); reach('WHERE'); }} />
        <DemoStepper label="HAVING" valueText={`≥ ${minCount}`} min={1} max={3} step={1} value={minCount}
          onChange={x => { setMinCount(x); reach('HAVING'); }} />
        <p className={f.readout}>しきい値を動かすと、その段階より前にいるときは、段階がそこまで進みます。</p>
      </>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'group-steps': () => <GroupSteps having={false} />,
  'group-steps-having': () => <GroupSteps having />,
};
