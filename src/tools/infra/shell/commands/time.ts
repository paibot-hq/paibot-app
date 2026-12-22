// The date and the clocks: date, hwclock, timedatectl, tzselect; the rest of the family is in ./time-*.ts.
import { NEEDS_AUTH, moment, page, parseSpan, stamp } from './systemd-lib.ts';
import type { Ctx } from '../shell.ts';
import { log, startUnit, stopUnit } from '../state.ts';
import { FsError, ROOT } from '../vfs.ts';
import { only, prepare, sbin } from '../world.ts';
import { dateWords, formatDate, formatIn, formatLocal, fromLocal, localParts, parseDate, partsIn, validZone, ZONE_NAMES, zoneName } from '../zone.ts';
import { complain, unknownVerb, VERSION } from './services.ts';
import { disable, enable } from './systemd.ts';
import { bad, options, plain, textPrograms } from './text-lib.ts';
import { answering, clocks, ntpOn, ntpUnit, root, rtcNow, setClock, synced } from './time-lib.ts';
import './time-cal.ts';
import './time-chrony.ts';
import './time-host.ts';
import './time-locale.ts';

type Env = { env(name: string): string | undefined };

// date
const ISO: Record<string, string> = { hours: '%Y-%m-%dT%H%:z', minutes: '%Y-%m-%dT%H:%M%:z', date: '%Y-%m-%d', seconds: '%Y-%m-%dT%H:%M:%S%:z', ns: '%Y-%m-%dT%H:%M:%S,%N%:z' };
const RFC: Record<string, string> = { date: '%Y-%m-%d', seconds: '%Y-%m-%d %H:%M:%S%:z', ns: '%Y-%m-%d %H:%M:%S.%N%:z' };
const PLAIN = { C: '%a %b %e %H:%M:%S %Z %Y', ja: '%Y年 %b %e日 %A %H:%M:%S %Z', en: '%a %b %e %r %Z %Y' };
function chosen(ctx: Ctx, table: Record<string, string>, option: string, word: string): string {
  const hits = Object.keys(table).filter(name => name === word), found = hits.length ? hits : Object.keys(table).filter(name => word && name.startsWith(word));
  if (found.length === 1) return table[found[0]];
  throw bad(ctx, `invalid argument ‘${word}’ for ‘${option}’\nValid arguments are:\n${Object.keys(table).map(name => `  - ‘${name}’`).join('\n')}`);
}
async function date(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx;
  const o = options(ctx, args, ['date|d=', 'file|f=', 'iso-8601|I=?', 'resolution', 'rfc-email|rfc-822|rfc-2822|R', 'rfc-3339=', 'reference|r=', 'set|s=', 'utc|universal|uct|u', '!debug'], {
    usage: '[オプション]... [+書式]', does: '日付と時刻を、書式の形で表示する。-s（と root の権限）で時計を合わせる。\n書式: %Y 年 %m 月 %d 日 %H 時 %M 分 %S 秒 %a 曜日 %F 年-月-日 %T 時:分:秒 %s 1970年からの秒数 %Z %z タイムゾーン',
    words: { date: '今の代わりに使う日時（"2027-01-18 09:00"、"3 days ago"、"next monday" など）', file: 'ファイルの1行ずつを -d のように読む', 'iso-8601': 'ISO 8601 の形で表示する（date hours minutes seconds ns）', resolution: '時計の細かさを表示する', 'rfc-email': 'メールの日付の形で表示する', 'rfc-3339': 'RFC 3339 の形で表示する（date seconds ns）', reference: 'ファイルの更新時刻を表示する', set: '時計を合わせる', utc: '世界協定時（UTC）で表示する' },
  });
  const formats = o.list.filter(([key]) => ['iso-8601', 'rfc-email', 'rfc-3339'].includes(key)).map(([key, word]) => key === 'rfc-email' ? '%a, %d %b %Y %H:%M:%S %z' : key === 'rfc-3339' ? chosen(ctx, RFC, '--rfc-3339', word) : word ? chosen(ctx, ISO, '--iso-8601', word) : ISO.date);
  if (formats.length > 1) throw plain(ctx, 'multiple output formats specified');
  const from = ['date', 'file', 'reference', 'resolution'].filter(o.has);
  if (from.length > 1) throw bad(ctx, 'the options to specify dates for printing are mutually exclusive');
  if (from.length && o.has('set')) throw bad(ctx, 'the options to print and set the time may not be used together');
  const env: Env = o.has('utc') ? { env: name => name === 'TZ' ? 'UTC' : sh.env(name) } : sh;
  // What is left: +FORMAT, or the old way to set the clock, MMDDhhmm[[CC]YY][.ss].
  let format = formats[0], stand = o.rest[0];
  if (o.rest.length > 1) throw bad(ctx, `extra operand ‘${o.rest[1]}’`);
  if (stand?.startsWith('+')) { if (format) throw plain(ctx, 'multiple output formats specified'); format = stand.slice(1); stand = undefined as unknown as string; }
  if (stand !== undefined && (from.length || o.has('set'))) throw bad(ctx, `the argument ‘${stand}’ lacks a leading '+';\nwhen using an option to specify date(s), any non-option\nargument must be a format string beginning with '+'`);
  if (o.has('resolution')) { ctx.out(`${format ? formatIn('UTC', 0, format) : '0.000000001'}\n`); return 0; }
  const mail = formats[0]?.startsWith('%a,'), words = format === undefined ? PLAIN[dateWords(m, env)] : format;
  const print = (at: number) => ctx.out(`${mail ? formatDate(m, env, at, words) : formatLocal(m, env, at, words)}\n`);
  const read = (text: string): number | null => {
    const inner = /^\s*TZ="([^"]*)"\s*/.exec(text);
    if (inner) return parseDate(m, { env: name => name === 'TZ' ? inner[1] : sh.env(name) }, text.slice(inner[0].length));
    return parseDate(m, env, text);
  };
  const invalid = (text: string) => { ctx.err(`date: invalid date ‘${text}’\n`); return 1; };
  if (o.has('file')) {
    const name = o.get('file')!;
    let text: string, status = 0;
    try { text = name === '-' ? await ctx.in.all() : m.fs.read(name, sh.cred, sh.cwd); } catch (error) { if (!(error instanceof FsError)) throw error; ctx.err(`date: ${name}: ${error.message}\n`); return 1; }
    for (const line of text.replace(/\n$/, '').split('\n')) { const at = read(line); if (at === null) status = invalid(line); else print(at); }
    return status;
  }
  if (o.has('reference')) { const name = o.get('reference')!; try { print(m.fs.resolve(name, sh.cred, sh.cwd).node.mtime); return 0; } catch (error) { if (!(error instanceof FsError)) throw error; ctx.err(`date: ${name}: ${error.message}\n`); return 1; } }
  if (o.has('date')) { const at = read(o.get('date')!); if (at === null) return invalid(o.get('date')!); print(at); return 0; }
  if (stand === undefined && !o.has('set')) { print(m.now()); return 0; }
  let to: number | null;
  if (stand !== undefined) {
    const f = /^(\d\d)(\d\d)(\d\d)(\d\d)(\d{4}|\d\d)?(?:\.(\d\d))?$/.exec(stand), year = f?.[5] ? f[5].length === 4 ? Number(f[5]) : Number(f[5]) + (Number(f[5]) < 69 ? 2000 : 1900) : localParts(m, env, m.now()).year;
    to = f && Number(f[1]) >= 1 && Number(f[1]) <= 12 && Number(f[2]) >= 1 && Number(f[2]) <= 31 && Number(f[3]) < 24 && Number(f[4]) < 60 ? fromLocal(m, env, year, Number(f[1]), Number(f[2]), Number(f[3]), Number(f[4]), Number(f[6] ?? 0)) : null;
  } else to = read(o.get('set')!);
  if (to === null) return invalid(stand ?? o.get('set')!);
  if (root(ctx)) setClock(m, to); else ctx.err('date: cannot set date: Operation not permitted\n');
  print(to);
  return root(ctx) ? 0 : 1;
}

