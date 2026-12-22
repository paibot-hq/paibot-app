// The machine itself, a KVM virtual machine: what uname, lscpu, lspci, lsusb, lsmod, sysctl, dmidecode show, and the files under /proc and
// /sys that say the same. The numbers are in ../hardware.ts.
import { CPU, cpuSeconds, load, MEM_INSTALLED, meminfo, uptimeSeconds } from '../hardware.ts';
import type { Machine, Process } from '../machine.ts';
import { log, net, ON_BOOT, type Link } from '../state.ts';
import { programs, Usage, type Ctx } from '../shell.ts';
import { FsError, ROOT, type Inode } from '../vfs.ts';
import { KERNEL, prepare, sbin } from '../world.ts';
import { blockAt, blocks, contentOf, idSerial, disks, isRoot, options, partUuid, table, type Block } from './disk-lib.ts';
import { dummyLink, setLink } from './net-lib.ts';
import { fsVersion } from './disk-mkfs.ts';
import { swapTable } from './disk-mount.ts';
import { ask } from './disk-part.ts';

const ubuntu = (m: Machine) => m.distro === 'ubuntu';
// Whose kernel runs: a container has the one of the computer it is on.
const kernelOf = (m: Machine) => (m.parts.get('container') as { kernel: Machine['distro'] } | undefined)?.kernel ?? m.distro;
export const KERNEL_VERSION = (m: Machine) => kernelOf(m) === 'ubuntu' ? '#91-Ubuntu SMP PREEMPT_DYNAMIC Tue Nov 18 14:14:30 UTC 2025' : '#1 SMP PREEMPT_DYNAMIC Thu Apr 24 09:13:17 EDT 2025';
const tryHelp = (name: string) => `Try '${name} --help' for more information.\n`;

function uname(ctx: Ctx, args: string[]): number {
  const { m } = ctx, opts = options(ctx, args, 'asnrvmpio', { all: 'a', 'kernel-name': 's', nodename: 'n', 'kernel-release': 'r', 'kernel-version': 'v', machine: 'm', processor: 'p', 'hardware-platform': 'i', 'operating-system': 'o' });
  if (opts.rest.length) { ctx.err(`uname: extra operand ‘${opts.rest[0]}’\n${tryHelp('uname')}`); return 1; }
  const parts: [string, string][] = [['s', 'Linux'], ['n', m.hostname], ['r', KERNEL[kernelOf(m)]], ['v', KERNEL_VERSION(m)], ['m', 'x86_64'], ['p', 'x86_64'], ['i', 'x86_64'], ['o', 'GNU/Linux']];
  ctx.out(`${parts.filter(([key]) => opts.has('a') || opts.has(key) || (!opts.list.length && key === 's')).map(([, value]) => value).join(' ')}\n`);
  return 0;
}
function nproc(ctx: Ctx, args: string[]): number {
  const opts = options(ctx, args, '', { all: 'a', 'ignore=': 'i' });
  if (opts.rest.length) { ctx.err(`nproc: extra operand ‘${opts.rest[0]}’\n${tryHelp('nproc')}`); return 1; }
  const ignore = opts.get('i') ?? '0';
  if (!/^\d+$/.test(ignore)) { ctx.err(`nproc: invalid number: ‘${ignore}’\n`); return 1; }
  ctx.out(`${Math.max(1, CPU.count - Number(ignore))}\n`);
  return 0;
}

// lscpu
const kib = (n: number) => n >= 1024 ? `${n / 1024} MiB` : `${n} KiB`;
const HOLES: [string, string][] = [['Gather data sampling', 'Not affected'], ['Indirect target selection', 'Not affected'], ['Itlb multihit', 'KVM: Mitigation: VMX unsupported'], ['L1tf', 'Mitigation; PTE Inversion'], ['Mds', 'Vulnerable: Clear CPU buffers attempted, no microcode; SMT Host state unknown'], ['Meltdown', 'Mitigation; PTI'], ['Mmio stale data', 'Vulnerable: Clear CPU buffers attempted, no microcode; SMT Host state unknown'], ['Reg file data sampling', 'Not affected'], ['Retbleed', 'Vulnerable'], ['Spec rstack overflow', 'Not affected'], ['Spec store bypass', 'Vulnerable'], ['Spectre v1', 'Mitigation; usercopy/swapgs barriers and __user pointer sanitization'], ['Spectre v2', 'Mitigation; Retpolines; STIBP disabled; RSB filling; PBRSB-eIBRS Not affected; BHI Retpoline'], ['Srbds', 'Not affected'], ['Tsa', 'Not affected'], ['Tsx async abort', 'Not affected'], ['Vmscape', 'Not affected']];
type Row = [level: number, name: string, value: string, flat?: string];
const cpuRows = (): Row[] => [
  [0, 'Architecture:', 'x86_64'], [1, 'CPU op-mode(s):', '32-bit, 64-bit'], [1, 'Address sizes:', '40 bits physical, 48 bits virtual'], [1, 'Byte Order:', 'Little Endian'],
  [0, 'CPU(s):', String(CPU.count)], [1, 'On-line CPU(s) list:', `0-${CPU.count - 1}`], [0, 'Vendor ID:', CPU.vendor], [1, 'Model name:', CPU.model], [2, 'CPU family:', String(CPU.family)], [2, 'Model:', String(CPU.modelNumber)], [2, 'Thread(s) per core:', String(CPU.threadsPerCore)], [2, 'Core(s) per socket:', String(CPU.coresPerSocket)], [2, 'Socket(s):', String(CPU.sockets)], [2, 'Stepping:', String(CPU.stepping)], [2, 'BogoMIPS:', CPU.bogomips.toFixed(2)], [2, 'Flags:', CPU.flags],
  [0, 'Virtualization features:', ''], [1, 'Hypervisor vendor:', CPU.hypervisor], [1, 'Virtualization type:', 'full'],
  [0, 'Caches (sum of all):', ''], [1, 'L1d:', `${kib(CPU.l1d * CPU.count)} (${CPU.count} instances)`, 'L1d cache:'], [1, 'L1i:', `${kib(CPU.l1i * CPU.count)} (${CPU.count} instances)`, 'L1i cache:'], [1, 'L2:', `${kib(CPU.l2 * CPU.count)} (${CPU.count} instances)`, 'L2 cache:'], [1, 'L3:', `${kib(CPU.l3)} (1 instance)`, 'L3 cache:'],
  [0, 'NUMA:', ''], [1, 'NUMA node(s):', '1'], [1, 'NUMA node0 CPU(s):', `0-${CPU.count - 1}`], [0, 'Vulnerabilities:', ''], ...HOLES.map(([name, value]): Row => [1, `${name}:`, value, `Vulnerability ${name}:`]),
];
function lscpu(ctx: Ctx, args: string[]): number {
  const opts = options(ctx, args, 'epJabcxy', { extended: 'e', parse: 'p', json: 'J', all: 'a', online: 'b' });
  if (opts.has('e')) {
    const numa = '0', cpus = Array.from({ length: CPU.count }, (_, i) => [`${String(i).padStart(3)}`, numa.padStart(4), '0'.padStart(6), String(i).padStart(4), `${i}:${i}:${i}:0`, 'yes'.padStart(6)]);
    ctx.out(table(['>CPU', '>NODE', '>SOCKET', '>CORE', 'L1d:L1i:L2:L3', '>ONLINE'], cpus));
    return 0;
  }
  if (opts.has('p')) { ctx.out(`# The following is the parsable format, which can be fed to other\n# programs. Each different item in every column has an unique ID\n# starting usually from zero.\n# CPU,Core,Socket,Node,,L1d,L1i,L2,L3\n${Array.from({ length: CPU.count }, (_, i) => `${i},${i},0,0,,${i},${i},${i},0\n`).join('')}`); return 0; }
  const rows = cpuRows(), old = !ubuntu(ctx.m);
  if (opts.has('J')) {
    const node = (i: number): [string, number] => {
      const [level, name, value, flat] = rows[i], children: string[] = [], pad = '   '.repeat(level * 2 + 2);
      let at = i + 1;
      while (at < rows.length && rows[at][0] > level) { const [text, next] = node(at); children.push(text); at = next; }
      return [`{\n${pad}   "field": "${ctx.outTty ? name : flat ?? name}",\n${pad}   "data": ${value ? `"${value}"` : 'null'}${children.length ? `,\n${pad}   "children": [\n${pad}      ${children.join(',')}\n${pad}   ]` : ''}\n${pad}}`, at];
    };
    const out: string[] = [];
    if (ctx.outTty) for (let i = 0; i < rows.length;) { const [text, next] = node(i); out.push(text); i = next; } else for (const [, name, value, flat] of rows) if (value) out.push(`{\n         "field": "${flat ?? name}",\n         "data": "${value}"\n      }`);
    ctx.out(`{\n   "lscpu": [\n      ${out.join(',')}\n   ]\n}\n`);
    return 0;
  }
  if (!ctx.outTty && !old) { const list = rows.filter(([, , value]) => value), wide = Math.max(...list.map(([, name, , flat]) => (flat ?? name).length)) + 1; ctx.out(list.map(([, name, value, flat]) => `${(flat ?? name).padEnd(wide)}${value}\n`).join('')); return 0; }
  const wide = Math.max(...rows.map(([level, name]) => level * 2 + name.length)) + 1, room = ctx.outTty ? Math.max(20, ctx.sh.host.columns - wide) : Infinity;
  for (const [level, name, value] of rows) { let rest = value; ctx.out(`${`${'  '.repeat(level)}${name}`.padEnd(wide)}${rest.slice(0, room)}\n`); while ((rest = rest.slice(room)).length) ctx.out(`${' '.repeat(wide)}${rest.slice(0, room)}\n`); }
  return 0;
}
function lsmem(ctx: Ctx, args: string[]): number {
  const opts = options(ctx, args, 'an', { all: 'a', noheadings: 'n', 'summary=?': 'S' });
  const total = MEM_INSTALLED / 1024 / 1024;
  if (!opts.has('S')) ctx.out(`${table(['RANGE', '>SIZE', '>STATE', '>REMOVABLE', '>BLOCK'], [['0x0000000000000000-0x00000000bfffffff', '3G', 'online', 'yes', '0-23'], ['0x0000000100000000-0x000000013fffffff', `${total - 3}G`, 'online', 'yes', '32-39']], { heading: !opts.has('n') })}\n`);
  ctx.out(`Memory block size:       128M\nTotal online memory:   ${`${total}G`.padStart(6)}\nTotal offline memory:      0B\n`);
  return 0;
}

