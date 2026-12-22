// A lab on the practice network: a small job to do by typing on its devices (./console.tsx draws it). It is data, so that the same file
// tells the page what to ask and a script what to try (scripts/infra/net/verify.mjs).
import { configure, Session } from './cli.ts';
import { written } from './config.ts';
import { isNetwork, section } from './device.ts';
import { resolveName } from './host.ts';
import type { NetCheck, NetLab, NetTask } from './lab-types.ts';
import type { Net } from './net.ts';
import { openNet } from './open.ts';
import { sectionLines } from './config.ts';

export const checksOf = (task: NetTask): NetCheck[] => Array.isArray(task.check) ? task.check : [task.check];
export function openLab(lab: NetLab, topologies: Record<string, import('./device.ts').Topology> = {}) {
  const topology = typeof lab.topology === 'string' ? topologies[lab.topology] : lab.topology;
  if (!topology) throw new Error(`no topology ${lab.topology}`);
  const { net, wrong } = openNet(topology, lab.setup);
  return { run: new NetRun(lab, net), wrong };
}
// One command typed by an administrator on a copy of the network, and what it prints.
export function peek(net: Net, name: string, command: string): string {
  const copy = net.clone(), s = new Session(copy, copy.device(name)!);
  s.pending = null; s.top.level = 15;
  return command.split(' ; ').map(line => s.input(line)).join('');
}
export function holds(net: Net, check: NetCheck, typed?: { device: string; line: string }): boolean {
  if (check.ran !== undefined) { if (!typed || !typed.line || (check.on && check.on !== typed.device) || !new RegExp(check.ran).test(typed.line)) return false; }
  const want = check.ok !== false;
  if (check.ping) { const copy = net.clone(), dev = copy.device(check.ping[0])!, ip = resolveName(copy, dev, check.ping[1]); if ((ip !== null && copy.ping(dev, ip).ok) !== want) return check.ping[1].includes(':') ? /\D100 percent|, 0% packet|\(0% の損失/.test(peek(net, check.ping[0], `ping ${check.ping[1]}`)) === want : false; }
  if (check.tcp) { const copy = net.clone(), dev = copy.device(check.tcp[0])!, ip = resolveName(copy, dev, check.tcp[1]); if ((ip !== null && copy.connect(dev, ip, check.tcp[2]) === 'open') !== want) return false; }
  const fits = (text: string) => (check.has === undefined || new RegExp(check.has, 'm').test(text)) && (check.not === undefined || !new RegExp(check.not, 'm').test(text));
  if (check.config) { const dev = net.device(check.config)!, s = check.in ? section(dev, check.in) : undefined; if (!fits(check.in ? s ? sectionLines(s).join('\n') : '' : written(dev.run).join('\n'))) return false; }
  if (check.show && !fits(peek(net, check.on!, isNetwork(net.device(check.on!)!) ? `show ${check.show}` : check.show))) return false;
  if (check.saved) { const dev = net.device(check.saved)!; if (!dev.saved || written(dev.saved).join('\n') !== written(dev.run).join('\n')) return false; }
  return true;
}

export class NetRun {
  lab: NetLab; net: Net; at = 0;
  // Screens are kept for each device: going back to one finds it as it was left.
  consoles = new Map<string, Session>();
  constructor(lab: NetLab, net: Net) { this.lab = lab; this.net = net; }
  get names() { return this.net.data.devices.filter(d => !d.spec.locked && d.spec.kind !== 'hub' && d.spec.kind !== 'ap' && d.spec.kind !== 'phone').map(d => d.name); }
  console(name: string): Session { let s = this.consoles.get(name); if (!s) this.consoles.set(name, s = new Session(this.net, this.net.device(name)!)); return s; }
  // A typed line, what it prints, and whether it finished the task (and then moves on).
  type(name: string, line: string): { out: string; done: boolean } {
    const s = this.console(name), before = s.pending, { dev } = s.top, out = s.input(line), task = this.lab.tasks[this.at];
    const typed = { device: before ? name : dev.name, line: s.understood };
    const done = Boolean(task && !(s.pending && !checksOf(task).some(check => check.ran)) && checksOf(task).every(check => holds(this.net, check, typed)));
    if (done) this.at++;
    return { out, done };
  }
}
export { configure };
