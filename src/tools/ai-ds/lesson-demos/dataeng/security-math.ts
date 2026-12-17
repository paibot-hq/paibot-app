// The rules behind dataeng/security's key-picker demo (./security.tsx): A sends a file to B while C looks on; who holds which
// key, who can read what a key encrypted, and whether a signature made with one key checks with another. Apart so that the
// tests can check them (../../security-demo.test.mjs).

export type Person = 'A' | 'B' | 'C';
export type KeyId = 'Apub' | 'Apriv' | 'Bpub' | 'Bpriv';
export interface KeyInfo { id: KeyId; owner: 'A' | 'B'; kind: 'pub' | 'priv'; label: string }
export const KEYS: KeyInfo[] = [
  { id: 'Apub', owner: 'A', kind: 'pub', label: 'A の公開鍵' },
  { id: 'Apriv', owner: 'A', kind: 'priv', label: 'A の秘密鍵' },
  { id: 'Bpub', owner: 'B', kind: 'pub', label: 'B の公開鍵' },
  { id: 'Bpriv', owner: 'B', kind: 'priv', label: 'B の秘密鍵' },
];
export const PEOPLE: Person[] = ['A', 'B', 'C'];
export const keyOf = (id: KeyId) => KEYS.find(k => k.id === id)!;

// A public key is everyone's; a private key only its owner's.
export const holders = (id: KeyId): Person[] => (keyOf(id).kind === 'pub' ? PEOPLE : [keyOf(id).owner]);
export const holds = (who: Person, id: KeyId) => holders(id).includes(who);
// The other key of the pair: what one key locks, only the other opens.
export const partner = (id: KeyId): KeyId => ({ Apub: 'Apriv', Apriv: 'Apub', Bpub: 'Bpriv', Bpriv: 'Bpub' } as const)[id];

export type Tone = 'ok' | 'ng' | 'none';
export interface Encrypted { usable: boolean; readers: Person[]; tone: Tone; text: string }

// A encrypts the file with this key: who can decrypt it, and whether that is the purpose (B reads it, C does not).
export function encryptWith(id: KeyId): Encrypted {
  if (!holds('A', id)) return { usable: false, readers: [], tone: 'none', text: `選べません：A は ${keyOf(id).label}を持っていません。` };
  const readers = holders(partner(id));
  if (readers.includes('C')) return { usable: true, readers, tone: 'ng', text: `${keyOf(partner(id)).label}で誰でも戻せます（C も読めます）。` };
  if (!readers.includes('B')) return { usable: true, readers, tone: 'ng', text: `${readers.join('・')} しか復号できません（B が読めません）。` };
  return { usable: true, readers, tone: 'ok', text: `復号できるのは ${readers.join('・')} だけです（目的どおり）。` };
}

export interface Signed { result: 'ok' | 'fail' | 'not-signature' | 'unusable'; text: string }

// A signs the file with signKey; it is checked with verifyKey; tampered: one character was changed after signing.
export function signWith(signKey: KeyId, verifyKey: KeyId, tampered: boolean): Signed {
  if (!holds('A', signKey)) return { result: 'unusable', text: `選べません：A は ${keyOf(signKey).label}を持っていません。` };
  if (keyOf(signKey).kind === 'pub') return { result: 'not-signature', text: '署名になりません：公開鍵は誰でも持っているので、誰が作ったかの証拠になりません。' };
  if (verifyKey !== partner(signKey)) return { result: 'fail', text: `検証に失敗：${keyOf(verifyKey).label}は、${keyOf(signKey).label}と対になる鍵ではありません。` };
  if (tampered) return { result: 'fail', text: '検証に失敗：署名の後でファイルが書き換えられています。' };
  return { result: 'ok', text: '検証に成功：A が作ったことと、署名の後で変わっていないことが確かめられました。' };
}