// PCI devices
interface Pci { at: string; class: string; code: string; vendor: string; device: string; id: string; rev?: string; sub?: string; driver?: string; modules?: string; io?: string }
const RED_HAT = 'Red Hat, Inc.', INTEL = 'Intel Corporation';
const pci = (m: Machine): Pci[] => ubuntu(m) ? [
  { at: '00:00.0', class: 'Host bridge', code: '0600', vendor: INTEL, device: '440FX - 82441FX PMC [Natoma]', id: '8086:1237', rev: '02', sub: 'Red Hat, Inc. Qemu virtual machine' },
  { at: '00:01.0', class: 'ISA bridge', code: '0601', vendor: INTEL, device: '82371SB PIIX3 ISA [Natoma/Triton II]', id: '8086:7000', sub: 'Red Hat, Inc. Qemu virtual machine' },
  { at: '00:01.1', class: 'IDE interface', code: '0101', vendor: INTEL, device: '82371SB PIIX3 IDE [Natoma/Triton II]', id: '8086:7010', sub: 'Red Hat, Inc. Qemu virtual machine', driver: 'ata_piix', modules: 'pata_acpi', io: 'I/O ports at c0a0 [size=16]' },
  { at: '00:01.3', class: 'Bridge', code: '0680', vendor: INTEL, device: '82371AB/EB/MB PIIX4 ACPI', id: '8086:7113', rev: '03', sub: 'Red Hat, Inc. Qemu virtual machine', driver: 'piix4_smbus', modules: 'i2c_piix4' },
  { at: '00:02.0', class: 'VGA compatible controller', code: '0300', vendor: '', device: 'Device 1234:1111', id: '1234:1111', rev: '02', sub: 'Red Hat, Inc. Device 1100', driver: 'bochs-drm', modules: 'bochs', io: 'Memory at fd000000 (32-bit, prefetchable) [size=16M]\n\tMemory at febf0000 (32-bit, non-prefetchable) [size=4K]' },
  { at: '00:03.0', class: 'Ethernet controller', code: '0200', vendor: INTEL, device: '82540EM Gigabit Ethernet Controller', id: '8086:100e', rev: '03', sub: 'Red Hat, Inc. QEMU Virtual Machine', driver: 'e1000', modules: 'e1000', io: 'Memory at febc0000 (32-bit, non-prefetchable) [size=128K]\n\tI/O ports at c000 [size=64]' },
  { at: '00:04.0', class: 'SCSI storage controller', code: '0100', vendor: RED_HAT, device: 'Virtio SCSI', id: '1af4:1004', sub: 'Red Hat, Inc. Virtio SCSI', driver: 'virtio-pci', io: 'I/O ports at c040 [size=64]\n\tMemory at febf1000 (32-bit, non-prefetchable) [size=4K]' },
  { at: '00:05.0', class: 'USB controller', code: '0c03', vendor: RED_HAT, device: 'QEMU XHCI Host Controller', id: '1b36:000d', rev: '01', sub: 'Red Hat, Inc. QEMU XHCI Host Controller', driver: 'xhci_hcd', modules: 'xhci_pci', io: 'Memory at fe000000 (64-bit, non-prefetchable) [size=16K]' },
  { at: '00:06.0', class: 'Unclassified device [00ff]', code: '00ff', vendor: RED_HAT, device: 'Virtio memory balloon', id: '1af4:1002', sub: 'Red Hat, Inc. Virtio memory balloon', driver: 'virtio-pci', io: 'I/O ports at c080 [size=32]' },
] : [
  { at: '00:00.0', class: 'Host bridge', code: '0600', vendor: INTEL, device: '82G33/G31/P35/P31 Express DRAM Controller', id: '8086:29c0', sub: 'Red Hat, Inc. QEMU Virtual Machine' },
  { at: '00:01.0', class: 'VGA compatible controller', code: '0300', vendor: RED_HAT, device: 'Virtio 1.0 GPU', id: '1af4:1050', rev: '01', sub: 'Red Hat, Inc. Device 1100', driver: 'virtio-pci', io: 'Memory at fb000000 (32-bit, prefetchable) [size=8M]' },
  { at: '00:02.0', class: 'PCI bridge', code: '0604', vendor: RED_HAT, device: 'QEMU PCI-PCI bridge', id: '1b36:0001', sub: 'Red Hat, Inc. Device 0000' },
  { at: '00:1f.0', class: 'ISA bridge', code: '0601', vendor: INTEL, device: '82801IB (ICH9) LPC Interface Controller', id: '8086:2918', rev: '02', sub: 'Red Hat, Inc. QEMU Virtual Machine', driver: 'lpc_ich', modules: 'lpc_ich' },
  { at: '00:1f.2', class: 'SATA controller', code: '0106', vendor: INTEL, device: '82801IR/IO/IH (ICH9R/DO/DH) 6 port SATA Controller [AHCI mode]', id: '8086:2922', rev: '02', sub: 'Red Hat, Inc. QEMU Virtual Machine', driver: 'ahci', modules: 'ahci', io: 'Memory at fea1a000 (32-bit, non-prefetchable) [size=4K]' },
  { at: '00:1f.3', class: 'SMBus', code: '0c05', vendor: INTEL, device: '82801I (ICH9 Family) SMBus Controller', id: '8086:2930', rev: '02', sub: 'Red Hat, Inc. QEMU Virtual Machine', driver: 'i801_smbus', modules: 'i2c_i801' },
  { at: '01:00.0', class: 'Ethernet controller', code: '0200', vendor: INTEL, device: '82540EM Gigabit Ethernet Controller', id: '8086:100e', rev: '03', sub: 'Red Hat, Inc. QEMU Virtual Machine', driver: 'e1000', modules: 'e1000', io: 'Memory at fe800000 (32-bit, non-prefetchable) [size=128K]\n\tI/O ports at c000 [size=64]' },
  { at: '01:01.0', class: 'SCSI storage controller', code: '0100', vendor: RED_HAT, device: 'Virtio SCSI', id: '1af4:1004', sub: 'Red Hat, Inc. Virtio SCSI', driver: 'virtio-pci', io: 'I/O ports at c040 [size=64]' },
  { at: '01:02.0', class: 'USB controller', code: '0c03', vendor: RED_HAT, device: 'QEMU XHCI Host Controller', id: '1b36:000d', rev: '01', sub: 'Red Hat, Inc. QEMU XHCI Host Controller', driver: 'xhci_hcd', io: 'Memory at fe600000 (64-bit, non-prefetchable) [size=16K]' },
];
function lspci(ctx: Ctx, args: string[]): number {
  const { m } = ctx, opts = options(ctx, args, 'vknts:d:D');
  const verbose = opts.all('v').length, numbers = opts.all('n').length, slot = opts.get('s')?.replace(/^0000:/, ''), id = opts.get('d')?.toLowerCase();
  let list = pci(m);
  if (slot !== undefined) list = list.filter(device => { const want = /^(?:([0-9a-f]*):)?([0-9a-f]*)(?:\.(\d))?$/i.exec(slot), [bus, rest] = device.at.split(':'), [dev, fn] = rest.split('.'); return want !== null && (!want[1] || parseInt(want[1], 16) === parseInt(bus, 16)) && (!want[2] || parseInt(want[2], 16) === parseInt(dev, 16)) && (!want[3] || want[3] === fn); });
  if (id !== undefined) list = list.filter(device => { const [vendor, dev = ''] = id.split(':'), [v, d] = device.id.split(':'); return (!vendor || vendor === v) && (!dev || dev === d); });
  if (opts.has('t')) {
    const buses = ubuntu(m) ? [['00', list]] as const : [['00', list.filter(device => device.at.startsWith('00'))]] as const;
    for (const [bus, devices] of buses) devices.forEach((device, i) => { const inner = device.code === '0604' ? `-[01]--${list.filter(entry => entry.at.startsWith('01')).map((entry, k, all) => `${k ? `${' '.repeat(24)}${k === all.length - 1 ? '\\-' : '+-'}` : '+-'}${entry.at.slice(3)}${verbose ? `  ${entry.vendor} ${entry.device}` : ''}`).join('\n')}` : verbose ? `  ${device.vendor ? `${device.vendor} ` : ''}${device.device}` : ''; ctx.out(`${i ? ' '.repeat(11) : `-[0000:${bus}]-`}${i === devices.length - 1 ? '\\-' : '+-'}${device.at.slice(3)}${inner}\n`); });
    return 0;
  }
  for (const device of list) {
    const at = `${opts.has('D') ? '0000:' : ''}${device.at}`, rev = device.rev ? ` (rev ${device.rev})` : '', name = `${device.vendor ? `${device.vendor} ` : ''}${device.device}`;
    ctx.out(numbers === 1 ? `${at} ${device.code}: ${device.id}${rev}\n` : `${at} ${numbers > 1 && !/\[/.test(device.class) ? `${device.class} [${device.code}]` : device.class}: ${name}${numbers > 1 ? ` [${device.id}]` : ''}${rev}\n`);
    if (verbose) ctx.out(`${device.sub ? `\tSubsystem: ${device.sub}\n` : ''}${device.driver ? '\tFlags: bus master, fast devsel, latency 0\n' : '\tFlags: fast devsel\n'}${device.io ? `\t${device.io}\n` : ''}`);
    else if (opts.has('k') && device.sub) ctx.out(`\tSubsystem: ${device.sub}\n`);
    if (opts.has('k') || verbose) ctx.out(`${device.driver ? `\tKernel driver in use: ${device.driver}\n` : ''}${device.modules ? `\tKernel modules: ${device.modules}\n` : ''}`);
    if (verbose) ctx.out('\n');
  }
  return 0;
}

// USB
interface Usb { bus: number; dev: number; id: string; name: string; tree?: string }
const usbDevices = (m: Machine): Usb[] => [
  { bus: 1, dev: 1, id: '1d6b:0002', name: 'Linux Foundation 2.0 root hub' }, { bus: 1, dev: 2, id: '0627:0001', name: 'Adomax Technology Co., Ltd QEMU Tablet', tree: 'Class=Human Interface Device, Driver=usbhid, 480M' },
  ...disks(m).list.some(disk => disk.usb) ? [{ bus: 1, dev: 3, id: '46f4:0001', name: 'QEMU QEMU USB HARDDRIVE', tree: 'Class=Mass Storage, Driver=usb-storage, 480M' }] : [], { bus: 2, dev: 1, id: '1d6b:0003', name: 'Linux Foundation 3.0 root hub' },
];
function lsusb(ctx: Ctx, args: string[]): number {
  const { m } = ctx, opts = options(ctx, args, 'tvs:d:', { tree: 't', verbose: 'v' }), pad = (n: number) => String(n).padStart(3, '0');
  if (opts.has('t')) {
    // The newer usbutils of Ubuntu pads the numbers.
    const n = (value: number) => ubuntu(m) ? pad(value) : String(value), bus = (value: number) => ubuntu(m) ? pad(value) : String(value).padStart(2, '0');
    for (const root of usbDevices(m).filter(device => device.dev === 1).reverse().sort((a, b) => ubuntu(m) ? a.bus - b.bus : b.bus - a.bus)) {
      ctx.out(`/:  Bus ${bus(root.bus)}.Port ${n(1)}: Dev ${n(1)}, Class=root_hub, Driver=xhci_hcd/4p, ${root.bus === 1 ? '480M' : '5000M'}\n`);
      usbDevices(m).filter(device => device.bus === root.bus && device.dev > 1).forEach(device => ctx.out(`    |__ Port ${n(device.dev - 1)}: Dev ${n(device.dev)}, If 0, ${device.tree}\n`));
    }
    return 0;
  }
  const at = opts.get('s')?.split(':'), id = opts.get('d')?.toLowerCase();
  const list = usbDevices(m).filter(device => (!at || ((at.length < 2 || !at[0] || Number(at[0]) === device.bus) && (!at.at(-1) || Number(at.at(-1)) === device.dev))) && (!id || device.id.startsWith(id)));
  for (const device of list) {
    ctx.out(`${opts.has('v') ? '\n' : ''}Bus ${pad(device.bus)} Device ${pad(device.dev)}: ID ${device.id} ${device.name}\n`);
    if (opts.has('v')) ctx.out(`Device Descriptor:\n  bLength                18\n  bDescriptorType         1\n  bcdUSB               ${device.bus === 1 ? '2.00' : '3.00'}\n  bDeviceClass            ${device.dev === 1 ? '9 Hub' : '0 [unknown]'}\n  idVendor           0x${device.id.slice(0, 4)}\n  idProduct          0x${device.id.slice(5)}\n  bNumConfigurations      1\n（練習用に短くしてあります）\n`);
  }
  return list.length ? 0 : 1;
}

