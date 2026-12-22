import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { markPracticeDone } from '../../../lib/practice-progress';
import { pieces, TermBuffer } from '../term-buffer';
import { Code } from '../terminal';
import shared from '../terminal.module.css';
import type { NetRun } from './lab';
import type { NetLab } from './lab-types';
import type { Topology } from './device';
import NetMap from './map';
import styles from './console.module.css';

// A lab on the practice network (./net.ts): a drawing of it, the tasks, and the consoles of its devices. Everything runs in this page;
// the devices are loaded when the lab is first opened.
export default function NetConsole({ lab, topologies, mark }: { lab: NetLab; topologies?: Record<string, Topology>; mark?: { book: string; key: string } }) {
  const [phase, setPhase] = useState<'closed' | 'loading' | 'open' | 'failed'>('closed');
  const [round, setRound] = useState(0);
  const [at, setAt] = useState(0);
  const [run, setRun] = useState<NetRun | null>(null);
  const [device, setDevice] = useState('');
  const [beat, setBeat] = useState(0);
  const topology = typeof lab.topology === 'string' ? topologies![lab.topology] : lab.topology;
  const start = async () => {
    setPhase('loading'); setAt(0);
    try {
      const { openLab } = await import('./lab');
      const made = openLab(lab, topologies).run;
      setRun(made); setDevice(lab.start ?? made.names[0]); setRound(n => n + 1); setPhase('open');
    } catch (error) { console.error(error); setPhase('failed'); }
  };
  const typed = useCallback((next: number) => { setBeat(n => n + 1); setAt(next); if (mark && next >= lab.tasks.length) markPracticeDone(mark.book, mark.key); }, [lab, mark?.book, mark?.key]);
  const open = phase === 'open' && run !== null;
  return <section className={shared.card} aria-label={lab.title} data-lab data-net>
    <header className={shared.head}><span className={shared.badge}>つないでみよう</span><h3>{lab.title}</h3></header>
    {lab.intro && <p className={shared.intro}><Code text={lab.intro} /></p>}
    <NetMap topology={topology} net={open ? run.net : null} chosen={open ? device : null} onChoose={open ? setDevice : undefined} beat={beat} />
    <Tasks key={round} lab={lab} at={at} open={open} />
    {!open && <button type="button" className={shared.open} onClick={() => void start()} disabled={phase === 'loading'}><span aria-hidden="true" className={shared.mark}>R1&gt;</span>{phase === 'loading' ? '用意しています…' : phase === 'failed' ? 'もう一度開く' : '機器の画面を開く'}</button>}
    {phase === 'failed' && <p role="alert" className={shared.note}>機器の画面を読み込めませんでした。通信を確かめて、もう一度開いてください。</p>}
    {open && <>
      <div className={styles.tabs} role="tablist" aria-label="機器">{run.names.map(name => <button key={name} type="button" role="tab" aria-selected={name === device} onClick={() => setDevice(name)}>{topology.devices[name].label ?? name}</button>)}</div>
      {run.names.map(name => <Screen key={`${round} ${name}`} run={run} name={name} shown={name === device} onTyped={typed} />)}
      <div className={shared.actions}><button type="button" onClick={() => void start()}>最初からやり直す</button></div>
    </>}
    <p className={shared.note}>このページの中だけで動く、練習用のルーター・スイッチ・パソコンです。どこにもつながらないので、何を設定しても大丈夫です。命令の書き方と表示は IOS XE にならっていますが、本物のソフトウェアではなく、使えない命令もあります。</p>
  </section>;
}

function Tasks({ lab, at, open }: { lab: NetLab; at: number; open: boolean }) {
  const [shown, setShown] = useState({ task: 0, level: 0 });
  const level = shown.task === at ? shown.level : 0;
  if (!lab.tasks.length) return null;
  return <div className={shared.tasks}>
    <ol>{lab.tasks.map((task, index) => {
      const state = index < at ? 'done' : index === at ? 'now' : 'next';
      return <li key={index} data-state={state} aria-current={state === 'now' ? 'step' : undefined}>
        <span className={shared.number} aria-hidden="true">{state === 'done' ? '✓' : index + 1}</span>
        <div>
          <p className={shared.ask}><Code text={task.ask} />{state === 'done' && <span className={shared.hidden}>（できました）</span>}</p>
          {state === 'done' && <p className={shared.done}><Code text={task.done} /></p>}
          {state === 'now' && open && <div className={shared.help}>
            {level >= 1 && <p className={shared.hint}><b>ヒント</b><Code text={task.hint} /></p>}
            {level >= 2 && <div className={shared.answer}><b>答えの例</b>{task.answer.map(([name, ...lines], n) => <pre key={n}>{`［${name}］\n${lines.map(line => line.startsWith('> ') ? `  → ${line.slice(2) || '（そのまま Enter）'}` : line).join('\n')}`}</pre>)}</div>}
            {level < 2 && <button type="button" onClick={() => setShown({ task: at, level: level + 1 })}>{level === 0 ? 'ヒントを見る' : '答えの例を見る'}</button>}
          </div>}
        </div>
      </li>;
    })}</ol>
    <p className={shared.progress} aria-live="polite">{at >= lab.tasks.length ? '全部できました。機器はこのまま自由に使えます。' : open ? `${at} / ${lab.tasks.length} できました` : ''}</p>
  </div>;
}

