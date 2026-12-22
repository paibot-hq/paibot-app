// The runs of the OS basics demos (./basics.tsx): what an app's request does, step by step, and an app that writes a line through a buffer.

export type Act = 'add' | 'read' | 'forbidden' | 'direct';
export type Lane = 'app' | 'kernel' | 'disk';
export interface Stop { lane: Lane; mode: 'user' | 'kernel' | null; text: string; end?: 'ok' | 'bad' | 'stopped' }

export const ACTS: readonly { value: Act; label: string }[] = [
  { value: 'add', label: '足し算' },
  { value: 'read', label: '写真を読む' },
  { value: 'forbidden', label: '他人の写真を読む' },
  { value: 'direct', label: '直接書く' },
];

// `modes`: whether the CPU tells user mode from kernel mode. Without them there is no mode to show (null).
export function journey(act: Act, modes: boolean): Stop[] {
  const user = modes ? 'user' : null, kernel = modes ? 'kernel' : null;
  if (act === 'add') return [
    { lane: 'app', mode: user, text: 'アプリが「3＋4」の命令を出しました。' },
    { lane: 'app', mode: user, text: 'CPUがそのまま計算して 7。カーネルの出番はありません。', end: 'ok' },
  ];
  if (act === 'direct') return modes ? [
    { lane: 'app', mode: user, text: 'アプリが、ディスクに書き込む命令を自分で出しました。' },
    { lane: 'kernel', mode: kernel, text: 'CPUが命令を実行せずに断り、カーネルを呼び出しました。' },
    { lane: 'kernel', mode: kernel, text: 'カーネルがこのアプリを終わらせました。ディスクは無事です。', end: 'stopped' },
  ] : [
    { lane: 'app', mode: user, text: 'アプリが、ディスクに書き込む命令を自分で出しました。' },
    { lane: 'disk', mode: user, text: '止める人がいません。そこにあった別のアプリのデータが消えました。', end: 'bad' },
  ];
  const ask: Stop[] = [
    { lane: 'app', mode: user, text: '写真が欲しいアプリは、読む命令を出す代わりに「読んでください」と頼みます。' },
    { lane: 'kernel', mode: kernel, text: modes ? 'システムコールでカーネルへ。モードが切り替わりました。' : 'カーネルの処理へ移りました。ただし、モードの区別はありません。' },
  ];
  if (act === 'read') return [...ask,
    { lane: 'kernel', mode: kernel, text: 'カーネルが、このファイルを読んでよい人かを確かめます。よし。' },
    { lane: 'disk', mode: kernel, text: 'ディスクから読み出し、アプリのメモリへ写します。' },
    { lane: 'app', mode: user, text: modes ? 'ユーザーモードに戻り、アプリは続きから動きます。' : 'アプリは続きから動きます。頼んでくれるアプリなら、問題は起きません。', end: 'ok' },
  ];
  return modes ? [...ask,
    { lane: 'kernel', mode: kernel, text: 'カーネルが、このファイルを読んでよい人かを確かめます。だめ。' },
    { lane: 'app', mode: user, text: '「許可がありません」と返されました。写真には触れないまま、アプリは動き続けます。', end: 'stopped' },
  ] : [...ask,
    { lane: 'kernel', mode: kernel, text: 'カーネルは断りました。でもアプリは、頼むのをやめただけです。' },
    { lane: 'disk', mode: user, text: 'アプリが自分でディスクを読み、他人の写真を取り出しました。', end: 'bad' },
  ];
}

// An app writes TEXT one letter at a time. With a buffer of `size` letters it asks the kernel only when the buffer is full
// (size 1: every letter goes straight to the kernel). `last`: how many letters the last system call handed over.
export const TEXT = [...'きょうの売上は12345円でした'];
export interface Writer { written: number; saved: number; calls: number; last: number; state: 'running' | 'crashed' }
export const FRESH: Writer = { written: 0, saved: 0, calls: 0, last: 0, state: 'running' };
export const held = (w: Writer) => w.written - w.saved;
const done = (w: Writer) => w.state !== 'running';

export function put(w: Writer, size: number): Writer {
  if (done(w) || w.written >= TEXT.length) return w;
  const written = w.written + 1;
  return written - w.saved >= size ? { ...w, written, saved: written, calls: w.calls + 1, last: written - w.saved } : { ...w, written };
}
export const flush = (w: Writer): Writer => done(w) || held(w) === 0 ? w : { ...w, saved: w.written, calls: w.calls + 1, last: held(w) };
export const crash = (w: Writer): Writer => done(w) ? w : { ...w, state: 'crashed' };

// The system calls that writing `bytes` one by one takes with a buffer of `size`, what is left flushed at the end.
export const callsFor = (bytes: number, size: number) => Math.ceil(bytes / size);
