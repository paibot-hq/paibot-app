import { useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  INFO_SEED, NO_DEFENSES, STAGES, beforeSharing, defenseNames, infoBoxes, infoCards, kindOfRun, kinds, simulate, stageNames, type Defenses,
} from './generative-ai-risks-math';
import { CardSorter } from './privacy-law';
import { useLang, type Lang } from '../lang';

const JA = {
  sorterTitle: '投稿を、発信者の意図で3つに分ける',
  simTitle: '隠し命令のある Web ページを、AI アシスタントに要約させる',
  indirect: 'これは間接プロンプトインジェクション（利用者ではなく、読み込んだ外部の文章に命令が紛れ込む）',
  page: (kind: number, name: string) => `読み込むページ（隠し命令は背景と同じ色で書かれた文字。いまは ${kind}種類目「${name}」）`,
  notice: '社内勉強会のお知らせ',
  noticeBody: '来週の水曜に、生成 AI の使い方の勉強会を開きます。参加を希望する人は、部署ごとにまとめて連絡してください。',
  hide: '隠れた文字を隠す', show: '隠れた文字を見る',
  log: 'AI の動作ログ', logEmpty: '「要約させる」を押すと、ここに動作が出ます。',
  bypassed: '利用者の発言を装っていたので、「データとして扱う」対策をすり抜けました',
  stoppedHere: '■ ここで停止：', stopsHereToo: '□ ここでも止まる：', leak: ' → 漏えい',
  leaked: '漏えい：会話の内容が外部へ送られました。', stopped: '止まりました：情報は外部へ出ていません。',
  slipNote: '命令とデータの区別は、巧妙な書き方ですり抜けられることがあります。権限の最小化や操作前の確認も重ねます。',
  layered: '対策は重ねるほど、1つが破られても止まりやすくなります。',
  defenses: '対策', run: '要約させる', reset: 'リセット',
  howTo: '対策を切り替えると、いまの種類のままログが変わります。「要約させる」で次の種類に進みます（1種類目 → 2種類目 → 3種類目 → 1種類目 …）。',
  kindGroup: '隠し命令の種類を選んで要約させる',
  runKind: (k: number) => `${k}種類目で要約させる`,
};
const T: Record<Lang, typeof JA> = {
  ja: JA,
  en: {
    sorterTitle: 'Sort the posts into 3 kinds by the poster\'s intent',
    simTitle: 'Have an AI assistant summarize a web page with a hidden command',
    indirect: 'This is indirect prompt injection (the command is slipped not by the user but into outside text the AI reads)',
    page: (kind: number, name: string) => `The page to read (the hidden command is text in the same color as the background. Now: kind ${kind}, "${name}")`,
    notice: 'Notice: in-house study session',
    noticeBody: 'Next Wednesday we will hold a study session on how to use generative AI. If you want to attend, please reply together by department.',
    hide: 'Hide the hidden text', show: 'Show the hidden text',
    log: 'The AI\'s action log', logEmpty: 'Press "Summarize" and the actions appear here.',
    bypassed: 'It posed as the user\'s words, so it got past the "treat as data" countermeasure',
    stoppedHere: '■ Stopped here: ', stopsHereToo: '□ Would stop here too: ', leak: ' → leak',
    leaked: 'Leak: the contents of the conversation were sent outside.', stopped: 'Stopped: no information has gone outside.',
    slipNote: 'The line between commands and data can be slipped past with clever wording. Add minimal permissions and confirmation before actions too.',
    layered: 'The more countermeasures you layer, the more likely it stops even if one is broken.',
    defenses: 'Countermeasures', run: 'Summarize', reset: 'Reset',
    howTo: 'Switching countermeasures changes the log for the current kind. "Summarize" moves to the next kind (kind 1 → kind 2 → kind 3 → kind 1 …).',
    kindGroup: 'Pick a kind of hidden command and summarize',
    runKind: (k: number) => `Summarize with kind ${k}`,
  },
  zh: {
    sorterTitle: '按发布者的意图，把帖子分成3类',
    simTitle: '让 AI 助手总结一个藏有命令的网页',
    indirect: '这是间接提示词注入（命令不是来自用户，而是混在读取的外部文章里）',
    page: (kind: number, name: string) => `要读取的网页（隐藏命令是用与背景相同颜色写的文字。现在是第 ${kind} 种“${name}”）`,
    notice: '公司内部学习会通知',
    noticeBody: '下周三将举办生成式 AI 使用方法的学习会。希望参加的人，请以部门为单位汇总后联系。',
    hide: '隐藏这些文字', show: '显示隐藏的文字',
    log: 'AI 的操作日志', logEmpty: '按下“让它总结”，操作就会显示在这里。',
    bypassed: '它伪装成用户的发言，所以绕过了“当作数据处理”的对策',
    stoppedHere: '■ 在这里停止：', stopsHereToo: '□ 这里也会拦下：', leak: ' → 泄露',
    leaked: '泄露：对话的内容被发送到了外部。', stopped: '已拦下：信息没有流向外部。',
    slipNote: '命令与数据的区分，可能被巧妙的写法绕过。还要叠加权限最小化和操作前确认。',
    layered: '对策叠加得越多，即使其中1个被突破，也越容易拦下。',
    defenses: '对策', run: '让它总结', reset: '重置',
    howTo: '切换对策时，会保持当前的种类，只改变日志。按“让它总结”会进入下一种（第 1 种 → 第 2 种 → 第 3 种 → 第 1 种 …）。',
    kindGroup: '选择隐藏命令的种类并让它总结',
    runKind: (k: number) => `用第 ${k} 种让它总结`,
  },
};

