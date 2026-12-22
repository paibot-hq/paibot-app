// The locale: whose language, letters and ways of writing dates the commands use. locale tells it, locale-gen and update-locale
// (Ubuntu) make one and choose it for the whole system, localectl does so on both.
import { complain, unknownVerb, VERSION } from './services.ts';
import { grey, NEEDS_AUTH, page } from './systemd-lib.ts';
import type { Ctx } from '../shell.ts';
import type { Machine } from '../machine.ts';
import { ROOT } from '../vfs.ts';
import { only, prepare, sbin } from '../world.ts';
import { dateWords, localeName, locales, made } from '../zone.ts';
import { options, textPrograms } from './text-lib.ts';
import { root } from './time-lib.ts';

const KINDS = ['LC_CTYPE', 'LC_NUMERIC', 'LC_TIME', 'LC_COLLATE', 'LC_MONETARY', 'LC_MESSAGES', 'LC_PAPER', 'LC_NAME', 'LC_ADDRESS', 'LC_TELEPHONE', 'LC_MEASUREMENT', 'LC_IDENTIFICATION'];
// Those Ubuntu can make in UTF-8 (/usr/share/i18n/SUPPORTED), without the ending.
const KNOWN = 'aa_DJ af_ZA an_ES ar_AE ar_BH ar_DZ ar_EG ar_IQ ar_JO ar_KW ar_LB ar_LY ar_MA ar_OM ar_QA ar_SA ar_SD ar_SY ar_TN ar_YE ast_ES be_BY bg_BG br_FR bs_BA ca_AD ca_ES ca_FR ca_IT cs_CZ cy_GB da_DK de_AT de_BE de_CH de_DE de_IT de_LI de_LU el_CY el_GR en_AU en_BW en_CA en_DK en_GB en_HK en_IE en_NZ en_PH en_SG en_US en_ZA en_ZW es_AR es_BO es_CL es_CO es_CR es_DO es_EC es_ES es_GT es_HN es_MX es_NI es_PA es_PE es_PR es_PY es_SV es_US es_UY es_VE et_EE eu_ES fi_FI fo_FO fr_BE fr_CA fr_CH fr_FR fr_LU ga_IE gd_GB gl_ES gv_GB he_IL hr_HR hsb_DE hu_HU id_ID is_IS it_CH it_IT ja_JP ka_GE kk_KZ kl_GL ko_KR ku_TR kw_GB lg_UG lt_LT lv_LV mg_MG mi_NZ mk_MK ms_MY mt_MT nb_NO nl_BE nl_NL nn_NO oc_FR om_KE pl_PL pt_BR pt_PT ro_RO ru_RU ru_UA sk_SK sl_SI so_DJ so_KE so_SO sq_AL st_ZA sv_FI sv_SE tg_TJ th_TH tl_PH tr_CY tr_TR uk_UA uz_UZ wa_BE xh_ZA yi_US zh_CN zh_HK zh_SG zh_TW zu_ZA'.split(' ');
const LISTED = ['de_DE', 'en_AU', 'en_CA', 'en_GB', 'en_US', 'es_ES', 'fr_FR', 'it_IT', 'ja_JP', 'ko_KR', 'pt_BR', 'zh_CN', 'zh_TW'];
const supported = (m: Machine) => m.text('/usr/share/i18n/SUPPORTED').split('\n').filter(Boolean);
const full = (name: string) => name.replace('.utf8', '.UTF-8');
const has = (m: Machine, name: string) => /^(C|POSIX)?$/.test(name) || locales(m).includes(localeName(name));
const settings = (m: Machine) => m.distro === 'ubuntu' ? '/etc/default/locale' : '/etc/locale.conf';
const read = (m: Machine) => [...m.text(settings(m)).matchAll(/^(\w+)=["']?([^"'\n]*)["']?$/gm)].map(([, key, value]) => [key, value] as [string, string]);

