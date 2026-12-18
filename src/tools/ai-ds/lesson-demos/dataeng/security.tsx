import { useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { KEYS, PEOPLE, encryptWith, holds, keyLabel, partner as partnerKey, signWith, type KeyId, type Person } from './security-math';

// dataeng/security's demos: A sends a file to B, C looks on. key-picker (step 1): the key A encrypts with decides who can
// decrypt. key-picker-sign (step 2): the same in "署名する": the key A signs with and the key it is checked with, and a
// change of one character after signing.

const ja = {
  titleEncrypt: 'A が B に送るファイルを、どの鍵で暗号化する？',
  titleSign: 'どの鍵で署名し、どの鍵で確かめる？',
  mode: 'モード', encrypt: '暗号化する', sign: '署名する',
  holdings: '誰がどの鍵を持っているか',
  role: (p: Person) => `${p}${p === 'A' ? '（送る人）' : p === 'B' ? '（受け取る人）' : '（盗み見る人）'}`,
  sep: '、',
  everyone: '全員が持つ',
  onlyOwner: (owner: string) => `${owner} だけが持つ`,
  lacks: (owner: string) => `（${owner} は持っていない）`,
  encKey: '暗号化に使う鍵',
  pickOne: '鍵を1本選んでください。',
  canDecrypt: (key: string) => `復号できる（${key}を持っている）`,
  cannotDecrypt: '復号できない',
  hybrid: '実際の通信（TLS など）では、公開鍵暗号の技術で共通鍵を安全に共有し、データ本体は速い共通鍵暗号で暗号化します（ハイブリッド方式）。',
  signKey: '署名に使う鍵（A が署名する）',
  verifyKey: '検証に使う鍵（B が確かめる）',
  undo: '書き換えを元に戻す', tamper: 'ファイルを1文字書き換える',
  pickVerify: '検証に使う鍵も選んでください。',
  pickBoth: '署名に使う鍵と、検証に使う鍵を選んでください。',
  tampered: (pairFails: boolean) => `ファイルは署名の後で1文字書き換えられています${pairFails ? '。対になる鍵でも、検証は失敗します。' : '。'}`,
};
const T: Record<Lang, typeof ja> = {
  ja,
  en: {
    titleEncrypt: 'Which key should A use to encrypt the file sent to B?',
    titleSign: 'Which key to sign with, and which key to verify with?',
    mode: 'Mode', encrypt: 'Encrypt', sign: 'Sign',
    holdings: 'Who holds which key',
    role: p => `${p} ${p === 'A' ? '(sender)' : p === 'B' ? '(recipient)' : '(eavesdropper)'}`,
    sep: ', ',
    everyone: 'Everyone has it',
    onlyOwner: owner => `Only ${owner} has it`,
    lacks: owner => ` (${owner} doesn't have it)`,
    encKey: 'Key to encrypt with',
    pickOne: 'Choose a key.',
    canDecrypt: key => `can decrypt (has ${key})`,
    cannotDecrypt: "can't decrypt",
    hybrid: 'In real communication (such as TLS), public-key techniques are used to share a symmetric key safely, and the data itself is encrypted with fast symmetric-key encryption (a hybrid scheme).',
    signKey: 'Key to sign with (A signs)',
    verifyKey: 'Key to verify with (B checks)',
    undo: 'Undo the change', tamper: 'Change 1 character of the file',
    pickVerify: 'Choose the key to verify with too.',
    pickBoth: 'Choose the key to sign with and the key to verify with.',
    tampered: pairFails => `1 character of the file was changed after it was signed${pairFails ? '. Even with the paired key, verification fails.' : '.'}`,
  },
  zh: {
    titleEncrypt: 'A 发给 B 的文件，用哪把密钥加密？',
    titleSign: '用哪把密钥签名，用哪把密钥验证？',
    mode: '模式', encrypt: '加密', sign: '签名',
    holdings: '谁持有哪把密钥',
    role: p => `${p}${p === 'A' ? '（发送者）' : p === 'B' ? '（接收者）' : '（窃听者）'}`,
    sep: '、',
    everyone: '所有人都有',
    onlyOwner: owner => `只有 ${owner} 持有`,
    lacks: owner => `（${owner} 没有）`,
    encKey: '用于加密的密钥',
    pickOne: '请选择 1 把密钥。',
    canDecrypt: key => `能解密（持有 ${key}）`,
    cannotDecrypt: '不能解密',
    hybrid: '在实际的通信（TLS 等）中，用公钥加密技术安全地共享对称密钥，数据本身用速度快的对称密钥加密（混合方式）。',
    signKey: '用于签名的密钥（A 签名）',
    verifyKey: '用于验证的密钥（B 验证）',
    undo: '撤销改动', tamper: '把文件改动 1 个字',
    pickVerify: '请也选择用于验证的密钥。',
    pickBoth: '请选择用于签名的密钥和用于验证的密钥。',
    tampered: pairFails => `文件在签名后被改动了 1 个字${pairFails ? '。即使用成对的密钥，验证也会失败。' : '。'}`,
  },
};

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
  const lang = useLang(), t = T[lang];
  return <div style={{ display: 'grid', gap: '.3rem' }} role="group" aria-label={label}>
    <div className={f.readout}><b>{label}</b></div>
    <div style={grid}>
      {KEYS.map(k => <button key={k.id} type="button" className={f.button} style={keyButton} aria-pressed={value === k.id} onClick={() => onPick(k.id)}>
        <KeyIcon priv={k.kind === 'priv'} />
        <span style={{ display: 'grid' }}>
          <span>{k.label[lang]}</span>
          <small style={{ color: 'var(--muted)', fontSize: '.75rem' }}>
            {k.kind === 'pub' ? t.everyone : t.onlyOwner(k.owner)}{owner && !holds(owner, k.id) ? t.lacks(owner) : ''}
          </small>
        </span>
      </button>)}
    </div>
  </div>;
}