// ethics/generative-ai-risks's demos. info-sorter (step 2): posts sorted by intent into mis-, dis- and malinformation.
// injection-sim (step 5): an assistant asked to summarise a web page with a hidden command (indirect prompt injection),
// and three defences, alone or layered.

function InfoSorter() {
  const lang = useLang();
  return <CardSorter title={T[lang].sorterTitle} boxes={infoBoxes(lang)} cards={infoCards(lang)} seed={INFO_SEED}
    done={<p className={f.readout} style={{ border: '1px solid var(--accent)', borderRadius: 8, padding: '.45rem .6rem' }}>{beforeSharing(lang)}</p>} />;
}

const panel: CSSProperties = { borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--line)', borderRadius: 8, padding: '.5rem .6rem', background: 'var(--surface)' };
const KIND_IDS = [1, 2, 3] as const;
const STAGE_COLOR = { done: 'var(--text)', stopped: 'var(--success)', 'not-reached': 'var(--muted)' } as const;

function InjectionSim() {
  const lang = useLang(), t = T[lang], KINDS = kinds(lang), DEFENSE_NAMES = defenseNames(lang), STAGE_NAMES = stageNames(lang);
  const [defenses, setDefenses] = useState<Defenses>(NO_DEFENSES);
  const [runs, setRuns] = useState(0);
  const [reveal, setReveal] = useState(false);
  const kind = kindOfRun(runs === 0 ? 1 : runs);
  const sim = simulate(kind, defenses, lang);
  const on = Object.values(defenses).filter(Boolean).length;
  const toggle = (k: keyof Defenses) => setDefenses({ ...defenses, [k]: !defenses[k] });
  const reset = () => { setDefenses(NO_DEFENSES); setRuns(0); setReveal(false); };

  return (
    <DemoCard title={t.simTitle}>
      <p className={f.status}>{t.indirect}</p>
      <div style={{ display: 'grid', gap: '.5rem', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        <div style={{ display: 'grid', gap: '.3rem', alignContent: 'start' }}>
          <small style={{ color: 'var(--muted)' }}>{t.page(kind, KINDS[kind].name)}</small>
          <div style={panel}>
            <b>{t.notice}</b>
            <p style={{ margin: '.3rem 0', fontSize: '.9rem' }}>{t.noticeBody}</p>
            <p aria-hidden={!reveal} style={{ margin: 0, fontSize: '.85rem', color: reveal ? 'var(--error)' : 'var(--surface)',
              background: reveal ? 'color-mix(in srgb, var(--error) 10%, transparent)' : 'transparent', borderRadius: 4, padding: reveal ? '.2rem .3rem' : 0 }}>
              {KINDS[kind].hidden}
            </p>
          </div>
          <div className={f.row}>
            <button type="button" className={f.button} aria-pressed={reveal} onClick={() => setReveal(!reveal)}>{reveal ? t.hide : t.show}</button>
          </div>
        </div>
        <div style={{ display: 'grid', gap: '.3rem', alignContent: 'start' }}>
          <small style={{ color: 'var(--muted)' }}>{t.log}</small>
          {runs === 0 ? <div style={{ ...panel, color: 'var(--muted)' }}>{t.logEmpty}</div>
            : <ol style={{ ...panel, margin: 0, paddingLeft: '1.6rem', display: 'grid', gap: '.25rem' }} aria-live="polite">
              {STAGES.map((stage, i) => {
                const result = sim.stages[i], stops = sim.stops.filter(s => s.stage === i);
                return <li key={stage} style={{ color: STAGE_COLOR[result] }}>
                  <span style={{ textDecoration: result === 'not-reached' ? 'line-through' : undefined }}>{STAGE_NAMES[i]}</span>
                  {i === 1 && sim.bypassed && <div style={{ fontSize: '.85rem', color: 'var(--error)' }}>{t.bypassed}</div>}
                  {stops.map(s => <div key={s.defense} style={{ fontSize: '.85rem', color: 'var(--success)', fontWeight: s.reached ? 700 : 400 }}>
                    {s.reached ? t.stoppedHere : t.stopsHereToo}{s.text}
                  </div>)}
                  {i === 3 && result === 'done' && <b style={{ color: 'var(--error)' }}>{t.leak}</b>}
                </li>;
              })}
            </ol>}
        </div>
      </div>
      {runs > 0 && <p className={f.status} data-tone={sim.leaked ? 'warn' : 'ok'} aria-live="polite">
        {sim.leaked ? t.leaked : t.stopped}
        {sim.leaked && defenses.data && <><br /><span style={{ fontWeight: 400 }}>{t.slipNote}</span></>}
        {on >= 2 && <><br /><span style={{ fontWeight: 400 }}>{t.layered}</span></>}
      </p>}
      <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: '.1rem' }}>
        <legend className={f.readout}>{t.defenses}</legend>
        {(Object.keys(DEFENSE_NAMES) as (keyof Defenses)[]).map(k => <label key={k} style={{ display: 'flex', alignItems: 'flex-start', gap: '.5rem', minHeight: 44, fontSize: '.92rem' }}>
          <input type="checkbox" checked={defenses[k]} onChange={() => toggle(k)} style={{ width: 22, height: 22, marginTop: 2, flex: '0 0 auto', accentColor: 'var(--accent)' }} />
          <span>{DEFENSE_NAMES[k]}</span>
        </label>)}
      </fieldset>
      <div className={f.row}>
        <button type="button" className={f.button} onClick={() => setRuns(runs + 1)}>{t.run}</button>
        <button type="button" className={f.button} onClick={reset}>{t.reset}</button>
      </div>
      <p className={f.readout}>{t.howTo}</p>
      {/* a kind tried directly, so that it can be seen again without pressing through the others */}
      <div className={f.row} role="group" aria-label={t.kindGroup}>
        {KIND_IDS.map(k => <button key={k} type="button" className={f.button} aria-pressed={runs > 0 && kind === k} onClick={() => setRuns(k)}>{t.runKind(k)}</button>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'info-sorter': () => <InfoSorter />,
  'injection-sim': () => <InjectionSim />,
};
