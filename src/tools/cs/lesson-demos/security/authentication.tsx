import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoMetrics, MiniTable, Note, PlayerButtons, Segments, Status, usePlayer, type Tone } from '../kit';
import { PEOPLE, SENDER, WORDS, bigSeconds, calculations, cracked, howLong, receive, stored, type Store, type Trouble } from './authentication-math';

// security/authentication's demos. leak (step 2): a stolen list of passwords kept in four ways, tried against a small dictionary.
// sign (step 4, again in step 5): a signed order, tampered with in three ways, checked with a public key or with its certificate too.

const STORES: readonly { value: Store; label: string }[] = [{ value: 'plain', label: 'そのまま' }, { value: 'hash', label: 'ハッシュ値' }, { value: 'salt', label: '＋ソルト' }, { value: 'slow', label: '＋遅い計算' }];
const STORE_NOTE: Record<Store, string> = {
  plain: 'パスワードをそのまま書いた名簿です。',
  hash: 'パスワードのハッシュ値を書いた名簿です。同じパスワードは、同じ値になります。',
  salt: '1人ずつ違う値（ソルト）を混ぜてから、ハッシュ値にした名簿です。',
  slow: 'ソルトを混ぜ、ハッシュの計算を何度もくり返して、わざと遅くした名簿です。',
};

function Leak() {
  const [store, setStore] = useState<Store>('plain');
  const player = usePlayer(WORDS.length + 1, store);
  const tried = store === 'plain' ? 0 : player.at, found = cracked(store, tried), before = cracked(store, Math.max(0, tried - 1));
  const count = found.filter(Boolean).length, fresh = PEOPLE.filter((_, who) => found[who] && !before[who]).map(person => `${person.name}さん`);
  const work = calculations(store, 1);
  const status = store === 'plain' ? '名簿を盗まれた時点で、全員のパスワードが読まれています。'
    : tried === 0 ? (store === 'hash' ? 'パスワードは読めません。でも、さくらさんとゆいさんの値が同じです。' : 'さくらさんとゆいさんは同じパスワードなのに、値は違います。')
      : `「${WORDS[tried - 1]}」で${work}回計算。${fresh.length ? `${fresh.join('と')}のパスワードが分かりました。` : '一致する人はいません。'}`;
  return <DemoCard title="盗まれた名簿から、何が分かる？">
    <Segments label="名簿の作り方" value={store} onChange={setStore} options={STORES} />
    <Note>{STORE_NOTE[store]}</Note>
    <MiniTable label="盗まれた名簿" head={['名前', '名簿の値', '結果']} rows={PEOPLE.map((person, who) => [<span key="name" style={{ whiteSpace: 'nowrap' }}>{person.name}</span>, stored(store, who), found[who] ? <span key="found" style={{ whiteSpace: 'nowrap' }}>判明</span> : '－'])}
      tone={(r, c): Tone | undefined => found[r] && c === 2 ? 'bad' : store === 'hash' && c === 1 && stored(store, r) === stored(store, 0) ? 'on' : undefined} />
    <Status tone={store === 'plain' || fresh.length ? 'warn' : undefined}>{status}</Status>
    {store !== 'plain' && <>
      <PlayerButtons player={player} unit="語" />
      <DemoMetrics items={[
        { label: 'ここまでの計算', value: `${calculations(store, tried)} 回` },
        { label: '分かった人', value: `${count} / ${PEOPLE.length}` },
        { label: '1億語を試すなら', value: howLong(bigSeconds(store)), accent: true },
      ]} />
    </>}
    {store !== 'plain' && <Note>名簿の値は、先頭の8けただけを見せています。盗んだ人は、よく使われる{WORDS.length}語を順に試します。1億語の時間は、ふつうの計算が1秒に100億回、遅い計算が1回に0.1秒かかるとしたものです。</Note>}
  </DemoCard>;
}

const TROUBLES: readonly { value: Trouble; label: string }[] = [{ value: 'none', label: '何も起きない' }, { value: 'edit', label: '金額を書き換える' }, { value: 'forge', label: '偽者が署名する' }, { value: 'swap', label: '公開鍵もすり替える' }];

function Sign() {
  const [trouble, setTrouble] = useState<Trouble>('none');
  const [certificate, setCertificate] = useState(false);
  const r = receive(trouble), accepted = r.match && (!certificate || r.certificate), fooled = accepted && trouble !== 'none';
  const status = fooled ? '2つの値が一致しました。偽の鍵とは知らずに、偽者の指示を信じてしまいます。'
    : accepted ? '2つの値が一致しました。Aさんが書いたままの指示です。'
      : !r.match ? (trouble === 'edit' ? '一致しません。署名したあとに、文が書き換えられています。' : '一致しません。Aさんの秘密鍵で作った署名ではありません。')
        : '署名は一致します。でも、その公開鍵がAさんのものだと、認証局は保証していません。';
  const rows: (readonly [string, string | number])[] = [
    ['届いた文', r.text],
    ['届いた署名', r.signature],
    ['「Aさんの」公開鍵', `${r.key.e} と ${r.key.n}`],
    ['文から計算したハッシュ値', r.hash],
    ['署名を公開鍵で戻した値', r.recovered],
    ...(certificate ? [['公開鍵の証明書', r.certificate ? '認証局の署名あり' : '認証局の署名なし'] as const] : []),
  ];
  return <DemoCard title="Aさんからの指示、信じてよい？">
    <Segments label="途中で起きたこと" value={trouble} onChange={setTrouble} options={TROUBLES} />
    <Segments label="確かめ方" value={certificate ? 'yes' : 'no'} onChange={v => setCertificate(v === 'yes')} options={[{ value: 'no', label: '署名だけ見る' }, { value: 'yes', label: '証明書も見る' }]} />
    <MiniTable label="受け取った人が確かめること" head={['受け取った人の手元', '値']} rows={rows}
      tone={(row, c) => c !== 1 ? undefined : row === 3 || row === 4 ? (r.match ? 'ok' : 'bad') : row === 5 ? (r.certificate ? 'ok' : 'bad') : undefined} />
    <Status tone={fooled ? 'warn' : 'ok'}>{accepted ? '受け入れる：' : '断る：'}{status}</Status>
    <Note>署名は、文のハッシュ値を秘密鍵で変換した数です。「戻した値」は、署名を{r.key.e}乗して{r.key.n}で割った余りです。{r.key.n !== SENDER.n && `本物のAさんの公開鍵は ${SENDER.e} と ${SENDER.n} ですが、受け取った人は知りません。`}</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'leak': Leak,
  'sign': Sign,
};
