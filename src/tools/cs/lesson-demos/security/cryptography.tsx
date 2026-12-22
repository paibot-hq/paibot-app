import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, MiniTable, Note, Segments, Status, f, useElementWidth } from '../kit';
import { EDITS, LOCK, ORIGINAL, SECRETS, bitsOf, changedBits, hex, openWith, powMod, sha256, smallestFactor, sumHash, type Opener } from './cryptography-math';

// security/cryptography's demos. lock (step 4): you overhear a number locked with a small RSA key; the public key does not open it, the
// private key does, and so does factoring n. fingerprint (step 6): change a sentence and see which bits of its hash change.

const { n, e, d, p, q } = LOCK;

function Lock() {
  const [secret, setSecret] = useState<number>(SECRETS[0]);
  const [opener, setOpener] = useState<Opener | null>(null);
  const cipher = powMod(secret, e, n), got = opener && openWith(opener, cipher, LOCK);
  const phi = (p - 1) * (q - 1);
  const status = opener === null ? `聞こえたのは、公開鍵と ${cipher} だけ。元の番号を手に入れられますか。`
    : opener === 'public' ? `配られた公開鍵でもう一度計算しても、${got} という関係のない数になりました。閉める鍵では開きません。`
      : opener === 'private' ? `Bさんの秘密鍵なら、${got} に戻りました。でも、これはBさんしか持っていません。`
        : `${n} が小さいので、${p} × ${q} と分けられました。そこから秘密の数 ${d} を計算でき、${got} が読めてしまいます。`;
  return <DemoCard title="閉まった番号を、横取りできる？">
    <Note>Aさんが、こっそり送りたい番号</Note>
    <Segments label="Aさんが送りたい番号" value={secret} onChange={v => { setSecret(v); setOpener(null); }} options={SECRETS.map(value => ({ value, label: `${value}` }))} />
    <MiniTable label="やり取り" head={['だれ', '何をする', '結果']} rows={[
      [<span key="b" style={{ whiteSpace: 'nowrap' }}>Bさん</span>, '公開鍵をみんなに配る', <span key="key" style={{ whiteSpace: 'nowrap' }}>{e} と {n}</span>],
      [<span key="a" style={{ whiteSpace: 'nowrap' }}>Aさん</span>, `番号を${e}乗し、${n}で割った余りを送る`, cipher],
    ]} tone={(r, c) => r === 1 && c === 2 ? 'on' : undefined} />
    <Segments label="開け方" value={opener} onChange={setOpener} options={[{ value: 'public', label: '公開鍵で開ける' }, { value: 'factor', label: `${n}を素数に分ける` }, { value: 'private', label: 'Bさんの秘密鍵で開ける' }]} />
    {opener === 'factor' && <Note>{n} ÷ {smallestFactor(n)} ＝ {n / smallestFactor(n)}。（{p} － 1）×（{q} － 1）＝ {phi} なので、{e} をかけて {phi} で割ると余りが1になる数は {d}（{e} × {d} ＝ {e * d}）。</Note>}
    {opener && <Note>計算：{cipher} を {opener === 'public' ? e : d}乗し、{n} で割った余り ＝ <b>{got}</b></Note>}
    <Status tone={got === secret ? 'ok' : opener ? 'warn' : undefined}>{status}</Status>
  </DemoCard>;
}

type Way = 'sum' | 'sha';
const WAYS = { sum: { hash: sumHash, columns: 8 }, sha: { hash: sha256, columns: 32 } };
// The bits of a hash as squares; those that differ from the other hash are in colour.
function BitGrid({ bits, other, columns, label }: { bits: readonly number[]; other: readonly number[]; columns: number; label: string }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const size = Math.min(26, Math.floor((Math.min(width, 520) - 2) / columns * 4) / 4), w = size * columns, h = size * bits.length / columns;
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w + 2} height={h + 2} viewBox={`-1 -1 ${w + 2} ${h + 2}`} role="img" aria-label={label}>
      {bits.map((bit, at) => {
        const x = at % columns * size, y = Math.floor(at / columns) * size, changed = bit !== other[at];
        return <rect key={at} x={x + 0.5} y={y + 0.5} width={size - 1} height={size - 1} rx={1.5} strokeWidth={1}
          style={{ fill: bit ? (changed ? 'var(--error)' : 'var(--muted)') : changed ? 'color-mix(in srgb, var(--error) 30%, var(--surface))' : 'var(--surface)', stroke: changed ? 'var(--error)' : 'var(--line)' }} />;
      })}
    </svg>
  </div>;
}

function Fingerprint() {
  const [way, setWay] = useState<Way>('sum');
  const [text, setText] = useState<string>(ORIGINAL);
  const { hash, columns } = WAYS[way], a = hash(ORIGINAL), b = hash(text);
  const changed = changedBits(a, b), all = a.length * 8, same = text === ORIGINAL;
  const shown = (bytes: number[]) => way === 'sum' ? `${bytes[0]}` : `${hex(bytes).slice(0, 12)}…`;
  const status = same ? '同じ文からは、いつも同じ値が出ます。文を1文字だけ変えてみましょう。'
    : changed === 0 ? '文は変わったのに、値は同じです。すり替えに気づけません。'
      : way === 'sum' ? '値が変わったので、この書き換えには気づけます。' : `${all}ビットのうち ${changed}ビットが変わりました。書き換えは、ひと目で分かります。`;
  return <DemoCard title="文の「指紋」を比べる">
    <Segments label="指紋の作り方" value={way} onChange={setWay} options={[{ value: 'sum', label: '文字の番号を足す' }, { value: 'sha', label: 'SHA-256' }]} />
    <Note>元の文：<b>{ORIGINAL}</b></Note>
    <label style={{ display: 'grid', gap: '.25rem', fontSize: '.88rem', color: 'var(--muted)' }}>届いた文（自由に書き換えられます）
      <input type="text" value={text} maxLength={60} onChange={event => setText(event.target.value)}
        style={{ minHeight: 44, width: '100%', boxSizing: 'border-box', padding: '.4rem .6rem', border: '1px solid var(--line)', borderRadius: 8, background: 'var(--bg)', color: 'var(--text)', font: 'inherit', fontSize: '1rem' }} />
    </label>
    <Segments label="書き換え" value={null} onChange={setText} options={EDITS.map(edit => ({ value: edit.text, label: edit.label }))} />
    <MiniTable label="2つの指紋" head={['', way === 'sum' ? '指紋（10進数）' : '指紋（16進数の先頭）']} rows={[['元の文', shown(a)], ['届いた文', shown(b)]]} tone={(r, c) => r === 1 && c === 1 && !same ? (changed ? 'ok' : 'bad') : undefined} />
    <BitGrid bits={bitsOf(b)} other={bitsOf(a)} columns={columns} label={`届いた文の指紋の${all}ビット。元の文と違うのは${changed}ビット`} />
    <Status tone={same ? undefined : changed ? 'ok' : 'warn'}>{status}</Status>
    <Note>マス1つが1ビットです。赤いマスは、元の文の指紋と違うビットです。{way === 'sum' && '足し算では、文字を表すバイトの値を全部足し、256で割った余りを指紋にしています。'}</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'lock': Lock,
  'fingerprint': Fingerprint,
};