// hwclock: the clock on the board. Only root may read it.
function hwclock(ctx: Ctx, args: string[]): number {
  const { m, sh } = ctx, c = clocks(m);
  if (args.some(arg => arg === '-V' || arg === '--version')) { ctx.out(`hwclock from util-linux ${m.distro === 'ubuntu' ? '2.39.3' : '2.37.4'}\n`); return 0; }
  const o = options(ctx, args, ['show|r', 'get', 'set', 'hctosys|s', 'systohc|w', '!systz', '!adjust|a', '!param-get', '!param-set', '!predict', 'utc|u', 'localtime|l', '!rtc|f', '!directisa', 'date=', '!delay', '!update-drift', '!noadjfile', '!adjfile', '!test', '!verbose|v'], {
    usage: '[機能] [オプション]...', does: 'ハードウェアの時計（RTC。電源を切っても動き続ける時計）を見る・合わせる。',
    words: { show: 'ハードウェアの時計の時刻を表示する（何も書かないときと同じ）', set: 'ハードウェアの時計を --date の時刻に合わせる', hctosys: 'ハードウェアの時計から、システムの時計を合わせる', systohc: 'システムの時計から、ハードウェアの時計を合わせる', utc: 'ハードウェアの時計は UTC', localtime: 'ハードウェアの時計は、その土地の時刻', date: '--set で使う時刻' },
  });
  if (o.rest.length) throw bad(ctx, `${o.rest.length} too many arguments given`);
  const jobs = ['show', 'get', 'set', 'hctosys', 'systohc'].filter(o.has);
  if (jobs.length > 1) throw plain(ctx, `mutually exclusive arguments: ${['--show', '--hctosys', '--systohc', '--set', '--get'].filter(name => jobs.includes(name.slice(2))).join(' ')}`);
  if (!root(ctx)) { ctx.err('hwclock: Cannot access the Hardware Clock via any known method.\nhwclock: Use the --verbose option to see the details of our search for an access method.\n'); return 1; }
  const [job = 'show'] = jobs;
  const mode = () => { if (o.has('localtime') || o.has('utc')) c.local = o.has('localtime'); m.put('/etc/adjtime', `0.000000 ${Math.floor(m.world.now() / 1000)} 0.000000\n${Math.floor(m.world.now() / 1000)}\n${c.local ? 'LOCAL' : 'UTC'}\n`); };
  if (job === 'show' || job === 'get') ctx.out(`${formatDate(m, sh, rtcNow(m), '%Y-%m-%d %H:%M:%S.%6N%:z')}\n`);
  else if (job === 'hctosys') setClock(m, rtcNow(m));
  else if (job === 'systohc') { c.rtc = m.skew; mode(); }
  else {
    const text = o.get('date'), at = text === undefined ? null : parseDate(m, sh, text);
    if (text === undefined) throw plain(ctx, '--date is required for --set or --predict');
    if (at === null) throw plain(ctx, `invalid date '${text}'`);
    c.rtc = at - m.world.now(); mode();
  }
  return 0;
}

