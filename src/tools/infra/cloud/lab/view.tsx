import { useMemo, useState } from 'react';
import { markPracticeDone } from '../../../../lib/practice-progress';
import { Code } from '../../terminal';
import shared from '../../terminal.module.css';
import { run, type CapacityState } from './capacity.ts';
import { amounts, total, type CostState } from './cost.ts';
import { starting, stateOf, wantHolds, type Chosen } from './lab.ts';
import { decide, type PolicyState } from './policy.ts';
import { flow, type QueueState } from './queue.ts';
import { trace, type VpcState } from './vpc.ts';
import type { AnyModelLab, CloudLab, SortLab } from './types.ts';
import styles from './lab.module.css';

// A lab of the cloud book (./types.ts), all of it in this page: a sorting game, or a model whose controls show at once what they change.
type Mark = { book: string; key: string };
export default function CloudLabView({ lab, mark }: { lab: CloudLab; mark?: Mark }) {
  const finish = () => { if (mark) markPracticeDone(mark.book, mark.key); };
  return lab.kind === 'sort' ? <Sort lab={lab} finish={finish} /> : <Model lab={lab} finish={finish} />;
}

const Head = ({ lab, badge }: { lab: CloudLab; badge: string }) => <>
  <header className={shared.head}><span className={shared.badge}>{badge}</span><h3>{lab.title}</h3></header>
  {lab.intro && <p className={shared.intro}><Code text={lab.intro} /></p>}
</>;

// One card at a time, large keys for the bins. The ones put in a wrong bin come back at the end until all have been put right.
function Sort({ lab, finish }: { lab: SortLab; finish: () => void }) {
  const [queue, setQueue] = useState(() => lab.cards.map((_, n) => n));
  const [picked, setPicked] = useState<number | null>(null);
  const [missed, setMissed] = useState<number[]>([]);
  const n = queue[0], card = n === undefined ? null : lab.cards[n], right = card !== null && picked === card.bin;
  const pick = (bin: number) => { if (picked !== null || !card) return; setPicked(bin); if (bin !== card.bin && !missed.includes(n)) setMissed([...missed, n]); if (bin === card.bin && queue.length === 1) finish(); };
  const next = () => { setQueue(right ? queue.slice(1) : [...queue.slice(1), n]); setPicked(null); };
  const again = () => { setQueue(lab.cards.map((_, at) => at)); setPicked(null); setMissed([]); };
  const settled = lab.cards.length - queue.length;
  return <section className={`${shared.card} ${styles.sort}`} aria-label={lab.title} data-lab data-cloud="sort">
    <Head lab={lab} badge="仕分けてみよう" />
    <p className={shared.progress} aria-live="polite">{card ? `${settled} / ${lab.cards.length} 枚` : `${lab.cards.length}枚、全部仕分けられました。${missed.length ? `はじめに迷ったのは${missed.length}枚です。` : '1枚もまちがえませんでした。'}`}</p>
    {card && <>
      <p className={styles.cardText}><Code text={card.text} /></p>
      <div className={styles.bins} role="group" aria-label="どこに入る？">{lab.bins.map((bin, at) => <button key={bin} type="button" disabled={picked !== null} data-right={picked !== null && at === card.bin || undefined} data-wrong={picked === at && !right || undefined} onClick={() => pick(at)}>{bin}</button>)}</div>
      <div aria-live="polite">{picked !== null && <div className={styles.verdict} data-right={right || undefined}>
        <p><b>{right ? '正解です。' : `ちがいます。「${lab.bins[card.bin]}」に入ります。`}</b> <Code text={card.why} /></p>
        <button type="button" onClick={next}>{right && queue.length === 1 ? 'まとめを見る' : right ? '次のカード' : '次のカード（あとでもう一度）'}</button>
      </div>}</div>
    </>}
    {!card && <>
      <dl className={styles.sorted}>{lab.bins.map((bin, at) => <div key={bin}><dt>{bin}</dt>{lab.cards.map((c, k) => c.bin === at && <dd key={k} data-missed={missed.includes(k) || undefined}><Code text={c.text} /></dd>)}</div>)}</dl>
      <div className={shared.actions}><button type="button" onClick={again}>もう一度やる</button></div>
    </>}
  </section>;
}

