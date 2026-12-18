import { useState, type CSSProperties } from 'react';
import { DemoCard, DemoStepper, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { AGGS, aggShow, aggText, groupSales, shopName, sqlText, type Agg, type Sale } from './sql-aggregation-math';

// dataeng/sql-aggregation's demos. group-steps (step 1): the six rows of sales, gathered into one box per shop (GROUP BY),
// each box shrinking to "shop · aggregate" (SELECT), stage by stage, with the aggregate switchable. group-steps-having
// (step 4): the same with WHERE and HAVING between, and their thresholds; what WHERE or HAVING leaves out stays, faded (its
// mark not). Moving a threshold brings the stage up to WHERE or HAVING if it was before it.

type Stage = 'FROM' | 'WHERE' | 'GROUP BY' | 'HAVING' | 'SELECT';

const ja = {
  whereOut: 'WHERE で除外', havingOut: 'HAVING で除外',
  havingOutCount: (n: number) => `HAVING で除外（COUNT(*) = ${n}）`,
  noGroups: 'WHERE で全部の行が除かれたので、グループなし（0行）',
  from: (n: number) => `表 sales の ${n} 行`,
  where: (w: number, kept: number, left: number) => `WHERE amount >= ${w}：${kept} 行が残り、${left} 行を除外`,
  groupBy: (n: number) => `shop の値ごとに ${n} つのグループ`,
  having: (k: number, n: number) => `HAVING COUNT(*) >= ${k}：${n} グループが残る`,
  select: (n: number) => `結果は ${n} 行（グループごとに1行）`,
  titleHaving: 'WHERE と HAVING のしきい値を動かし、段階ごとに見る',
  title: '段階ボタンを押して、行がグループにまとまる様子を見る',
  sql: '組み立てた SQL', stages: '段階', back: '戻る', next: '次の段階へ',
  rows: '行とグループ',
  count: (n: number) => `${n} 件`,
  order: 'グループの順番は ORDER BY がないので保証されません（ここでは最初に出てきた順）。',
  aggs: '集計関数',
  avg: 'AVG は小数第1位まで表示しています。',
  thresholds: 'WHERE は金額 amount、HAVING は件数 COUNT(*) のしきい値です。',
  reach: 'しきい値を動かすと、その段階より前にいるときは、段階がそこまで進みます。',
};
const T: Record<Lang, typeof ja> = {
  ja,
  en: {
    whereOut: 'Removed by WHERE', havingOut: 'Removed by HAVING',
    havingOutCount: n => `Removed by HAVING (COUNT(*) = ${n})`,
    noGroups: 'WHERE removed every row, so there are no groups (0 rows)',
    from: n => `The ${n} rows of table sales`,
    where: (w, kept, left) => `WHERE amount >= ${w}: ${kept} rows remain, ${left} removed`,
    groupBy: n => `${n} groups, one per value of shop`,
    having: (k, n) => `HAVING COUNT(*) >= ${k}: ${n} groups remain`,
    select: n => `The result is ${n} rows (1 row per group)`,
    titleHaving: 'Move the WHERE and HAVING thresholds and look stage by stage',
    title: 'Press the stage buttons and watch the rows gather into groups',
    sql: 'The assembled SQL', stages: 'Stages', back: 'Back', next: 'Next stage',
    rows: 'Rows and groups',
    count: n => `${n} ${n === 1 ? 'row' : 'rows'}`,
    order: "With no ORDER BY, the order of the groups isn't guaranteed (here, the order they first appear in).",
    aggs: 'Aggregate function',
    avg: 'AVG is shown to 1 decimal place.',
    thresholds: 'WHERE sets a threshold on the amount (amount), HAVING on the count (COUNT(*)).',
    reach: 'Move a threshold while you are at an earlier stage, and the stages move forward to it.',
  },
  zh: {
    whereOut: '被 WHERE 排除', havingOut: '被 HAVING 排除',
    havingOutCount: n => `被 HAVING 排除（COUNT(*) = ${n}）`,
    noGroups: 'WHERE 排除了所有行，所以没有组（0 行）',
    from: n => `表 sales 的 ${n} 行`,
    where: (w, kept, left) => `WHERE amount >= ${w}：留下 ${kept} 行，排除 ${left} 行`,
    groupBy: n => `按 shop 的值分成 ${n} 个组`,
    having: (k, n) => `HAVING COUNT(*) >= ${k}：留下 ${n} 个组`,
    select: n => `结果是 ${n} 行（每组 1 行）`,
    titleHaving: '调整 WHERE 和 HAVING 的阈值，逐个阶段查看',
    title: '按下阶段按钮，看行如何归为组',
    sql: '组装好的 SQL', stages: '阶段', back: '上一步', next: '下一阶段',
    rows: '行与组',
    count: n => `${n} 笔`,
    order: '没有 ORDER BY，所以组的顺序没有保证（这里按首次出现的顺序）。',
    aggs: '聚合函数',
    avg: 'AVG 显示到小数点后 1 位。',
    thresholds: 'WHERE 是金额 amount 的阈值，HAVING 是笔数 COUNT(*) 的阈值。',
    reach: '如果在某个阶段之前调整它的阈值，阶段会前进到那里。',
  },
};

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
  const lang = useLang();
  const fade = out || dim ? faded : undefined;
  return <div style={card}>
    <span style={{ color: 'var(--muted)', ...fade }}>id {sale.id}</span><span style={fade}>{shopName(sale.shop, lang)}</span>
    <span style={{ marginLeft: 'auto', ...fade }}>{sale.amount}</span>
    {out && <span style={mark('where')}>{T[lang].whereOut}</span>}
  </div>;
}

