// The rules behind dataeng/security's key-picker demo (./security.tsx): A sends a file to B while C looks on; who holds which
// key, who can read what a key encrypted, and whether a signature made with one key checks with another. Apart so that the
// tests can check them (../../security-demo.test.mjs). The texts come in the page's language (Lang, Japanese by default).

import type { Lang } from '../lang';

export type Person = 'A' | 'B' | 'C';
export type KeyId = 'Apub' | 'Apriv' | 'Bpub' | 'Bpriv';
export interface KeyInfo { id: KeyId; owner: 'A' | 'B'; kind: 'pub' | 'priv'; label: Record<Lang, string> }
export const KEYS: KeyInfo[] = [
  { id: 'Apub', owner: 'A', kind: 'pub', label: { ja: 'A の公開鍵', en: "A's public key", zh: 'A 的公钥' } },
  { id: 'Apriv', owner: 'A', kind: 'priv', label: { ja: 'A の秘密鍵', en: "A's private key", zh: 'A 的私钥' } },
  { id: 'Bpub', owner: 'B', kind: 'pub', label: { ja: 'B の公開鍵', en: "B's public key", zh: 'B 的公钥' } },
  { id: 'Bpriv', owner: 'B', kind: 'priv', label: { ja: 'B の秘密鍵', en: "B's private key", zh: 'B 的私钥' } },
];
export const PEOPLE: Person[] = ['A', 'B', 'C'];
export const keyOf = (id: KeyId) => KEYS.find(k => k.id === id)!;
export const keyLabel = (id: KeyId, lang: Lang = 'ja') => keyOf(id).label[lang];

// A public key is everyone's; a private key only its owner's.
export const holders = (id: KeyId): Person[] => (keyOf(id).kind === 'pub' ? PEOPLE : [keyOf(id).owner]);
export const holds = (who: Person, id: KeyId) => holders(id).includes(who);
// The other key of the pair: what one key locks, only the other opens.
export const partner = (id: KeyId): KeyId => ({ Apub: 'Apriv', Apriv: 'Apub', Bpub: 'Bpriv', Bpriv: 'Bpub' } as const)[id];

export type Tone = 'ok' | 'ng' | 'none';
export interface Encrypted { usable: boolean; readers: Person[]; tone: Tone; text: string }

// What the two functions below say, in each language.
const ja = {
  unusable: (key: string) => `選べません：A は ${key}を持っていません。`,
  anyone: (key: string) => `${key}で誰でも戻せます（C も読めます）。`,
  notB: (readers: Person[]) => `${readers.join('・')} しか復号できません（B が読めません）。`,
  onlyB: (readers: Person[]) => `復号できるのは ${readers.join('・')} だけです（目的どおり）。`,
  notSignature: '署名になりません：公開鍵は誰でも持っているので、誰が作ったかの証拠になりません。',
  notPair: (verify: string, sign: string) => `検証に失敗：${verify}は、${sign}と対になる鍵ではありません。`,
  tampered: '検証に失敗：署名の後でファイルが書き換えられています。',
  ok: '検証に成功：A が作ったことと、署名の後で変わっていないことが確かめられました。',
};
const TEXT: Record<Lang, typeof ja> = {
  ja,
  en: {
    unusable: key => `Can't choose this: A doesn't have ${key}.`,
    anyone: key => `Anyone can decrypt it with ${key} (C can read it too).`,
    notB: readers => `Only ${readers.join(' and ')} can decrypt it (B can't read it).`,
    onlyB: readers => `Only ${readers.join(' and ')} can decrypt it (as intended).`,
    notSignature: "Not a signature: everyone has the public key, so it doesn't prove who made it.",
    notPair: (verify, sign) => `Verification failed: ${verify} is not the key paired with ${sign}.`,
    tampered: 'Verification failed: the file was changed after it was signed.',
    ok: "Verified: this confirms that A made it and that it hasn't changed since it was signed.",
  },
  zh: {
    unusable: key => `不能选：A 没有 ${key}。`,
    anyone: key => `任何人都能用 ${key}解密（C 也能读）。`,
    notB: readers => `只有 ${readers.join('、')} 能解密（B 读不了）。`,
    onlyB: readers => `能解密的只有 ${readers.join('、')}（符合目的）。`,
    notSignature: '构不成签名：公钥谁都有，所以证明不了是谁生成的。',
    notPair: (verify, sign) => `验证失败：${verify}不是与 ${sign}成对的密钥。`,
    tampered: '验证失败：签名后文件被改动过。',
    ok: '验证成功：确认了是 A 生成的，并且签名后没有被改动。',
  },
};

// A encrypts the file with this key: who can decrypt it, and whether that is the purpose (B reads it, C does not).
export function encryptWith(id: KeyId, lang: Lang = 'ja'): Encrypted {
  const t = TEXT[lang];
  if (!holds('A', id)) return { usable: false, readers: [], tone: 'none', text: t.unusable(keyLabel(id, lang)) };
  const readers = holders(partner(id));
  if (readers.includes('C')) return { usable: true, readers, tone: 'ng', text: t.anyone(keyLabel(partner(id), lang)) };
  if (!readers.includes('B')) return { usable: true, readers, tone: 'ng', text: t.notB(readers) };
  return { usable: true, readers, tone: 'ok', text: t.onlyB(readers) };
}

export interface Signed { result: 'ok' | 'fail' | 'not-signature' | 'unusable'; text: string }

// A signs the file with signKey; it is checked with verifyKey; tampered: one character was changed after signing.
export function signWith(signKey: KeyId, verifyKey: KeyId, tampered: boolean, lang: Lang = 'ja'): Signed {
  const t = TEXT[lang];
  if (!holds('A', signKey)) return { result: 'unusable', text: t.unusable(keyLabel(signKey, lang)) };
  if (keyOf(signKey).kind === 'pub') return { result: 'not-signature', text: t.notSignature };
  if (verifyKey !== partner(signKey)) return { result: 'fail', text: t.notPair(keyLabel(verifyKey, lang), keyLabel(signKey, lang)) };
  if (tampered) return { result: 'fail', text: t.tampered };
  return { result: 'ok', text: t.ok };
}
