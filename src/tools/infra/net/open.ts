// Makes the practice network of a topology ready to use.
import { configure, Session } from './cli.ts';
import { factory } from './config.ts';
import { isHostKind, isNetwork, type Device, type Topology } from './device.ts';
import { Net } from './net.ts';

export function openNet(topology: Topology, setup: Record<string, string> = {}): { net: Net; wrong: string[] } {
  const net = Net.make(structuredClone(topology)), wrong: string[] = [];
  for (const dev of net.data.devices) if (isNetwork(dev)) factory(dev);
  net.changed();
  for (const script of [...net.data.devices.map(d => [d.name, d.spec.config] as const), ...Object.entries(setup)]) {
    const dev = net.device(script[0]);
    if (!dev) { wrong.push(`no device ${script[0]}`); continue; }
    if (script[1] && isNetwork(dev)) wrong.push(...configure(net, dev, script[1]).map(text => `${dev.name}: ${text}`));
  }
  // Clients that asked while a server was still being set up ask again.
  const half = (dev: Device) => dev.got.eth0 && !dev.got.eth0.gateway && !dev.got.eth0.dns;
  for (const dev of net.data.devices) if (isHostKind(dev) && half(dev)) { for (const server of net.data.devices) server.leases = server.leases.filter(lease => lease.ip !== dev.got.eth0.ip); net.lease(dev, 'eth0'); }
  for (const dev of net.data.devices) {
    if (isHostKind(dev) && dev.spec.ip === 'dhcp' && !dev.got.eth0) net.lease(dev, 'eth0');
    if (isNetwork(dev) && !dev.saved && !script(dev.name, setup)) dev.saved = structuredClone(dev.run);
  }
  for (const dev of net.data.devices) { dev.log = []; dev.arp = []; dev.hits = {}; dev.counters = {}; dev.macs = []; }
  net.data.clock = 600;
  net.tell();
  return { net, wrong };
}
const script = (name: string, setup: Record<string, string>) => /^!unsaved/m.test(setup[name] ?? '');
export const openConsole = (net: Net, name: string) => new Session(net, net.device(name)!);
