import { useRef, type KeyboardEvent, type Ref } from "react";
import styles from "./code-playground.module.css";

// A plain code editor: a textarea with line numbers that keeps the indentation, indents with Tab (Esc, then Tab, leaves it) and runs
// with Ctrl/⌘+Enter. Used by the code runners' page (code-playground.tsx) and the programming lessons (src/tools/programming).
// `rows` sizes it to its lines instead of the page's tall box.
export default function CodeEditor({ value, onChange, onRun, onFocus, indent, opensBlock, errorLine, label, rows, inputRef }: {
  value: string;
  onChange: (value: string) => void;
  onRun?: () => void;
  onFocus?: () => void;
  indent: string; // what Tab inserts
  opensBlock: RegExp; // a line ending like this indents the next one
  errorLine: number | null;
  label: string;
  rows?: number;
  inputRef?: Ref<HTMLTextAreaElement>;
}) {
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const tabLeaves = useRef(false);

  const type = (editor: HTMLTextAreaElement, text: string, from?: number, to?: number) => typeInto(editor, text, onChange, from, to);

  function keys(event: KeyboardEvent<HTMLTextAreaElement>) {
    const editor = event.currentTarget;
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) { event.preventDefault(); onRun?.(); return; }
    if (event.key === "Escape") { tabLeaves.current = true; return; }
    if (event.key === "Tab" && !tabLeaves.current) {
      event.preventDefault();
      const { selectionStart: start, selectionEnd: end, value } = editor;
      const lineStart = value.lastIndexOf("\n", start - 1) + 1;
      if (start === end && !event.shiftKey) { type(editor, indent); return; }
      // Several lines (or Shift+Tab): indent or unindent each whole line.
      // A selection that ends just after a line break does not take in the next line.
      const lineEnd = value.indexOf("\n", end > start && value[end - 1] === "\n" ? end - 1 : end);
      const stop = lineEnd === -1 ? value.length : lineEnd;
      const lines = value.slice(lineStart, stop).split("\n");
      const changed = lines.map(line => (event.shiftKey ? line.replace(new RegExp(`^( {1,${indent.length}}|\\t)`), "") : indent + line)).join("\n");
      type(editor, changed, lineStart, stop);
      editor.setSelectionRange(lineStart, lineStart + changed.length);
      return;
    }
    tabLeaves.current = false;
    if (event.key === "Enter" && !event.shiftKey && !event.altKey && !event.nativeEvent.isComposing) {
      // A new line keeps the indentation of the one before, one step more after a line that opens a block.
      const { selectionStart: start, value } = editor;
      const lineStart = value.lastIndexOf("\n", start - 1) + 1;
      const before = value.slice(lineStart, start);
      const current = /^[ \t]*/.exec(before)![0];
      event.preventDefault();
      type(editor, `\n${current}${opensBlock.test(before.trimEnd()) ? indent : ""}`);
    }
  }

  return <div className={styles.editor} data-compact={rows ? "" : undefined}>
    <div ref={gutterRef} className={styles.gutter} aria-hidden="true">
      {Array.from({ length: value.split("\n").length }, (_, i) => <div key={i} data-error={errorLine === i + 1 || undefined}>{i + 1}</div>)}
    </div>
    <textarea
      ref={inputRef}
      className={styles.code}
      value={value}
      rows={rows}
      onChange={event => onChange(event.target.value)}
      onKeyDown={keys}
      onFocus={onFocus}
      onScroll={event => { if (gutterRef.current) gutterRef.current.scrollTop = event.currentTarget.scrollTop; }}
      spellCheck={false}
      autoCapitalize="off"
      autoCorrect="off"
      autoComplete="off"
      wrap="off"
      aria-label={label}
    />
  </div>;
}

// Typing that keeps the browser's undo history: execCommand where it works, else a plain replacement.
export function typeInto(editor: HTMLTextAreaElement, text: string, onChange: (value: string) => void, from = editor.selectionStart, to = editor.selectionEnd) {
  editor.setSelectionRange(from, to);
  if (!document.execCommand("insertText", false, text)) {
    editor.setRangeText(text, from, to, "end");
    onChange(editor.value);
  }
}
