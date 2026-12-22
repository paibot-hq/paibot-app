import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoMetrics, GraphView, MiniTable, Note, Segments, Status, f, type GraphEdge, type GraphNode } from '../kit';
import { DNS_START, NAMES, SHOP_START, addressNow, ask, forget, lookUp, move, wait, type Name } from './applications-math';

// networks/applications' demos. resolve (step 3): names looked up by a resolver that remembers what it was told, until the time is up;
// move the server and the old address comes back for a while. cart (step 5): the same requests with and without a cookie.

const minutes = (m: number) => m >= 60 ? `${Math.ceil(m / 60)}時間` : `${m}分`;

function Resolve() {
  const [name, setName] = useState<Name>('www.example.com');
  const [s, setS] = useState(DNS_START);
  const last = s.last?.name === name ? s.last : null, asked = last?.asked ?? [];
  const domain = name.slice(name.indexOf('.') + 1), top = domain.slice(domain.indexOf('.') + 1);
  const at = (step: number) => asked.findIndex(a => a.step === step);
  const server = (id: string, step: number, y: number, label: string, badge: string): GraphNode => ({ id, label, badge, badgeAt: 'below', x: 0.84, y, tone: at(step) < 0 ? undefined : step === 3 ? 'ok' : 'on' });
  const nodes: GraphNode[] = [
    { id: 'pc', label: 'PC', x: 0, y: 0.5, tone: last ? (last.stale ? 'bad' : 'ok') : undefined },
    { id: 'r', label: '係', x: 0.38, y: 0.5, badge: 'リゾルバ', badgeAt: 'below' },
    server('1', 1, 0, '・', 'ルート'), server('2', 2, 0.48, top, `${top} の担当`), server('3', 3, 0.96, 'ex', domain),
  ];
  const edges: GraphEdge[] = [
    { from: 'pc', to: 'r', tone: last ? 'on' : undefined },
    ...[1, 2, 3].map((step): GraphEdge => ({ from: 'r', to: `${step}`, tone: at(step) < 0 ? 'dim' : step === 3 ? 'ok' : 'on', directed: at(step) >= 0, label: at(step) < 0 ? undefined : `${at(step) + 1}` })),
  ];
  const text = !last ? (s.moved && s.total && name === 'www.example.com' ? `いまの www.example.com は ${addressNow(s, 'www.example.com')} です。古い答えを覚えている係は、何と返すでしょう。` : '名前を選んで、「この名前を引く」を押してください。')
    : last.stale ? `覚えていた古い番号 ${last.answer} が返りました。あと ${last.left} 分は、引っ越しに気づきません。`
      : asked.length === 0 ? `覚えていたので、だれにも聞かずに ${last.answer} と答えました。`
        : asked.length === 1 ? `${domain} の担当は覚えていたので、1回聞くだけで ${last.answer} と分かりました。` : `${asked.length} 回聞いて、${last.answer} と分かりました。`;
  return <DemoCard title="名前の係は、どこへ何回聞きに行くか">
    <div className={f.row} role="group" aria-label="引く名前">
      {NAMES.map(value => <button key={value} type="button" className={f.button} aria-pressed={value === name} onClick={() => setName(value)}>{value}</button>)}
    </div>
    <GraphView nodes={nodes} edges={edges} height={235} radius={19} label={`PC がリゾルバに ${name} を尋ね、リゾルバがルート、${top} の担当、${domain} の担当に順に尋ねる図`} />
    <Status tone={last?.stale ? 'warn' : last ? 'ok' : undefined}>{text}</Status>
    <div className={f.row}>
      <button type="button" className={f.button} onClick={() => setS(x => lookUp(x, name))}>この名前を引く</button>
      <button type="button" className={f.button} onClick={() => setS(x => wait(x, 2))}>2分たつ</button>
      <button type="button" className={f.button} disabled={s.moved} onClick={() => { setName('www.example.com'); setS(move); }}>www.example.com を引っ越す</button>
      <button type="button" className={f.button} disabled={s === DNS_START} onClick={() => setS(DNS_START)}>最初から</button>
    </div>
    <MiniTable label="係が覚えていること" head={['係が覚えていること', '残り']} rows={s.cache.length ? s.cache.map(entry => [entry.value === '担当サーバ' ? `${entry.key} の担当` : <>{entry.key}<br />＝ {entry.value}</>, minutes(entry.until - s.now)]) : [['まだ何も覚えていない', '—']]}
      tone={(row, column) => { const entry = s.cache[row]; return entry && column === 0 && last && entry.key === name && asked.length === 0 ? (last.stale ? 'bad' : 'ok') : undefined; }} />
    <DemoMetrics items={[{ label: 'たった時間', value: `${s.now} 分` }, { label: '係が聞いた回数', value: `${s.total} 回`, accent: true }]} />
  </DemoCard>;
}

