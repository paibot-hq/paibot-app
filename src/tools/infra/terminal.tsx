import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link } from '../../i18n/navigation';
import { markPracticeDone } from '../../lib/practice-progress';
import type { Lab } from './lab-types';
import type { LabRun } from './lab';
import type { Screen, Shell } from './shell/shell';
import { pieces, screenPieces, TermBuffer, type Piece, type Style } from './term-buffer';
import styles from './terminal.module.css';

// A terminal on the practice computers (./shell), with the tasks of a lab above it. Everything runs in this page: nothing typed is
// sent anywhere, and closing the page forgets it. The shell is loaded when the terminal is first opened.

type Ask = { prompt: string; secret: boolean; shell: Shell | null; resolve: (line: string | null) => void; reject: (error: unknown) => void };
interface View { lines: Piece[][]; screen: { lines: Piece[][]; cursor?: [number, number] } | null; asking: { prompt: Piece[]; secret: boolean; tmux: boolean } | null }

const ROWS = 18;
const COLOUR: Record<string, string> = { black: 'c0', red: 'c1', green: 'c2', yellow: 'c3', blue: 'c4', magenta: 'c5', cyan: 'c6', white: 'c7' };
const cls = (style: Style | null) => style && [style.fg && styles[COLOUR[style.fg]], style.bg && styles[`b${COLOUR[style.bg]}`], style.bold && styles.bold, style.dim && styles.dim, style.underline && styles.underline, style.reverse && styles.reverse].filter(Boolean).join(' ');
const Text = ({ line }: { line: readonly Piece[] }) => line.map((piece, at) => piece.style ? <span key={at} className={cls(piece.style) || undefined}>{piece.text}</span> : piece.text);

export default function LabTerminal({ lab, mark }: { lab: Lab; mark?: { book: string; key: string } }) {
  const [phase, setPhase] = useState<'closed' | 'loading' | 'open' | 'ended' | 'failed'>('closed');
  const [round, setRound] = useState(0);
  const [at, setAt] = useState(0);
  const start = () => { setPhase('loading'); setAt(0); setRound(n => n + 1); };
  const finished = useCallback((next: number) => {
    setAt(next);
    if (mark && next >= lab.tasks.length) markPracticeDone(mark.book, mark.key);
  }, [lab, mark?.book, mark?.key]);
  const open = phase === 'open' || phase === 'loading' || phase === 'ended';
  return <section className={styles.card} aria-label={lab.title} data-lab>
    <header className={styles.head}>
      <span className={styles.badge}>打ってみよう</span>
      <h3>{lab.title}</h3>
    </header>
    {lab.intro && <p className={styles.intro}><Code text={lab.intro} /></p>}
    <Tasks lab={lab} at={at} open={open} />
    {!open && <button type="button" className={styles.open} onClick={start}>
      <span aria-hidden="true" className={styles.mark}>$ _</span>{phase === 'failed' ? 'もう一度開く' : '端末を開く'}
    </button>}
    {phase === 'failed' && <p role="alert" className={styles.note}>端末を読み込めませんでした。通信を確かめて、もう一度開いてください。</p>}
    {open && <Terminal key={round} lab={lab} onTask={finished} onOpen={() => setPhase('open')} onEnd={() => setPhase('ended')} onFail={() => setPhase('failed')} onReset={start} ended={phase === 'ended'} />}
    <p className={styles.note}>
      {lab.cluster ? <Code text={CLUSTERS[lab.cluster === true ? 'plain' : lab.cluster]} /> : <>このページの中だけで動く練習用の{lab.machine === 'server01' ? 'AlmaLinux 9' : 'Ubuntu 24.04'}のまねです。何を消しても大丈夫です。本物の小さなLinuxは<Link href="/linux">Linuxターミナル</Link>で動かせます。</>}
    </p>
  </section>;
}