function GroupSteps({ having }: { having: boolean }) {
  const lang = useLang(), t = T[lang];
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
  if (grouped && g.groups.length === 0) status = t.noGroups;
  else if (stage === 'FROM') status = t.from(g.rows.length);
  else if (stage === 'WHERE') status = t.where(minAmount, g.rows.length - left.length, left.length);
  else if (stage === 'GROUP BY') status = t.groupBy(g.groups.length);
  else if (stage === 'HAVING') status = t.having(minCount, g.result.length);
  else status = t.select(g.result.length);

  return (
    <DemoCard title={having ? t.titleHaving : t.title}>
      <pre style={sqlBox} aria-label={t.sql}>{sqlText(agg, having ? { minAmount, minCount } : null)}</pre>
      <div className={f.row} role="group" aria-label={t.stages}>
        {stages.map((s, i) => <button key={s} type="button" className={f.button} aria-pressed={i === at} onClick={() => setAt(i)}>{i + 1}. {s}</button>)}
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={at === 0} onClick={() => setAt(at - 1)}>{t.back}</button>
        <button type="button" className={f.button} disabled={at === stages.length - 1} onClick={() => setAt(at + 1)}>{t.next}</button>
      </div>
      <p className={f.status} data-tone={grouped && g.result.length === 0 ? 'warn' : undefined} aria-live="polite">{status}</p>

      <div style={{ display: 'grid', gap: '.45rem' }} aria-label={t.rows}>
        {!grouped && g.rows.map(({ sale, kept }) => <RowCard key={sale.id} sale={sale} out={whereDone && !kept} />)}
        {grouped && g.groups.map(group => {
          const out = havingDone && !group.kept;
          const fade = out ? faded : undefined;
          return <div key={group.shop} style={{ ...box, ...(out ? { borderColor: 'var(--error)', borderStyle: 'dashed' } : null) }}>
            {selected
              ? <div style={{ ...card, border: 'none', fontWeight: 700, fontSize: '.95rem' }}>
                <span style={fade}>{shopName(group.shop, lang)}</span><span style={{ color: 'var(--muted)', fontWeight: 400, ...fade }}>{aggText(agg)} =</span>
                <span style={fade}>{aggShow(agg, group.value)}</span>
                {out && <span style={{ ...mark('having'), marginLeft: 'auto' }}>{t.havingOut}</span>}
              </div>
              : <>
                <div style={{ display: 'flex', gap: '.5rem', alignItems: 'center', fontSize: '.85rem', fontWeight: 700 }}>
                  <span style={fade}>{shopName(group.shop, lang)}</span><span style={{ color: 'var(--muted)', fontWeight: 400, ...fade }}>{t.count(group.count)}</span>
                  {out && <span style={{ ...mark('having'), marginLeft: 'auto' }}>{t.havingOutCount(group.count)}</span>}
                </div>
                {group.rows.map(sale => <RowCard key={sale.id} sale={sale} dim={out} />)}
              </>}
          </div>;
        })}
        {grouped && left.length > 0 && <div style={{ display: 'grid', gap: '.3rem' }}>
          {left.map(({ sale }) => <RowCard key={sale.id} sale={sale} out />)}
        </div>}
      </div>
      {selected && g.result.length > 0 && <p className={f.readout}>{t.order}</p>}

      <div className={f.row} role="group" aria-label={t.aggs}>
        {AGGS.map(a => <button key={a} type="button" className={f.button} aria-pressed={a === agg} onClick={() => setAgg(a)}>{aggText(a)}</button>)}
      </div>
      {agg === 'AVG' && <p className={f.readout}>{t.avg}</p>}
      {having && <>
        <p className={f.readout}>{t.thresholds}</p>
        <DemoStepper label="WHERE" valueText={`≥ ${minAmount}`} min={0} max={1500} step={100} value={minAmount}
          onChange={x => { setMinAmount(x); reach('WHERE'); }} />
        <DemoStepper label="HAVING" valueText={`≥ ${minCount}`} min={1} max={3} step={1} value={minCount}
          onChange={x => { setMinCount(x); reach('HAVING'); }} />
        <p className={f.readout}>{t.reach}</p>
      </>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'group-steps': () => <GroupSteps having={false} />,
  'group-steps-having': () => <GroupSteps having />,
};