// Kernel modules: name, size, what it depends on, where its file is, what it says of itself.
interface Kmod { name: string; size: number; deps: string[]; path: string; text: string; license?: string; params?: string[]; builtin?: boolean }
const K = (name: string, size: number, path: string, text: string, deps = '', extra: Partial<Kmod> = {}): Kmod => ({ name, size, deps: deps ? deps.split(' ') : [], path, text, ...extra });
const MODULES = (rhel: boolean): Kmod[] => [
  K('ext4', 1138688, 'fs/ext4/ext4', 'Fourth Extended Filesystem', rhel ? 'mbcache jbd2' : '', { builtin: !rhel }), ...rhel ? [K('mbcache', 16384, 'fs/mbcache', 'Meta block cache (for extended attributes)'), K('jbd2', 204800, 'fs/jbd2/jbd2', 'Generic filesystem journal-writing module')] : [],
  K('vfat', 24576, 'fs/fat/vfat', 'VFAT filesystem support', rhel ? 'fat' : '', { builtin: !rhel }), ...rhel ? [K('fat', 98304, 'fs/fat/fat', 'FAT filesystem support')] : [], K('loop', 40960, 'drivers/block/loop', 'Loopback device support', '', { builtin: !rhel, params: ['max_loop:Maximum number of loop devices (int)'] }),
  K('xfs', rhel ? 2662400 : 2588672, 'fs/xfs/xfs', 'SGI XFS with ACLs, security attributes, realtime, quota, no debug enabled', 'libcrc32c'), K('libcrc32c', 12288, 'lib/libcrc32c', 'CRC32c (Castagnoli) calculations'),
  K('btrfs', 2019328, 'fs/btrfs/btrfs', 'B-Tree File System (BTRFS)', 'raid6_pq xor libcrc32c'), K('raid6_pq', 126976, 'lib/raid6/raid6_pq', 'RAID6 Q-syndrome calculations'), K('xor', 20480, 'crypto/xor', 'XOR block routines'), K('exfat', 106496, 'fs/exfat/exfat', 'exFAT filesystem support'), K('ntfs3', 319488, 'fs/ntfs3/ntfs3', 'ntfs3 read/write filesystem'),
  K('isofs', 61440, 'fs/isofs/isofs', 'ISO9660 Filesystem'), K('overlay', 212992, 'fs/overlayfs/overlay', 'Overlay filesystem'), K('fuse', 192512, 'fs/fuse/fuse', 'Filesystem in Userspace', '', { builtin: !rhel }), K('squashfs', 77824, 'fs/squashfs/squashfs', 'squashfs 4.0, a compressed read-only filesystem', '', { builtin: !rhel }),
  K('nls_iso8859_1', 12288, 'fs/nls/nls_iso8859-1', 'NLS ISO 8859-1 (Latin 1; Western European Languages)', '', { license: 'Dual BSD/GPL' }), K('autofs4', 57344, 'fs/autofs/autofs4', 'Kernel automounter support'), K('binfmt_misc', 24576, 'fs/binfmt_misc', 'Kernel support for miscellaneous binaries'),
  K('e1000', 180224, 'drivers/net/ethernet/intel/e1000/e1000', 'Intel(R) PRO/1000 Network Driver', '', { license: 'GPL v2', params: ['TxDescriptors:Number of transmit descriptors (array of int)', 'debug:Debug level (0=none,...,16=all) (int)'] }), K('dummy', 12288, 'drivers/net/dummy', 'Dummy netdevice driver which discards all packets sent to it', '', { params: ['numdummies:Number of dummy pseudo devices (int)'] }),
  K('bonding', 212992, 'drivers/net/bonding/bonding', 'Ethernet Channel Bonding Driver', 'tls', { params: ['max_bonds:Max number of bonded devices (int)', 'mode:Mode of operation (charp)'] }), K('tls', 151552, 'net/tls/tls', 'Transport Layer Security Support', '', { license: 'Dual BSD/GPL' }), K('8021q', 45056, 'net/8021q/8021q', '802.1Q VLAN Support', 'garp mrp'), K('garp', 20480, 'net/802/garp', 'Generic Attribute Registration Protocol'), K('mrp', 20480, 'net/802/mrp', 'Multiple Registration Protocol'),
  K('bridge', 421888, 'net/bridge/bridge', 'Ethernet bridge driver', 'stp llc'), K('stp', 12288, 'net/802/stp', 'Spanning Tree Protocol support', 'llc'), K('llc', 16384, 'net/llc/llc', 'LLC IEEE 802.2 core support'), K('br_netfilter', 32768, 'net/bridge/br_netfilter', 'Linux ethernet netfilter firewall bridge', 'bridge'), K('tun', 69632, 'drivers/net/tun', 'Universal TUN/TAP device driver', '', { builtin: !rhel }), K('wireguard', 118784, 'drivers/net/wireguard/wireguard', 'WireGuard secure network tunnel', '', { license: 'GPL v2' }),
  K('ip_tables', 32768, 'net/ipv4/netfilter/ip_tables', 'IPv4 packet filter', 'x_tables'), K('x_tables', 65536, 'net/netfilter/x_tables', '{ip,ip6,arp,eb}_tables backend module'), K('nfnetlink', 20480, 'net/netfilter/nfnetlink', 'Netfilter messages via netlink socket'), K('nf_tables', 376832, 'net/netfilter/nf_tables', 'Framework for packet filtering and classification', 'nfnetlink libcrc32c'),
  K('usbhid', 77824, 'drivers/hid/usbhid/usbhid', 'USB HID core driver', 'hid'), K('hid_generic', 12288, 'drivers/hid/hid-generic', 'HID generic driver', 'hid'), K('hid', 180224, 'drivers/hid/hid', 'HID support for Linux'), K('usb_storage', 86016, 'drivers/usb/storage/usb-storage', 'USB Mass Storage driver for Linux'), K('uas', 32768, 'drivers/usb/storage/uas', 'USB Attached SCSI driver', 'usb_storage'), K('xhci_pci', 24576, 'drivers/usb/host/xhci-pci', 'xHCI PCI Host Controller Driver', 'xhci_pci_renesas'), K('xhci_pci_renesas', 20480, 'drivers/usb/host/xhci-pci-renesas', 'Renesas xHCI firmware loader'),
  K('psmouse', 217088, 'drivers/input/mouse/psmouse', 'PS/2 mouse driver', '', { params: ['proto:Highest protocol extension to probe (bare, imps, exps, any). (proto_abbrev)'] }), K('input_leds', 12288, 'drivers/input/input-leds', 'Input -> LEDs Bridge'), K('joydev', 32768, 'drivers/input/joydev', 'Joystick device interfaces'), K('serio_raw', 20480, 'drivers/input/serio/serio_raw', 'Raw serio driver'), K('pcspkr', 12288, 'drivers/input/misc/pcspkr', 'PC Speaker beeper driver'), K('mac_hid', 12288, 'drivers/macintosh/mac_hid', 'Mouse button 2+3 emulation'),
  K('bochs', 20480, 'drivers/gpu/drm/tiny/bochs', 'DRM Support for bochs dispi vga interface (qemu stdvga)', 'drm_vram_helper'), K('drm_vram_helper', 24576, 'drivers/gpu/drm/drm_vram_helper', 'DRM VRAM memory-management helpers', 'drm_ttm_helper ttm'), K('drm_ttm_helper', 12288, 'drivers/gpu/drm/drm_ttm_helper', 'DRM gem ttm helpers', 'ttm'), K('ttm', 110592, 'drivers/gpu/drm/ttm/ttm', 'TTM memory manager subsystem (for DRM device)', '', { license: 'GPL and additional rights' }), K('virtio_gpu', 102400, 'drivers/gpu/drm/virtio/virtio-gpu', 'Virtio GPU driver'),
  K('i2c_piix4', 32768, 'drivers/i2c/busses/i2c-piix4', 'PIIX4 SMBus driver'), K('i2c_i801', 40960, 'drivers/i2c/busses/i2c-i801', 'I801 SMBus driver', 'i2c_smbus'), K('i2c_smbus', 20480, 'drivers/i2c/i2c-smbus', 'SMBus protocol extensions support'), K('lpc_ich', 28672, 'drivers/mfd/lpc_ich', 'LPC interface for Intel ICH'), K('ahci', 49152, 'drivers/ata/ahci', 'AHCI SATA low-level driver', 'libahci'), K('libahci', 61440, 'drivers/ata/libahci', 'Common AHCI SATA low-level routines'), K('pata_acpi', 12288, 'drivers/ata/pata_acpi', 'SCSI low-level driver for ATA in ACPI mode'),
  K('sr_mod', 28672, 'drivers/scsi/sr_mod', 'SCSI cdrom (sr) driver', 'cdrom', { builtin: !rhel }), K('cdrom', 90112, 'drivers/cdrom/cdrom', 'Uniform CD-ROM driver', '', { builtin: !rhel }), K('virtio_scsi', 28672, 'drivers/scsi/virtio_scsi', 'Virtio SCSI HBA driver'), K('dm_mod', 249856, 'drivers/md/dm-mod', 'device-mapper driver', '', { builtin: !rhel }), K('dm_multipath', 45056, 'drivers/md/dm-multipath', 'device-mapper multipath target'), K('floppy', 122880, 'drivers/block/floppy', 'Normal floppy disk support'), K('nbd', 65536, 'drivers/block/nbd', 'Network Block Device', '', { params: ['nbds_max:number of network block devices to initialize (default: 16) (int)'] }),
  K('efi_pstore', 12288, 'drivers/firmware/efi/efi-pstore', 'EFI variable backend for pstore'), K('qemu_fw_cfg', 20480, 'drivers/firmware/qemu_fw_cfg', 'QEMU fw_cfg sysfs support'), K('snd_dummy', 32768, 'sound/drivers/snd-dummy', 'Dummy soundcard (/dev/null)'), K('kvm', 1409024, 'arch/x86/kvm/kvm', 'Kernel-based Virtual Machine driver'), K('kvm_intel', 487424, 'arch/x86/kvm/kvm-intel', 'KVM support for VMX (Intel VT-x) extensions', 'kvm'),
];
const known = (m: Machine, name: string) => MODULES(!ubuntu(m)).find(entry => entry.name === name.replace(/-/g, '_'));
const FIRST = (m: Machine) => ubuntu(m) ? ['qemu_fw_cfg', 'binfmt_misc', 'nls_iso8859_1', 'bochs', 'drm_vram_helper', 'drm_ttm_helper', 'ttm', 'i2c_piix4', 'input_leds', 'joydev', 'mac_hid', 'serio_raw', 'dm_multipath', 'efi_pstore', 'nfnetlink', 'ip_tables', 'x_tables', 'autofs4', 'btrfs', 'raid6_pq', 'xor', 'libcrc32c', 'hid_generic', 'usbhid', 'hid', 'xhci_pci', 'xhci_pci_renesas', 'psmouse', 'e1000', 'virtio_scsi', 'pata_acpi']
  : ['nf_tables', 'nfnetlink', 'vfat', 'fat', 'qemu_fw_cfg', 'joydev', 'pcspkr', 'i2c_i801', 'i2c_smbus', 'lpc_ich', 'xfs', 'libcrc32c', 'sr_mod', 'cdrom', 'virtio_gpu', 'ahci', 'libahci', 'e1000', 'serio_raw', 'virtio_scsi', 'dm_mod', 'fuse'];
