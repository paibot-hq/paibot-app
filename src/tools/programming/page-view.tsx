import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { OutputItem } from '../../lib/code-runner';
import { PageDocument, type PageAct, type ViewElement, type ViewNode } from '../../lib/mini-dom';
import styles from './programming.module.css';

type Shown = Extract<OutputItem, { kind: 'page' }>;

// The page a JavaScript lesson's code works on: its HTML to read, and the page itself, drawn from the document the code changes in its
// worker (lib/mini-dom.ts). Before the first run it shows the HTML as it is. What the visitor does goes to the worker, which answers
// with the page as it is then.
export default function PageView({ html, shown, running }: { html: string; shown: Shown | null; running: boolean }) {
  const first = useMemo(() => new PageDocument(html).view(), [html]);
  return <div className={styles.pageBox}>
    <details className={styles.pageSource}>
      <summary>このページのHTML</summary>
      <pre className={styles.answer} tabIndex={0}>{html}</pre>
    </details>
    <p className={styles.pageLabel}>画面{!shown && !running && <span>（実行すると動きます）</span>}</p>
    <div className={styles.page} data-programming="page" role="region" aria-label="画面">
      {(shown?.view ?? first).map((node, at) => <Draw key={typeof node === 'string' ? `t${at}` : node.key} node={node} shown={shown} />)}
    </div>
  </div>;
}

// Only these are drawn as themselves, with only these attributes; anything else is a plain span.
const TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'p', 'div', 'span', 'section', 'article', 'header', 'footer', 'main', 'ul', 'ol', 'li', 'strong', 'em', 'small', 'b', 'i', 'code', 'pre', 'label',
  'table', 'thead', 'tbody', 'tr', 'th', 'td', 'br', 'hr', 'button', 'option', 'dl', 'dt', 'dd']);
const TYPES = new Set(['text', 'number', 'range', 'search', 'checkbox', 'date', 'color']);
const LOOKS = new Set(['color', 'background', 'backgroundColor', 'width', 'height', 'maxWidth', 'fontSize', 'fontWeight', 'fontStyle', 'textAlign', 'textDecoration', 'opacity', 'padding', 'margin', 'border',
  'borderRadius', 'display', 'gap', 'transform', 'letterSpacing', 'lineHeight', 'visibility']);
const looks = (style: Record<string, string>) => Object.fromEntries(Object.entries(style).filter(([name, value]) => LOOKS.has(name) && !/url\(|expression/i.test(value))) as CSSProperties;

function Draw({ node, shown }: { node: ViewNode; shown: Shown | null }): ReactNode {
  if (typeof node === 'string') return node;
  const { tag, attrs } = node;
  const common = { className: attrs.class, style: looks(node.style), hidden: 'hidden' in attrs || undefined, title: attrs.title };
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return <Field node={node} shown={shown} common={common} />;
  const Tag = (TAGS.has(tag) ? tag : 'span') as 'span';
  const more = tag === 'button' ? { type: 'button', disabled: 'disabled' in attrs || undefined } : tag === 'option' ? { value: attrs.value } : {};
  // A click on what is inside another element is sent once, from the innermost; the worker's page passes it on upwards.
  const press = tag === 'option' ? undefined : (event: { stopPropagation: () => void }) => { event.stopPropagation(); shown?.page.send({ type: 'click', at: node.key }); };
  const props = { ...common, ...more, onClick: press };
  if (tag === 'br' || tag === 'hr') return <Tag {...common} />;
  return <Tag {...props}>{node.children.map((child, at) => <Draw key={typeof child === 'string' ? `t${at}` : child.key} node={child} shown={shown} />)}</Tag>;
}

// A field keeps what is being typed itself; the worker's word for its value counts once it has taken in all that was typed.
function Field({ node, shown, common }: { node: ViewElement; shown: Shown | null; common: object }) {
  const [value, setValue] = useState(node.value ?? '');
  // How far what was typed has been sent. A ref and not a state: the answer to one letter may be taken in just after the next was typed,
  // and must not put the field back to what it was before it.
  const sent = useRef(0);
  const seen = shown?.seen ?? 0;
  // A new run's page counts from nothing again.
  const page = shown?.page;
  useEffect(() => { sent.current = 0; }, [page]);
  useEffect(() => { if (seen >= sent.current) setValue(node.value ?? ''); }, [seen, page, node.value]);
  const send = (act: PageAct) => { if (shown) sent.current = shown.page.send(act); };
  const { attrs, key } = node;
  const label = attrs['aria-label'] ?? attrs.placeholder ?? '入力';
  if (attrs.type === 'checkbox') return <input {...common} type="checkbox" checked={node.checked ?? false} disabled={'disabled' in attrs} aria-label={label} onChange={() => send({ type: 'click', at: key })} onClick={event => event.stopPropagation()} />;
  const props = {
    ...common, value, disabled: 'disabled' in attrs, 'aria-label': label, placeholder: attrs.placeholder,
    onClick: (event: { stopPropagation: () => void }) => event.stopPropagation(),
    onChange: (event: { target: { value: string } }) => { setValue(event.target.value); send({ type: 'input', at: key, value: event.target.value }); },
    onKeyDown: (event: { key: string; nativeEvent: { isComposing: boolean } }) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) send({ type: 'key', at: key, value: 'Enter' }); },
  };
  if (node.tag === 'textarea') return <textarea {...props} rows={Number(attrs.rows) || 3} />;
  if (node.tag === 'select') return <select {...props}>{node.children.map((child, at) => typeof child === 'string' ? null : <Draw key={at} node={child} shown={shown} />)}</select>;
  return <input {...props} type={TYPES.has(attrs.type) ? attrs.type : 'text'} min={attrs.min} max={attrs.max} step={attrs.step} autoComplete="off" />;
}