// timedatectl
const boolean = (text: string) => /^(1|yes|y|true|t|on)$/i.test(text) ? true : /^(0|no|n|false|f|off)$/i.test(text) ? false : null;
const TIME_VERBS = ['status', 'show', 'set-time', 'set-timezone', 'list-timezones', 'set-local-rtc', 'set-ntp', 'timesync-status', 'show-timesync', 'ntp-servers', 'revert', 'help'];
async function timedatectl(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, ubuntu = m.distro === 'ubuntu';
  if (args.includes('--version')) { ctx.out(VERSION(m)); return 0; }
  const o = options(ctx, args, ['no-pager', 'no-ask-password', '!host|H', '!machine|M', 'adjust-system-clock', '!monitor', 'property|p=', 'all|a', 'value'], {
    usage: '[OPTIONS...] COMMAND ...', tail: '',
    does: `時刻とタイムゾーンの設定を見る・変える。\n\nコマンド:\n  status                    今の設定を表示する（何も書かないときと同じ）\n  show                      名前=値 の形で表示する\n  set-time "年-月-日 時:分"   時計を合わせる（自動の時刻合わせを止めてから）\n  set-timezone 名前         タイムゾーンを変える（例 Asia/Tokyo）\n  list-timezones            タイムゾーンの名前を並べる\n  set-local-rtc 0|1         ハードウェアの時計を、その土地の時刻で使うか\n  set-ntp 0|1               ネットワークからの自動の時刻合わせを使うか${ubuntu ? '\n  timesync-status           systemd-timesyncd の様子を表示する\n  show-timesync             それを 名前=値 の形で表示する' : ''}`,
    words: { 'no-pager': '長い表示も less に渡さない', 'no-ask-password': 'パスワードを聞かない', 'adjust-system-clock': 'set-local-rtc のときに、システムの時計も合わせ直す', property: 'show で、この名前だけを表示する', all: 'show で、空の値も表示する', value: 'show で、値だけを表示する' },
  });
  const [verb = 'status', ...rest] = o.rest, c = clocks(m), now = m.now(), zone = zoneName(m, null), unit = ntpUnit(m);
  const fail = (text: string) => { complain(ctx, text); return 1; }, few = () => fail('Too few arguments.'), many = () => fail('Too many arguments.');
  if (!TIME_VERBS.includes(verb)) return unknownVerb(ctx, verb, TIME_VERBS);
  const wants: Record<string, [number, number]> = { 'set-time': [1, 1], 'set-timezone': [1, 1], 'set-local-rtc': [1, 1], 'set-ntp': [1, 1], 'ntp-servers': [2, 99], revert: [1, 1] }, [least, most] = wants[verb] ?? [0, 0];
  if (rest.length < least) return few();
  if (rest.length > most) return many();
  const rtc = formatDate(m, c.local ? null : { env: () => 'UTC' }, rtcNow(m), '%a %Y-%m-%d %H:%M:%S');
  const listed = (pairs: [string, string][]) => { const names = o.list.filter(([key]) => key === 'property').flatMap(([, text]) => text.split(',')); for (const [key, text] of pairs) if (!names.length || names.includes(key)) ctx.out(o.has('value') ? `${text}\n` : `${key}=${text}\n`); return 0; };
  if (verb === 'help') return timedatectl(ctx, ['--help']);
  if (verb === 'status') {
    const p = partsIn(zone, now), row = (label: string, text: string) => `${label.padStart(25)}: ${text}\n`;
    ctx.out(row('Local time', stamp(m, sh.env('TZ') ? sh : null, now)) + row('Universal time', formatDate(m, { env: () => 'UTC' }, now, '%a %Y-%m-%d %H:%M:%S UTC')) + row('RTC time', rtc) + row('Time zone', `${zone} (${p.zone}, ${formatIn(zone, now, '%z')})`)
      + row('System clock synchronized', synced(m) ? 'yes' : 'no') + row('NTP service', !unit ? 'n/a' : ntpOn(m) ? 'active' : 'inactive') + row('RTC in local TZ', c.local ? 'yes' : 'no')
      + (c.local ? "\nWarning: The system is configured to read the RTC time in the local time zone.\n         This mode cannot be fully supported. It will create various problems\n         with time zone changes and daylight saving time adjustments. The RTC\n         time is never updated, it relies on external facilities to maintain it.\n         If at all possible, use RTC in UTC by calling\n         'timedatectl set-local-rtc 0'.\n" : ''));
    return 0;
  }
  if (verb === 'show') return listed([['Timezone', zone], ['LocalRTC', c.local ? 'yes' : 'no'], ['CanNTP', unit ? 'yes' : 'no'], ['NTP', ntpOn(m) ? 'yes' : 'no'], ['NTPSynchronized', synced(m) ? 'yes' : 'no'], ['TimeUSec', stamp(m, null, now)], ['RTCTimeUSec', stamp(m, null, rtcNow(m))]]);
  if (verb === 'list-timezones') { await page(ctx, `${ZONE_NAMES.join('\n')}\n`, { pager: !o.has('no-pager') }); return 0; }
  if (verb === 'timesync-status' || verb === 'show-timesync') {
    if (unit?.name !== 'systemd-timesyncd.service' || !ntpOn(m)) return fail(verb === 'show-timesync' ? 'Failed to parse bus message: No route to host' : `Failed to query server: ${ubuntu ? 'The name org.freedesktop.timesync1 was not provided by any .service files' : 'The name is not activatable'}`);
    const [from] = answering(m), poll = Math.max(1, 5);
    if (verb === 'show-timesync') return listed([['SystemNTPServers', (clocks(m).servers ?? []).join(' ')], ...from ? [['ServerName', from.name], ['ServerAddress', from.ip]] as [string, string][] : [], ['RootDistanceMaxUSec', '5s'], ['PollIntervalMinUSec', '32s'], ['PollIntervalMaxUSec', '34min 8s'], ['PollIntervalUSec', '34min 8s'], ['Frequency', '809042']]);
    if (!from) { ctx.out(`${'Server'.padStart(13)}: n/a (${clocks(m).servers?.[0] ?? 'n/a'})\n${'Poll interval'.padStart(13)}: 32s (min: 32s; max 34min 8s)\n${'Packet count'.padStart(13)}: 0\n`); return 0; }
    for (const [label, text] of [['Server', `${from.ip} (${from.name})`], ['Poll interval', '34min 8s (min: 32s; max 34min 8s)'], ['Leap', 'normal'], ['Version', '4'], ['Stratum', '2'], ['Reference', 'C0000219'], ['Precision', '1us (-25)'], ['Root distance', '1.182ms (max: 5s)'], ['Offset', m.skew ? `${(-m.skew / 1000).toFixed(0)}s` : '+123us'], ['Delay', '412us'], ['Jitter', '287us'], ['Packet count', String(poll)], ['Frequency', '+12.345ppm']]) ctx.out(`${label.padStart(13)}: ${text}\n`);
    return 0;
  }
  if (verb === 'ntp-servers' || verb === 'revert') { ctx.err(`timedatectl: ${verb}: このコマンドは練習用の環境では使えません\n`); return 2; }
  const allowed = (what: string) => root(ctx) || (fail(`${what}: ${NEEDS_AUTH}`), false);
  const say = (message: string) => log(m, 'systemd-timedated', message, { pid: 1190, unit: 'systemd-timedated.service' });
  if (verb === 'set-time') {
    const at = moment(m, null, rest[0]) ?? (parseSpan(rest[0]) === null ? null : m.now() + parseSpan(rest[0])!);
    if (at === null) return fail(`Failed to parse time specification '${rest[0]}': Invalid argument`);
    if (ntpOn(m)) return fail('Failed to set time: Automatic time synchronization is enabled');
    if (!allowed('Failed to set time')) return 1;
    setClock(m, at); c.rtc = m.skew;
    say(`Changed local time to ${stamp(m, null, at)}`);
    return 0;
  }
  if (verb === 'set-timezone') {
    if (!validZone(rest[0]) || (!ZONE_NAMES.includes(rest[0]) && !m.fs.has(`/usr/share/zoneinfo/${rest[0]}`))) return fail(`Failed to set time zone: Invalid or not installed time zone '${rest[0]}'`);
    if (!allowed('Failed to set time zone')) return 1;
    if (m.fs.has('/etc/localtime', ROOT, '/', false)) m.fs.unlink('/etc/localtime', ROOT);
    m.fs.symlink(`${ubuntu ? '' : '..'}/usr/share/zoneinfo/${rest[0]}`, '/etc/localtime', ROOT);
    if (zone !== rest[0]) say(`Changed time zone to '${rest[0]}' (${partsIn(rest[0], now).zone}).`);
    return 0;
  }
  const value = boolean(rest[0]);
  if (value === null) return fail(`Failed to parse ${verb === 'set-ntp' ? 'NTP' : 'local RTC'} setting '${rest[0]}': Invalid argument`);
  if (verb === 'set-local-rtc') { if (!allowed('Failed to set local RTC')) return 1; c.local = value; m.put('/etc/adjtime', `0.0 0 0\n0\n${value ? 'LOCAL' : 'UTC'}\n`); say(`RTC configured to ${value ? 'local time' : 'UTC'}.`); return 0; }
  if (!unit) return fail('Failed to set ntp: NTP not supported');
  if (!allowed('Failed to set ntp')) return 1;
  if (value) { enable(m, unit.name); startUnit(m, unit.name); } else { disable(m, unit.name); stopUnit(m, unit.name); }
  return 0;
}

