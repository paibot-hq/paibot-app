// The hardware both practice computers stand on: a small virtual machine. Every command that shows it (free, top, ps, uptime,
// lscpu, /proc, dmidecode, ...) reads it here, so that their numbers agree. Sizes in KiB unless the name says otherwise.
import type { Machine, Process } from './machine.ts';

export const CPU = {
  model: 'QEMU Virtual CPU version 2.5+', vendor: 'GenuineIntel', family: 6, modelNumber: 85, stepping: 7, mhz: 2399.998, bogomips: 4799.99,
  // One socket of two cores, one thread each.
  sockets: 1, coresPerSocket: 2, threadsPerCore: 1, count: 2,
  l1d: 32, l1i: 32, l2: 4096, l3: 16384, hypervisor: 'KVM',
  flags: 'fpu vme de pse tsc msr pae mce cx8 apic sep mtrr pge mca cmov pat pse36 clflush mmx fxsr sse sse2 ht syscall nx rdtscp lm constant_tsc rep_good nopl xtopology cpuid tsc_known_freq pni pclmulqdq ssse3 fma cx16 sse4_1 sse4_2 x2apic movbe popcnt aes xsave avx f16c rdrand hypervisor lahf_lm abm',
};
// 4 GiB as fitted, and what the kernel leaves of it.
export const MEM_INSTALLED = 4 * 1024 * 1024;
export const MEM_TOTAL = 4014080;

export interface SwapArea { path: string; type: 'file' | 'partition'; size: number; used: number; priority: number }
// The swap in use (swapon and swapoff change `areas`).
export const swap = (m: Machine): { areas: SwapArea[] } => m.part('swap', () => ({ areas: [m.distro === 'ubuntu'
  ? { path: '/swap.img', type: 'file' as const, size: 2097148, used: 0, priority: -2 }
  : { path: '/dev/dm-1', type: 'partition' as const, size: 2097148, used: 0, priority: -2 }] }));

export interface Memory { total: number; free: number; available: number; used: number; shared: number; buffers: number; cached: number; sreclaimable: number; swapTotal: number; swapFree: number }
// Memory as it stands: what the kernel takes, what the processes take, and the cache of what was read. `used` is what `free` shows.
export function memory(m: Machine): Memory {
  const processes = [...m.procs.values()].reduce((sum, p) => sum + p.rss, 0);
  const buffers = 42816, shared = 1268;
  let sreclaimable = 58212, cached = 612400;
  const taken = Math.min(MEM_TOTAL - 60000, 184320 + Math.round(processes * 0.62));
  // Under pressure the cache gives way.
  const room = MEM_TOTAL - taken - buffers - 65000;
  if (cached + sreclaimable > room) { cached = Math.max(9000, Math.round(room * 0.7)); sreclaimable = Math.max(4000, Math.round(room * 0.1)); }
  const free = Math.max(20000, MEM_TOTAL - taken - buffers - cached - sreclaimable);
  const available = Math.min(MEM_TOTAL, free + Math.round((buffers + cached + sreclaimable) * 0.94));
  const areas = swap(m).areas;
  const swapTotal = areas.reduce((sum, area) => sum + area.size, 0);
  return {
    total: MEM_TOTAL, free, available, shared, buffers, cached, sreclaimable, swapTotal, swapFree: swapTotal - areas.reduce((sum, area) => sum + area.used, 0),
    // procps 4 counts what is not available; the older one of AlmaLinux 9, what is neither free nor cache.
    used: m.distro === 'ubuntu' ? MEM_TOTAL - available : MEM_TOTAL - free - buffers - cached - sreclaimable,
  };
}
// /proc/meminfo's lines, in its order.
export function meminfo(m: Machine): [string, number][] {
  const { total, free, available, buffers, cached, sreclaimable, shared, swapTotal, swapFree } = memory(m);
  const file = cached - shared, activeFile = Math.round(file * 0.38), anon = Math.max(0, total - free - buffers - cached - sreclaimable - 96000);
  return [['MemTotal', total], ['MemFree', free], ['MemAvailable', available], ['Buffers', buffers], ['Cached', cached], ['SwapCached', 0],
    ['Active', activeFile + Math.round(anon * 0.1)], ['Inactive', file + buffers - activeFile + Math.round(anon * 0.9)], ['Active(anon)', Math.round(anon * 0.1)], ['Inactive(anon)', Math.round(anon * 0.9)],
    ['Active(file)', activeFile], ['Inactive(file)', file + buffers - activeFile], ['Unevictable', 27300], ['Mlocked', 27300], ['SwapTotal', swapTotal], ['SwapFree', swapFree], ['Dirty', 24], ['Writeback', 0],
    ['AnonPages', anon], ['Mapped', 118300], ['Shmem', shared], ['KReclaimable', sreclaimable], ['Slab', sreclaimable + 45120], ['SReclaimable', sreclaimable], ['SUnreclaim', 45120], ['KernelStack', 2960], ['PageTables', 4212],
    ['CommitLimit', Math.floor(total / 2) + swapTotal], ['Committed_AS', anon * 3], ['VmallocTotal', 34359738367], ['VmallocUsed', 21400], ['HugePages_Total', 0], ['HugePages_Free', 0], ['Hugepagesize', 2048]];
}

// `Process.cpu` is a percentage of one CPU, held since the process started: from it come the time it has used and the load.
export const cpuSeconds = (m: Machine, p: Process) => p.cpu > 0 ? (m.now() - p.start) / 1000 * p.cpu / 100 : p.pid === 1 ? m.parts.has('container') ? 0 : 1.62 : p.unit ? 0.06 : 0;
export const uptimeSeconds = (m: Machine) => Math.max(0, (m.now() - m.bootedAt) / 1000);
export function load(m: Machine): [number, number, number] {
  const at = (minutes: number, base: number) => {
    let sum = base;
    for (const p of m.procs.values()) if (p.cpu > 0 && p.stat[0] !== 'T') sum += p.cpu / 100 * (1 - Math.exp(-(m.now() - p.start) / 60_000 / minutes));
    return Math.round(sum * 100) / 100;
  };
  return [at(1, 0.08), at(5, 0.03), at(15, 0.01)];
}
// What the CPUs together are doing now, in percent: programs, the kernel, nothing.
export function cpuUse(m: Machine): { us: number; sy: number; id: number } {
  let busy = 0;
  for (const p of m.procs.values()) if (p.stat[0] !== 'T') busy += p.cpu;
  busy = Math.min(100, busy / CPU.count);
  const us = Math.round(busy * 9.4) / 10, sy = Math.min(100 - us, Math.round((busy * 0.06 + 0.2) * 10) / 10);
  return { us, sy, id: Math.max(0, Math.round((100 - us - sy) * 10) / 10) };
}