// The modules now loaded, the newest first. Kept as names; a file system's module comes in when one is mounted.
// `cards`: network cards whose driver was taken out.
const loaded = (m: Machine): { names: string[]; cards?: Link[] } => m.part('modules', () => ({ names: FIRST(m) }));
// Users other than modules.
const HELD: Record<string, number> = { binfmt_misc: 1, nls_iso8859_1: 1, autofs4: 2, nfnetlink: 2, fuse: 1, dm_mod: 9, nf_tables: 189 };
export interface Loaded { name: string; size: number; used: number; by: string[] }
export function modules(m: Machine): Loaded[] {
  const part = loaded(m), mounts = disks(m).mounts;
  for (const type of new Set(mounts.map(mount => mount.type === 'iso9660' ? 'isofs' : mount.type))) { const module = known(m, type); if (module && !module.builtin && !part.names.includes(module.name)) insert(m, module.name); }
  if (disks(m).list.some(disk => disk.usb) && !part.names.includes('usb_storage')) insert(m, 'uas');
  return part.names.map(name => {
    const { size } = known(m, name)!, by = part.names.filter(other => known(m, other)!.deps.includes(name)), own = mounts.filter(mount => (mount.type === 'iso9660' ? 'isofs' : mount.type) === name).length + (HELD[name] ?? 0);
    return { name, size, used: by.length + own, by };
  });
}
// Loads a module after those it needs. Returns the names in the order they went in.
function insert(m: Machine, name: string): string[] {
  const module = known(m, name), part = loaded(m);
  if (!module || module.builtin || part.names.includes(module.name)) return [];
  const before = module.deps.flatMap(dep => insert(m, dep));
  part.names.unshift(module.name);
  m.fs.mkdirp(`/sys/module/${module.name}`);
  return [...before, module.name];
}
function drop(m: Machine, name: string) { const part = loaded(m); without(m, name); part.names = part.names.filter(other => other !== name); try { m.fs.rmdir(`/sys/module/${name}`, ROOT); } catch { /* it was not listed */ } }
const koPath = (m: Machine, module: Kmod) => `/lib/modules/${KERNEL[m.distro]}/kernel/${module.path}.ko.${ubuntu(m) ? 'zst' : 'xz'}`;
const lsmod = (ctx: Ctx, args: string[]) => {
  if (args.length) { ctx.err(`Usage: ${ctx.name}\n`); return 1; }
  ctx.out(`Module                  Size  Used by\n${modules(ctx.m).map(({ name, size, used, by }) => `${name.padEnd(19)} ${String(size).padStart(8)}  ${used}${by.length ? ` ${by.join(',')}` : ''}\n`).join('')}`);
  return 0;
};
function modinfo(ctx: Ctx, args: string[]): number {
  const { m } = ctx, opts = options(ctx, args, 'adlpnF:k:0', { field: 'F', filename: 'n', author: 'a', description: 'd', license: 'l', parameters: 'p' });
  if (!opts.rest.length) { ctx.err('modinfo: ERROR: missing module or filename.\n'); return 1; }
  let status = 0;
  for (const word of opts.rest) {
    const module = word.includes('/') ? MODULES(!ubuntu(m)).find(entry => koPath(m, entry).endsWith(word.replace(/^.*\//, ''))) : known(m, word);
    if (!module) { ctx.err(`modinfo: ERROR: Module ${word} not found.\n`); status = 1; continue; }
    const hash = [...module.name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7).toString(16).toUpperCase().padStart(8, '0');
    const fields: [string, string][] = module.builtin ? [['name', module.name], ['filename', '(builtin)'], ['license', module.license ?? 'GPL'], ['file', module.path], ['description', module.text]]
      : [['filename', koPath(m, module)], ['license', module.license ?? 'GPL'], ['description', module.text], ...ubuntu(m) ? [] : [['rhelversion', '9.6']] as [string, string][], ['srcversion', `${hash}${hash.split('').reverse().join('')}${hash.slice(0, 7)}`], ['depends', module.deps.join(',')], ['retpoline', 'Y'], ['intree', 'Y'], ['name', module.name], ['vermagic', `${KERNEL[m.distro]} SMP preempt mod_unload modversions `], ...(module.params ?? []).map((param): [string, string] => ['parm', param])];
    const one = opts.get('F') ?? (opts.has('n') ? 'filename' : opts.has('d') ? 'description' : opts.has('l') ? 'license' : opts.has('p') ? 'parm' : opts.has('a') ? 'author' : undefined);
    ctx.out(one ? fields.filter(([name]) => name === one).map(([, value]) => `${value}\n`).join('') : fields.map(([name, value]) => `${`${name}:`.padEnd(16)}${value}\n`).join(''));
  }
  return status;
}
const kept = (m: Machine, name: string) => blacklisted(m, name) || /false$/.test(setting(m, 'install', name).at(-1)?.join(' ') ?? '');
const IN_USE = (entry: Loaded) => entry.used > 0;
async function modprobe(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx, opts = options(ctx, args, 'rvnqacDfib', { 'ignore-install': 'i', 'ignore-remove': 'i', 'use-blacklist': 'b', remove: 'r', verbose: 'v', 'dry-run': 'n', show: 'n', quiet: 'q', all: 'a', showconfig: 'c', 'show-depends': 'D', force: 'f' }), [name] = opts.rest;
  if (opts.has('c')) { ctx.out(`${['blacklist', 'install', 'remove', 'alias', 'options', 'softdep'].flatMap(kind => setting(m, kind)).map(line => `${line.join(' ')}\n`).join('')}\n# End of configuration files. Dumping indexes now:\n\n`); return 0; }
  if (!name) { ctx.err('modprobe: ERROR: missing parameters. See -h.\n'); return 1; }
  let status = 0;
  for (const word of opts.has('a') || opts.has('r') ? opts.rest : [name]) {
    const module = known(m, word), dry = opts.has('n');
    if (!module) { if (!opts.has('q')) ctx.err(opts.has('r') ? `modprobe: FATAL: Module ${word} not found.\n` : `modprobe: FATAL: Module ${word} not found in directory /lib/modules/${KERNEL[m.distro]}\n`); status = 1; continue; }
    if (opts.has('D')) { const all = (mod: Kmod): Kmod[] => [...mod.deps.flatMap(dep => all(known(m, dep)!)), mod]; ctx.out(module.builtin ? `builtin ${module.name}\n` : [...new Set(all(module))].map(entry => `insmod ${koPath(m, entry)} \n`).join('')); continue; }
    if (opts.has('r')) {
      if (module.builtin) { ctx.err(`modprobe: FATAL: Module ${module.name} is builtin.\n`); status = 1; continue; }
      const entry = modules(m).find(other => other.name === module.name);
      if (!entry) continue;
      if (IN_USE(entry)) { ctx.err(`modprobe: FATAL: Module ${module.name} is in use.\n`); status = 1; continue; }
      if (!isRoot(ctx)) { ctx.err(`modprobe: ERROR: ${ubuntu(m) ? '../libkmod/libkmod-module.c:856' : 'libkmod/libkmod-module.c:799'} kmod_module_remove_module() could not remove '${module.name}': Operation not permitted\nmodprobe: ERROR: could not remove '${module.name}': Operation not permitted\n`); status = 1; continue; }
      // With it go those it needed that nothing else uses.
      const remove = (entry_: string) => { if (opts.has('v')) ctx.out(`rmmod ${entry_}\n`); if (dry) return; drop(m, entry_); for (const dep of known(m, entry_)!.deps) { const other = modules(m).find(one => one.name === dep); if (other && !IN_USE(other)) remove(dep); } };
      remove(module.name);
      continue;
    }
    if (opts.has('b') && blacklisted(m, module.name)) continue;
    const command = opts.has('i') ? undefined : setting(m, 'install', module.name).at(-1)?.slice(2).join(' ');
    if (command && !module.builtin && !loaded(m).names.includes(module.name)) {
      if (opts.has('v')) ctx.out(`install ${command} \n`);
      const code = dry ? 0 : /^\S*\bfalse$/.test(command) ? 1 : /^\S*\btrue$/.test(command) ? 0 : await ctx.sh.invoke(['sh', '-c', command], { functions: false, builtin: false });
      if (code) { ctx.err(`modprobe: ERROR: ${ubuntu(m) ? '../libkmod/libkmod-module.c:1084' : 'libkmod/libkmod-module.c:990'} command_do() Error running install command '${command}' for module ${module.name}: retcode ${code}\nmodprobe: ERROR: could not insert '${module.name}': Invalid argument\n`); status = 1; }
      continue;
    }
    if (module.builtin || loaded(m).names.includes(module.name)) continue;
    const order = (mod: Kmod): Kmod[] => [...mod.deps.map(dep => known(m, dep)!).filter(dep => !loaded(m).names.includes(dep.name)).flatMap(order), mod], extra = [...setting(m, 'options', module.name).map(line => line.slice(2).join(' ')), ...opts.has('a') ? [] : opts.rest.slice(1)].join(' ');
    if (opts.has('v')) ctx.out([...new Set(order(module))].map(entry => `insmod ${koPath(m, entry)} ${entry === module ? extra : setting(m, 'options', entry.name).map(line => line.slice(2).join(' ')).join(' ')}\n`).join(''));
    if (dry) continue;
    if (!isRoot(ctx)) { ctx.err(`modprobe: ERROR: could not insert '${module.name}': Operation not permitted\n`); status = 1; continue; }
    if (module.name === 'kvm_intel') { ctx.err(`modprobe: ERROR: could not insert '${module.name}': Operation not supported\n`); status = 1; continue; }
    insert(m, module.name);
    effects(m, module.name, extra);
  }
  return status;
}
// What loading some modules changes elsewhere.
function effects(m: Machine, name: string, extra: string) {
  // How many cards it makes of itself: one, unless told (systemd's own settings say none).
  if (name === 'dummy') for (let n = 0, count = Number([...extra.matchAll(/\bnumdummies=(\d+)/g)].at(-1)?.[1] ?? 1); n < count; n++) if (!net(m).links.some(link => link.name === `dummy${n}`)) net(m).links.push(dummyLink(m, `dummy${n}`));
  const part = loaded(m);
  if (name === 'e1000') for (const link of part.cards?.splice(0) ?? []) {
    net(m).links.push(link);
    log(m, 'kernel', `e1000 0000:${pci(m).find(device => device.driver === 'e1000')!.at} ${link.name}: renamed from eth0`, { facility: 'kern' });
    setLink(m, link, true);
  }
}
// And what goes with one that is taken out.
function without(m: Machine, name: string) {
  const state = net(m), mine = state.links.filter(link => name === 'dummy' ? link.type === 'dummy' : name === 'e1000' && link.type === 'ethernet');
  for (const link of mine) { setLink(m, link, false); link.addresses = []; }
  state.links = state.links.filter(link => !mine.includes(link));
  if (name === 'e1000') (loaded(m).cards ??= []).push(...mine);
}
// The lines of modprobe's settings that begin with a word, for a module or for all: of /usr/lib and /etc together, by the files' names.
function setting(m: Machine, kind: string, name?: string): string[][] {
  const same = (text: string) => text.replace(/-/g, '_');
  return configLines(m).map(line => line.trim().split(/\s+/)).filter(([word, of]) => word === kind && of && (name === undefined || same(of) === name)).map(([word, of, ...rest]) => [word, same(of), ...rest]);
}
const blacklisted = (m: Machine, name: string) => setting(m, 'blacklist', name).length > 0;
const configLines = (m: Machine) => { const files = new Map<string, string>(); for (const at of ['/usr/lib/modprobe.d', '/run/modprobe.d', '/etc/modprobe.d']) { const dir = m.fs.has(at); if (dir?.type === 'd') for (const name of m.fs.list(dir)) if (name.endsWith('.conf')) files.set(name, `${at}/${name}`); } return [...files].sort(([a], [b]) => a < b ? -1 : 1).flatMap(([, path]) => m.text(path).replace(/\\\n/g, '').split('\n')).filter(line => line.trim() && !line.trim().startsWith('#')); };
function insmod(ctx: Ctx, args: string[]): number {
  const { m, sh } = ctx, [path] = args;
  if (!path) { ctx.err('insmod: ERROR: missing filename.\n'); return 1; }
  let full: string;
  try { full = m.fs.resolve(path, sh.cred, sh.cwd).path; } catch (error) { if (!(error instanceof FsError)) throw error; ctx.err(`insmod: ERROR: could not load module ${path}: ${error.message}\n`); return 1; }
  const module = MODULES(!ubuntu(m)).find(entry => `/usr${koPath(m, entry)}` === full);
  if (!module) { ctx.err(`insmod: ERROR: could not insert module ${path}: Invalid module format\n`); return 1; }
  if (!isRoot(ctx)) { ctx.err(`insmod: ERROR: could not insert module ${path}: Operation not permitted\n`); return 1; }
  if (loaded(m).names.includes(module.name)) { ctx.err(`insmod: ERROR: could not insert module ${path}: File exists\n`); return 1; }
  if (module.deps.some(dep => !loaded(m).names.includes(dep) && !known(m, dep)?.builtin)) { ctx.err(`insmod: ERROR: could not insert module ${path}: Unknown symbol in module\n`); return 1; }
  insert(m, module.name); effects(m, module.name, args.slice(1).join(' '));
  return 0;
}
function rmmod(ctx: Ctx, args: string[]): number {
  const { m } = ctx, opts = options(ctx, args, 'vfs', { verbose: 'v', force: 'f' });
  if (!opts.rest.length) { ctx.err('rmmod: ERROR: missing module name.\n'); return 1; }
  let status = 0;
  for (const word of opts.rest) {
    const name = word.replace(/^.*\//, '').replace(/\.ko.*$/, '').replace(/-/g, '_'), entry = modules(m).find(other => other.name === name);
    if (known(m, name)?.builtin) { ctx.err(`rmmod: ERROR: Module ${name} is builtin.\n`); status = 1; continue; }
    if (!entry) { ctx.err(`rmmod: ERROR: Module ${name} is not currently loaded\n`); status = 1; continue; }
    if (entry.by.length) { ctx.err(`rmmod: ERROR: Module ${name} is in use by: ${entry.by.join(' ')}\n`); status = 1; continue; }
    if (IN_USE(entry)) { ctx.err(`rmmod: ERROR: Module ${name} is in use\n`); status = 1; continue; }
    if (!isRoot(ctx)) { ctx.err(`rmmod: ERROR: ${ubuntu(m) ? '../libkmod/libkmod-module.c:856' : 'libkmod/libkmod-module.c:799'} kmod_module_remove_module() could not remove '${name}': Operation not permitted\nrmmod: ERROR: could not remove module ${name}: Operation not permitted\n`); status = 1; continue; }
    if (opts.has('v')) ctx.out(`rmmod ${name}\n`);
    drop(m, name);
  }
  return status;
}
function depmod(ctx: Ctx, args: string[]): number {
  const { m } = ctx, opts = options(ctx, args, 'aAnv', { all: 'a', quick: 'A', 'dry-run': 'n', verbose: 'v' }), version = opts.rest[0] ?? KERNEL[m.distro], dir = `/lib/modules/${version}`;
  if (!m.fs.has(dir)) { ctx.err(`depmod: ERROR: could not open directory ${dir}: No such file or directory\ndepmod: FATAL: could not search modules: No such file or directory\n`); return 1; }
  if (opts.has('n')) { ctx.out(depends(m)); return 0; }
  if (!isRoot(ctx)) { ctx.err(`depmod: ERROR: openat(${dir}, modules.dep.${ctx.sh.pid}.0, 301, 644): Permission denied\n`); return 1; }
  m.put(`${dir}/modules.dep`, depends(m));
  return 0;
}
const depends = (m: Machine) => { const short = (module: Kmod) => koPath(m, module).replace(/^.*?\/kernel\//, 'kernel/'), all = (module: Kmod): Kmod[] => module.deps.flatMap(dep => [known(m, dep)!, ...all(known(m, dep)!)]); return MODULES(!ubuntu(m)).filter(module => !module.builtin).map(module => `${short(module)}:${[...new Set(all(module))].map(dep => ` ${short(dep)}`).join('')}\n`).join(''); };

// sysctl: the settings are the files under /proc/sys.
const SETTINGS = (m: Machine): Record<string, string> => ({
  'fs/file-max': '9223372036854775807', 'fs/inotify/max_user_instances': '128', 'fs/inotify/max_user_watches': ubuntu(m) ? '28816' : '27862', 'fs/nr_open': '1048576', 'fs/protected_hardlinks': '1', 'fs/protected_symlinks': '1', 'fs/protected_regular': ubuntu(m) ? '2' : '1', 'fs/protected_fifos': '1', 'fs/suid_dumpable': ubuntu(m) ? '2' : '0', 'fs/pipe-max-size': '1048576',
  'kernel/core_pattern': ubuntu(m) ? '|/usr/share/apport/apport -p%p -s%s -c%c -d%d -P%P -u%u -g%g -- %E' : '|/usr/lib/systemd/systemd-coredump %P %u %g %s %t %c %h', 'kernel/dmesg_restrict': ubuntu(m) ? '1' : '0', 'kernel/domainname': '(none)', 'kernel/kptr_restrict': '1', 'kernel/msgmax': '8192', 'kernel/msgmnb': '16384', 'kernel/ostype': 'Linux', 'kernel/panic': '0', 'kernel/panic_on_oops': ubuntu(m) ? '0' : '1', 'kernel/pid_max': '4194304', 'kernel/printk': '4\t4\t1\t7', 'kernel/randomize_va_space': '2', 'kernel/shmall': '18446744073692774399', 'kernel/shmmax': '18446744073692774399', 'kernel/shmmni': '4096', 'kernel/sysrq': ubuntu(m) ? '176' : '16', 'kernel/threads-max': '31087', 'kernel/yama/ptrace_scope': ubuntu(m) ? '1' : '0',
  'net/core/default_qdisc': 'fq_codel', 'net/core/rmem_max': '212992', 'net/core/somaxconn': '4096', 'net/core/wmem_max': '212992',
  'net/ipv4/conf/all/accept_redirects': '1', 'net/ipv4/conf/all/forwarding': '0', 'net/ipv4/conf/all/rp_filter': ubuntu(m) ? '2' : '0', 'net/ipv4/conf/all/send_redirects': '1', 'net/ipv4/conf/default/rp_filter': ubuntu(m) ? '2' : '1', 'net/ipv4/icmp_echo_ignore_all': '0', 'net/ipv4/icmp_echo_ignore_broadcasts': '1', 'net/ipv4/ip_default_ttl': '64', 'net/ipv4/ip_forward': '0', 'net/ipv4/ip_local_port_range': '32768\t60999', 'net/ipv4/tcp_congestion_control': 'cubic', 'net/ipv4/tcp_fin_timeout': '60', 'net/ipv4/tcp_keepalive_time': '7200', 'net/ipv4/tcp_max_syn_backlog': '256', 'net/ipv4/tcp_rmem': '4096\t131072\t6291456', 'net/ipv4/tcp_syncookies': '1', 'net/ipv4/tcp_wmem': '4096\t16384\t4194304',
  'net/ipv6/conf/all/disable_ipv6': '0', 'net/ipv6/conf/all/forwarding': '0', 'net/ipv6/conf/default/disable_ipv6': '0',
  'vm/dirty_background_ratio': '10', 'vm/dirty_ratio': ubuntu(m) ? '20' : '30', 'vm/drop_caches': '0', 'vm/max_map_count': ubuntu(m) ? '1048576' : '65530', 'vm/min_free_kbytes': '67584', 'vm/mmap_min_addr': '65536', 'vm/overcommit_memory': '0', 'vm/overcommit_ratio': '50', 'vm/swappiness': ubuntu(m) ? '60' : '30', 'vm/vfs_cache_pressure': '100',
});
const READ_ONLY = new Set(['kernel/ostype', 'kernel/osrelease', 'kernel/version', 'kernel/ngroups_max']);
const FIXED: Record<string, (m: Machine) => string> = { 'kernel/hostname': m => m.hostname, 'kernel/osrelease': m => KERNEL[m.distro], 'kernel/version': m => KERNEL_VERSION(m), 'kernel/random/uuid': m => { const hex = (n: number) => Array.from({ length: n }, () => Math.floor(m.world.random() * 16).toString(16)).join(''); return `${hex(8)}-${hex(4)}-4${hex(3)}-a${hex(3)}-${hex(12)}`; } };
const SYS = '/proc/sys';
const keyPath = (key: string) => key.includes('/') ? key : key.replace(/\./g, '/');
const keyName = (path: string) => path.replace(/\//g, '.');
function keysUnder(m: Machine, at = ''): string[] {
  const node = m.fs.has(`${SYS}${at ? `/${at}` : ''}`);
  if (!node) return [];
  return node.type === 'f' ? [at] : m.fs.list(node).flatMap(name => keysUnder(m, at ? `${at}/${name}` : name));
}
const numeric = (text: string) => /^-?\d+(\s+-?\d+)*$/.test(text);
export function setKey(m: Machine, path: string, value: string): 'ok' | 'none' | 'read-only' | 'invalid' {
  const node = m.fs.has(`${SYS}/${path}`);
  if (node?.type !== 'f') return 'none';
  if (READ_ONLY.has(path)) return 'read-only';
  if (path === 'kernel/hostname') { m.hostname = value; return 'ok'; }
  const old = m.fs.text(node).trim();
  if (numeric(old) && !numeric(value)) return 'invalid';
  node.data = `${value.replace(/\s+/g, old.includes('\t') ? '\t' : ' ')}\n`; node.mtime = m.now();
  // The two names of one setting.
  if (path === 'fs/protected_regular') m.fs.guard = Number(value) || 0;
  for (const [a, b] of [['net/ipv4/ip_forward', 'net/ipv4/conf/all/forwarding'], ['net/ipv4/conf/all/forwarding', 'net/ipv4/ip_forward']]) if (path === a) { const twin = m.fs.has(`${SYS}/${b}`); if (twin) twin.data = node.data; }
  return 'ok';
}
const SYSCTL_USAGE = `
Usage:
 sysctl [options] [variable[=value] ...]

Options:
  -a, --all            display all variables
  -A                   alias of -a
  -X                   alias of -a
      --deprecated     include deprecated parameters to listing
      --dry-run        Print the key and values but do not write
  -b, --binary         print value without new line
  -e, --ignore         ignore unknown variables errors
  -N, --names          print variable names without values
  -n, --values         print only values of the given variable(s)
  -p, --load[=<file>]  read values from file
  -f                   alias of -p
      --system         read values from all system directories
  -r, --pattern <expression>
                       select setting that match expression
  -q, --quiet          do not echo variable set
  -w, --write          enable writing a value to variable
  -o                   does nothing
  -x                   does nothing
  -d                   alias of -h

 -h, --help     display this help and exit
 -V, --version  output version information and exit

For more details see sysctl(8).
`;
function sysctl(ctx: Ctx, args: string[]): number {
  const { m } = ctx, opts = options(ctx, args, 'aAXbeNnpfqwr:hd', { all: 'a', binary: 'b', ignore: 'e', names: 'N', values: 'n', 'load=?': 'p', system: 'S', pattern: 'r', quiet: 'q', write: 'w', 'dry-run': 'D', help: 'h' });
  if (opts.has('h') || opts.has('d')) { ctx.out(SYSCTL_USAGE); return 0; }
  const show = (path: string) => { const value = m.text(`${SYS}/${path}`).replace(/\n$/, ''); ctx.out(opts.has('N') ? `${keyName(path)}\n` : opts.has('b') ? value : opts.has('n') ? `${value}\n` : `${keyName(path)} = ${value}\n`); };
  let status = 0;
  const lost = (path: string) => { if (!opts.has('e')) { ctx.err(`sysctl: cannot stat ${SYS}/${path}: No such file or directory\n`); status = 1; } };
  const set = (key: string, value: string, quiet = opts.has('q'), soft = false) => {
    const path = keyPath(key), name = keyName(path);
    if (m.fs.has(`${SYS}/${path}`)?.type !== 'f') { if (!soft) lost(path); return; }
    if (!isRoot(ctx)) { ctx.err(`sysctl: permission denied on key "${name}"${ubuntu(m) ? ', ignoring' : ''}\n`); if (ubuntu(m)) { if (!quiet) ctx.out(`${name} = ${value}\n`); } else status = 255; return; }
    const done = opts.has('D') ? 'ok' : setKey(m, path, value);
    if (done === 'invalid' || done === 'read-only') { ctx.err(`sysctl: setting key "${name}": ${done === 'invalid' ? 'Invalid argument' : 'Operation not permitted'}\n`); status = 1; return; }
    if (!quiet) ctx.out(opts.has('n') ? `${value}\n` : opts.has('N') ? `${name}\n` : `${name} = ${value}\n`);
  };
  // Prints what files set: later ones win.
  const read = (files: string[]) => {
    const settings: [string, string, boolean][] = [];
    for (const file of files) {
      let text: string;
      try { text = m.fs.read(file, ctx.sh.cred, ctx.sh.cwd); } catch (error) { if (!(error instanceof FsError)) throw error; ctx.err(`sysctl: cannot open "${file}": ${error.message}\n`); status = 1; continue; }
      text.split('\n').forEach((line, i) => {
        const clean = line.trim();
        if (!clean || /^[#;]/.test(clean)) return;
        const at = clean.indexOf('='), soft = clean.startsWith('-');
        if (at < 0) { if (!soft) ctx.err(`sysctl: ${file}(${i + 1}): invalid syntax, continuing...\n`); return; }
        settings.push([clean.slice(soft ? 1 : 0, at).trim(), clean.slice(at + 1).trim(), soft]);
      });
    }
    for (const [key, value, soft] of settings) set(key, value, opts.has('q'), soft);
  };
  if (opts.has('S')) { const files = sysctlFiles(m); if (!opts.has('q')) for (const file of files) ctx.out(`* Applying ${file} ...\n`); read(files); return status; }
  if (opts.has('p') || opts.has('f')) { read([...opts.get('p') ? [opts.get('p')!] : [], ...opts.rest].length ? [...opts.get('p') ? [opts.get('p')!] : [], ...opts.rest] : ['/etc/sysctl.conf']); return status; }
  if (opts.has('a') || opts.has('A') || opts.has('X')) {
    const pattern = opts.get('r'), hidden = isRoot(ctx) ? [] : ['vm/drop_caches'];
    for (const path of keysUnder(m)) if (!hidden.includes(path) && path !== 'vm/drop_caches' && (!pattern || new RegExp(pattern).test(keyName(path)))) show(path);
    return 0;
  }
  if (!opts.rest.length) { if (opts.list.length) { ctx.err('sysctl: no variables specified\nTry `sysctl --help\' for more information.\n'); return 1; } ctx.out(SYSCTL_USAGE); return 1; }
  for (const word of opts.rest) {
    const at = word.indexOf('=');
    if (at >= 0) { set(word.slice(0, at), word.slice(at + 1)); continue; }
    if (opts.has('w')) { ctx.err('sysctl: command line(0): invalid syntax, continuing...\n'); continue; }
    const path = keyPath(word), node = m.fs.has(`${SYS}/${path}`);
    if (!node) lost(path); else if (node.type === 'd') keysUnder(m, path).forEach(show); else show(path);
  }
  return status;
}
function sysctlFiles(m: Machine): string[] {
  const found = new Map<string, string>();
  for (const dir of ['/usr/lib/sysctl.d', '/run/sysctl.d', '/etc/sysctl.d']) { const node = m.fs.has(dir); if (node?.type === 'd') for (const name of m.fs.list(node)) if (name.endsWith('.conf')) found.set(name, `${dir}/${name}`); }
  return [...[...found].sort(([a], [b]) => a < b ? -1 : 1).map(([, path]) => path), ...m.fs.has('/etc/sysctl.conf') ? ['/etc/sysctl.conf'] : []];
}

// Virtual or not
function detectVirt(ctx: Ctx, args: string[]): number {
  const opts = options(ctx, args, 'cvqr', { container: 'c', vm: 'v', quiet: 'q', chroot: 'r', list: 'l' });
  if (opts.has('l')) { ctx.out('none\nkvm\namazon\nqemu\nbochs\nxen\numl\nvmware\noracle\nmicrosoft\nzvm\nparallels\nbhyve\nqnx\nacrn\npowervm\napple\nsystemd-nspawn\nlxc-libvirt\nlxc\nopenvz\ndocker\npodman\nrkt\nwsl\nproot\npouch\n'); return 0; }
  if (opts.has('r')) return 1;
  if (!opts.has('q')) ctx.out(opts.has('c') ? 'none\n' : 'kvm\n');
  return opts.has('c') ? 1 : 0;
}
const board = (m: Machine) => ubuntu(m) ? 'Standard PC (i440FX + PIIX, 1996)' : 'Standard PC (Q35 + ICH9, 2009)';
const systemUuid = (m: Machine) => ubuntu(m) ? '6f3a1b9c-27d4-4e58-9a0b-c1d5e8f27a34' : 'b82c4d7e-90a1-4f63-8d2e-5a7b3c9f1e06';
function dmidecode(ctx: Ctx, args: string[]): number {
  const { m } = ctx, opts = options(ctx, args, 'qs:t:', { quiet: 'q', string: 's', type: 't' });
  const strings: Record<string, string> = { 'bios-vendor': 'EFI Development Kit II / OVMF', 'bios-version': '0.0.0', 'bios-release-date': '02/06/2015', 'system-manufacturer': 'QEMU', 'system-product-name': board(m), 'system-version': ubuntu(m) ? 'pc-i440fx-9.0' : 'pc-q35-9.0', 'system-serial-number': 'Not Specified', 'system-uuid': systemUuid(m), 'system-family': 'Not Specified', 'chassis-manufacturer': 'QEMU', 'chassis-type': 'Other', 'processor-family': 'Other', 'processor-manufacturer': 'QEMU', 'processor-version': ubuntu(m) ? 'pc-i440fx-9.0' : 'pc-q35-9.0', 'processor-frequency': '2000 MHz' };
  if (opts.has('s') && !(opts.get('s')! in strings)) { ctx.err(`Invalid string keyword: ${opts.get('s')}\nValid string keywords are:\n${Object.keys(strings).map(name => `  ${name}\n`).join('')}`); return 2; }
  const KEYWORDS: Record<string, number[]> = { bios: [0], system: [1], baseboard: [2], chassis: [3], processor: [4], memory: [16, 17], cache: [7], connector: [8], slot: [9] };
  const type = opts.get('t');
  if (type !== undefined && !(type in KEYWORDS) && !/^\d+(,\d+)*$/.test(type)) { ctx.err(`Invalid type keyword: ${type}\nValid type keywords are:\n${Object.keys(KEYWORDS).map(name => `  ${name}\n`).join('')}`); return 2; }
  if (!isRoot(ctx)) { if (!opts.has('s')) ctx.out(`# dmidecode ${ubuntu(m) ? '3.5' : '3.6'}\n`); ctx.out('/sys/firmware/dmi/tables/smbios_entry_point: Permission denied\n'); if (!opts.has('s')) ctx.out('Scanning /dev/mem for entry point.\n'); ctx.out('/dev/mem: Permission denied\n'); return 1; }
  if (opts.has('s')) { ctx.out(`${strings[opts.get('s')!]}\n`); return 0; }
  const blocks_: [number, number, string][] = [
    [0, 0x0000, `BIOS Information\n\tVendor: ${strings['bios-vendor']}\n\tVersion: 0.0.0\n\tRelease Date: 02/06/2015\n\tAddress: 0xE8000\n\tRuntime Size: 96 kB\n\tROM Size: 64 kB\n\tCharacteristics:\n\t\tBIOS characteristics not supported\n\t\tTargeted content distribution is supported\n\t\tUEFI is supported\n\t\tSystem is a virtual machine\n\tBIOS Revision: 0.0\n`],
    [1, 0x0100, `System Information\n\tManufacturer: QEMU\n\tProduct Name: ${board(m)}\n\tVersion: ${strings['system-version']}\n\tSerial Number: Not Specified\n\tUUID: ${systemUuid(m)}\n\tWake-up Type: Power Switch\n\tSKU Number: Not Specified\n\tFamily: Not Specified\n`],
    [3, 0x0300, `Chassis Information\n\tManufacturer: QEMU\n\tType: Other\n\tLock: Not Present\n\tVersion: ${strings['system-version']}\n\tSerial Number: Not Specified\n\tBoot-up State: Safe\n`],
    [4, 0x0400, `Processor Information\n\tSocket Designation: CPU 0\n\tType: Central Processor\n\tFamily: Other\n\tManufacturer: QEMU\n\tVersion: ${strings['system-version']}\n\tMax Speed: 2000 MHz\n\tCurrent Speed: 2000 MHz\n\tStatus: Populated, Enabled\n\tCore Count: ${CPU.coresPerSocket}\n\tCore Enabled: ${CPU.coresPerSocket}\n\tThread Count: ${CPU.threadsPerCore * CPU.coresPerSocket}\n`],
    [16, 0x1000, `Physical Memory Array\n\tLocation: Other\n\tUse: System Memory\n\tError Correction Type: Multi-bit ECC\n\tMaximum Capacity: ${MEM_INSTALLED / 1024 / 1024} GB\n\tError Information Handle: Not Provided\n\tNumber Of Devices: 1\n`],
    [17, 0x1100, `Memory Device\n\tArray Handle: 0x1000\n\tError Information Handle: Not Provided\n\tTotal Width: Unknown\n\tData Width: Unknown\n\tSize: ${MEM_INSTALLED / 1024 / 1024} GB\n\tForm Factor: DIMM\n\tSet: None\n\tLocator: DIMM 0\n\tType: RAM\n\tManufacturer: QEMU\n`],
  ];
  const lengths: Record<number, number> = { 0: 26, 1: 27, 3: 22, 4: 48, 16: 23, 17: 40 }, chosen = type === undefined ? null : KEYWORDS[type] ?? type.split(',').map(Number);
  ctx.out(`# dmidecode ${ubuntu(m) ? '3.5' : '3.6'}\nGetting SMBIOS data from sysfs.\nSMBIOS 2.8 present.\n${chosen ? '' : `${blocks_.length + 3} structures occupying 405 bytes.\nTable at 0x7ED01000.\n`}\n${blocks_.filter(([n]) => !chosen || chosen.includes(n)).map(([n, handle, text]) => `Handle 0x${handle.toString(16).toUpperCase().padStart(4, '0')}, DMI type ${n}, ${lengths[n]} bytes\n${text}\n`).join('')}`);
  return 0;
}

// udevadm
function properties(m: Machine, block: Block): [string, string][] {
  const content = contentOf(m, block), t = block.disk?.table, id = block.disk ? idSerial(block.disk) : '', links = linksOf(m, block);
  return [['DEVPATH', sysPath(m, block)], ['DEVNAME', `/dev/${block.name}`], ['DEVTYPE', block.kind === 'part' ? 'partition' : 'disk'], ...block.part ? [['PARTN', String(block.part.n)]] as [string, string][] : [], ['MAJOR', String(block.major)], ['MINOR', String(block.minor)], ['SUBSYSTEM', 'block'], ['USEC_INITIALIZED', '1498273'],
    ...block.disk ? [['ID_SERIAL', id], ['ID_VENDOR', block.disk.vendor], ['ID_MODEL', block.disk.model.replace(/ /g, '_')], ['ID_BUS', block.disk.usb ? 'usb' : block.disk.rom ? 'ata' : 'scsi']] as [string, string][] : [], ...t ? [['ID_PART_TABLE_TYPE', t.kind]] as [string, string][] : [],
    ...content ? [...content.label ? [['ID_FS_LABEL', content.label]] : [], ['ID_FS_UUID', content.uuid], ['ID_FS_VERSION', fsVersion(content)], ['ID_FS_TYPE', content.type], ['ID_FS_USAGE', content.type === 'swap' ? 'other' : content.type === 'LVM2_member' ? 'raid' : 'filesystem']] as [string, string][] : [],
    ...block.part && t ? [['ID_PART_ENTRY_UUID', partUuid(t, block.part)], ['ID_PART_ENTRY_NUMBER', String(block.part.n)]] as [string, string][] : [], ['DEVLINKS', links.map(link => `/dev/${link}`).join(' ')], ['TAGS', ':systemd:'], ['CURRENT_TAGS', ':systemd:']];
}
const sysPath = (m: Machine, block: Block) => block.disk ? `/devices/pci0000:00/0000:00:${block.disk.rom ? '01.1/ata2/host1/target1:0:0/1:0:0:0' : block.disk.usb ? '05.0/usb1/1-2/1-2:1.0/host3/target3:0:0/3:0:0:0' : `${ubuntu(m) ? '04.0' : '02.0/0000:01:01.0'}/virtio0/host2/target2:0:${Math.floor(block.minor / 16)}/2:0:${Math.floor(block.minor / 16)}:0`}/block/${block.disk.name}${block.part ? `/${block.name}` : ''}` : `/devices/virtual/block/${block.name}`;
function linksOf(m: Machine, block: Block): string[] {
  const out: string[] = [], root = m.fs.has('/dev/disk');
  if (root) for (const kind of m.fs.list(root)) { const dir = m.fs.has(`/dev/disk/${kind}`)!; for (const name of m.fs.list(dir)) if (m.fs.nodes.get(dir.entries!.get(name)!)?.target === `../../${block.name}`) out.push(`disk/${kind}/${name}`); }
  if (block.volume) out.push(`mapper/${block.path.slice(12)}`, `${block.group!.name}/${block.volume.name}`);
  return out;
}
// `udevadm info -a`: what rules can match, of the device and then of each it hangs on. Only the attributes most used.
function walk(m: Machine, block: Block): string {
  const path = sysPath(m, block), { disk } = block, entry = (at: string, s: string, names: [string, string, string], attributes: [string, string][]) => `  looking at ${s ? 'parent ' : ''}device '${at}':\n    KERNEL${s}=="${names[0]}"\n    SUBSYSTEM${s}=="${names[1]}"\n    DRIVER${s}=="${names[2]}"\n${attributes.map(([key, value]) => `    ATTR${s}{${key}}=="${value}"\n`).join('')}\n`;
  const whole = (bytes: number): [string, string][] => [['alignment_offset', '0'], ['capability', '0'], ['discard_alignment', '0'], ['diskseq', String((block.minor >> 4) + 1)], ['hidden', '0'], ['queue/logical_block_size', '512'], ['queue/rotational', disk && !disk.rom ? '1' : '0'], ['queue/scheduler', disk ? '[none] mq-deadline' : 'none'], ['range', '16'], ['removable', disk?.usb || disk?.rom ? '1' : '0'], ['ro', disk?.rom ? '1' : '0'], ['size', String(bytes / 512)]];
  const list = [entry(path, '', [block.name, 'block', ''], !block.part ? whole(block.bytes) : [['alignment_offset', '0'], ['discard_alignment', '0'], ['partition', String(block.part.n)], ['ro', '0'], ['size', String(block.bytes / 512)], ['start', String(block.part.start)]])];
  if (disk) {
    let at = path;
    const up = () => { at = at.slice(0, at.lastIndexOf('/')); return at.slice(at.lastIndexOf('/') + 1); };
    const parent = (subsystem: string, driver: string, attributes: [string, string][] = []) => { const name = up(); list.push(entry(at, 'S', [name, subsystem, driver], attributes)); };
    if (block.part) parent('block', '', whole(disk.bytes));
    up();
    parent('scsi', disk.rom ? 'sr' : 'sd', [['device_blocked', '0'], ['model', (disk.rom ? disk.model : 'QEMU HARDDISK').padEnd(16)], ['queue_depth', disk.usb || disk.rom ? '1' : '128'], ['rev', '2.5+'], ['scsi_level', '6'], ['state', 'running'], ['timeout', '30'], ['type', disk.rom ? '5' : '0'], ['vendor', disk.vendor.padEnd(8)]]);
    parent('scsi', ''); parent('scsi', '');
    if (disk.usb) {
      parent('usb', 'usb-storage', [['authorized', '1'], ['bInterfaceClass', '08'], ['bInterfaceNumber', '00'], ['bInterfaceProtocol', '50'], ['bInterfaceSubClass', '06'], ['bNumEndpoints', '02']]);
      parent('usb', 'usb', [['authorized', '1'], ['bDeviceClass', '00'], ['bcdDevice', '0000'], ['busnum', '1'], ['devnum', '3'], ['idProduct', '0001'], ['idVendor', '46f4'], ['manufacturer', 'QEMU'], ['maxchild', '0'], ['product', 'QEMU USB HARDDRIVE'], ['serial', disk.serial], ['speed', '480'], ['version', ' 2.00']]);
      parent('usb', 'usb', [['idProduct', '0002'], ['idVendor', '1d6b'], ['manufacturer', `Linux ${KERNEL[m.distro]} xhci-hcd`], ['product', 'xHCI Host Controller'], ['speed', '480']]);
    } else if (disk.rom) parent('', ''); else parent('virtio', 'virtio_scsi', [['device', '0x0008'], ['status', '0x0000000f'], ['vendor', '0x1af4']]);
    for (let slot = up(); slot; slot = up()) {
      const device = pci(m).find(one => slot === `0000:${one.at}`);
      if (!device && !slot.startsWith('pci')) break;
      list.push(entry(at, 'S', [slot, device ? 'pci' : '', device?.driver ?? ''], device ? [['class', `0x${device.code}00`], ['device', `0x${device.id.slice(5)}`], ['enable', '1'], ['vendor', `0x${device.id.slice(0, 4)}`]] : []));
    }
  }
  return `\nUdevadm info starts with the device specified by the devpath and then\nwalks up the chain of parent devices. It prints for every device\nfound, all possible attributes in the udev rules key format.\nA rule to match, can be composed by the attributes of the device\nand the attributes from one single parent device.\n\n${list.join('')}`;
}
async function udevadm(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx, [verb, ...rest] = args;
  if (!verb) { ctx.err('udevadm: missing or unknown command\n'); return 1; }
  if (verb === '--version' || verb === 'version') { ctx.out(ubuntu(m) ? '255\n' : '252\n'); return 0; }
  if (verb === 'info') {
    const opts = options(ctx, rest, 'q:n:p:axe', { query: 'q', name: 'n', path: 'p', 'attribute-walk': 'a', 'export-db': 'e' }), given = opts.get('n') ?? opts.get('p') ?? opts.rest[0];
    if (opts.has('e')) throw new Usage(`udevadm: -e: このオプションは練習用の環境では使えません\n`, 2);
    if (!given) { ctx.err('A device name or path is required\n'); return 22; }
    const path = given.startsWith('/') ? given : `/dev/${given}`;
    let block: Block | null = null;
    try { block = path.startsWith('/sys/') ? blocks(m).find(entry => entry.name === path.replace(/\/+$/, '').split('/').pop()) ?? null : blockAt(m, path, ctx.sh); } catch (error) { if (!(error instanceof FsError)) throw error; }
    if (!block) { ctx.err(m.fs.has(path) ? `${path}: この環境で調べられるのは、ディスクとその区画だけです\n` : `Unknown device "${given}": No such device\n`); return m.fs.has(path) ? 2 : 1; }
    if (opts.has('a')) { ctx.out(walk(m, block)); return 0; }
    const all = properties(m, block), links = linksOf(m, block), query = opts.get('q') ?? 'all';
    if (query === 'path') ctx.out(`${sysPath(m, block)}\n`); else if (query === 'name') ctx.out(`${block.name}\n`); else if (query === 'symlink') ctx.out(`${links.join(' ')}\n`); else if (query === 'property') ctx.out(all.map(([k, v]) => `${k}=${v}\n`).join(''));
    else if (query === 'all') ctx.out(`P: ${sysPath(m, block)}\n${ubuntu(m) ? `M: ${block.name}\nR: ${/\d*$/.exec(block.name)![0] || '0'}\nU: block\nT: ${block.kind === 'part' ? 'partition' : 'disk'}\nD: b ${block.major}:${block.minor}\n` : ''}N: ${block.name}\nL: 0\n${links.map(link => `S: ${link}\n`).join('')}${all.map(([k, v]) => `E: ${k}=${v}\n`).join('')}\n`);
    else { ctx.err('unknown query type\n'); return 22; }
    return 0;
  }
  if (verb === 'monitor') {
    ctx.out('monitor will print the received events for:\nUDEV - the event which udev sends out after rule processing\nKERNEL - the kernel uevent\n\n');
    if (ctx.in.tty) await ask(ctx, '（練習用の環境では、機器の出来事はここに流れません。Enter で終わります）');
    return 0;
  }
  if (verb === 'settle') return 0;
  if (verb === 'trigger' || verb === 'control') {
    if (verb === 'control' && !rest.length) { ctx.err('This command expects one or more options.\n'); return 1; }
    if (!isRoot(ctx)) { ctx.err(verb === 'control' ? 'Failed to send reload request: Permission denied\n' : 'sda: Failed to write \'change\' to \'/sys/devices/.../uevent\': Permission denied\n'); return 1; }
    return 0;
  }
  ctx.err(`Unknown command verb ${verb}.\n`);
  return 1;
}

// /proc
const cpuinfo = (m: Machine) => Array.from({ length: CPU.count }, (_, i) => `processor\t: ${i}\nvendor_id\t: ${CPU.vendor}\ncpu family\t: ${CPU.family}\nmodel\t\t: ${CPU.modelNumber}\nmodel name\t: ${CPU.model}\nstepping\t: ${CPU.stepping}\nmicrocode\t: 0x1\ncpu MHz\t\t: ${CPU.mhz.toFixed(3)}\ncache size\t: ${CPU.l3} KB\nphysical id\t: 0\nsiblings\t: ${CPU.count}\ncore id\t\t: ${i}\ncpu cores\t: ${CPU.coresPerSocket}\napicid\t\t: ${i}\ninitial apicid\t: ${i}\nfpu\t\t: yes\nfpu_exception\t: yes\ncpuid level\t: 13\nwp\t\t: yes\nflags\t\t: ${CPU.flags}\nbugs\t\t: cpu_meltdown spectre_v1 spectre_v2 spec_store_bypass l1tf mds swapgs itlb_multihit mmio_stale_data retbleed${ubuntu(m) ? ' bhi' : ''}\nbogomips\t: ${CPU.bogomips.toFixed(2)}\nclflush size\t: 64\ncache_alignment\t: 64\naddress sizes\t: 40 bits physical, 48 bits virtual\npower management:\n\n`).join('');
const mountsText = (m: Machine) => disks(m).mounts.map(mount => `${[mount.source, mount.target, mount.type].map(text => text.replace(/[ \t\n\\]/g, c => `\\${c.charCodeAt(0).toString(8).padStart(3, '0')}`)).join(' ')} ${mount.options.join(',')} 0 0\n`).join('');
const STATES: Record<string, string> = { R: 'R (running)', S: 'S (sleeping)', D: 'D (disk sleep)', T: 'T (stopped)', Z: 'Z (zombie)', I: 'I (idle)' };
const TEXTS: Record<string, (m: Machine) => string> = {
  cpuinfo, meminfo: m => meminfo(m).map(([name, value]) => `${`${name}:`.padEnd(16)}${String(value).padStart(8)}${/^HugePages_/.test(name) ? '' : ' kB'}\n`).join(''),
  version: m => `Linux version ${KERNEL[m.distro]} (${ubuntu(m) ? 'buildd@lcy02-amd64-001) (x86_64-linux-gnu-gcc-13 (Ubuntu 13.3.0-6ubuntu2~24.04) 13.3.0, GNU ld (GNU Binutils for Ubuntu) 2.42)' : 'mockbuild@x64-builder.example.com) (gcc (GCC) 11.5.0 20240719 (Red Hat 11.5.0-5), GNU ld version 2.35.2-63.el9)'} ${KERNEL_VERSION(m)}\n`,
  cmdline: m => ubuntu(m) ? `BOOT_IMAGE=/boot/vmlinuz-${KERNEL.ubuntu} root=UUID=3c1b8a52-6f0e-4d6b-9a57-0c7f3e2d9b41 ro quiet splash\n` : `BOOT_IMAGE=(hd0,gpt2)/vmlinuz-${KERNEL.rhel} root=/dev/mapper/almalinux-root ro crashkernel=1G-4G:192M,4G-64G:256M,64G-:512M rd.lvm.lv=almalinux/root rd.lvm.lv=almalinux/swap\n`,
  partitions: m => `major minor  #blocks  name\n\n${blocks(m).map(block => `${String(block.major).padStart(4)}  ${String(block.minor).padStart(7)} ${String(Math.floor(block.bytes / 1024)).padStart(10)} ${block.name}\n`).join('')}`,
  swaps: swapTable, mounts: mountsText,
  filesystems: m => { const own = new Set(modules(m).map(entry => entry.name)); return ['sysfs', 'tmpfs', 'bdev', 'proc', 'cgroup', 'cgroup2', 'cpuset', 'devtmpfs', 'configfs', 'debugfs', 'tracefs', 'securityfs', 'sockfs', 'bpf', 'pipefs', 'ramfs', 'hugetlbfs', 'devpts', 'mqueue', 'pstore', 'autofs', 'efivarfs'].map(name => `nodev\t${name}\n`).join('') + ['ext3', 'ext2', 'ext4', 'squashfs', 'vfat', 'xfs', 'btrfs', 'exfat', 'iso9660'].filter(name => { const module = known(m, name === 'iso9660' ? 'isofs' : name === 'ext2' || name === 'ext3' ? 'ext4' : name)!; return module.builtin || own.has(module.name); }).map(name => `\t${name}\n`).join(''); },
  modules: m => modules(m).map(({ name, size, used, by }, i) => `${name} ${size} ${used} ${by.length ? `${by.join(',')},` : '-'} Live 0x${(0xffffffffc0000000n + BigInt(i) * 0x20000n).toString(16)}\n`).join(''),
  uptime: m => { const up = uptimeSeconds(m); return `${up.toFixed(2)} ${(up * CPU.count * 0.985).toFixed(2)}\n`; },
  loadavg: m => `${load(m).map(n => n.toFixed(2)).join(' ')} ${Math.max(1, [...m.procs.values()].filter(p => p.stat[0] === 'R').length)}/${m.procs.size + 40} ${Math.max(...m.procs.keys())}\n`,
  devices: m => `Character devices:\n  1 mem\n  4 /dev/vc/0\n  4 tty\n  4 ttyS\n  5 /dev/tty\n  5 /dev/console\n  5 /dev/ptmx\n 10 misc\n 13 input\n 21 sg\n 29 fb\n136 pts\n180 usb\n189 usb_device\n226 drm\n\nBlock devices:\n  7 loop\n  8 sd\n 11 sr\n${ubuntu(m) ? '252' : '253'} device-mapper\n259 blkext\n`,
  interrupts: () => `            CPU0       CPU1       \n   0:         42          0   IO-APIC   2-edge      timer\n   1:          9          0   IO-APIC   1-edge      i8042\n   8:          1          0   IO-APIC   8-edge      rtc0\n   9:          0          0   IO-APIC   9-fasteoi   acpi\n  11:          0      48213   IO-APIC  11-fasteoi   enp0s3\n  12:        128          0   IO-APIC  12-edge      i8042\n  14:          0          0   IO-APIC  14-edge      ata_piix\n  15:          0       1804   IO-APIC  15-edge      ata_piix\nNMI:          0          0   Non-maskable interrupts\nLOC:     318420     309877   Local timer interrupts\nERR:          0\nMIS:          0\n`,
  ioports: () => '0000-0cf7 : PCI Bus 0000:00\n  0000-001f : dma1\n  0020-0021 : pic1\n  0040-0043 : timer0\n  0060-0060 : keyboard\n  0064-0064 : keyboard\n  0070-0077 : rtc0\n  0080-008f : dma page reg\n  00a0-00a1 : pic2\n  00c0-00df : dma2\n  00f0-00ff : fpu\n  01f0-01f7 : 0000:00:01.1\n    01f0-01f7 : ata_piix\n  03c0-03df : vga+\n  03f8-03ff : serial\n0cf8-0cff : PCI conf1\nc000-c03f : 0000:00:03.0\n  c000-c03f : e1000\n',
  dma: () => ' 4: cascade\n',
  stat: m => { const up = Math.floor(uptimeSeconds(m) * 100), idle = Math.floor(up * 0.985); return `cpu  ${Math.floor(up * 0.012)} 0 ${Math.floor(up * 0.008)} ${idle * CPU.count} 812 0 96 0 0 0\n${Array.from({ length: CPU.count }, (_, i) => `cpu${i} ${Math.floor(up * 0.006)} 0 ${Math.floor(up * 0.004)} ${idle} 406 0 48 0 0 0\n`).join('')}ctxt ${up * 21}\nbtime ${Math.floor(m.bootedAt / 1000)}\nprocesses ${m.nextPid}\nprocs_running 1\nprocs_blocked 0\n`; },
};
const OF_PROCESS: Record<string, (m: Machine, p: Process) => string> = {
  cmdline: (_m, p) => p.args.startsWith('[') ? '' : `${p.args.split(' ').join('\0')}\0`, comm: (_m, p) => `${p.comm}\n`,
  status: (m, p) => { const user = m.user(p.uid), gid = user?.gid ?? 0, groups = user ? m.cred(user).groups : []; return `Name:\t${p.comm}\nUmask:\t0022\nState:\t${STATES[p.stat[0]] ?? STATES.S}\nTgid:\t${p.pid}\nNgid:\t0\nPid:\t${p.pid}\nPPid:\t${p.ppid}\nTracerPid:\t0\nUid:\t${Array(4).fill(p.uid).join('\t')}\nGid:\t${Array(4).fill(gid).join('\t')}\nFDSize:\t256\nGroups:\t${groups.join(' ')} \nVmPeak:\t${String(p.vsz).padStart(8)} kB\nVmSize:\t${String(p.vsz).padStart(8)} kB\nVmHWM:\t${String(p.rss).padStart(8)} kB\nVmRSS:\t${String(p.rss).padStart(8)} kB\nVmSwap:\t       0 kB\nThreads:\t1\nCpus_allowed:\t3\nCpus_allowed_list:\t0-1\nvoluntary_ctxt_switches:\t150\nnonvoluntary_ctxt_switches:\t12\n`; },
  stat: (m, p) => `${p.pid} (${p.comm}) ${p.stat[0]} ${p.ppid} ${p.pgid} ${p.sid} 0 -1 4194560 1200 0 0 0 ${Math.floor(cpuSeconds(m, p) * 80)} ${Math.floor(cpuSeconds(m, p) * 20)} 0 0 ${20 + p.nice} ${p.nice} 1 0 ${Math.max(0, Math.floor((p.start - m.bootedAt) / 10))} ${p.vsz * 1024} ${Math.floor(p.rss / 4)} 18446744073709551615 0 0 0 0 0 0 0 0 0 0 0 0 17 0 0 0 0 0 0 0 0 0 0 0 0 0 0\n`,
  limits: () => 'Limit                     Soft Limit           Hard Limit           Units     \nMax cpu time              unlimited            unlimited            seconds   \nMax file size             unlimited            unlimited            bytes     \nMax data size             unlimited            unlimited            bytes     \nMax stack size            8388608              unlimited            bytes     \nMax core file size        0                    unlimited            bytes     \nMax processes             15543                15543                processes \nMax open files            1024                 1048576              files     \nMax locked memory         513810432            513810432            bytes     \n',
  mounts: m => mountsText(m), oom_score: () => '666\n', cgroup: (_m, p) => p.unit ? `0::/system.slice/${p.unit}\n` : p.pid === 1 ? '0::/init.scope\n' : `0::/user.slice/user-${p.uid}.slice/session-1.scope\n`,
};
const LINK_TEXT: Record<string, (m: Machine, name: string) => string> = {
  address: (m, name) => net(m).links.find(link => link.name === name)?.mac ?? '', mtu: (m, name) => String(net(m).links.find(link => link.name === name)?.mtu ?? 1500), operstate: (m, name) => name === 'lo' ? 'unknown' : net(m).links.find(link => link.name === name)?.up ? 'up' : 'down', type: (_m, name) => name === 'lo' ? '772' : '1', speed: (_m, name) => name === 'lo' ? '' : '1000',
};
const PROC: NonNullable<Machine['proc']> = {
  // The makers of files, by "name", "sys:<key>", "link:<name>:<file>" or "pid:<n>:<file>".
  text(m, gen) {
    const [kind, a, b] = gen.split(':');
    if (kind === 'sys') return `${FIXED[a]?.(m) ?? ''}\n`;
    if (kind === 'link') return `${LINK_TEXT[b]?.(m, a) ?? ''}\n`;
    if (kind === 'pid') { const process = m.procs.get(Number(a)); return process ? OF_PROCESS[b]?.(m, process) ?? '' : ''; }
    return TEXTS[kind]?.(m) ?? '';
  },
  // /proc has a directory for each process; /sys/class/net one for each link.
  fill(m, dir) {
    const { fs } = m, add = (into: Inode, name: string, gen: string, mode = 0o444) => { const node = fs.create('f', mode, ROOT); node.gen = gen; node.uid = into.uid; node.gid = into.gid; fs.link(into, name, node); return node; };
    const remove = (name: string) => { const node = fs.nodes.get(dir.entries!.get(name)!); for (const ino of node?.entries?.values() ?? []) fs.nodes.delete(ino); if (node) fs.nodes.delete(node.ino); dir.entries!.delete(name); if (node?.type === 'd') dir.nlink--; };
    const make = (name: string) => { const node = fs.create('d', dir.gen === 'proc' ? 0o555 : 0o755, ROOT); node.size = 0; fs.link(dir, name, node); dir.nlink++; return node; };
    if (dir.gen === 'links') {
      const names = net(m).links.map(link => link.name);
      for (const name of [...dir.entries!.keys()]) if (!names.includes(name)) remove(name);
      for (const name of names) if (!dir.entries!.has(name)) { const node = make(name); for (const file of Object.keys(LINK_TEXT)) add(node, file, `link:${name}:${file}`); }
      return;
    }
    for (const name of [...dir.entries!.keys()]) if (/^\d+$/.test(name) && !m.procs.has(Number(name))) remove(name);
    let newest = 1;
    for (const process of m.procs.values()) {
      if (process.start >= (m.procs.get(newest)?.start ?? 0) && process.pid > newest) newest = process.pid;
      if (dir.entries!.has(String(process.pid))) continue;
      const node = make(String(process.pid)), user = m.user(process.uid);
      node.uid = process.uid; node.gid = user?.gid ?? 0;
      for (const file of Object.keys(OF_PROCESS)) add(node, file, `pid:${process.pid}:${file}`);
      const program = process.args.split(' ')[0].replace(/^-/, '').replace(/:$/, '');
      if (program && !program.startsWith('[')) { const exe = fs.create('l', 0o777, ROOT); exe.target = program.startsWith('/') ? program : `/usr/bin/${program}`; exe.uid = process.uid; fs.link(node, 'exe', exe); }
    }
    // `self` is whoever looks: the program that started last.
    const self = dir.entries!.get('self');
    if (self !== undefined) fs.nodes.get(self)!.target = String(Math.max(...m.procs.keys(), 1) === newest ? newest : Math.max(...m.procs.keys()));
  },
};

prepare(m => {
  const { fs } = m, version = KERNEL[m.distro];
  m.proc = PROC;
  const gen = (path: string, name: string, mode = 0o444) => { const node = m.put(path, '', { mode }); node.gen = name; return node; };
  for (const name of Object.keys(TEXTS)) if (name !== 'mounts') gen(`/proc/${name}`, name);
  fs.symlink('self/mounts', '/proc/mounts', ROOT);
  fs.symlink('1', '/proc/self', ROOT);
  defaults(m);
  fs.has('/proc')!.gen = 'proc';
  if (!fs.has('/etc/mtab', ROOT, '/', false)) fs.symlink('../proc/self/mounts', '/etc/mtab', ROOT);
  fs.mkdirp('/sys/class/net').gen = 'links';
  for (const [name, value] of [['product_name', board(m)], ['sys_vendor', 'QEMU'], ['bios_vendor', 'EFI Development Kit II / OVMF'], ['bios_version', '0.0.0'], ['chassis_vendor', 'QEMU']]) m.put(`/sys/class/dmi/id/${name}`, `${value}\n`, { mode: 0o444 });
  for (const device of pci(m)) { m.put(`/sys/bus/pci/devices/0000:${device.at}/vendor`, `0x${device.id.slice(0, 4)}\n`, { mode: 0o444 }); m.put(`/sys/bus/pci/devices/0000:${device.at}/device`, `0x${device.id.slice(5)}\n`, { mode: 0o444 }); }
  for (const name of loaded(m).names) fs.mkdirp(`/sys/module/${name}`);
  // The modules' files, with only a size.
  let size = 9000;
  for (const module of MODULES(!ubuntu(m))) if (!module.builtin) { const node = m.put(koPath(m, module), ''); node.size = (size = (size * 7919 + 104729) % 90000) + Math.round(module.size / 3); }
  m.put(`/lib/modules/${version}/modules.dep`, depends(m));
  m.put(`/lib/modules/${version}/modules.builtin`, MODULES(!ubuntu(m)).filter(module => module.builtin).map(module => `kernel/${module.path}.ko\n`).join(''));
  fs.mkdirp('/etc/modules-load.d'); fs.mkdirp('/etc/sysctl.d'); fs.mkdirp('/usr/lib/sysctl.d'); fs.mkdirp('/etc/udev/rules.d');
  m.put('/usr/lib/udev/rules.d/60-persistent-storage.rules', '# （練習用に短くしてあります）\n# persistent storage links: /dev/disk/{by-id,by-uuid,by-label,by-path}\n# scheme based on "Linux persistent device names", 2004, Hannes Reinecke <hare@suse.de>\n\nENV{ID_FS_USAGE}=="filesystem|other|crypto", ENV{ID_FS_UUID_ENC}=="?*", SYMLINK+="disk/by-uuid/$env{ID_FS_UUID_ENC}"\nENV{ID_FS_USAGE}=="filesystem|other", ENV{ID_FS_LABEL_ENC}=="?*", SYMLINK+="disk/by-label/$env{ID_FS_LABEL_ENC}"\n');
  m.put('/usr/lib/udev/rules.d/99-systemd.rules', '# （練習用に短くしてあります）\nSUBSYSTEM=="block", TAG+="systemd"\nSUBSYSTEM=="net", KERNEL!="lo", TAG+="systemd", ENV{SYSTEMD_ALIAS}+="/sys/subsystem/net/devices/$name"\n');
  fs.mkdirp('/etc/modprobe.d');
  m.put('/usr/lib/modprobe.d/systemd.conf', '# （練習用に短くしてあります）\n# When bonding module is loaded, it creates bond0 by default due to max_bonds\n# option default value 1. This interferes with the network configuration\n# management / networkd. Therefore disable bond0 creation.\n\noptions bonding max_bonds=0\n\n# Do the same for dummy0.\n\noptions dummy numdummies=0\n');
  if (ubuntu(m)) m.put('/etc/modprobe.d/blacklist.conf', '# This file lists those modules which we don\'t want to be loaded by\n# alias expansion, usually so some other driver will be loaded for the\n# device instead.\n# （練習用に短くしてあります）\n\n# ugly and loud noise, getting on everyone\'s nerves; this should be done by a\n# nice pulseaudio bing (Ubuntu: #77010)\nblacklist pcspkr\n');
  if (ubuntu(m)) {
    m.put('/etc/modules', '# /etc/modules is obsolete and has been replaced by /etc/modules-load.d/.\n# Please see modules-load.d(5) and modprobe.d(5) for details.\n');
    m.put('/etc/sysctl.conf', '#\n# /etc/sysctl.conf - Configuration file for setting system variables\n# See /etc/sysctl.d/ for additional system variables.\n# See sysctl.conf (5) for information.\n# （練習用に短くしてあります）\n\n#kernel.domainname = example.com\n\n# Uncomment the following to stop low-level messages on console\n#kernel.printk = 3 4 1 3\n\n# Uncomment the next line to enable packet forwarding for IPv4\n#net.ipv4.ip_forward=1\n\n# Uncomment the next line to enable packet forwarding for IPv6\n#net.ipv6.conf.all.forwarding=1\n');
    fs.symlink('../sysctl.conf', '/etc/sysctl.d/99-sysctl.conf', ROOT);
    for (const [name, text] of [['10-kernel-hardening', 'kernel.kptr_restrict = 1'], ['10-magic-sysrq', 'kernel.sysrq = 176'], ['10-map-count', 'vm.max_map_count=1048576'], ['10-network-security', 'net.ipv4.conf.default.rp_filter=2\nnet.ipv4.conf.all.rp_filter=2'], ['10-ptrace', 'kernel.yama.ptrace_scope = 1'], ['10-zeropage', 'vm.mmap_min_addr = 65536']]) m.put(`/etc/sysctl.d/${name}.conf`, `# （練習用に短くしてあります）\n${text}\n`);
    m.put('/usr/lib/sysctl.d/50-pid-max.conf', '# Bump the numeric PID range to its maximum of 2^22 (from the in-kernel default\n# of 2^16), to make PID collisions less likely.\nkernel.pid_max = 4194304\n');
  } else {
    m.put('/etc/sysctl.conf', '# sysctl settings are defined through files in\n# /usr/lib/sysctl.d/, /run/sysctl.d/, and /etc/sysctl.d/.\n#\n# Vendors settings live in /usr/lib/sysctl.d/.\n# To override a whole file, create a new file with the same in\n# /etc/sysctl.d/ and put new settings there. To override\n# only specific settings, add a file with a lexically later\n# name in /etc/sysctl.d/ and put new settings there.\n#\n# For more information, see sysctl.conf(5) and sysctl.d(5).\n');
    fs.symlink('../sysctl.conf', '/etc/sysctl.d/99-sysctl.conf', ROOT);
    m.put('/usr/lib/sysctl.d/50-default.conf', '# （練習用に短くしてあります）\nkernel.sysrq = 16\nnet.ipv4.conf.default.rp_filter = 1\nfs.protected_hardlinks = 1\nfs.protected_symlinks = 1\n');
  }
});
// The settings as the kernel and the system's own files leave them.
function defaults(m: Machine) {
  for (const [path, value] of Object.entries(SETTINGS(m))) m.put(`${SYS}/${path}`, `${value}\n`, { mode: READ_ONLY.has(path) ? 0o444 : 0o644 });
  for (const path of Object.keys(FIXED)) { const node = m.fs.has(`${SYS}/${path}`) ?? m.put(`${SYS}/${path}`, '', { mode: path === 'kernel/hostname' ? 0o644 : 0o444 }); node.data = ''; node.gen = `sys:${path}`; }
}
// Starting again: only what files say of settings and modules is left.
ON_BOOT.push(m => {
  if (!m.proc || !m.fs.has(`${SYS}/vm/swappiness`)) return;
  defaults(m);
  for (const file of sysctlFiles(m)) for (const line of m.text(file).split('\n')) { const pair = /^\s*-?([^#;=\s][^=]*?)\s*=\s*(.*?)\s*$/.exec(line); if (pair && pair[1] !== 'kernel.hostname') setKey(m, keyPath(pair[1]), pair[2]); }
  const part = loaded(m);
  // Those the hardware asks for come by themselves, but for the ones a file keeps out; what the system stands on is in before that is read.
  const first = FIRST(m).filter(name => HELD[name] || !kept(m, name)), need = (name: string): string[] => [name, ...known(m, name)!.deps.flatMap(need)], names = FIRST(m).filter(name => first.some(other => need(other).includes(name)));
  for (const name of part.names) if (!names.includes(name)) drop(m, name);
  part.names = names;
  const dir = m.fs.has('/etc/modules-load.d'), files = [...dir ? m.fs.list(dir).filter(name => name.endsWith('.conf')).map(name => `/etc/modules-load.d/${name}`) : [], '/etc/modules'];
  for (const file of files) for (const line of m.text(file).split('\n')) { const name = line.trim(); if (name && !/^[#;]/.test(name) && !kept(m, name.replace(/-/g, '_')) && insert(m, name).length) effects(m, name.replace(/-/g, '_'), setting(m, 'options', name.replace(/-/g, '_')).map(one => one.slice(2).join(' ')).join(' ')); }
});

sbin('modprobe', 'insmod', 'rmmod', 'depmod', 'modinfo', 'lsmod', 'sysctl', 'dmidecode');
programs({
  uname, arch(ctx, args) { if (args.length) { ctx.err(`arch: extra operand ‘${args[0]}’\n${tryHelp('arch')}`); return 1; } ctx.out('x86_64\n'); return 0; }, nproc,
  lscpu, lsmem, lspci, lsusb, lsmod, modinfo, modprobe, insmod, rmmod, depmod, sysctl, 'systemd-detect-virt': detectVirt, dmidecode, udevadm,
});
