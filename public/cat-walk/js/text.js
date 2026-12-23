// The few words on the screen, in the language of the page that opened the game (?lang=ja|en|zh).
const q = new URLSearchParams(location.search).get('lang'); export const LANG = ['ja', 'en', 'zh'].includes(q) ? q : 'ja';
const ALL = {
  ja: { title: '猫ヶ坂を歩く', lead: '猫になって、古い町を歩く。することは、とくにありません。', preparing: '町を用意しています', walk: '歩く', loading: '用意しています', meow: '鳴く', sit: 'すわる', time: '時間', sound: '音', soundOff: '音なし', about: '遊び方と素材', back: 'もどる', exit: 'PAIBOT.appへ', times: ['朝', '昼', '夕方', '日暮れ', '夜'], hintKeys: '矢印キーで歩き、Shiftで走ります', hintTouch: 'なぞると、歩きます', fail: 'この端末では表示できませんでした。', lost: '描画が止まりました。ページを開き直してください',
    how: ['指でなぞると歩きます。長くなぞると走ります。塀や台に向かって歩きつづけると跳び乗り、ふちで押しつづけると飛び降ります。もう1本の指で、まわりを見られます。パソコンでは矢印キーかWASDで歩き、Shiftで走り、スペースで跳びます。', 'iPhoneで音が出ないときは、消音モードを切ってください。1日は約15分で過ぎます。', '町と店と川は架空のものです。'] },
  en: { title: 'A Walk in Nekogasaka', lead: 'Be a cat and wander an old Japanese town. There is nothing you have to do.', preparing: 'Getting the town ready', walk: 'Walk', loading: 'Getting ready', meow: 'Meow', sit: 'Sit', time: 'Time', sound: 'Sound', soundOff: 'Muted', about: 'How to play and credits', back: 'Back', exit: 'To PAIBOT.app', times: ['Morning', 'Noon', 'Late afternoon', 'Dusk', 'Night'], hintKeys: 'Arrow keys to walk, Shift to run', hintTouch: 'Drag to walk', fail: 'This device could not show the town.', lost: 'The picture stopped. Please reload the page',
    how: ['Drag to walk; drag further to run. Keep walking into a wall or a ledge to jump up, and keep pushing at an edge to jump down. Use a second finger to look around. On a computer, walk with the arrow keys or WASD, run with Shift and jump with Space.', 'No sound on an iPhone? Turn silent mode off. A day passes in about 15 minutes.', 'The town, its shops and its river are made up.'] },
  zh: { title: '漫步猫之坂', lead: '变成一只猫，在日本老街上散步。没有任何必须做的事。', preparing: '正在准备小镇', walk: '散步', loading: '正在准备', meow: '喵', sit: '坐下', time: '时间', sound: '声音', soundOff: '静音', about: '玩法与素材', back: '返回', exit: '回到 PAIBOT.app', times: ['早晨', '中午', '傍晚', '黄昏', '夜晚'], hintKeys: '方向键行走，Shift 奔跑', hintTouch: '滑动即可行走', fail: '此设备无法显示。', lost: '画面已停止，请重新打开页面',
    how: ['用手指滑动行走，滑得更远则奔跑。朝围墙或台子一直走会跳上去，在边缘一直推会跳下来。用另一根手指环顾四周。在电脑上用方向键或 WASD 行走，Shift 奔跑，空格跳跃。', 'iPhone 没有声音时，请关闭静音模式。一天大约 15 分钟。', '小镇、商店和河流均为虚构。'] },
};
export const T = ALL[LANG];
document.documentElement.lang = LANG === 'zh' ? 'zh-Hans' : LANG; document.title = T.title;
for (const e of document.querySelectorAll('[data-t]')) e.textContent = T[e.dataset.t]; for (const e of document.querySelectorAll('[data-l]')) e.setAttribute('aria-label', T[e.dataset.l]);
document.getElementById('how').replaceChildren(...T.how.map(t => Object.assign(document.createElement('p'), { textContent: t })));
// opened from its page on the site: a way back
if (location.pathname.includes('/cat-walk/')) { const a = document.getElementById('exit'); a.href = `/${LANG}/cat-walk`; a.hidden = false; }
