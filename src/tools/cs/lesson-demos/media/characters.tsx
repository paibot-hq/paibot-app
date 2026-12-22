import { useState, type CSSProperties } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, Note, PlayerButtons, Segments, Status, f, usePlayer } from '../kit';
import { LOST, TEXTS, formOf, hex, pack, roundTrip, textOf, uPlus, type Encoding, type Piece } from './characters-math';

// media/characters' demos. utf8 (step 3): a letter's number written in binary and packed, byte by byte, into the shape UTF-8 gives it.
// mojibake (step 4, and again in step 5): a text saved in one encoding and read as another, the bytes cut the reader's way; then the
// damage done by saving it as it was read.

const mono: CSSProperties = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', fontVariantNumeric: 'tabular-nums' };
const bitCell = (tone: 'mark' | 'in' | 'open'): CSSProperties => ({
  ...mono, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 25, height: 32, boxSizing: 'border-box', borderRadius: 5, fontWeight: 700,
  border: `1.5px ${tone === 'open' ? 'dashed' : 'solid'} var(${tone === 'in' ? '--accent' : '--line'})`,
  background: tone === 'in' ? 'var(--accent)' : tone === 'mark' ? 'color-mix(in srgb, var(--muted) 22%, var(--bg))' : 'var(--bg)',
  color: tone === 'in' ? 'var(--surface)' : 'var(--text)',
});

const LETTERS = ['A', 'é', 'あ', '😀'];
function Utf8() {
  const [draft, setDraft] = useState('');
  const [letter, setLetter] = useState('あ');
  const code = letter.codePointAt(0)!, packed = pack(code), form = formOf(code);
  // The number beside the empty shape, then one state for each byte filled.
  const player = usePlayer(packed.length + 1, letter), filled = player.at, done = player.last;
  const type = (value: string) => {
    setDraft(value);
    const last = [...value].at(-1);
    // Half of a surrogate pair is not a character.
    if (last && !(last.codePointAt(0)! >= 0xD800 && last.codePointAt(0)! <= 0xDFFF)) setLetter(last);
  };
  const status = filled === 0 ? `番号 ${uPlus(code)} は、${form.bytes} バイトの型に入ります。灰色は決まった印、点線は空きで、合わせて ${form.room} か所です。`
    : done ? `できました。「${letter}」は UTF-8 で ${packed.map(p => hex(p.byte)).join(' ')} の ${form.bytes} バイトです。`
      : `${filled}バイト目に ${packed[filled - 1].bits.length} ビットを入れました。印と合わせると、16進数で ${hex(packed[filled - 1].byte)} です。`;
  return <DemoCard title="番号を、バイトの型に詰める">
    <Segments label="文字" value={letter} onChange={value => { setLetter(value); setDraft(''); }} options={LETTERS.map(value => ({ value, label: value }))} />
    <label style={{ display: 'flex', alignItems: 'center', gap: '.6rem', flexWrap: 'wrap', fontSize: '.9rem' }}>好きな文字で試す
      <input value={draft} onChange={e => type(e.target.value)} placeholder="1文字" autoComplete="off" style={{ width: '6rem', height: 44, boxSizing: 'border-box', padding: '0 .6rem', font: 'inherit', fontSize: '1rem', color: 'var(--text)', background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 8 }} />
    </label>
    <div style={{ display: 'flex', alignItems: 'center', gap: '.9rem' }}>
      <span style={{ fontSize: '2.6rem', lineHeight: 1.2, minWidth: '3.2rem', textAlign: 'center' }}>{letter}</span>
      <div style={{ display: 'grid', gap: '.2rem', minWidth: 0 }}>
        <small style={{ color: 'var(--muted)' }}>番号の16進数と2進数</small>
        <strong style={{ ...mono, fontSize: '1.1rem' }}>{uPlus(code)}</strong>
        <span style={{ ...mono, fontSize: '.88rem', display: 'flex', flexWrap: 'wrap', columnGap: '.5em' }}>
          {packed.map((p, i) => <span key={i} style={{ fontWeight: 700, color: i === filled - 1 ? 'var(--accent)' : 'var(--text)' }}>{p.bits}</span>)}
        </span>
      </div>
    </div>
    <div role="group" aria-label="UTF-8 のバイト" style={{ display: 'grid', gap: '.4rem' }}>
      {packed.map((p, row) => <div key={row} style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
        {[...p.mark].map((bit, i) => <span key={`m${i}`} style={bitCell('mark')}>{bit}</span>)}
        {[...p.bits].map((bit, i) => <span key={i} style={bitCell(row < filled ? 'in' : 'open')}>{row < filled ? bit : ''}</span>)}
        <strong style={{ ...mono, marginLeft: '.5rem', fontSize: '1.05rem', visibility: row < filled ? undefined : 'hidden' }}>{hex(p.byte)}</strong>
      </div>)}
    </div>
    <Status tone={done ? 'ok' : undefined}>{status}</Status>
    <PlayerButtons player={player} />
    <Note>先頭のバイトの印（0、110、1110、11110）を見れば、何バイトで1文字かが分かります。10 で始まるのは、必ず続きのバイトです。</Note>
  </DemoCard>;
}

