import { useEffect, useRef, useState } from 'react';
import { initWidgets } from './widgets';
import type { ArticleLocale } from './types';

const savedKey = 'paibot-saved';

export function useSavedArticles() {
  const [saved, setSaved] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState(false);
  useEffect(() => {
    try {
      const value: unknown = JSON.parse(localStorage.getItem(savedKey) || '[]');
      if (Array.isArray(value)) setSaved(value.filter((id): id is string => typeof id === 'string'));
    } catch {
      setStorageError(true);
    }
    setReady(true);
  }, []);

  function toggle(id: string) {
    const next = saved.includes(id) ? saved.filter(item => item !== id) : [...saved, id];
    try {
      localStorage.setItem(savedKey, JSON.stringify(next));
      setSaved(next);
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }

  return { saved, ready, storageError, toggle };
}

function selectTab(tab: HTMLButtonElement) {
  const group = tab.closest('[data-tabs]');
  group?.querySelectorAll<HTMLButtonElement>('.code-tab').forEach(button => {
    const selected = button === tab;
    button.tabIndex = selected ? 0 : -1;
    button.setAttribute('aria-selected', String(selected));
    const panel = document.getElementById(button.getAttribute('aria-controls') || '');
    if (panel) panel.hidden = !selected;
  });
}

export function ArticleBody({ html, locale }: { html: string; locale: ArticleLocale }) {
  const body = useRef<HTMLDivElement>(null);
  const [copyResult, setCopyResult] = useState('');
  const japanese = locale === 'ja';
  useEffect(() => {
    const root = body.current;
    if (!root) return;
    initWidgets(root, locale);
    let remembered: string | null = null;
    try { remembered = localStorage.getItem('paibot-code-tab'); } catch { /* The first tab remains selected. */ }
    if (remembered) root.querySelectorAll<HTMLButtonElement>('.code-tab').forEach(tab => {
      if (tab.dataset.tab === remembered) selectTab(tab);
    });
  }, [html, locale]);

  function changeTab(tab: HTMLButtonElement) {
    body.current?.querySelectorAll<HTMLButtonElement>('.code-tab').forEach(candidate => {
      if (candidate.dataset.tab === tab.dataset.tab) selectTab(candidate);
    });
    selectTab(tab);
    try { localStorage.setItem('paibot-code-tab', tab.dataset.tab || ''); } catch { /* Tab still works. */ }
  }

  return <>
    <div className="reader-body" ref={body} dangerouslySetInnerHTML={{ __html: html }}
      onClick={async ({ target }) => {
        if (!(target instanceof Element)) return;
        const tab = target.closest<HTMLButtonElement>('.code-tab');
        if (tab) changeTab(tab);
        const copy = target.closest('.copy-code');
        if (!copy) return;
        const code = copy.closest('.code-block')?.querySelector('code');
        if (!code) return;
        try {
          await navigator.clipboard.writeText(code.textContent || '');
          setCopyResult(japanese ? 'コピーしました' : 'Copied');
        } catch {
          setCopyResult(japanese ? 'コピーできませんでした' : 'Could not copy');
        }
      }}
      onKeyDown={event => {
        if (!(event.target instanceof HTMLButtonElement) || !event.target.matches('.code-tab')) return;
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        const tabs = Array.from(event.target.closest('[data-tabs]')?.querySelectorAll<HTMLButtonElement>('.code-tab') || []);
        if (!tabs.length) return;
        event.preventDefault();
        const index = tabs.indexOf(event.target);
        const step = event.key === 'ArrowRight' ? 1 : -1;
        const next = event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs.at(-1)! : tabs[(index + step + tabs.length) % tabs.length];
        changeTab(next);
        next.focus();
      }} />
    <span className="article-status" role="status">{copyResult}</span>
  </>;
}