// locale
const TIME: Record<string, Record<string, string>> = {
  C: { abday: 'Sun;Mon;Tue;Wed;Thu;Fri;Sat', day: 'Sunday;Monday;Tuesday;Wednesday;Thursday;Friday;Saturday', abmon: 'Jan;Feb;Mar;Apr;May;Jun;Jul;Aug;Sep;Oct;Nov;Dec', mon: 'January;February;March;April;May;June;July;August;September;October;November;December', am_pm: 'AM;PM', d_t_fmt: '%a %b %e %H:%M:%S %Y', d_fmt: '%m/%d/%y', t_fmt: '%H:%M:%S', t_fmt_ampm: '%I:%M:%S %p', date_fmt: '%a %b %e %H:%M:%S %Z %Y' },
  ja: { abday: '日;月;火;水;木;金;土', day: '日曜日;月曜日;火曜日;水曜日;木曜日;金曜日;土曜日', abmon: ' 1月; 2月; 3月; 4月; 5月; 6月; 7月; 8月; 9月;10月;11月;12月', mon: '1月;2月;3月;4月;5月;6月;7月;8月;9月;10月;11月;12月', am_pm: '午前;午後', d_t_fmt: '%Y年%m月%d日 %H時%M分%S秒', d_fmt: '%Y年%m月%d日', t_fmt: '%H時%M分%S秒', t_fmt_ampm: '%p%I時%M分%S秒', date_fmt: '%Y年 %b %e日 %A %H:%M:%S %Z' },
};
TIME.en = { ...TIME.C, d_t_fmt: '%a %d %b %Y %r %Z', d_fmt: '%m/%d/%Y', t_fmt: '%r', date_fmt: '%a %b %e %r %Z %Y' };
async function locale(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, ubuntu = m.distro === 'ubuntu', env = (name: string) => sh.env(name) ?? '';
  const o = options(ctx, args, ['all-locales|a', 'charmaps|m', 'category-name|c', 'keyword-name|k', '!verbose|v'], {
    usage: '[オプション]... [名前]...', does: '今のロケール（言語や日付の書き方の決まり）を表示する。名前（charmap、LC_TIME、date_fmt など）を書くと、その値を表示する。', version: ubuntu ? 'Ubuntu GLIBC 2.39-0ubuntu8.13) 2.39' : 'GNU libc) 2.34', status: 64, tail: "Try `locale --help' or `locale --usage' for more information.\n",
    words: { 'all-locales': '使えるロケールの名前を並べる', charmaps: '文字コードの名前を並べる', 'category-name': '名前が属する種類（LC_TIME など）も表示する', 'keyword-name': '名前=値 の形で表示する' },
  });
  const all = env('LC_ALL'), of = (kind: string) => all || env(kind) || env('LANG') || 'POSIX';
  const say = (kind: string) => ctx.err(`locale: Cannot set ${kind} to default locale: No such file or directory\n`);
  const missing = !has(m, of('LC_CTYPE'));
  if (missing) say('LC_CTYPE');
  if (!has(m, of('LC_MESSAGES'))) say('LC_MESSAGES');
  if (o.has('all-locales')) { ctx.out(['C', 'POSIX', ...locales(m)].sort((a, b) => a < b ? -1 : 1).map(name => `${name}\n`).join('')); return 0; }
  if (o.has('charmaps')) { ctx.out('ANSI_X3.4-1968\nEUC-JP\nISO-8859-1\nISO-8859-15\nSHIFT_JIS\nUTF-8\n'); return 0; }
  if (!o.rest.length) {
    if (KINDS.some(kind => !has(m, of(kind)))) say('LC_ALL');
    ctx.out(`LANG=${env('LANG')}\n${ubuntu ? `LANGUAGE=${env('LANGUAGE')}\n` : ''}${KINDS.map(kind => `${kind}=${!all && env(kind) ? env(kind) : `"${of(kind)}"`}\n`).join('')}LC_ALL=${all}\n`);
    return 0;
  }
  const time = TIME[dateWords(m, sh)], ja = (kind: string) => of(kind).startsWith('ja_JP') && has(m, of(kind));
  const groups: Record<string, Record<string, string>> = {
    LC_CTYPE: { charmap: has(m, of('LC_CTYPE')) && /utf-?8$/i.test(of('LC_CTYPE')) ? 'UTF-8' : 'ANSI_X3.4-1968' }, LC_TIME: time,
    LC_NUMERIC: { decimal_point: '.', thousands_sep: /^(ja_JP|en_US)/.test(of('LC_NUMERIC')) && has(m, of('LC_NUMERIC')) ? ',' : '' },
    LC_MONETARY: { int_curr_symbol: ja('LC_MONETARY') ? 'JPY ' : /^en_US/.test(of('LC_MONETARY')) && has(m, of('LC_MONETARY')) ? 'USD ' : '', currency_symbol: ja('LC_MONETARY') ? '￥' : /^en_US/.test(of('LC_MONETARY')) && has(m, of('LC_MONETARY')) ? '$' : '' },
    LC_MESSAGES: { yesexpr: ja('LC_MESSAGES') ? '^([+1yYｙＹ]|はい|ハイ)' : '^[yY]', noexpr: ja('LC_MESSAGES') ? '^([-0nNｎＮ]|いいえ|イイエ)' : '^[nN]' },
  };
  let status = 0;
  for (const name of o.rest) {
    const kind = groups[name] ? name : Object.keys(groups).find(key => name in groups[key]);
    if (!kind) { ctx.err(`locale: unknown name "${name}"\n`); status = 1; continue; }
    if (o.has('category-name')) ctx.out(`${kind}\n`);
    for (const [key, value] of Object.entries(groups[kind])) if (groups[name] || key === name) ctx.out(o.has('keyword-name') ? `${key}="${value}"\n` : `${value}\n`);
  }
  return status;
}

