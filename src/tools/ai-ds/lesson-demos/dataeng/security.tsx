import { useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { KEYS, PEOPLE, encryptWith, holds, keyOf, partner as partnerKey, signWith, type KeyId } from './security-math';

// dataeng/security's demos: A sends a file to B, C looks on. key-picker (step 1): the key A encrypts with decides who can
// decrypt. key-picker-sign (step 2): the same in "署名する": the key A signs with and the key it is checked with, and a
// change of one character after signing.

const grid: CSSProperties = { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '.45rem' };
const keyButton: CSSProperties = { display: 'flex', alignItems: 'center', gap: '.45rem', textAlign: 'left', fontSize: '.9rem' };

// A small key: the ring filled for a private key, hollow for a public one (the words beside it say which).
function KeyIcon({ priv }: { priv: boolean }) {
  return <svg width={28} height={16} viewBox="0 0 28 16" aria-hidden="true" style={{ flex: '0 0 auto' }}>
    <circle cx={7} cy={8} r={5} className={priv ? f.fText : f.sText} strokeWidth={2} />
    <path d="M12 8H26M21 8V12M25 8V11" className={f.sText} strokeWidth={2} strokeLinecap="round" />
  </svg>;
}

function KeyGrid({ label, value, onPick, owner }: { label: string; value: KeyId | null; onPick: (id: KeyId) => void; owner: 'A' | null }) {
  return <div style={{ display: 'grid', gap: '.3rem' }} role="group" aria-label={label}>
    <div className={f.readout}><b>{label}</b></div>
    <div style={grid}>
      {KEYS.map(k => <button key={k.id} type="button" className={f.button} style={keyButton} aria-pressed={value === k.id} onClick={() => onPick(k.id)}>
        <KeyIcon priv={k.kind === 'priv'} />
        <span style={{ display: 'grid' }}>
          <span>{k.label}</span>
          <small style={{ color: 'var(--muted)', fontSize: '.75rem' }}>
            {k.kind === 'pub' ? '全員が持つ' : `${k.owner} だけが持つ`}{owner && !holds(owner, k.id) ? `（${owner} は持っていない）` : ''}
          </small>
        </span>
      </button>)}
    </div>
  </div>;
}

function KeyPicker({ start }: { start: 'encrypt' | 'sign' }) {
  const [mode, setMode] = useState(start);
  const [enc, setEnc] = useState<KeyId | null>(null);
  const [signKey, setSignKey] = useState<KeyId | null>(null);
  const [verifyKey, setVerifyKey] = useState<KeyId | null>(null);
  const [tampered, setTampered] = useState(false);

  const e = enc ? encryptWith(enc) : null;
  // Signing with a key A lacks, or with a public key, is answered at once; otherwise the verifying key is needed too.
  const pre = signKey ? signWith(signKey, verifyKey ?? signKey, tampered) : null;
  const s = pre && (verifyKey || pre.result === 'unusable' || pre.result === 'not-signature') ? pre : null;
  const okRun = signKey && verifyKey && signWith(signKey, verifyKey, false).result === 'ok';

  return (
    <DemoCard title={mode === 'encrypt' ? 'A が B に送るファイルを、どの鍵で暗号化する？' : 'どの鍵で署名し、どの鍵で確かめる？'}>
      <div className={f.row} role="group" aria-label="モード">
        <button type="button" className={f.button} aria-pressed={mode === 'encrypt'} onClick={() => setMode('encrypt')}>暗号化する</button>
        <button type="button" className={f.button} aria-pressed={mode === 'sign'} onClick={() => setMode('sign')}>署名する</button>
      </div>
      <div className={f.readout} aria-label="誰がどの鍵を持っているか">
        {PEOPLE.map(p => <div key={p}><b>{p}{p === 'A' ? '（送る人）' : p === 'B' ? '（受け取る人）' : '（盗み見る人）'}</b>：{KEYS.filter(k => holds(p, k.id)).map(k => k.label).join('、')}</div>)}
      </div>

      {mode === 'encrypt' ? <>
        <KeyGrid label="暗号化に使う鍵" value={enc} onPick={setEnc} owner="A" />
        <p className={f.status} data-tone={e ? (e.tone === 'ok' ? 'ok' : 'warn') : undefined} aria-live="polite">
          {e ? e.text : '鍵を1本選んでください。'}
        </p>
        {e?.usable && <div className={f.readout}>{PEOPLE.map(p => <span key={p} className={f.line}>
          <b>{p}</b>：{e.readers.includes(p) ? `復号できる（${keyOf(partnerKey(enc!)).label}を持っている）` : '復号できない'}
        </span>)}</div>}
        <p className={f.readout}>実際の通信（TLS など）では、公開鍵暗号の技術で共通鍵を安全に共有し、データ本体は速い共通鍵暗号で暗号化します（ハイブリッド方式）。</p>
      </> : <>
        <KeyGrid label="署名に使う鍵（A が署名する）" value={signKey} onPick={setSignKey} owner="A" />
        <KeyGrid label="検証に使う鍵（B が確かめる）" value={verifyKey} onPick={setVerifyKey} owner={null} />
        <div className={f.row}>
          <button type="button" className={f.button} aria-pressed={tampered} onClick={() => setTampered(!tampered)}>
            {tampered ? '書き換えを元に戻す' : 'ファイルを1文字書き換える'}
          </button>
        </div>
        <p className={f.status} data-tone={s ? (s.result === 'ok' ? 'ok' : 'warn') : undefined} aria-live="polite">
          {s ? s.text : signKey ? '検証に使う鍵も選んでください。' : '署名に使う鍵と、検証に使う鍵を選んでください。'}
        </p>
        {tampered && <p className={f.readout}>ファイルは署名の後で1文字書き換えられています{okRun ? '。対になる鍵でも、検証は失敗します。' : '。'}</p>}
      </>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'key-picker': () => <KeyPicker start="encrypt" />,
  'key-picker-sign': () => <KeyPicker start="sign" />,
};