function Message({ title, lines }: { title: string; lines: readonly string[] }) {
  return <div>
    <Note>{title}</Note>
    <pre tabIndex={0} style={{ margin: '.25rem 0 0', padding: '.55rem .7rem', border: '1px solid var(--line)', borderRadius: 8, background: 'var(--bg)', color: 'var(--text)', overflowX: 'auto', fontSize: '.82rem', lineHeight: 1.6 }}>
      {lines.map((line, at) => <span key={at} style={/^(Set-)?Cookie:/.test(line) ? { color: 'var(--accent)', fontWeight: 700 } : undefined}>{line}{'\n'}</span>)}
    </pre>
  </div>;
}

function Cart() {
  const [keeps, setKeeps] = useState(false);
  const [s, setS] = useState(SHOP_START);
  const last = s.last;
  const text = !last ? (s.carts.length && keeps ? 'ブラウザは整理番号を忘れました。カゴは店に残っていますが、どれが自分のものか示せません。' : 'りんごを2回入れてみてください。カゴは2個になるでしょうか。')
    : last.act === 'typo' ? '住所の書き間違いです。サーバには届いたけれど、そのページが無いので 404 が返りました。'
      : !last.stranger ? `整理番号 ${s.cookie} を見せたので、同じ人だと分かりました。りんごは ${last.count} 個です。`
        : s.carts.length > 1 ? `整理番号を見せなかったので、店には初めての客に見えます。新しいカゴができて、りんごは ${last.count} 個です。`
          : `初めての客なので、整理番号 1 のカゴを作りました。りんごは ${last.count} 個です。`;
  return <DemoCard title="りんごを2回入れたら、カゴは2個になる？">
    <Segments label="ブラウザの Cookie" value={keeps ? 'on' : 'off'} onChange={value => { setKeeps(value === 'on'); setS(SHOP_START); }} options={[{ value: 'off', label: 'Cookie を使わない' }, { value: 'on', label: '使う' }]} />
    <div className={f.row}>
      <button type="button" className={f.button} onClick={() => setS(x => ask(x, 'add', keeps))}>りんごを入れる</button>
      <button type="button" className={f.button} onClick={() => setS(x => ask(x, 'see', keeps))}>カゴを見る</button>
      <button type="button" className={f.button} onClick={() => setS(x => ask(x, 'typo', keeps))}>住所を書き間違える</button>
    </div>
    <Status tone={last && (last.act === 'typo' || (last.stranger && s.carts.length > 1)) ? 'warn' : undefined}>{text}</Status>
    {last && <Message title="ブラウザから店へ（リクエスト）" lines={last.request} />}
    {last && <Message title="店からブラウザへ（レスポンス）" lines={last.response} />}
    <MiniTable label="店が持っているカゴ" head={['店にあるカゴ', 'りんご']} rows={s.carts.length ? s.carts.map((count, at) => [`id=${at + 1}`, `${count} 個`]).slice(-5) : [['まだ無い', '—']]}
      tone={row => last && last.act !== 'typo' && Math.max(0, s.carts.length - 5) + row === (last.stranger ? s.carts.length - 1 : (s.cookie ?? 0) - 1) ? 'on' : undefined} />
    <div className={f.row}>
      <button type="button" className={f.button} disabled={s.cookie === null} onClick={() => setS(forget)}>ブラウザの Cookie を消す</button>
      <button type="button" className={f.button} disabled={s === SHOP_START} onClick={() => setS(SHOP_START)}>最初から</button>
    </div>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'resolve': Resolve,
  'cart': Cart,
};
