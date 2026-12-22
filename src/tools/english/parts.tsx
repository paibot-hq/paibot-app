import { useState } from 'react';
import { Link } from '../../i18n/navigation';
import crumbStyles from '../../components/math-breadcrumb.module.css';
import { ENGLISH_BASE, ENGLISH_NAME } from './catalog';
import { SpeakButton, type Speech } from './speech';
import { markedParts } from './text';
import type { EnglishPassage, EnglishVariant } from './types';
import own from './english.module.css';

// Text with the part to look at, written in [brackets], highlighted.
export function Marked({ text }: { text: string }) {
  return <>{markedParts(text).map((part, at) => part.marked ? <b key={at} className={own.mark}>{part.text}</b> : <span key={at}>{part.text}</span>)}</>;
}

// 学ぶ > 英語 > ステップ1 > …: where a page sits. The last crumb is the page itself.
export function EnglishBreadcrumb({ crumbs }: { crumbs: { label: string; href?: string }[] }) {
  const trail = [{ label: '学ぶ', href: '/learn' }, { label: ENGLISH_NAME, href: ENGLISH_BASE }, ...crumbs];
  return <nav aria-label="パンくずリスト" className={crumbStyles.nav}>
    <ol className={crumbStyles.list}>
      {trail.map(({ label, href }, index) => <li key={index} className={crumbStyles.crumb}>
        {href && index < trail.length - 1 ? <Link href={href}>{label}</Link>
          : <span aria-current={index === trail.length - 1 ? 'page' : undefined}>{label}</span>}
      </li>)}
    </ol>
  </nav>;
}

// "Say it another way": a button per wording; the sentence changes, and below it what lands with the listener.
export function Compare({ lead, variants, speech }: { lead?: string; variants: EnglishVariant[]; speech: Speech }) {
  const [at, setAt] = useState(0);
  const variant = variants[at];
  return <div className={own.compare}>
    {lead && <p className={own.compareLead}>{lead}</p>}
    <div className={own.chips} role="group" aria-label="言い方を選ぶ">
      {variants.map((entry, index) => <button key={entry.label} type="button" className={own.chip} aria-pressed={index === at} onClick={() => setAt(index)}>{entry.label}</button>)}
    </div>
    <div className={own.said} aria-live="polite" data-odd={variant.odd || undefined}>
      <p className={own.sentence}><span lang="en"><Marked text={variant.en} /></span><SpeakButton speech={speech} text={variant.en} /></p>
      <div className={own.heard}>
        <p className={own.heardLabel}>{variant.odd ? '相手には、こう聞こえます' : 'こう伝わります'}</p>
        <p className={own.heardJa}>{variant.pic && <span className={own.pic} aria-hidden="true">{variant.pic}</span>}<span>{variant.ja}</span></p>
        {variant.note && <p className={own.heardNote}><Marked text={variant.note} /></p>}
      </div>
    </div>
  </div>;
}

const PASSAGE_KINDS: Record<EnglishPassage['kind'], string> = { notice: 'お知らせ', mail: 'メール', story: '文章', talk: '会話' };

// A passage a line at a time: a tap on a line shows its Japanese under it.
export function Passage({ passage, speech }: { passage: EnglishPassage; speech: Speech }) {
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set());
  const all = open.size === passage.lines.length;
  const toggle = (index: number) => { const next = new Set(open); if (!next.delete(index)) next.add(index); setOpen(next); };
  return <section className={own.passage} aria-label={passage.title}>
    <p className={own.passageHead}><span className={own.kind}>{PASSAGE_KINDS[passage.kind]}</span><b lang="en">{passage.title}</b><SpeakButton speech={speech} text={passage.lines.map(line => line.en)} /></p>
    <ul className={own.lines}>
      {passage.lines.map((line, index) => <li key={index}>
        <button type="button" aria-expanded={open.has(index)} onClick={() => toggle(index)}>
          {line.who && <b lang="en" className={own.who}>{line.who}</b>}<span lang="en"><Marked text={line.en} /></span>
        </button>
        {open.has(index) && <p className={own.lineJa}>{line.ja}</p>}
      </li>)}
    </ul>
    <p className={own.passageFoot}>わからない行をタップすると、訳が出ます。<button type="button" className={own.plainButton} onClick={() => setOpen(all ? new Set() : new Set(passage.lines.keys()))}>{all ? '訳をしまう' : '全部の訳を見る'}</button></p>
  </section>;
}