// One device's screen. All of them stay, so that each is found as it was left.
function Screen({ run, name, shown, onTyped }: { run: NetRun; name: string; shown: boolean; onTyped: (next: number) => void }) {
  const [, redraw] = useState(0);
  const [line, setLine] = useState('');
  const buffer = useRef<TermBuffer | null>(null);
  const back = useRef({ at: 0, draft: '' });
  const box = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null);
  const label = useId();
  const session = run.console(name);
  buffer.current ??= new TermBuffer();
  const host = () => session.top.kind === 'host';
  useEffect(() => { if (shown) input.current?.focus({ preventScroll: true }); }, [shown]);
  useLayoutEffect(() => { const el = box.current; if (el) el.scrollTop = el.scrollHeight; });
  const draw = () => redraw(n => n + 1);
  const enter = (text: string) => {
    buffer.current!.write(`${session.prompt}${session.secret ? '' : text}\n`);
    const { out } = run.type(name, text);
    buffer.current!.write(out);
    back.current = { at: 0, draft: '' };
    setLine(''); draw(); onTyped(run.at);
  };
  const help = (text: string) => { buffer.current!.write(`${session.prompt}${text}?\n${session.help(text)}`); setLine(text); draw(); };
  const change = (value: string) => { if (value.endsWith('?') && value.length > line.length && !session.pending && !host()) help(value.slice(0, -1)); else setLine(value); };
  const press = (key: string) => {
    if (key === 'Enter') enter(line);
    else if (key === 'Tab') setLine(session.complete(line));
    else if (key === '?') { if (session.pending || host()) change(`${line}?`); else help(line); }
    else if (key === 'C-c' || key === 'C-z') { buffer.current!.write(`${session.prompt}${line}${key === 'C-c' ? '^C' : '^Z'}\n${session.key(key)}`); setLine(''); draw(); onTyped(run.at); }
    else if (key === 'C-l') { buffer.current = new TermBuffer(); draw(); }
    else if (key === 'Up' || key === 'Down') {
      const { history } = session, to = Math.max(0, Math.min(history.length, back.current.at + (key === 'Up' ? 1 : -1)));
      if (back.current.at === 0) back.current.draft = line;
      back.current.at = to;
      setLine(to === 0 ? back.current.draft : history[history.length - to]);
    }
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.metaKey || event.altKey) return;
    let key = ({ ArrowUp: 'Up', ArrowDown: 'Down', Enter: 'Enter', Tab: 'Tab' } as Record<string, string>)[event.key];
    if (event.ctrlKey) { key = `C-${event.key.toLowerCase()}`; if (!['C-c', 'C-z', 'C-l'].includes(key) || (key === 'C-c' && window.getSelection()?.toString())) return; }
    // Shift+Tab leaves the screen, so that a keyboard is never caught in it.
    if (!key || (key === 'Tab' && event.shiftKey)) return;
    event.preventDefault(); press(key);
  };
  const type = (text: string) => { const el = input.current, from = el?.selectionStart ?? line.length, to = el?.selectionEnd ?? line.length; setLine(line.slice(0, from) + text + line.slice(to)); el?.focus({ preventScroll: true }); };
  const rows = buffer.current.lines, first = rows.length === 1 && !rows[0].length;
  return <div className={shared.terminal} hidden={!shown}>
    <div ref={box} className={`${shared.screen} ${styles.screen}`} onClick={() => { if (!window.getSelection()?.toString()) input.current?.focus({ preventScroll: true }); }}>
      {!first && <pre className={shared.out} role="log" aria-label={`${name}の表示`}>{rows.slice(0, -1).map((cells, n) => <div key={n}>{pieces(cells).map(piece => piece.text).join('')}{'\n'}</div>)}</pre>}
      <form className={shared.line} onSubmit={event => { event.preventDefault(); enter(line); }}>
        <label htmlFor={label} className={shared.prompt}>{session.prompt}</label>
        <input id={label} ref={input} type="text" value={line} data-secret={session.secret || undefined} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="send" aria-label={`${name}のコマンド`} onKeyDown={onKeyDown} onChange={event => change(event.target.value)}
          onPaste={event => { const text = event.clipboardData.getData('text'); if (!text.includes('\n')) return; event.preventDefault(); const parts = text.replace(/\r/g, '').split('\n'); parts.slice(0, -1).forEach((part, n) => enter((n === 0 ? line : '') + part)); setLine(parts.at(-1)!); }} />
      </form>
    </div>
    <div className={shared.keys} role="group" aria-label="よく使うキー">
      {([['Tab', () => press('Tab')], ...(host() ? [] : [['?', () => press('?')]]), ['↑', () => press('Up')], ['↓', () => press('Down')], ...(host() ? [] : [['Ctrl+Z', () => press('C-z')]]), ['Ctrl+C', () => press('C-c')], ...['.', '/', '|', '-', ':', ...(host() ? ['@'] : [])].map(ch => [ch, () => type(ch)])] as [string, () => void][]).map(([text, act]) => <button key={text} type="button" onPointerDown={event => event.preventDefault()} onClick={act}>{text}</button>)}
    </div>
  </div>;
}
