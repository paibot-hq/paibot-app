import { useEffect, useState } from 'react';
import { useLoaderData, useRevalidator, type LoaderFunctionArgs } from 'react-router';
import ToolLayout from '../../components/tool-layout';
import { Link } from '../../i18n/navigation';
import { markPracticeDone } from '../../lib/practice-progress';
import { ENGLISH_NAME, ENGLISH_PROGRESS, englishPath, findItem, findStep } from './catalog';
import { getEnglishItem, mixedDrill } from './content.server';
import { EnglishBreadcrumb, Marked } from './parts';
import { SpeakButton, useSpeech } from './speech';
import type { EnglishDrill } from './types';
import own from './english.module.css';

// /english/<step>/<item>/drill: Japanese in, English out, aloud. A bar counts five seconds without cutting anyone off; then the
// English, the other ways to say it and what a likely slip would mean. A card not yet said comes back at the end, until all are.
// <item> "mix" draws cards from the whole step.
export function loader({ params }: LoaderFunctionArgs) {
  const step = findStep(params.step);
  const mix = params.item === 'mix';
  const cards: EnglishDrill[] | undefined = step && (mix ? mixedDrill(step.id) : getEnglishItem(step.id, params.item ?? '')?.drill);
  if (!step || !cards?.length) throw new Response('Not Found', { status: 404 });
  return { step: step.id, item: params.item!, cards };
}

const VOICE_KEY = 'english-drill-voice:v1';

export default function EnglishDrillPage() {
  const { step: stepId, item: itemId, cards } = useLoaderData<typeof loader>();
  const step = findStep(stepId)!;
  const item = findItem(stepId, itemId);
  const name = item?.title ?? `ステップ${step.n} まぜこぜ`;
  const again = useRevalidator();
  const [round, setRound] = useState(0);
  return <>
    <title>{`すぐ英語で言う：${name} | ${ENGLISH_NAME} | PAIBOT.app`}</title>
    <ToolLayout title="すぐ英語で言う" about={false} compact aboveTitle={<EnglishBreadcrumb crumbs={[
      { label: `ステップ${step.n}`, href: englishPath(stepId) }, ...(item ? [{ label: item.title, href: englishPath(stepId, itemId) }] : []), { label: item ? '言う練習' : 'まぜこぜ' }]} />}>
      <Drill key={`${stepId}/${itemId}/${round}/${cards[0].ja}`} name={name} cards={cards}
        onFinish={() => { if (item) markPracticeDone(ENGLISH_PROGRESS, `${stepId}/${itemId}/drill`); }}
        onAgain={() => { if (!item) void again.revalidate(); setRound(round + 1); }}
        next={item ? { href: englishPath(stepId, itemId, 'quiz'), label: 'クイズへ' } : { href: englishPath(stepId), label: `ステップ${step.n}へ戻る` }} />
    </ToolLayout>
  </>;
}

function Drill({ name, cards, next, onFinish, onAgain }: {
  name: string; cards: EnglishDrill[]; next: { href: string; label: string }; onFinish: () => void; onAgain: () => void;
}) {
  const speech = useSpeech();
  const [queue, setQueue] = useState(() => cards.map((_, at) => at));
  const [shown, setShown] = useState(false);
  const [retried, setRetried] = useState<ReadonlySet<number>>(new Set());
  const [turn, setTurn] = useState(0);
  const [voice, setVoice] = useState(true);
  useEffect(() => { try { setVoice(window.localStorage.getItem(VOICE_KEY) !== 'off'); } catch { /* storage blocked */ } }, []);
  const card = queue.length > 0 ? cards[queue[0]] : null;
  const said = cards.length - queue.length;

  function show() { setShown(true); if (voice && card) speech.say(card.en); }
  function go(ok: boolean) {
    const [current, ...rest] = queue;
    if (!ok) setRetried(new Set(retried).add(current));
    const left = ok ? rest : [...rest, current];
    setQueue(left);
    setShown(false);
    setTurn(turn + 1);
    if (left.length === 0) onFinish();
  }
  function switchVoice() {
    setVoice(!voice);
    try { window.localStorage.setItem(VOICE_KEY, voice ? 'off' : 'on'); } catch { /* storage blocked */ }
  }

  if (!card) return <div className={own.board} lang="ja">
    <p className={own.setName}>{name}</p>
    <p className={own.result} aria-live="polite">{cards.length}枚、全部言えました。</p>
    <p className={own.center}>{retried.size === 0 ? 'どれも1回で口から出ました。' : `1回で言えたのは${cards.length - retried.size}枚。残りの${retried.size}枚も、くり返して言えるようになりました。`}</p>
    {retried.size > 0 && <ul className={own.pairs}>{[...retried].map(at => <li key={at}><span lang="en">{cards[at].en}</span><small>{cards[at].ja}</small></li>)}</ul>}
    <Link href={next.href} className={own.primary}>{next.label}</Link>
    <button type="button" className={own.secondary} onClick={onAgain}>もう一度</button>
  </div>;

  return <div className={own.board} lang="ja">
    <p className={own.setName}>{name}</p>
    <div className={own.meter} role="progressbar" aria-label="言えた枚数" aria-valuemin={0} aria-valuemax={cards.length} aria-valuenow={said}><span style={{ width: `${said / cards.length * 100}%` }} /></div>
    <p className={own.count}>{said} / {cards.length}</p>
    <div className={own.card}>
      <p className={own.cardJa}>{card.ja}</p>
      {!shown && <div key={turn} className={own.timer} aria-hidden="true"><span /></div>}
      {shown && <div aria-live="polite">
        <p className={own.cardEn}><span lang="en"><Marked text={card.en} /></span><SpeakButton speech={speech} text={card.en} /></p>
        {card.alt && card.alt.length > 0 && <div className={own.alt}><p>これでも同じように伝わります</p><ul lang="en">{card.alt.slice(0, 3).map(alt => <li key={alt}>{alt}</li>)}</ul>
          {card.alt.length > 3 && <details key={turn}><summary>ほかの言い方も見る（{card.alt.length - 3}）</summary><ul lang="en">{card.alt.slice(3).map(alt => <li key={alt}>{alt}</li>)}</ul></details>}</div>}
        {card.note && <p className={own.cardNote}><Marked text={card.note} /></p>}
      </div>}
    </div>
    {shown ? <div className={own.row}>
      <button type="button" className={own.secondary} onClick={() => go(false)}>あとでもう一回</button>
      <button type="button" className={own.primary} onClick={() => go(true)} autoFocus>言えた</button>
    </div> : <>
      <button type="button" className={own.primary} onClick={show} autoFocus>答えを見る</button>
      <p className={own.center}>声に出して言ってから押します。5秒すぎても大丈夫。</p>
    </>}
    {speech.ready && <p className={own.center}><label className={own.toggle}><input type="checkbox" checked={voice} onChange={switchVoice} /> 答えを読み上げる</label></p>}
  </div>;
}