// locale-gen: makes the locales named, or those of /etc/locale.gen.
async function localeGen(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, path = '/etc/locale.gen';
  let keep = false;
  while (args[0]?.startsWith('-')) {
    const arg = args.shift()!;
    if (arg === '-h' || arg === '--help') { ctx.out('Usage: locale-gen [オプション] [ロケール]...\nロケール（ja_JP.UTF-8 など）を作って、使えるようにする。名前を書かないと、/etc/locale.gen の # の付いていない行のものを作り直す。\n\n -h, --help         この説明を表示する\n     --purge        作る前に、今あるものを消す（名前を書かないときは、いつもそうなる）\n     --no-purge     今あるものを残す\n'); return 0; }
    if (arg === '--no-purge' || arg === '--keep-existing') keep = true;
    else if (!['--purge', '--archive', '--no-archive'].includes(arg)) { if (arg === '--lang' || arg.startsWith('--aliases')) { ctx.err(`locale-gen: ${arg}: このオプションは練習用の環境では使えません\n`); return 2; } ctx.out(`locale-gen: invalid option -- ${arg}\nTry 'locale-gen --help' for more information.\n`); return 1; }
  }
  const on = () => m.text(path).split('\n').concat(...(m.fs.has('/var/lib/locales/supported.d')?.type === 'd' ? m.fs.list(m.fs.has('/var/lib/locales/supported.d')!).map(name => m.text(`/var/lib/locales/supported.d/${name}`).split('\n')) : [])).map(line => line.trim()).filter(line => line && !line.startsWith('#'));
  let wanted: string[];
  if (args.length) {
    wanted = [];
    for (const name of args) {
      const list = supported(m), found = list.filter(line => line.startsWith(`${full(name)} `)), hits = found.length ? found : list.filter(line => line.startsWith(name) && /^[._@ ]/.test(line.slice(name.length)) && line.endsWith(' UTF-8'));
      if (!hits.length) { ctx.err(`Error: '${name}' is not a supported language or locale\n`); return 1; }
      if (!root(ctx)) { ctx.err(`sed: couldn't open temporary file /etc/sed${Array.from({ length: 6 }, () => 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(m.world.random() * 57)]).join('')}: Permission denied\n`); return 4; }
      wanted.push(...hits);
      const lines = m.text(path).split('\n');
      for (const hit of hits) { const at = lines.findIndex(line => line.replace(/^[# ]*/, '').trim() === hit); if (at >= 0) lines[at] = hit; else lines.splice(lines.at(-1) === '' ? -1 : lines.length, 0, hit); }
      m.put(path, lines.join('\n'));
    }
  } else {
    wanted = on();
    if (!root(ctx)) { ctx.err("rm: cannot remove '/usr/lib/locale/locale-archive': Permission denied\n"); return 1; }
    if (!keep) { const list = made(m); list.splice(0, list.length, 'C.utf8'); }
  }
  ctx.out('Generating locales (this might take a while)...\n');
  for (const line of [...new Set(wanted)].sort()) {
    const [name, set] = line.split(/\s+/);
    if (!name || !set) { ctx.out(`error: Bad entry '${name ?? ''} ${set ?? ''}'\n`); continue; }
    ctx.out(`  ${/\./.test(name) ? name : `${name}.${set}`}...`);
    if (!supported(m).some(known => known === line)) { ctx.out(`cannot open locale definition file \`${name.split('.')[0]}': No such file or directory\n`); continue; }
    await sh.wait(1);
    const key = localeName(/\./.test(name) ? name : `${name}.${set}`);
    if (!made(m).includes(key)) made(m).push(key);
    ctx.out(' done\n');
  }
  ctx.out('Generation complete.\n');
  return 0;
}

// update-locale: writes /etc/default/locale. A name without a value takes its line out.
function updateLocale(ctx: Ctx, args: string[]): number {
  const { m } = ctx, words: string[] = [];
  let reset = false, checks = true;
  for (const arg of args) {
    if (arg === '--help' || arg === '-h') { ctx.out('Usage: update-locale [オプション] [名前=値 | 名前]...\n全員が使うロケールを /etc/default/locale に書く（例 update-locale LANG=ja_JP.UTF-8）。次にログインしたときから効く。名前だけを書くと、その行を # で止める。\n\n    --reset      書いたもの以外の行を止める\n    --no-checks  値を確かめない\n'); return 0; }
    if (arg === '--reset') reset = true; else if (arg === '--no-checks') checks = false; else if (arg.startsWith('--')) { ctx.err(`Unknown option: ${arg.slice(2)}\n`); return 255; } else words.push(arg);
  }
  const path = settings(m), lines = m.text(path).split('\n').filter((line, i, all) => i < all.length - 1 || line);
  const given = words.map(word => { const at = word.indexOf('='); return at < 0 ? { key: word, value: null } : { key: word.slice(0, at), value: word.slice(at + 1).replace(/^["']|["']$/g, '') }; });
  const wrong = given.filter(one => checks && one.value && /^LANG$|^LC_/.test(one.key) && !has(m, one.value));
  if (wrong.length) { ctx.err(`*** update-locale: Error: invalid locale settings: ${wrong.map(one => ` ${one.key}=${one.value}`).join('')}\n`); return 255; }
  const out = lines.map(line => { const [, key] = /^#?\s*(\w+)=/.exec(line) ?? []; const one = given.find(other => other.key === key); return one ? one.value === null ? line.startsWith('#') ? line : `#${line}` : `${key}=${one.value}` : reset && key && !line.startsWith('#') ? `#${line}` : line; });
  for (const { key, value } of [...given].sort((a, b) => a.key < b.key ? -1 : 1)) if (value !== null && !lines.some(line => new RegExp(`^#?\\s*${key}=`).test(line))) out.push(`${key}=${value}`);
  // LANGUAGE (which languages messages come in) only works beside a locale of the same language.
  const value = (key: string) => new RegExp(`^${key}=(.*)$`, 'm').exec(out.join('\n'))?.[1], by = value('LC_ALL') !== undefined ? 'LC_ALL' : 'LANG', language = value('LANGUAGE');
  if (language && language.split(':')[0].split('_')[0] !== (value(by) ?? '').split(/[_.]/)[0]) { ctx.err(`*** update-locale: Warning: LANGUAGE (${language}) is not compatible with ${by} (${value(by) ?? ''}). Disabling it.\n`); out.forEach((line, i) => { if (line.startsWith('LANGUAGE=')) out[i] = `#${line}`; }); }
  if (!root(ctx)) { ctx.err('update-locale: Unable to write /etc/locale.conf: Permission denied\n'); return 13; }
  if (out.length) m.fs.write(path, `${out.join('\n')}\n`, ROOT);
  return 0;
}

// localectl
const KEYMAPS = ['de', 'dvorak', 'es', 'fr', 'it', 'jp', 'jp-OADG109A', 'jp106', 'kr', 'us', 'us-dvorak', 'uk'].sort();
const LOCALE_VERBS = ['status', 'set-locale', 'list-locales', 'set-keymap', 'list-keymaps', 'set-x11-keymap', 'list-x11-keymap-models', 'list-x11-keymap-layouts', 'list-x11-keymap-variants', 'list-x11-keymap-options', 'help'];
async function localectl(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx, ubuntu = m.distro === 'ubuntu';
  if (args.includes('--version')) { ctx.out(VERSION(m)); return 0; }
  const o = options(ctx, args, ['no-pager', 'no-ask-password', '!host|H', '!machine|M', 'no-convert'], {
    usage: '[OPTIONS...] COMMAND ...', tail: '',
    does: 'システム全体のロケールとキーボードの設定を見る・変える。\n\nコマンド:\n  status                    今の設定を表示する（何も書かないときと同じ）\n  set-locale ロケール...    ロケールを決める（例 LANG=ja_JP.UTF-8）。次のログインから効く\n  list-locales              使えるロケールを並べる\n  list-keymaps              コンソールのキーボードの種類を並べる\n  set-keymap 名前           コンソールのキーボードを決める（AlmaLinux）',
    words: { 'no-pager': '長い表示も less に渡さない', 'no-ask-password': 'パスワードを聞かない', 'no-convert': 'コンソールと X11 の片方だけを変える' },
  });
  const fail = (text: string) => { complain(ctx, text); return 1; }, [verb = 'status', ...rest] = o.rest;
  if (!LOCALE_VERBS.includes(verb)) return unknownVerb(ctx, verb, ['status', 'help', 'set-locale', 'list-locales', 'set-keymap', 'list-keymaps', 'set-x11-keymap']);
  const [least, most] = ({ 'set-locale': [1, 99], 'set-keymap': [1, 2], 'set-x11-keymap': [1, 4], 'list-x11-keymap-variants': [0, 1] } as Record<string, [number, number]>)[verb] ?? [0, 0];
  if (rest.length < least) return fail('Too few arguments.');
  if (rest.length > most) return fail('Too many arguments.');
  if (verb === 'help') return localectl(ctx, ['--help']);
  const console_ = () => /^KEYMAP="?([^"\n]*)/m.exec(m.text('/etc/vconsole.conf'))?.[1] ?? '', x11 = () => /Option "XkbLayout" "([^"]*)"/.exec(m.text('/etc/X11/xorg.conf.d/00-keyboard.conf'))?.[1] ?? '';
  if (verb === 'status') {
    const values = read(m).filter(([key]) => /^LANG|^LC_/.test(key)), label = (text: string) => ctx.outTty && ubuntu ? `\x1b[0;94m${text}\x1b[0m` : text, unset = ctx.outTty ? grey('(unset)') : '(unset)';
    ctx.out(`${values.length ? values.map(([key, value], i) => `${label(i ? ' '.repeat(14) : 'System Locale:')} ${key}=${value}\n`).join('') : `${label('System Locale:')} ${unset}\n`}${label('    VC Keymap:')} ${console_() || unset}\n${label('   X11 Layout:')} ${x11() || unset}\n`);
    return 0;
  }
  if (verb === 'list-locales') { await page(ctx, `${locales(m).map(name => full(name)).sort().join('\n')}\n`, { pager: !o.has('no-pager') }); return 0; }
  if (verb === 'list-keymaps') { if (ubuntu) { ctx.err('Failed to read list of keymaps: No such file or directory\n'); return 1; } await page(ctx, `${KEYMAPS.join('\n')}\n`, { pager: !o.has('no-pager') }); return 0; }
  if (verb.startsWith('list-x11')) { ctx.err('Failed to open keyboard mapping list. No such file or directory\n'); return 1; }
  if (verb === 'set-locale') {
    const given = rest.length === 1 && !rest[0].includes('=') && rest[0] ? [['LANG', rest[0]]] : rest.map(word => { const at = word.indexOf('='); return at < 0 ? [word, ''] : [word.slice(0, at), word.slice(at + 1)]; });
    for (const [i, [key]] of given.entries()) if (!rest[i]) return fail('Failed to issue method call: Invalid locale specification: ');
      else if (key !== 'LANG' && key !== 'LANGUAGE' && !KINDS.includes(key)) return fail(`Failed to issue method call: Locale assignment ${rest[i]} not valid, refusing.`);
    for (const [key, value] of given) if (key !== 'LANGUAGE' && !has(m, value)) {
      if (!ubuntu) return fail(`Failed to issue method call: Locale ${value} not installed, refusing.`);
      if (!supported(m).some(line => line.startsWith(`${full(value)} `))) return fail(`Failed to issue method call: Cannot enable locale generation for invalid locale: ${value}`);
    }
    if (!root(ctx)) return fail(`Failed to issue method call: ${NEEDS_AUTH}`);
    // Ubuntu makes a locale it does not have yet.
    for (const [key, value] of given) if (ubuntu && key !== 'LANGUAGE' && !has(m, value)) await localeGen({ ...ctx, out: () => {} }, [value]);
    const kept = given.some(([key]) => key === 'LANG') ? given : [...read(m).filter(([key]) => !given.some(([other]) => other === key)), ...given];
    m.fs.write(settings(m), kept.map(([key, value]) => ubuntu ? `${key}=${value}\n` : `${key}="${value}"\n`).join(''), ROOT);
    return 0;
  }
  // set-keymap, set-x11-keymap
  if (ubuntu) return fail('Setting X11 and console keymaps is not supported in Debian.');
  const [map] = rest;
  if (verb === 'set-keymap' && !KEYMAPS.includes(map)) return fail(`Failed to set keymap: Keymap ${map} is not installed.`);
  if (!root(ctx)) return fail(`Failed to set keymap: ${NEEDS_AUTH}`);
  const layout = map.slice(0, 2) === 'uk' ? 'gb' : map.slice(0, 2);
  if (verb === 'set-keymap' || !o.has('no-convert')) { const lines = m.text('/etc/vconsole.conf').split('\n').filter(line => line && !line.startsWith('KEYMAP=')); m.put('/etc/vconsole.conf', `KEYMAP="${map}"\n${lines.map(line => `${line}\n`).join('')}`); }
  if (verb === 'set-x11-keymap' || !o.has('no-convert')) m.put('/etc/X11/xorg.conf.d/00-keyboard.conf', `# Written by systemd-localed(8), read by systemd-localed and Xorg. It's\n# probably wise not to edit this file manually. Use localectl(1) to\n# update this file.\nSection "InputClass"\n        Identifier "system-keyboard"\n        MatchIsKeyboard "on"\n        Option "XkbLayout" "${layout}"\nEndSection\n`);
  return 0;
}

textPrograms({ locale, 'locale-gen': localeGen, 'update-locale': updateLocale, localectl });
sbin('locale-gen', 'update-locale');
only('ubuntu', 'locale-gen', 'update-locale');
prepare(m => {
  if (m.distro === 'rhel') { m.put('/etc/locale.conf', 'LANG="C.UTF-8"\n'); m.put('/etc/vconsole.conf', 'KEYMAP="us"\nFONT="eurlatgr"\n'); return; }
  const line = (name: string) => `${name}.UTF-8 UTF-8`;
  m.put('/usr/share/i18n/SUPPORTED', KNOWN.map(name => `${line(name)}\n`).join(''));
  m.put('/etc/locale.gen', `# This file lists locales that you wish to have built. You can find a list
# of valid supported locales at /usr/share/i18n/SUPPORTED, and you can add
# user defined locales to /usr/local/share/i18n/SUPPORTED. If you change
# this file, you need to rerun locale-gen.
# （練習用に、行を減らしてあります。使いたいロケールの行の # を取って、locale-gen を実行します）


${LISTED.map(name => `# ${line(name)}\n`).join('')}`);
  m.put('/var/lib/locales/supported.d/ja', 'ja_JP.UTF-8 UTF-8\n');
  m.put('/etc/locale.conf', 'LANG=C.UTF-8\n');
  m.fs.mkdirp('/etc/default');
  m.fs.symlink('../locale.conf', '/etc/default/locale', ROOT);
});