function Model({ lab, finish }: { lab: AnyModelLab; finish: () => void }) {
  const [chosen, setChosen] = useState<Chosen>(() => starting(lab.controls));
  const [at, setAt] = useState(0);
  const [help, setHelp] = useState({ task: 0, level: 0 });
  const state = useMemo(() => stateOf(lab, chosen), [lab, chosen]);
  const level = help.task === at ? help.level : 0;
  const choose = (id: string, option: number) => {
    const next = { ...chosen, [id]: option };
    setChosen(next);
    // One change can finish several tasks in a row.
    let done = at;
    while (done < lab.tasks.length && wantHolds(lab, next, done)) done++;
    if (done > at) { setAt(done); if (done === lab.tasks.length) finish(); }
  };
  const again = () => { setChosen(starting(lab.controls)); setAt(0); setHelp({ task: 0, level: 0 }); };
  return <section className={shared.card} aria-label={lab.title} data-lab data-cloud={lab.kind}>
    <Head lab={lab} badge="ためしてみよう" />
    <div className={shared.tasks}>
      <ol>{lab.tasks.map((task, n) => {
        const place = n < at ? 'done' : n === at ? 'now' : 'next';
        return <li key={n} data-state={place} aria-current={place === 'now' ? 'step' : undefined}>
          <span className={shared.number} aria-hidden="true">{place === 'done' ? '✓' : n + 1}</span>
          <div>
            <p className={shared.ask}><Code text={task.ask} />{place === 'done' && <span className={shared.hidden}>（できました）</span>}</p>
            {place === 'done' && <p className={shared.done}><Code text={task.done} /></p>}
            {place === 'now' && <div className={shared.help}>
              {level >= 1 && <p className={shared.hint}><b>ヒント</b><Code text={task.hint} /></p>}
              {level >= 2 && <div className={shared.hint}><b>答えの例</b><ul className={styles.model}>{Object.entries(task.answer).map(([id, option]) => { const control = lab.controls.find(c => c.id === id)!; return <li key={id}><Code text={`${control.label}: ${control.options[option].label}`} /></li>; })}</ul></div>}
              {level < 2 && <button type="button" onClick={() => setHelp({ task: at, level: level + 1 })}>{level === 0 ? 'ヒントを見る' : '答えの例を見る'}</button>}
            </div>}
          </div>
        </li>;
      })}</ol>
      <p className={shared.progress} aria-live="polite">{at >= lab.tasks.length ? '全部できました。このまま自由に変えて試せます。' : `${at} / ${lab.tasks.length} できました`}</p>
    </div>
    <div className={styles.controls}>{lab.controls.map(control => <fieldset key={control.id}><legend><Code text={control.label} /></legend>
      <div className={styles.options}>{control.options.map((option, n) => <button key={n} type="button" aria-pressed={chosen[control.id] === n} onClick={() => choose(control.id, n)}><Code text={option.label} /></button>)}</div>
    </fieldset>)}</div>
    <div className={styles.result}>
      {lab.kind === 'policy' && <Policies state={state as PolicyState} />}
      {lab.kind === 'vpc' && <Vpc state={state as VpcState} />}
      {lab.kind === 'cost' && <Cost state={state as CostState} />}
      {lab.kind === 'capacity' && <Capacity state={state as CapacityState} />}
      {lab.kind === 'queue' && <Queue state={state as QueueState} />}
    </div>
    <div className={shared.actions}><button type="button" onClick={again}>最初からやり直す</button></div>
    <p className={shared.note}>{NOTES[lab.kind]}</p>
  </section>;
}
const NOTES: Record<AnyModelLab['kind'], string> = {
  policy: 'このページの中だけで動く練習用の判定です。本物のアカウントにはつながりません。',
  vpc: 'このページの中だけで動く練習用のネットワークです。本物のクラウドにはつながらず、料金もかかりません。',
  cost: '数字は、計算の練習のために作ったきりのよいものです。本物の料金は、リージョンや時期で変わります。',
  capacity: 'このページの中だけで動く練習用の計算です。台数がすぐに切りかわるなど、本物より単純にしてあります。',
  queue: 'このページの中だけで動く練習用のキューです。1分ごとに区切って数えるなど、本物より単純にしてあります。',
};

const Result = ({ ok, text, why }: { ok: boolean; text: string; why: string }) => <li data-ok={ok || undefined}><span className={styles.sign} aria-hidden="true">{ok ? '○' : '×'}</span><div><p><Code text={text} /><span className={shared.hidden}>{ok ? '（通る）' : '（通らない）'}</span></p><p className={styles.why}><Code text={why} /></p></div></li>;