// The bytes as the reader cut them, each piece over the character it was taken for.
function Pieces({ pieces, tone, label }: { pieces: readonly Piece[]; tone: 'ok' | 'bad'; label: string }) {
  return <div role="group" aria-label={label} style={{ display: 'flex', flexWrap: 'wrap', gap: '.35rem' }}>
    {pieces.map((piece, at) => {
      const plain = piece.bytes.length === 1 && piece.bytes[0] < 0x80 && piece.letter !== '?';
      const color = plain ? '--line' : piece.letter === LOST || tone === 'bad' ? '--error' : '--success';
      return <span key={at} style={{ display: 'inline-grid', justifyItems: 'center', borderRadius: 7, border: `1.5px solid var(${color})`, background: `color-mix(in srgb, var(${color}) ${piece.letter === LOST ? 22 : 8}%, var(--bg))`, padding: '.15rem .35rem' }}>
        <small style={{ ...mono, fontSize: '.74rem', color: 'var(--muted)' }}>{piece.bytes.map(hex).join(' ')}</small>
        <strong style={{ fontSize: '1.15rem', lineHeight: 1.45 }}>{piece.letter}</strong>
      </span>;
    })}
  </div>;
}

const NAMES: Record<Encoding, string> = { 'utf-8': 'UTF-8', shift_jis: 'Shift_JIS' };
const ENCODINGS = (['utf-8', 'shift_jis'] as const).map(value => ({ value, label: NAMES[value] }));
const small: CSSProperties = { margin: 0, fontSize: '.85rem', fontWeight: 600, color: 'var(--muted)' };
function Mojibake() {
  const [text, setText] = useState<string>(TEXTS[0]);
  const [saved, setSaved] = useState<Encoding>('utf-8');
  const [read, setRead] = useState<Encoding>('shift_jis');
  const [over, setOver] = useState(false);
  const run = roundTrip(text, saved, read), lost = run.seen.filter(piece => piece.letter === LOST).length;
  const pick = <T,>(set: (value: T) => void) => (value: T) => { set(value); setOver(false); };
  const status = run.same ? `書いた側と読む側の約束が同じなので、${run.bytes.length} バイトは「${text}」に戻ります。`
    : !over ? `同じ ${run.bytes.length} バイトなのに、「${textOf(run.seen)}」と読まれました。バイトは1つも変わっていません。`
      : run.restored ? `運よく、どのバイトも何かの文字になっていたので、${NAMES[saved]} で読み直すと元に戻りました。`
        : `読めなかった ${lost} か所は「${read === 'utf-8' ? '�' : '?'}」として保存され、元のバイトが消えました。もう戻せません。`;
  return <DemoCard title="同じバイトを、違う約束で読む">
    <Segments label="文章" value={text} onChange={pick(setText)} options={TEXTS.map(value => ({ value, label: value }))} />
    <p style={small}>書いた側（保存した文字コード）</p>
    <Segments label="書いた側の文字コード" value={saved} onChange={pick(setSaved)} options={ENCODINGS} />
    <p style={small}>読む側（開いた文字コード）</p>
    <Segments label="読む側の文字コード" value={read} onChange={pick(setRead)} options={ENCODINGS} />
    <p style={small}>ファイルの中身（16進）と、読む側が見た文字</p>
    <Pieces pieces={run.seen} tone={run.same ? 'ok' : 'bad'} label="読む側が見た文字" />
    {over && <>
      <p style={small}>見えたまま保存した中身を、{NAMES[saved]} で開き直すと</p>
      <Pieces pieces={run.back} tone={run.restored ? 'ok' : 'bad'} label="開き直して見えた文字" />
    </>}
    <Status tone={run.same || (over && run.restored) ? 'ok' : 'warn'}>{status}</Status>
    <div className={f.row}>
      <button type="button" className={f.button} aria-pressed={over} disabled={run.same} onClick={() => setOver(!over)}>{over ? '保存する前に戻す' : '見えたまま上書き保存する'}</button>
    </div>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'utf8': Utf8,
  'mojibake': Mojibake,
};