// What stands behind a lab's terminal.
const CLUSTERS = {
  plain: 'このページの中だけで動く、練習用のクラスタのまねです（ノード3台）。何を消しても大丈夫です。',
  nodes: 'このページの中だけで動く、練習用のクラスタのまねです。ノードの3台（`cp01`、`node01`、`node02`）には `ssh cp01` のように入れて、`sudo` も使えます。何を壊しても大丈夫です。',
  bare: 'このページの中だけで動く、練習用のコンピューターのまねです。Kubernetes をまだ入れていない3台（`cp01`、`node01`、`node02`）があり、`ssh cp01` のように入れて、`sudo` も使えます。何を壊しても大丈夫です。',
  old: 'このページの中だけで動く、練習用のクラスタのまねです（v1.36）。ノードの3台（`cp01`、`node01`、`node02`）には `ssh cp01` のように入れて、`sudo` も使えます。何を壊しても大丈夫です。',
};
// `code` in running text.
export function Code({ text }: { text: string }) {
  return text.split(/`([^`]+)`/).map((part, at): ReactNode => at % 2 ? <code key={at}>{part}</code> : part);
}

function Tasks({ lab, at, open }: { lab: Lab; at: number; open: boolean }) {
  const [shown, setShown] = useState<{ task: number; level: number }>({ task: 0, level: 0 });
  const level = shown.task === at ? shown.level : 0;
  if (!lab.tasks.length) return null;
  const answer = (task: Lab['tasks'][number]) => (Array.isArray(task.answer) ? task.answer : [task.answer]).map(line => typeof line === 'string' ? { run: line, type: undefined } : line);
  return <div className={styles.tasks}>
    <ol>
      {lab.tasks.map((task, index) => {
        const state = index < at ? 'done' : index === at ? 'now' : 'next';
        return <li key={index} data-state={state} aria-current={state === 'now' ? 'step' : undefined}>
          <span className={styles.number} aria-hidden="true">{state === 'done' ? '✓' : index + 1}</span>
          <div>
            <p className={styles.ask}><Code text={task.ask} />{state === 'done' && <span className={styles.hidden}>（できました）</span>}</p>
            {state === 'done' && <p className={styles.done}><Code text={task.done} /></p>}
            {state === 'now' && open && <div className={styles.help}>
              {level >= 1 && <p className={styles.hint}><b>ヒント</b><Code text={task.hint} /></p>}
              {level >= 2 && <div className={styles.answer}><b>答えの例</b><pre>{answer(task).map(line => `${line.run}${line.type?.length ? `\n${line.type.map(typed => `  → ${typed.replace(/\n/g, '⏎')}`).join('\n')}` : ''}`).join('\n')}</pre></div>}
              {level < 2 && <button type="button" onClick={() => setShown({ task: at, level: level + 1 })}>{level === 0 ? 'ヒントを見る' : '答えの例を見る'}</button>}
            </div>}
          </div>
        </li>;
      })}
    </ol>
    <p className={styles.progress} aria-live="polite">{at >= lab.tasks.length ? '全部できました。端末はこのまま自由に使えます。' : open ? `${at} / ${lab.tasks.length} できました` : ''}</p>
  </div>;
}

// The screen itself. `onOpen` hands over the run, for a page that looks at the computers itself (containers/exam/cka.tsx).
export function Terminal({ lab, onTask, onOpen, onEnd, onFail, onReset, ended }: {
  lab: Lab; onTask: (next: number) => void; onOpen: (run: LabRun) => void; onEnd: () => void; onFail: () => void; onReset: () => void; ended: boolean;
}) {
  const [view, setView] = useState<View>({ lines: [], screen: null, asking: null });
  const [line, setLine] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const live = useRef<{ run: LabRun | null; buffer: TermBuffer; ask: Ask | null; app: Screen | null; leave: (() => void) | null; back: number; draft: string; complete: typeof import('./shell/complete').complete | null; killed: ((signal: number) => Error) | null; columns: number; prefix: boolean; ahead: string[] }>(
    { run: null, buffer: new TermBuffer(), ask: null, app: null, leave: null, back: 0, draft: '', complete: null, killed: null, columns: 80, prefix: false, ahead: [] });
  const drawing = useRef(0);
  const label = useId();

  const draw = useCallback(() => {
    if (drawing.current) return;
    drawing.current = requestAnimationFrame(() => {
      drawing.current = 0;
      const { buffer, ask, app, columns } = live.current;
      const prompt = new TermBuffer();
      if (ask) prompt.write(ask.prompt);
      const lines = buffer.lines.map(pieces);
      const shown = app?.view(ROWS, columns);
      setView({
        // The unfinished last line stands before what is typed.
        lines: lines.slice(0, -1).concat(ask ? prompt.lines.slice(0, -1).map((cells, i) => i === 0 ? [...lines.at(-1)!, ...pieces(cells)] : pieces(cells)) : [lines.at(-1)!]),
        screen: shown ? { lines: shown.lines.map(screenPieces), cursor: shown.cursor } : null,
        asking: ask ? { prompt: prompt.lines.length > 1 ? pieces(prompt.lines.at(-1)!) : [...lines.at(-1)!, ...pieces(prompt.lines[0])], secret: ask.secret, tmux: Boolean(ask.shell?.root().detach) } : null,
      });
    });
  }, []);

  useEffect(() => {
    let alive = true;
    const state = live.current;
    const width = probe.current && box.current ? Math.floor((box.current.clientWidth - 24) / (probe.current.getBoundingClientRect().width / 10 || 8)) : 80;
    state.columns = Math.max(48, Math.min(80, width));
    let timer: ReturnType<typeof setInterval> | undefined;
    void (async () => {
      let modules;
      try { modules = await Promise.all([import('./lab'), import('./shell/shell'), import('./shell/complete')]); } catch { if (alive) onFail(); return; }
      const [{ openLab }, { Killed }, { complete }] = modules;
      if (!alive) return;
      state.complete = complete; state.killed = signal => new Killed(signal);
      let captured = '';
      const run = await openLab(lab, {
        columns: state.columns,
        write(text) { captured += text; state.buffer.write(text); draw(); },
        ask: (prompt, options) => new Promise((resolve, reject) => { state.ask = { prompt, secret: Boolean(options?.secret), shell: options?.command ?? null, resolve, reject }; state.back = 0; draw(); if (state.ahead.length && !options?.secret) submit(state.ahead.shift()!); }),
        screen: app => new Promise(resolve => { state.app = app; state.leave = resolve; draw(); }),
        clear() { state.buffer.lines = [[]]; state.buffer.col = 0; draw(); },
        before(_, shell) { captured = ''; run.before(shell, state.columns); },
        async after(typed, shell) { if (await run.after(typed, shell, captured) && alive) onTask(run.at); },
      });
      if (!alive) return;
      state.run = run;
      onOpen(run);
      timer = setInterval(() => { if (document.visibilityState === 'visible') void run.world.advance(1000).then(() => { if (state.app?.live) draw(); }); }, 1000);
      input.current?.focus({ preventScroll: true });
      try { await run.sh.interact(); } catch (error) { console.error(error); }
      if (alive) { state.ask = null; draw(); onEnd(); }
    })();
    return () => { alive = false; clearInterval(timer); cancelAnimationFrame(drawing.current); drawing.current = 0; };
  }, [lab]);

  useLayoutEffect(() => { const el = box.current; if (el) el.scrollTop = el.scrollHeight; }, [view]);

  const submit = (text: string) => {
    const state = live.current;
    const { ask } = state;
    if (!ask) return;
    state.ask = null;
    state.buffer.write(`${ask.prompt}${ask.secret ? '' : text}\n`);
    setLine('');
    ask.resolve(text);
    draw();
  };
  // Ctrl+b d in tmux: the shell inside goes on, and what was being typed there is dropped.
  const leaveTmux = () => {
    const state = live.current, inner = state.ask?.shell?.root();
    state.prefix = false;
    if (!inner?.detach) return;
    state.ask = null;
    setLine('');
    inner.detach();
    draw();
  };
  const press = (key: string): boolean => {
    const state = live.current;
    if (state.prefix && !state.app) { if (key === 'd') { leaveTmux(); return true; } state.prefix = false; }
    if (state.app) {
      state.app.key(key);
      if (state.app.done) { state.app = null; const { leave } = state; state.leave = null; leave?.(); }
      draw();
      return true;
    }
    const { ask, run } = state;
    if (key === 'C-c' || key === 'C-z' || key === 'C-\\') {
      state.ahead = [];
      if (ask) {
        if (key === 'C-z') return true;
        state.ask = null;
        state.buffer.write(`${ask.prompt}${ask.secret ? '' : line}^C\n`);
        setLine('');
        ask.reject(state.killed!(2));
        draw();
      } else run?.sh.key(key === 'C-z' ? 20 : key === 'C-c' ? 2 : 3);
      return true;
    }
    // Typed while a command still runs: it waits for the next prompt, as on a real terminal.
    if (!ask) { if (key === 'Enter' && run) { state.ahead.push(line); setLine(''); } return key.length > 1; }
    const history = ask.shell?.history ?? [];
    switch (key) {
      case 'Enter': submit(line); return true;
      case 'C-d': if (line === '') { state.ask = null; state.buffer.write(ask.prompt); ask.resolve(null); draw(); } return true;
      case 'C-l': state.buffer.lines = [[]]; state.buffer.col = 0; draw(); return true;
      case 'C-u': setLine(''); return true;
      case 'C-b': if (!ask.shell?.root().detach) return false; state.prefix = true; return true;
      case 'C-a': input.current?.setSelectionRange(0, 0); return true;
      case 'C-e': input.current?.setSelectionRange(line.length, line.length); return true;
      case 'C-k': setLine(line.slice(0, input.current?.selectionStart ?? line.length)); return true;
      case 'Up': case 'Down': {
        if (!ask.shell) return true;
        const next = Math.max(0, Math.min(history.length, state.back + (key === 'Up' ? 1 : -1)));
        if (state.back === 0) state.draft = line;
        state.back = next;
        setLine(next === 0 ? state.draft : history[history.length - next].replace(/\n/g, '; '));
        return true;
      }
      case 'Tab': {
        if (!ask.shell || !state.complete) return true;
        const { line: longer, choices } = state.complete(ask.shell, line);
        if (choices.length && longer === line) { state.buffer.write(`${ask.prompt}${line}\n${columnsOf(choices, state.columns)}\n`); draw(); }
        setLine(longer);
        return true;
      }
    }
    return false;
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.metaKey || event.altKey) return;
    const names: Record<string, string> = { Escape: 'Esc', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Enter: 'Enter', Tab: 'Tab', Backspace: 'Backspace', Delete: 'Delete', PageUp: 'PageUp', PageDown: 'PageDown', Home: 'Home', End: 'End' };
    const { app } = live.current;
    let key = names[event.key];
    if (event.ctrlKey) {
      if (event.key.length !== 1) return;
      key = `C-${event.key.toLowerCase()}`;
      // Copying a selection stays copying.
      if (key === 'C-c' && window.getSelection()?.toString()) return;
      if (!app && !['C-c', 'C-z', 'C-d', 'C-l', 'C-u', 'C-a', 'C-e', 'C-k', 'C-b', 'C-\\'].includes(key)) return;
      if (key === 'C-v') return;
    }
    if (!key) { if ((app || live.current.prefix) && event.key.length === 1) { if (!app && event.key !== 'd') { live.current.prefix = false; return; } event.preventDefault(); press(event.key); } return; }
    // Shift+Tab leaves the terminal, so that a keyboard is never caught in it.
    if (key === 'Tab' && event.shiftKey) return;
    if (!app && ['Left', 'Right', 'Backspace', 'Delete', 'Home', 'End', 'PageUp', 'PageDown', 'Esc'].includes(key)) return;
    event.preventDefault();
    press(key);
  };
  const type = (text: string) => {
    const el = input.current;
    if (live.current.app) { for (const c of text) press(c); el?.focus({ preventScroll: true }); return; }
    const from = el?.selectionStart ?? line.length, to = el?.selectionEnd ?? line.length;
    setLine(line.slice(0, from) + text + line.slice(to));
    el?.focus({ preventScroll: true });
    requestAnimationFrame(() => el?.setSelectionRange(from + text.length, from + text.length));
  };
  const skip = async (seconds: number) => {
    const { run } = live.current;
    // In steps, so that what one minute starts is there for the next.
    for (let left = seconds; left > 0; left -= 60) await run?.world.advance(Math.min(60, left) * 1000);
    draw(); input.current?.focus({ preventScroll: true });
  };
  const keys: [string, () => void][] = view.screen
    ? [['Esc', () => press('Esc')], ['Enter', () => press('Enter')], ['←', () => press('Left')], ['↓', () => press('Down')], ['↑', () => press('Up')], ['→', () => press('Right')], [':', () => type(':')], ['/', () => type('/')], ['Ctrl+C', () => press('C-c')]]
    : [['Tab', () => press('Tab')], ['↑', () => press('Up')], ['↓', () => press('Down')], ['Ctrl+C', () => press('C-c')], ['Ctrl+Z', () => press('C-z')], ['Ctrl+D', () => press('C-d')], ...(view.asking?.tmux ? [['Ctrl+B D', leaveTmux] as [string, () => void]] : []), ...['|', '>', '/', '~', '-', '*', '$', '"', "'", '&'].map((c): [string, () => void] => [c, () => type(c)])];

  return <div className={styles.terminal}>
    <div ref={box} className={styles.screen} onClick={() => { if (!window.getSelection()?.toString()) input.current?.focus({ preventScroll: true }); }}>
      <span ref={probe} className={styles.probe} aria-hidden="true">0000000000</span>
      {view.screen
        ? <pre className={styles.full}>{view.screen.lines.map((cells, row) => <div key={row}>{view.screen!.cursor?.[0] === row ? <Cursor line={cells} at={view.screen!.cursor[1]} /> : <Text line={cells} />}{'\n'}</div>)}</pre>
        : <pre className={styles.out} role="log" aria-label="端末の表示">{view.lines.map((cells, row) => <div key={row}><Text line={cells} />{'\n'}</div>)}</pre>}
      <form className={view.screen || !view.asking ? styles.behind : styles.line} onSubmit={event => { event.preventDefault(); if (!live.current.app) press('Enter'); }}>
        <label htmlFor={label} className={styles.prompt}>{view.asking ? <Text line={view.asking.prompt} /> : <span className={styles.hidden}>キー入力</span>}</label>
        <input id={label} ref={input} type="text" value={view.screen ? '' : line} data-secret={view.asking?.secret || undefined} disabled={ended}
          autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="send" aria-label={view.asking ? 'コマンド' : 'キー入力'}
          onKeyDown={onKeyDown}
          onChange={event => { const { value } = event.target; if (live.current.app) { if (!(event.nativeEvent as InputEvent).isComposing) for (const c of value) press(c); } else if (live.current.prefix && value === `${line}d`) leaveTmux(); else setLine(value); }}
          onPaste={event => {
            const text = event.clipboardData.getData('text');
            if (!text.includes('\n') || live.current.app) return;
            // Several pasted lines are typed one after another.
            event.preventDefault();
            void (async () => {
              const parts = text.replace(/\r/g, '').split('\n');
              for (const [i, part] of parts.entries()) {
                if (i === parts.length - 1) { setLine(part); return; }
                for (let n = 0; n < 100 && !live.current.ask; n++) await new Promise(resolve => setTimeout(resolve, 20));
                submit((i === 0 ? line : '') + part);
              }
            })();
          }} />
      </form>
      {ended && <p className={styles.over}>端末を閉じました。</p>}
      {!view.lines.length && !view.asking && !view.screen && !ended && <p className={styles.loading}>端末を用意しています…</p>}
    </div>
    <div className={styles.keys} role="group" aria-label="キーボードにないキー">
      {keys.map(([name, act]) => <button key={name} type="button" onPointerDown={event => event.preventDefault()} onClick={act}>{name}</button>)}
    </div>
    <div className={styles.actions}>
      {lab.clock && <>
        <button type="button" onClick={() => void skip(60)}>時計を1分進める</button>
        <button type="button" onClick={() => void skip(3600)}>1時間進める</button>
      </>}
      <button type="button" onClick={onReset}>最初からやり直す</button>
    </div>
  </div>;
}

function Cursor({ line, at }: { line: readonly Piece[]; at: number }) {
  const cells = line.flatMap(piece => [...piece.text].map(ch => ({ ch, style: piece.style })));
  while (cells.length <= at) cells.push({ ch: ' ', style: null });
  return cells.map((cell, i) => i === at ? <span key={i} className={styles.cursor}>{cell.ch}</span> : cell.style ? <span key={i} className={cls(cell.style) || undefined}>{cell.ch}</span> : cell.ch);
}

function columnsOf(names: string[], width: number): string {
  const wide = Math.max(...names.map(name => name.length)) + 2, per = Math.max(1, Math.floor(width / wide)), rows = Math.ceil(names.length / per);
  return Array.from({ length: rows }, (_, row) => names.filter((_, i) => i % rows === row).map(name => name.padEnd(wide)).join('').trimEnd()).join('\n');
}