// tzselect: asks for a place, and tells what to write in TZ. The countries of Asia are all here; of the others only some.
const ASIA = 'Afghanistan=Kabul|Antarctica=Riyadh:Syowa;Singapore:peninsular Malaysia, Concordia|Armenia=Yerevan|Australia=Tokyo:Eyre Bird Observatory|Azerbaijan=Baku|Bahrain=Qatar|Bangladesh=Dhaka|Bhutan=Thimphu|Brunei=Kuching:Sabah, Sarawak|Cambodia=Bangkok:north Vietnam|China=Shanghai:Beijing Time;Urumqi:Xinjiang Time|Christmas Island=Bangkok:north Vietnam|Cocos (Keeling) Islands=Yangon|Cyprus=Nicosia:most of Cyprus;Famagusta:Northern Cyprus|East Timor=Dili|French S. Terr.=Dubai:Crozet|Georgia=Tbilisi|Hong Kong=Hong_Kong|India=Kolkata|Indonesia=Jakarta:Java, Sumatra;Pontianak:Borneo (west, central);Makassar:Borneo (east, south), Sulawesi/Celebes, Bali, Nusa Tengarra, Timor (west);Jayapura:New Guinea (West Papua / Irian Jaya), Malukus/Moluccas|Iran=Tehran|Iraq=Baghdad|Israel=Jerusalem|Japan=Tokyo:Eyre Bird Observatory|Jordan=Amman|Kazakhstan=Almaty:most of Kazakhstan;Qyzylorda:Qyzylorda/Kyzylorda/Kzyl-Orda;Qostanay:Qostanay/Kostanay/Kustanay;Aqtobe:Aqtöbe/Aktobe;Aqtau:Mangghystaū/Mankistau;Atyrau:Atyraū/Atirau/Gur’yev;Oral:West Kazakhstan|Korea (North)=Pyongyang|Korea (South)=Seoul|Kuwait=Riyadh:Syowa|Kyrgyzstan=Bishkek|Laos=Bangkok:north Vietnam|Lebanon=Beirut|Macau=Macau|Malaysia=Kuching:Sabah, Sarawak;Singapore:peninsular Malaysia, Concordia|Mongolia=Ulaanbaatar:most of Mongolia;Hovd:Bayan-Ölgii, Hovd, Uvs|Myanmar (Burma)=Yangon|Nepal=Kathmandu|Oman=Dubai:Crozet|Pakistan=Karachi|Palestine=Gaza:Gaza Strip;Hebron:West Bank|Philippines=Manila|Qatar=Qatar|Russia=Yekaterinburg:MSK+02 - Urals;Omsk:MSK+03 - Omsk;Novosibirsk:MSK+04 - Novosibirsk;Barnaul:MSK+04 - Altai;Tomsk:MSK+04 - Tomsk;Novokuznetsk:MSK+04 - Kemerovo;Krasnoyarsk:MSK+04 - Krasnoyarsk area;Irkutsk:MSK+05 - Irkutsk, Buryatia;Chita:MSK+06 - Zabaykalsky;Yakutsk:MSK+06 - Lena River;Khandyga:MSK+06 - Tomponsky, Ust-Maysky;Vladivostok:MSK+07 - Amur River;Ust-Nera:MSK+07 - Oymyakonsky;Magadan:MSK+08 - Magadan;Sakhalin:MSK+08 - Sakhalin Island;Srednekolymsk:MSK+08 - Sakha (E), N Kuril Is;Kamchatka:MSK+09 - Kamchatka;Anadyr:MSK+09 - Bering Sea|Réunion=Dubai:Crozet|Saudi Arabia=Riyadh:Syowa|Seychelles=Dubai:Crozet|Singapore=Singapore:peninsular Malaysia, Concordia|Sri Lanka=Colombo|Syria=Damascus|Taiwan=Taipei|Tajikistan=Dushanbe|Thailand=Bangkok:north Vietnam|Turkmenistan=Ashgabat|United Arab Emirates=Dubai:Crozet|Uzbekistan=Samarkand:Uzbekistan (west);Tashkent:Uzbekistan (east)|Vietnam=Bangkok:north Vietnam;Ho_Chi_Minh:south Vietnam|Yemen=Riyadh:Syowa';
const PLACES: [string, string, string][] = [
  ['Africa', 'Africa/', 'Algeria=Algiers|Egypt=Cairo|Ghana=Abidjan|Kenya=Nairobi|Morocco=Casablanca|Nigeria=Lagos|South Africa=Johannesburg'],
  ['Americas', 'America/', 'Argentina=Argentina/Buenos_Aires|Brazil=Sao_Paulo|Canada=Toronto:Eastern - ON & QC (most areas);Halifax:Atlantic - NS (most areas), PE;Winnipeg:Central - ON (west), Manitoba;Edmonton:Mountain - AB, BC(E), NT(E), SK(W);Vancouver:Pacific - BC (most areas)|Chile=Santiago:most of Chile;Punta_Arenas:Region of Magallanes|Colombia=Bogota|Mexico=Mexico_City|Peru=Lima|United States=New_York:Eastern (most areas);Chicago:Central (most areas);Denver:Mountain (most areas);Phoenix:MST - AZ (except Navajo);Los_Angeles:Pacific;Anchorage:Alaska (most areas)'],
  ['Antarctica', 'Antarctica/', 'Antarctica=Casey:Casey;Davis:Davis;Mawson:Mawson;Vostok:Vostok'], ['Asia', 'Asia/', ASIA],
  ['Atlantic Ocean', 'Atlantic/', 'Bermuda=Bermuda|Cape Verde=Cape_Verde|Portugal=Madeira:Madeira Islands;Azores:Azores|Spain=Canary'],
  ['Australia', 'Australia/', 'Australia=Lord_Howe:Lord Howe Island;Hobart:Tasmania;Melbourne:Victoria;Sydney:New South Wales (most areas);Brisbane:Queensland (most areas);Adelaide:South Australia;Darwin:Northern Territory;Perth:Western Australia (most areas)'],
  ['Europe', 'Europe/', 'Belgium=Brussels|Britain (UK)=London|Finland=Helsinki|France=Paris|Germany=Berlin|Greece=Athens|Ireland=Dublin|Italy=Rome|Netherlands=Brussels|Norway=Berlin|Poland=Warsaw|Portugal=Lisbon|Russia=Moscow|Spain=Madrid|Sweden=Berlin|Switzerland=Zurich|Turkey=Istanbul|Ukraine=Kyiv'],
  ['Indian Ocean', 'Indian/', 'Maldives=Maldives|Mauritius=Mauritius'], ['Pacific Ocean', 'Pacific/', 'Fiji=Fiji|Guam=Guam|New Zealand=Auckland:New Zealand time;Chatham:Chatham Islands|Papua New Guinea=Port_Moresby|United States=Honolulu'],
];
// A menu as bash's `select` lays it out, and the answer (null at the end of input).
async function select(ctx: Ctx, words: string[]): Promise<number | null> {
  const digits = String(words.length).length, wide = Math.max(...words.map(word => word.length)) + digits + 4, columns = Math.max(1, Math.floor(ctx.sh.host.columns / wide));
  let rows = Math.ceil(words.length / columns);
  if (rows === 1) rows = words.length;
  const indent = (from: number, to: number) => { let out = ''; while (from < to) if (Math.floor(to / 8) > Math.floor(from / 8)) { out += '\t'; from += 8 - from % 8; } else { out += ' '; from++; } return out; };
  const menu = Array.from({ length: rows }, (_, row) => {
    let line = '', at = 0;
    for (let i = row; i < words.length; i += rows, at += wide) { const cell = `${String(i + 1).padStart(at ? digits : String(rows).length)}) ${words[i]}`; line += cell; if (i + rows < words.length) line += indent(at + cell.length, at + wide); }
    return `${line}\n`;
  }).join('');
  ctx.err(menu);
  for (;;) {
    const answer = await ctx.sh.host.ask('#? ');
    if (answer === null) return null;
    if (answer.trim() === '') { ctx.err(menu); continue; }
    const n = Number(answer);
    if (Number.isInteger(n) && n >= 1 && n <= words.length) return n - 1;
    ctx.err('Please enter a number in range.\n');
  }
}
async function tzselect(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx;
  if (args[0] === '--version') { ctx.out(m.distro === 'ubuntu' ? 'tzselect (Ubuntu GLIBC 2.39-0ubuntu8.13) 2.39\n' : 'tzselect (GNU libc) 2.34\n'); return 0; }
  if (args[0] === '--help') { ctx.out('Usage: tzselect [--version] [--help]\n大陸と国を順に選んで、タイムゾーンの名前を調べる。設定は変わらない（変えるのは timedatectl set-timezone）。\n'); return 0; }
  if (args[0] === '-c' || args[0] === '-n') { ctx.err(`tzselect: ${args[0]}: このオプションは練習用の環境では使えません\n`); return 2; }
  if (args.length) { ctx.err(`/usr/bin/tzselect: ${args[0]}: unknown option; try '/usr/bin/tzselect --help'\n`); return 1; }
  ctx.err('Please identify a location so that time zone rules can be set correctly.\n');
  for (;;) {
    ctx.err('Please select a continent, ocean, "coord", or "TZ".\n');
    const continent = await select(ctx, [...PLACES.map(([name]) => name), 'coord - I want to use geographical coordinates.', 'TZ - I want to specify the timezone using the Posix TZ format.']);
    if (continent === null) return 1;
    let zone = '', told: string[] = [];
    if (continent === PLACES.length) { ctx.err('tzselect: coord: この選び方は練習用の環境では使えません\n'); return 2; }
    if (continent > PLACES.length) {
      ctx.err('Please enter the desired value of the TZ environment variable.\nFor example, AEST-10 is abbreviated AEST and is 10 hours\nahead (east) of Greenwich, with no daylight saving time.\n');
      while (!/^(<[-+\w]{3,}>|[A-Za-z]{3,})[-+]?\d{1,2}(:\d\d)?/.test(zone)) { const given = await ctx.sh.host.ask(''); if (given === null) return 1; zone = given; if (!/^(<[-+\w]{3,}>|[A-Za-z]{3,})[-+]?\d/.test(zone)) ctx.err(`'${zone}' is not a conforming POSIX timezone string.\n`); }
      told = [`TZ='${zone}'`];
    } else {
      const [, area, list] = PLACES[continent], countries = list.split('|').map(one => { const at = one.indexOf('='); return { name: one.slice(0, at), zones: one.slice(at + 1).split(';').map(text => { const [name, ...about] = text.split(':'); return { name, about: about.join(':') }; }) }; });
      let country = 0;
      if (countries.length > 1) { ctx.err('Please select a country whose clocks agree with yours.\n'); const picked = await select(ctx, countries.map(one => one.name)); if (picked === null) return 1; country = picked; }
      const { name, zones } = countries[country];
      let which = 0;
      if (zones.length > 1) { ctx.err('Please select one of the following timezones.\n'); const picked = await select(ctx, zones.map(one => one.about)); if (picked === null) return 1; which = picked; }
      zone = `${area}${zones[which].name}`; told = [name, ...zones[which].about ? [zones[which].about] : []];
    }
    const now = m.now(), shown = (at: string) => formatIn(at, now, '%a %b %e %H:%M:%S %Z %Y');
    ctx.err(`\nThe following information has been given:\n\n${told.map(line => `\t${line}\n`).join('')}\nTherefore TZ='${zone}' will be used.\nSelected time is now:\t${shown(zone)}.\nUniversal Time is now:\t${shown('UTC')}.\nIs the above information OK?\n`);
    const fine = await select(ctx, ['Yes', 'No']);
    if (fine === null) return 1;
    if (fine === 0) {
      ctx.err(`\nYou can make this change permanent for yourself by appending the line\n\tTZ='${zone}'; export TZ\nto the file '.profile' in your home directory; then log out and log in again.\n\nHere is that TZ value again, this time on standard output so that you\ncan use the /usr/bin/tzselect command in shell scripts:\n`);
      ctx.out(`${zone}\n`);
      return 0;
    }
    ctx.err('Please identify a location so that time zone rules can be set correctly.\n');
  }
}

