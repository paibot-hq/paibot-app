// hostnamectl: the computer's name, and what it says of itself (/etc/machine-info).
import { NEEDS_AUTH } from './systemd-lib.ts';
import type { Ctx } from '../shell.ts';
import type { Machine } from '../machine.ts';
import { journal, log } from '../state.ts';
import { ROOT } from '../vfs.ts';
import { KERNEL, prepare } from '../world.ts';
import { complain, unknownVerb, VERSION } from './services.ts';
import { options, textPrograms } from './text-lib.ts';
import { root } from './time-lib.ts';

const SIGNS: Record<string, string> = { vm: '🖴', desktop: '🖥️', laptop: '💻', convertible: '💻', server: '🖳', handset: '🕻', watch: '⌚', embedded: '', container: '☐' };
const KEYS: Record<string, string> = { pretty: 'PRETTY_HOSTNAME', 'icon-name': 'ICON_NAME', chassis: 'CHASSIS', deployment: 'DEPLOYMENT', location: 'LOCATION' };
const infoOf = (m: Machine) => new Map([...m.text('/etc/machine-info').matchAll(/^(\w+)="?((?:[^"\\\n]|\\.)*)"?$/gm)].map(([, key, text]) => [key, text.replace(/\\(.)/g, '$1')] as const));
function setInfo(m: Machine, key: string, text: string) {
  const info = infoOf(m);
  if (text) info.set(key, text); else info.delete(key);
  const had = [...info.keys()];
  if (!had.length) { if (m.fs.has('/etc/machine-info')) m.fs.unlink('/etc/machine-info', ROOT); return; }
  m.put('/etc/machine-info', had.map(name => { const value = info.get(name)!; return `${name}=${/^[\w.,:@%/+-]*$/.test(value) ? value : `"${value.replace(/(["\\$`])/g, '\\$1')}"`}\n`; }).join(''));
}
const staticName = (m: Machine) => m.text('/etc/hostname').split('\n').map(line => line.trim()).find(line => line && !line.startsWith('#')) ?? '';
// What is left of a name when what a host name cannot hold is taken out ("bad name!" → badname).
const cleaned = (text: string) => text.replace(/[^A-Za-z0-9.-]/g, '').replace(/^[-.]+|[-.]+$/g, '').replace(/\.{2,}/g, '.').slice(0, 64);
const VERBS = ['status', 'hostname', 'set-hostname', 'icon-name', 'set-icon-name', 'chassis', 'set-chassis', 'deployment', 'set-deployment', 'location', 'set-location', 'help'];
const WHAT: Record<string, string> = { 'icon-name': 'icon name', chassis: 'chassis', deployment: 'deployment', location: 'location' };

function hostnamectl(ctx: Ctx, args: string[]): number {
  const { m } = ctx, ubuntu = m.distro === 'ubuntu';
  if (args.includes('--version')) { ctx.out(VERSION(m)); return 0; }
  const o = options(ctx, args, ['no-ask-password', '!host|H', '!machine|M', 'transient', 'static', 'pretty', '!json', '!j'], {
    usage: '[OPTIONS...] COMMAND ...', tail: '',
    does: 'コンピューターの名前（ホスト名）を見る・変える。\n\nコマンド:\n  status                    今の名前と、この機械のことを表示する（何も書かないときと同じ）\n  hostname [名前]           名前を表示する・変える（set-hostname 名前 とも書ける）\n  icon-name [名前]          アイコンの名前\n  chassis [種類]            機械の種類（desktop laptop server vm など）\n  deployment [名前]         使いみち（production など）\n  location [場所]           置いてある場所',
    words: { 'no-ask-password': 'パスワードを聞かない', transient: '再起動で消える名前だけ', static: '/etc/hostname の名前だけ', pretty: '空白や日本語も使える、見せるための名前だけ' },
  });
  const fail = (text: string) => { complain(ctx, text); return 1; }, [verb = 'status', ...rest] = o.rest, info = infoOf(m), fixed = staticName(m);
  if (!VERBS.includes(verb)) return unknownVerb(ctx, verb, ['status', 'hostname', 'help', 'icon-name', 'chassis', 'deployment', 'location']);
  const name = verb.replace(/^set-/, ''), setting = verb.startsWith('set-');
  if (setting && !rest.length) return fail('Too few arguments.');
  if (rest.length > (verb === 'status' || verb === 'help' ? 0 : 1)) return fail('Too many arguments.');
  if (verb === 'help') return hostnamectl(ctx, ['--help']);
  const only_ = ['static', 'transient', 'pretty'].filter(o.has);
  const denied = (what: string) => { if (root(ctx)) return false; fail(`Could not set ${what}: ${NEEDS_AUTH}`); return true; };
  if (name === 'hostname' && rest.length) {
    const [text] = rest, sets = only_.length ? only_ : ['pretty', 'static', 'transient'];
    if (denied(sets.includes('static') ? 'static hostname' : `${sets[0]} hostname`)) return 1;
    const plain = /^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$/.test(text) && text.length <= 64, clean = plain ? text : only_.length ? text : cleaned(text);
    if (sets.includes('pretty')) setInfo(m, 'PRETTY_HOSTNAME', plain && !only_.length ? '' : text);
    if (sets.includes('static') || sets.includes('transient')) {
      if (text && only_.length && !plain) return fail(`Could not set ${sets[0]} hostname: Invalid ${sets[0]} hostname '${text}'`);
      if (sets.includes('static')) { if (clean) m.put('/etc/hostname', `${clean}\n`); else if (m.fs.has('/etc/hostname')) m.fs.unlink('/etc/hostname', ROOT); }
      const old = m.hostname;
      m.hostname = clean || (sets.includes('static') ? 'localhost' : fixed || 'localhost');
      if (old !== m.hostname) { log(m, 'systemd-hostnamed', `Hostname set to <${m.hostname}> (static)`, { pid: 1188, unit: 'systemd-hostnamed.service' }); log(m, 'systemd-resolved', `System hostname changed to '${m.hostname}'.`, { unit: 'systemd-resolved.service' }); }
    }
    return 0;
  }
  if (name in WHAT) {
    if (!rest.length) { ctx.out(`${info.get(KEYS[name]) ?? (name === 'chassis' ? 'vm' : name === 'icon-name' ? 'computer-vm' : '')}\n`); return 0; }
    if (denied(WHAT[name])) return 1;
    if (name === 'chassis' && rest[0] && !(rest[0] in SIGNS)) return fail(`Could not set chassis: Invalid chassis '${rest[0]}'`);
    if (name === 'deployment' && /\s/.test(rest[0])) return fail(`Could not set deployment: Invalid deployment '${rest[0]}'`);
    setInfo(m, KEYS[name], rest[0]);
    return 0;
  }
  if (verb === 'hostname' || only_.length) { ctx.out(`${o.has('pretty') ? info.get('PRETTY_HOSTNAME') ?? '' : o.has('static') ? fixed : o.has('transient') ? m.hostname : fixed || m.hostname}\n`); return 0; }

  const chassis = info.get('CHASSIS') || 'vm', os = /^PRETTY_NAME="(.*)"$/m.exec(m.text('/etc/os-release'))?.[1] ?? '', rows: [string, string][] = [];
  const pretty = info.get('PRETTY_HOSTNAME'), differs = m.hostname !== fixed;
  rows.push(['Static hostname', fixed || '(unset)']);
  if (pretty && pretty !== fixed) rows.push(['Pretty hostname', pretty]);
  if (differs) rows.push(['Transient hostname', m.hostname]);
  rows.push(['Icon name', info.get('ICON_NAME') || `computer-${chassis}`], ['Chassis', `${chassis} ${SIGNS[chassis] ?? ''}`.trimEnd()]);
  for (const [label, key] of [['Deployment', 'DEPLOYMENT'], ['Location', 'LOCATION']]) if (info.get(key)) rows.push([label, info.get(key)!]);
  rows.push(['Machine ID', m.text('/etc/machine-id').trim()], ['Boot ID', journal(m).bootIds.at(-1)!], ['Virtualization', 'kvm'], ['Operating System', os]);
  const cpe = /^CPE_NAME="(.*)"$/m.exec(m.text('/etc/os-release'))?.[1];
  if (cpe) rows.push(['CPE OS Name', cpe]);
  rows.push(['Kernel', `Linux ${KERNEL[m.distro]}`], ['Architecture', 'x86-64'], ['Hardware Vendor', m.text('/sys/class/dmi/id/sys_vendor').trim() || 'QEMU'], ['Hardware Model', m.text('/sys/class/dmi/id/product_name').trim()], ['Firmware Version', m.text('/sys/class/dmi/id/bios_version').trim() || '0.0.0']);
  if (ubuntu) rows.push(['Firmware Date', 'Fri 2015-02-06'], ['Firmware Age', ageOf(m.now() - Date.UTC(2015, 1, 6))]);
  const wide = Math.max(...rows.map(([label]) => label.length));
  for (const [label, text] of rows) { const left = `${label.padStart(wide)}:`; ctx.out(`${ctx.outTty && ubuntu ? `\x1b[0;94m${left}\x1b[0m` : left} ${text}\n`); }
  return 0;
}
// "11y 11month 1w 5d", in systemd's lengths of a year and a month.
function ageOf(ms: number): string {
  let left = Math.floor(ms / 86400_000);
  const out: string[] = [];
  for (const [unit, days] of [['y', 365.25], ['month', 30.4375], ['w', 7], ['d', 1]] as const) { const n = Math.floor(left / days); if (n) { out.push(`${n}${unit}`); left -= n * days; } }
  return out.join(' ');
}

textPrograms({ hostnamectl });
prepare(m => { if (!m.fs.has('/etc/machine-id')) m.put('/etc/machine-id', m.distro === 'ubuntu' ? '7c1e5b0a9f3d4c62b8e40d7a15c9f236\n' : 'e0a4d2b97c5f41e8936b2f7d08c1a5be\n', { mode: 0o444 }); });