function Policies({ state }: { state: PolicyState }) {
  const on = Object.entries(state.policies).filter(([, p]) => p.on !== false);
  const to = (name: string) => name === 'org' ? '組織全体（SCP）' : name.startsWith('org:') ? `${name.slice(4)}（SCP）` : name === 'resource' ? 'リソース自身' : name.startsWith('boundary:') ? `${name.slice(9)}の境界` : name;
  return <>
    <h4>頼んだ操作の結果</h4>
    <ul className={styles.results}>{state.requests.map((r, n) => { const d = decide(state, r); return <Result key={n} ok={d.verdict === 'allow'} text={r.text} why={d.why} />; })}</ul>
    <h4>いま付いているポリシー</h4>
    {on.length === 0 && <p>1つも付いていません。</p>}
    {on.map(([name, p]) => <details key={name} className={styles.policy}><summary>{name}<span>{to(p.to)}</span></summary>
      <pre>{JSON.stringify({ Version: '2012-10-17', Statement: p.statements.map(s => ({ Effect: s.Effect, ...(p.principal && { Principal: p.principal.length === 1 ? p.principal[0] : p.principal }), Action: s.Action, ...(s.Resource !== undefined && { Resource: s.Resource }), ...(s.Condition && { Condition: s.Condition }) })) }, null, 2)}</pre>
    </details>)}
  </>;
}

const VIA: [RegExp, string][] = [[/^igw$/, 'インターネットゲートウェイ'], [/^nat:/, 'NATゲートウェイ'], [/^vgw$/, 'VPNの出入り口'], [/^pcx$/, 'VPCピアリング'], [/^tgw$/, 'Transit Gateway'], [/^endpoint$/, 'VPCエンドポイント']];
function Vpc({ state }: { state: VpcState }) {
  const nats = new Set(Object.values(state.subnets).flatMap(s => (s.routes ?? []).filter(r => r.via.startsWith('nat:')).map(r => r.via.slice(4))));
  return <>
    <h4>つながるか</h4>
    <ul className={styles.results}>{state.tests.map((t, n) => { const r = trace(state, t); return <Result key={n} ok={r.ok} text={t.text} why={r.why} />; })}</ul>
    <h4>いまの作り</h4>
    <div className={styles.vpc}>
      <p><b>VPC</b> <code>{state.cidr}</code>{state.igw && <span className={styles.tag}>インターネットゲートウェイ</span>}</p>
      <div className={styles.subnets}>{Object.entries(state.subnets).map(([id, s]) => <div key={id} className={styles.subnet}>
        <p><b>{s.label ?? id}</b> <code>{s.cidr}</code>{s.az && <small>{s.az}</small>}</p>
        <ul className={styles.routes} aria-label="ルートテーブル"><li><code>{state.cidr}</code> → VPCの中</li>{(s.routes ?? []).map(r => <li key={r.to}><code>{r.to}</code> → {VIA.find(([pattern]) => pattern.test(r.via))?.[1] ?? r.via}</li>)}</ul>
        {s.acl && <Acl rules={s.acl} />}
        {nats.has(id) && <p className={styles.host}><b>NATゲートウェイ</b></p>}
        {Object.entries(state.hosts).filter(([, h]) => h.subnet === id).map(([name, h]) => <div key={name} className={styles.host}>
          <p><b>{h.label ?? name}</b> <code>{h.ip}</code></p>{h.publicIp && <p>パブリックIP <code>{h.publicIp}</code></p>}
          {h.groups.map(g => <div key={g}><p><small>{g}（入り）</small> {rules(state.groups[g].in, '←')}</p>{state.groups[g].out && <p><small>{g}（出）</small> {rules(state.groups[g].out, '→')}</p>}</div>)}
        </div>)}
      </div>)}</div>
    </div>
  </>;
}
const rules = (list: { port: number | string; cidr: string }[], arrow: string) => list.length ? list.map(r => `${r.port === 'all' ? '全ポート' : r.port} ${arrow} ${r.cidr}`).join('、') : 'ルールなし';
const Acl = ({ rules }: { rules: NonNullable<VpcState['subnets'][string]['acl']> }) => <ul className={styles.routes} aria-label="ネットワークACL">{(['in', 'out'] as const).flatMap(way => [...rules[way]].sort((a, b) => a.n - b.n).map(r => <li key={`${way}${r.n}`}>ACL {way === 'in' ? '入り' : '出'} {r.n}: {r.port === 'all' ? '全ポート' : r.port} <code>{r.cidr}</code> {r.allow ? '許可' : '拒否'}</li>))}</ul>;

