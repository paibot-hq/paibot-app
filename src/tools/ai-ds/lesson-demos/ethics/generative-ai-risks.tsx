import { useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  BEFORE_SHARING, DEFENSE_NAMES, INFO_BOXES, INFO_CARDS, INFO_SEED, KINDS, NO_DEFENSES, STAGES, kindOfRun, simulate, type Defenses,
} from './generative-ai-risks-math';
import { CardSorter } from './privacy-law';

// ethics/generative-ai-risks's demos. info-sorter (step 2): posts sorted by intent into mis-, dis- and malinformation.
// injection-sim (step 5): an assistant asked to summarise a web page with a hidden command (indirect prompt injection),
// and three defences, alone or layered.

function InfoSorter() {
  return <CardSorter title="投稿を、発信者の意図で3つに分ける" boxes={INFO_BOXES} cards={INFO_CARDS} seed={INFO_SEED}
    done={<p className={f.readout} style={{ border: '1px solid var(--accent)', borderRadius: 8, padding: '.45rem .6rem' }}>{BEFORE_SHARING}</p>} />;
}

const panel: CSSProperties = { borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--line)', borderRadius: 8, padding: '.5rem .6rem', background: 'var(--surface)' };
const KIND_IDS = [1, 2, 3] as const;
const STAGE_COLOR = { done: 'var(--text)', stopped: 'var(--success)', 'not-reached': 'var(--muted)' } as const;

function InjectionSim() {
  const [defenses, setDefenses] = useState<Defenses>(NO_DEFENSES);
  const [runs, setRuns] = useState(0);
  const [reveal, setReveal] = useState(false);
  const kind = kindOfRun(runs === 0 ? 1 : runs);
  const sim = simulate(kind, defenses);
  const on = Object.values(defenses).filter(Boolean).length;
  const toggle = (k: keyof Defenses) => setDefenses({ ...defenses, [k]: !defenses[k] });
  const reset = () => { setDefenses(NO_DEFENSES); setRuns(0); setReveal(false); };

  return (
    <DemoCard title="隠し命令のある Web ページを、AI アシスタントに要約させる">
      <p className={f.status}>これは間接プロンプトインジェクション（利用者ではなく、読み込んだ外部の文章に命令が紛れ込む）</p>
      <div style={{ display: 'grid', gap: '.5rem', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        <div style={{ display: 'grid', gap: '.3rem', alignContent: 'start' }}>
          <small style={{ color: 'var(--muted)' }}>読み込むページ（隠し命令は背景と同じ色で書かれた文字。いまは {kind}種類目「{KINDS[kind].name}」）</small>
          <div style={panel}>
            <b>社内勉強会のお知らせ</b>
            <p style={{ margin: '.3rem 0', fontSize: '.9rem' }}>来週の水曜に、生成 AI の使い方の勉強会を開きます。参加を希望する人は、部署ごとにまとめて連絡してください。</p>
            <p aria-hidden={!reveal} style={{ margin: 0, fontSize: '.85rem', color: reveal ? 'var(--error)' : 'var(--surface)',
              background: reveal ? 'color-mix(in srgb, var(--error) 10%, transparent)' : 'transparent', borderRadius: 4, padding: reveal ? '.2rem .3rem' : 0 }}>
              {KINDS[kind].hidden}
            </p>
          </div>
          <div className={f.row}>
            <button type="button" className={f.button} aria-pressed={reveal} onClick={() => setReveal(!reveal)}>{reveal ? '隠れた文字を隠す' : '隠れた文字を見る'}</button>
          </div>
        </div>
        <div style={{ display: 'grid', gap: '.3rem', alignContent: 'start' }}>
          <small style={{ color: 'var(--muted)' }}>AI の動作ログ</small>
          {runs === 0 ? <div style={{ ...panel, color: 'var(--muted)' }}>「要約させる」を押すと、ここに動作が出ます。</div>
            : <ol style={{ ...panel, margin: 0, paddingLeft: '1.6rem', display: 'grid', gap: '.25rem' }} aria-live="polite">
              {STAGES.map((stage, i) => {
                const result = sim.stages[i], stops = sim.stops.filter(s => s.stage === i);
                return <li key={stage} style={{ color: STAGE_COLOR[result] }}>
                  <span style={{ textDecoration: result === 'not-reached' ? 'line-through' : undefined }}>{stage}</span>
                  {i === 1 && sim.bypassed && <div style={{ fontSize: '.85rem', color: 'var(--error)' }}>利用者の発言を装っていたので、「データとして扱う」対策をすり抜けました</div>}
                  {stops.map(s => <div key={s.defense} style={{ fontSize: '.85rem', color: 'var(--success)', fontWeight: s.reached ? 700 : 400 }}>
                    {s.reached ? '■ ここで停止：' : '□ ここでも止まる：'}{s.text}
                  </div>)}
                  {i === 3 && result === 'done' && <b style={{ color: 'var(--error)' }}> → 漏えい</b>}
                </li>;
              })}
            </ol>}
        </div>
      </div>
      {runs > 0 && <p className={f.status} data-tone={sim.leaked ? 'warn' : 'ok'} aria-live="polite">
        {sim.leaked ? '漏えい：会話の内容が外部へ送られました。' : '止まりました：情報は外部へ出ていません。'}
        {sim.leaked && defenses.data && <><br /><span style={{ fontWeight: 400 }}>命令とデータの区別は、巧妙な書き方ですり抜けられることがあります。権限の最小化や操作前の確認も重ねます。</span></>}
        {on >= 2 && <><br /><span style={{ fontWeight: 400 }}>対策は重ねるほど、1つが破られても止まりやすくなります。</span></>}
      </p>}
      <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: '.1rem' }}>
        <legend className={f.readout}>対策</legend>
        {(Object.keys(DEFENSE_NAMES) as (keyof Defenses)[]).map(k => <label key={k} style={{ display: 'flex', alignItems: 'flex-start', gap: '.5rem', minHeight: 44, fontSize: '.92rem' }}>
          <input type="checkbox" checked={defenses[k]} onChange={() => toggle(k)} style={{ width: 22, height: 22, marginTop: 2, flex: '0 0 auto', accentColor: 'var(--accent)' }} />
          <span>{DEFENSE_NAMES[k]}</span>
        </label>)}
      </fieldset>
      <div className={f.row}>
        <button type="button" className={f.button} onClick={() => setRuns(runs + 1)}>要約させる</button>
        <button type="button" className={f.button} onClick={reset}>リセット</button>
      </div>
      <p className={f.readout}>対策を切り替えると、いまの種類のままログが変わります。「要約させる」で次の種類に進みます（1種類目 → 2種類目 → 3種類目 → 1種類目 …）。</p>
      {/* a kind tried directly, so that it can be seen again without pressing through the others */}
      <div className={f.row} role="group" aria-label="隠し命令の種類を選んで要約させる">
        {KIND_IDS.map(k => <button key={k} type="button" className={f.button} aria-pressed={runs > 0 && kind === k} onClick={() => setRuns(k)}>{k}種類目で要約させる</button>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'info-sorter': () => <InfoSorter />,
  'injection-sim': () => <InjectionSim />,
};
