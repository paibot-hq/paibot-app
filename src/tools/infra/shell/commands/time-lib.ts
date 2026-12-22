// The clocks of a practice computer: the system's own (Machine.skew: how far it was set from the true time), the hardware one that
// keeps time while the computer is off, and the service that corrects them from the network. The true time is the world's.
import type { Machine } from '../machine.ts';
import type { Ctx } from '../shell.ts';
import { findUnit, log, lookup, reach, UNIT_STARTED, type Unit } from '../state.ts';
import { ON_BOOT } from '../state.ts';
import { stamp } from './systemd-lib.ts';
import { CLOCKS } from './systemd.ts';

// `rtc`: the hardware clock's own difference from the true time; `local`: it holds local time instead of UTC. `sync`: when (in the
// true time) the time service next corrects the clock. `servers`: the time servers its settings named when it started.
export interface Clocks { rtc: number; local: boolean; sync?: number; servers?: string[] }
export const clocks = (m: Machine): Clocks => m.part('clocks', () => ({ rtc: 0, local: false }));
export const rtcNow = (m: Machine) => m.world.now() + clocks(m).rtc;

export const root = (ctx: Ctx) => ctx.sh.cred.uid === 0;
export const ntpUnit = (m: Machine): Unit | undefined => { const all = ['systemd-timesyncd', 'chronyd', 'chrony'].map(name => findUnit(m, name)).filter(unit => unit !== undefined); return all.find(unit => unit.active === 'active') ?? all[0]; };
export const ntpOn = (m: Machine) => ntpUnit(m)?.active === 'active';

// The time servers the settings file names now.
export function serversSet(m: Machine): string[] {
  if (ntpUnit(m)?.name.startsWith('chrony')) return [...m.text(m.distro === 'rhel' ? '/etc/chrony.conf' : '/etc/chrony/chrony.conf').matchAll(/^\s*(?:server|pool|peer)\s+(\S+)/gm)].map(found => found[1]);
  const text = m.text('/etc/systemd/timesyncd.conf'), of = (key: string) => [...text.matchAll(new RegExp(`^\\s*${key}=(.*)$`, 'gm'))].flatMap(found => found[1].split(/\s+/)).filter(Boolean);
  const own = of('NTP');
  return own.length ? own : /^\s*FallbackNTP=/m.test(text) ? of('FallbackNTP') : ['ntp.example.lan'];
}
export const servers = (m: Machine): string[] => clocks(m).servers ??= serversSet(m);
// Those that answer. (The router keeps the time for the practice network.)
export const answering = (m: Machine) => servers(m).map(name => ({ name, ip: lookup(m, name) ?? '' })).filter(one => { const found = one.ip ? reach(m, one.ip) : null; return found?.ok && (!found.machine || ntpOn(found.machine)) && one.ip !== '127.0.0.1'; });
export const synced = (m: Machine) => ntpOn(m) && m.skew === 0 && answering(m).length > 0;

// The clock was set by hand: systemd-timesyncd puts it right when it next asks (chronyd would only make it run a little faster or
// slower, for days).
export function setClock(m: Machine, to: number) {
  m.setClock(to - m.world.now());
  if (m.skew && ntpUnit(m)?.name === 'systemd-timesyncd.service' && ntpOn(m)) clocks(m).sync = m.world.now() + 1024_000;
}
const started = (m: Machine) => { const c = clocks(m); c.servers = serversSet(m); if (m.skew) c.sync = m.world.now() + (m.distro === 'rhel' ? 4000 : 1000); };
for (const name of ['systemd-timesyncd.service', 'chronyd.service', 'chrony.service']) { const before = UNIT_STARTED[name]; UNIT_STARTED[name] = (m, unit) => { before?.(m, unit); started(m); }; }
CLOCKS.push({
  next: m => { const { sync } = clocks(m); return sync === undefined ? null : sync + m.skew; },
  fire(m) {
    const c = clocks(m), unit = ntpUnit(m), from = ntpOn(m) ? answering(m)[0] : undefined;
    c.sync = undefined;
    if (!unit || !from || !m.skew) return;
    const by = -m.skew / 1000, say = (ident: string, message: string) => log(m, ident, message, { pid: unit.pid, unit: unit.name });
    if (unit.name.startsWith('chrony')) { say('chronyd', `Selected source ${from.ip} (${from.name})`); say('chronyd', `System clock wrong by ${by.toFixed(6)} seconds`); }
    m.setClock(0);
    if (unit.name.startsWith('chrony')) say('chronyd', `System clock was stepped by ${by.toFixed(6)} seconds`);
    else { say('systemd-timesyncd', `Contacted time server ${from.ip}:123 (${from.name}).`); say('systemd-timesyncd', `Initial clock synchronization to ${stamp(m, null, m.now()).replace(/(:\d\d) /, '$1.000000 ')}.`); }
  },
});
// Starting up, the system takes the hardware clock's time.
ON_BOOT.push(m => { const { rtc } = clocks(m); if (rtc) { m.setClock(rtc); if (ntpOn(m)) clocks(m).sync = m.world.now() + 1000; } });