const amount = (value: number) => value.toLocaleString('ja-JP', { maximumFractionDigits: 4 });
function Cost({ state }: { state: CostState }) {
  const money = state.money ?? 'ドル', bill = /ドル|円/.test(money), lines = amounts(state), months = state.months ?? 1;
  return <>
    <h4>{bill ? '請求の見込み' : '計算の結果'}</h4>
    <div className={styles.bill}><table><thead><tr><th scope="col">項目</th><th scope="col">{bill ? '量 × 値段' : '量 × 1つあたり'}</th><th scope="col">{bill ? '金額' : money}</th></tr></thead>
      <tbody>{lines.map(l => <tr key={l.id}><th scope="row">{l.label}</th><td>{amount(l.qty)}{l.unit} × {amount(l.price)}</td><td>{amount(l.amount)}</td></tr>)}</tbody>
      <tfoot><tr><th scope="row" colSpan={2}>合計{months > 1 ? `（${months}か月）` : ''}</th><td>{amount(total(state))}{money}</td></tr></tfoot></table></div>
    {state.traits && <dl className={styles.traits}>{Object.entries(state.traits).map(([id, t]) => <div key={id}><dt>{t.label}</dt><dd>{t.value}</dd></div>)}</dl>}
  </>;
}

function Capacity({ state }: { state: CapacityState }) {
  const { stretches, short, serverHours, cost } = run(state), top = Math.max(...stretches.map(s => Math.max(s.demand, s.capacity)), 1);
  const W = 320, H = 120, step = W / stretches.length;
  return <>
    <h4>時間ごとの混み具合と、さばける量</h4>
    <svg className={styles.chart} viewBox={`0 0 ${W} ${H + 20}`} role="img" aria-label={stretches.map(s => `${s.label}: ${state.unit} ${s.demand}、さばける量 ${s.capacity}${s.short ? '、足りない' : ''}`).join('。')}>
      {stretches.map((s, n) => <g key={n}>
        <rect x={n * step + 2} width={step - 4} y={H - s.demand / top * H} height={s.demand / top * H} className={s.short ? styles.over : styles.demand} />
        <path d={`M${n * step} ${H - s.capacity / top * H}h${step}`} className={styles.capacity} />
        {(stretches.length <= 8 || n % 4 === 0) && <text x={n * step + step / 2} y={H + 15} textAnchor="middle">{s.label}</text>}
      </g>)}
    </svg>
    <p className={styles.legend}><span><i className={styles.demandKey} />{state.unit}</span><span><i className={styles.overKey} />足りない時間</span><span><i className={styles.capacityKey} />さばける量</span></p>
    <dl className={styles.traits}>
      <div><dt>サーバーの台数</dt><dd>{Math.min(...stretches.map(s => s.servers))}〜{Math.max(...stretches.map(s => s.servers))}台（{state.zones}か所のAZ）{state.fail && '、AZが1か所停止中'}</dd></div>
      <div><dt>足りない時間帯</dt><dd>{short ? `${short}つ` : 'なし'}</dd></div>
      <div><dt>動かした量</dt><dd>のべ{amount(serverHours)}時間{state.price !== undefined && `（${amount(cost)}ドル）`}</dd></div>
    </dl>
  </>;
}

function Queue({ state }: { state: QueueState }) {
  const f = flow(state), top = Math.max(...f.minutes.map(m => m.waiting + m.done), 1), W = 320, H = 120, step = W / f.minutes.length;
  return <>
    <h4>キューで待っている件数</h4>
    <svg className={styles.chart} viewBox={`0 0 ${W} ${H + 20}`} role="img" aria-label={f.minutes.map(m => `${m.label}: 届いた ${m.arrived}件、終わった ${m.done}件、待ち ${m.waiting}件`).join('。')}>
      {f.minutes.map((m, n) => <g key={n}>
        <rect x={n * step + 2} width={step - 4} y={H - m.done / top * H} height={m.done / top * H} className={styles.demand} />
        <rect x={n * step + 2} width={step - 4} y={H - (m.done + m.waiting) / top * H} height={m.waiting / top * H} className={styles.over} />
        {(f.minutes.length <= 8 || n % 4 === 0) && <text x={n * step + step / 2} y={H + 15} textAnchor="middle">{m.label}</text>}
      </g>)}
    </svg>
    <p className={styles.legend}><span><i className={styles.demandKey} />終わった件数</span><span><i className={styles.overKey} />待っている件数</span></p>
    <dl className={styles.traits}>
      <div><dt>いちばん長い列</dt><dd>{f.waitMax}件（最後に{f.left}件）</dd></div>
      <div><dt>働き手</dt><dd>{Math.min(...f.minutes.map(m => m.workers))}〜{Math.max(...f.minutes.map(m => m.workers))}台、のべ{f.workerMinutes}分</dd></div>
      <div><dt>同じ仕事が2回</dt><dd>{f.twice ? state.safe ? '始まるが、害はない' : '始まってしまう' : '起きない'}</dd></div>
      {state.broken !== undefined && <div><dt>こわれた知らせ</dt><dd>{f.stuck ? `${f.stuck}件が何度も戻ってくる` : 'デッドレターキューに分けた'}</dd></div>}
    </dl>
  </>;
}