textPrograms({ date, hwclock, timedatectl, tzselect });
sbin('hwclock');
only('rhel', 'chronyc');

prepare(m => {
  if (m.distro === 'ubuntu') m.put('/etc/systemd/timesyncd.conf', `#  This file is part of systemd.
#  （説明は練習用に短くしてあります。# で始まる行は、何も書かないときの値です）
#
# See timesyncd.conf(5) for details.

[Time]
NTP=ntp.example.lan
#FallbackNTP=ntp.example.com
#RootDistanceMaxSec=5
#PollIntervalMinSec=32
#PollIntervalMaxSec=2048
#ConnectionRetrySec=30
#SaveIntervalSec=60
`);
  else m.put('/etc/chrony.conf', `# 時刻合わせ（chronyd）の設定です（説明は練習用に短くしてあります）。

# 時刻をたずねるサーバー。iburst: 始めに続けてたずねて、早く合わせる
server ntp.example.lan iburst

# Use NTP servers from DHCP.
sourcedir /run/chrony-dhcp

# Record the rate at which the system clock gains/losses time.
driftfile /var/lib/chrony/drift

# Allow the system clock to be stepped in the first three updates
# if its offset is larger than 1 second.
makestep 1.0 3

# Enable kernel synchronization of the real-time clock (RTC).
rtcsync

# Allow NTP client access from local network.
#allow 192.168.0.0/16

# Specify file containing keys for NTP authentication.
keyfile /etc/chrony.keys

# Save NTS keys and cookies.
ntsdumpdir /var/lib/chrony

# Get TAI-UTC offset and leap seconds from the system tz database.
leapsectz right/UTC

# Specify directory for log files.
logdir /var/log/chrony
`);
  // The time service was started before its settings were here: it goes by them all the same.
  clocks(m).servers = undefined;
});