function KeyPicker({ start }: { start: 'encrypt' | 'sign' }) {
  const lang = useLang(), t = T[lang];
  const [mode, setMode] = useState(start);
  const [enc, setEnc] = useState<KeyId | null>(null);
  const [signKey, setSignKey] = useState<KeyId | null>(null);
  const [verifyKey, setVerifyKey] = useState<KeyId | null>(null);
  const [tampered, setTampered] = useState(false);

  const e = enc ? encryptWith(enc, lang) : null;
  // Signing with a key A lacks, or with a public key, is answered at once; otherwise the verifying key is needed too.
  const pre = signKey ? signWith(signKey, verifyKey ?? signKey, tampered, lang) : null;
  const s = pre && (verifyKey || pre.result === 'unusable' || pre.result === 'not-signature') ? pre : null;
  const okRun = signKey && verifyKey && signWith(signKey, verifyKey, false, lang).result === 'ok';

  return (
    <DemoCard title={mode === 'encrypt' ? t.titleEncrypt : t.titleSign}>
      <div className={f.row} role="group" aria-label={t.mode}>
        <button type="button" className={f.button} aria-pressed={mode === 'encrypt'} onClick={() => setMode('encrypt')}>{t.encrypt}</button>
        <button type="button" className={f.button} aria-pressed={mode === 'sign'} onClick={() => setMode('sign')}>{t.sign}</button>
      </div>
      <div className={f.readout} aria-label={t.holdings}>
        {PEOPLE.map(p => <div key={p}><b>{t.role(p)}</b>{lang === 'en' ? ': ' : '：'}{KEYS.filter(k => holds(p, k.id)).map(k => k.label[lang]).join(t.sep)}</div>)}
      </div>

      {mode === 'encrypt' ? <>
        <KeyGrid label={t.encKey} value={enc} onPick={setEnc} owner="A" />
        <p className={f.status} data-tone={e ? (e.tone === 'ok' ? 'ok' : 'warn') : undefined} aria-live="polite">
          {e ? e.text : t.pickOne}
        </p>
        {e?.usable && <div className={f.readout}>{PEOPLE.map(p => <span key={p} className={f.line}>
          <b>{p}</b>{lang === 'en' ? ': ' : '：'}{e.readers.includes(p) ? t.canDecrypt(keyLabel(partnerKey(enc!), lang)) : t.cannotDecrypt}
        </span>)}</div>}
        <p className={f.readout}>{t.hybrid}</p>
      </> : <>
        <KeyGrid label={t.signKey} value={signKey} onPick={setSignKey} owner="A" />
        <KeyGrid label={t.verifyKey} value={verifyKey} onPick={setVerifyKey} owner={null} />
        <div className={f.row}>
          <button type="button" className={f.button} aria-pressed={tampered} onClick={() => setTampered(!tampered)}>
            {tampered ? t.undo : t.tamper}
          </button>
        </div>
        <p className={f.status} data-tone={s ? (s.result === 'ok' ? 'ok' : 'warn') : undefined} aria-live="polite">
          {s ? s.text : signKey ? t.pickVerify : t.pickBoth}
        </p>
        {tampered && <p className={f.readout}>{t.tampered(!!okRun)}</p>}
      </>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'key-picker': () => <KeyPicker start="encrypt" />,
  'key-picker-sign': () => <KeyPicker start="sign" />,
};
