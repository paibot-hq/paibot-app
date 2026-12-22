// The disks of a practice computer, as plain data: partition tables, file systems, what is mounted where, LVM. The commands are in
// disk-*.ts; here is what they share. A file system's files hang from its root directory's inode, which is there whether it is
// mounted or not, so that they stay with it.
import { swap } from '../hardware.ts';
import type { Machine } from '../machine.ts';
import { ON_BOOT } from '../state.ts';
import { Usage, type Ctx, type Shell } from '../shell.ts';
import { FsError, joinPath, normalize, ROOT, type Inode } from '../vfs.ts';
import { prepare } from '../world.ts';
import { getopt } from './getopt.ts';

export const SECTOR = 512, MiB = 1024 ** 2, GiB = 1024 ** 3;

// Partition types, by our own short name: as fdisk, gdisk and parted know them.
export interface PartType { key: string; no?: number; guid?: string; name: string; code?: string; gdisk?: string; hex?: string; dos?: string; alias?: string }
export const TYPES: readonly PartType[] = [
  { key: 'linux', no: 20, guid: '0FC63DAF-8483-4772-8E79-3D69D8477DE4', name: 'Linux filesystem', code: '8300', gdisk: 'Linux filesystem', hex: '83', dos: 'Linux', alias: 'linux' },
  { key: 'swap', no: 19, guid: '0657FD6D-A4AB-43C4-84E5-0933C84B4F4F', name: 'Linux swap', code: '8200', gdisk: 'Linux swap', hex: '82', dos: 'Linux swap / Solaris', alias: 'swap' },
  { key: 'lvm', no: 44, guid: 'E6D6D379-F507-44C2-A23C-238F2A3DF928', name: 'Linux LVM', code: '8E00', gdisk: 'Linux LVM', hex: '8e', dos: 'Linux LVM', alias: 'lvm' },
  { key: 'raid', no: 43, guid: 'A19D880F-05FC-4D3B-A006-743F0F84911E', name: 'Linux RAID', code: 'FD00', gdisk: 'Linux RAID', hex: 'fd', dos: 'Linux raid autodetect', alias: 'raid' },
  { key: 'efi', no: 1, guid: 'C12A7328-F81F-11D2-BA4B-00A0C93EC93B', name: 'EFI System', code: 'EF00', gdisk: 'EFI system partition', hex: 'ef', dos: 'EFI (FAT-12/16/32)', alias: 'uefi' },
  { key: 'mbr', no: 2, guid: '024DEE41-33E7-11D3-9D69-0008C781F39F', name: 'MBR partition scheme', code: 'EF01', gdisk: 'MBR partition scheme' },
  { key: 'bios', no: 4, guid: '21686148-6449-6E6F-744E-656564454649', name: 'BIOS boot', code: 'EF02', gdisk: 'BIOS boot partition' },
  { key: 'msdata', no: 11, guid: 'EBD0A0A2-B9E5-4433-87C0-68B6B72699C7', name: 'Microsoft basic data', code: '0700', gdisk: 'Microsoft basic data', hex: '7', dos: 'HPFS/NTFS/exFAT' },
  { key: 'root', no: 23, guid: '4F68BCE3-E8CD-4DB1-96E7-FBCAF984B709', name: 'Linux root (x86-64)', code: '8304', gdisk: 'Linux x86-64 root (/)' },
  { key: 'home', no: 42, guid: '933AC7E1-2EB4-4F13-B844-0E14E2AEF915', name: 'Linux home', code: '8302', gdisk: 'Linux /home', alias: 'home' },
  { key: 'extended', name: 'Extended', hex: '5', dos: 'Extended', alias: 'extended' },
  { key: 'fat12', name: 'FAT12', hex: '1', dos: 'FAT12' }, { key: 'fat16', name: 'FAT16', hex: '6', dos: 'FAT16' },
  { key: 'fat32', name: 'W95 FAT32', hex: 'b', dos: 'W95 FAT32' }, { key: 'fat32lba', name: 'W95 FAT32 (LBA)', hex: 'c', dos: 'W95 FAT32 (LBA)' }, { key: 'fat16lba', name: 'W95 FAT16 (LBA)', hex: 'e', dos: 'W95 FAT16 (LBA)' },
  { key: 'empty', name: 'Empty', hex: '0', dos: 'Empty' }, { key: 'extlba', name: 'W95 Ext\'d (LBA)', hex: 'f', dos: 'W95 Ext\'d (LBA)' }, { key: 'linuxex', name: 'Linux extended', hex: '85', dos: 'Linux extended', alias: 'linuxex' },
];
// The type as the table holds it.
export const typeCode = (table: Table, part: Part) => table.kind === 'gpt' ? typeOf(part.type).guid?.toLowerCase() ?? '' : `0x${typeOf(part.type).hex ?? '83'}`;
export const typeName = (table: Table, part: Part) => table.kind === 'gpt' ? typeOf(part.type).name : typeOf(part.type).dos ?? typeOf(part.type).name;
export const isExtended = (part: Part) => ['extended', 'extlba', 'linuxex'].includes(part.type);
export const typeOf = (key: string) => TYPES.find(type => type.key === key) ?? TYPES[0];

export interface Part { n: number; start: number; sectors: number; type: string; uuid: string; name?: string; boot?: boolean; flags?: string[] }
export interface Table { kind: 'gpt' | 'dos'; id: string; parts: Part[] }
export interface Disk {
  name: string; bytes: number; major: number; minor: number; model: string; vendor: string; serial: string; rom?: boolean; usb?: boolean;
  // What is written on it, and the partitions the kernel goes by (they differ when a partition in use was changed).
  table: Table | null; kernel: Part[];
}
export type FsType = 'ext2' | 'ext3' | 'ext4' | 'xfs' | 'vfat' | 'exfat' | 'btrfs' | 'swap' | 'LVM2_member' | 'iso9660';
// What is on a block device: a file system, swap, or a part of a volume group. `bytes`: how much of the device it covers.
export interface Content {
  type: FsType; uuid: string; label: string; bytes: number; made: number;
  // Of a file system: its number (Inode.dev) and its root directory's inode; what the system's own files take, beyond those here.
  dev: number; root: number; base?: number; files?: number;
  // ext2/3/4: percent kept for root, the journal's blocks, when it was last mounted, written and checked.
  reserved?: number; journal?: number; inodes?: number; mountedAt?: number; mountedOn?: string; writtenAt?: number; checkedAt?: number; mounts?: number; maxMounts?: number; interval?: number;
}
export interface Mount {
  id: number; source: string; target: string; type: string; options: string[];
  // The device, the root directory shown there and the directory it covers. `size`: of a tmpfs, in KiB.
  key?: string; dev: number; root: number; point?: number; size?: number; base?: number;
  // What `mount` names as the source when it is not what the kernel says (a file behind a loop device), and a bind's directory.
  shown?: string; bind?: string;
  // FAT keeps no owners: all on it are this user's.
  owner?: { uid: number; gid: number; fmask: number; dmask: number };
}
export interface Segment { pv: string; start: number; count: number }
export interface Volume { name: string; uuid: string; extents: number; segments: Segment[]; minor: number; made: number; active: boolean }
export interface Group { name: string; uuid: string; extent: number; seq: number; pvs: { key: string; uuid: string; extents: number }[]; lvs: Volume[] }
export interface Loop { n: number; ino: number; path: string; auto?: boolean; ro?: boolean }
export interface Disks {
  list: Disk[]; contents: Record<string, Content>; mounts: Mount[]; groups: Group[]; loops: Loop[]; next: number; booted: number;
}
export const disks = (m: Machine): Disks => m.part('disks', () => initial(m));

// Numbers and names
const hex = (m: Machine, n: number) => Array.from({ length: n }, () => Math.floor(m.world.random() * 16).toString(16)).join('');
export const uuid = (m: Machine) => `${hex(m, 8)}-${hex(m, 4)}-4${hex(m, 3)}-${'89ab'[Math.floor(m.world.random() * 4)]}${hex(m, 3)}-${hex(m, 12)}`;
export const serial = (m: Machine) => `${hex(m, 4)}-${hex(m, 4)}`.toUpperCase();
export const diskId = (m: Machine) => `0x${hex(m, 8)}`;
const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const lvmId = (m: Machine) => [6, 4, 4, 4, 4, 4, 6].map(n => Array.from({ length: n }, () => ALPHABET[Math.floor(m.world.random() * 62)]).join('')).join('-');
export const partUuid = (table: Table, part: Part) => table.kind === 'gpt' ? part.uuid : `${table.id.slice(2)}-${String(part.n).padStart(2, '0')}`;
export const partName = (disk: string, n: number) => `${disk}${/\d$/.test(disk) ? 'p' : ''}${n}`;

// Sizes, as util-linux shows them ("39.5G", "39.5 GiB"): one digit, rounded.
export function human(bytes: number, long = false): string {
  let power = 0;
  while (power < 6 && bytes >= 1024 ** (power + 1)) power++;
  let whole = Math.floor(bytes / 1024 ** power), tenth = Math.floor((Math.floor(bytes % 1024 ** power / 1024 ** Math.max(0, power - 1)) * 1000 / 1024 + 50) / 100);
  if (power === 0) tenth = 0;
  if (tenth === 10) { whole++; tenth = 0; }
  const unit = 'BKMGTPE'[power];
  return `${whole}${tenth ? `.${tenth}` : ''}${long ? power ? ` ${unit}iB` : ' B' : unit}`;
}
// A size with a unit as typed: "10M", "1GB", "512". Null when it is not one.
export function sizeOf(text: string, plain = 1): number | null {
  const m = /^(\d+(?:\.\d+)?)\s*(?:([bBcCwWkKmMgGtTpP])(i?[bB])?)?$/.exec(text);
  if (!m) return null;
  if (!m[2]) return Number(m[1]) * plain;
  if (/[bcw]/i.test(m[2])) return Number(m[1]) * (m[2] === 'b' ? 512 : m[2] === 'w' ? 2 : 1);
  return Math.floor(Number(m[1]) * (m[3] && !/^i/.test(m[3]) ? 1000 : 1024) ** ('kmgtp'.indexOf(m[2].toLowerCase()) + 1));
}

// Options, through getopt. What the practice commands lack is said so, in Japanese.
export interface Options { has(key: string): boolean; get(key: string): string | undefined; all(key: string): string[]; list: [string, string][]; rest: string[] }
export function options(ctx: Ctx, args: readonly string[], spec: string, long: Record<string, string> = {}, extra: { first?: boolean } = {}): Options {
  const given = getopt(args, spec, long, extra);
  if (given.error) {
    const missing = /requires an argument/.test(given.error), name = /'(--[^']+)'/.exec(given.error)?.[1] ?? `-${/'(.)'/.exec(given.error)?.[1] ?? '?'}`;
    throw new Usage(missing ? `${ctx.name}: ${given.error}\nTry '${ctx.name} --help' for more information.\n` : `${ctx.name}: ${name}: このオプションは練習用の環境では使えません\n`, missing ? 1 : 2);
  }
  const { list, rest } = given;
  return { list, rest, has: key => list.some(([k]) => k === key), get: key => list.findLast(([k]) => k === key)?.[1], all: key => list.filter(([k]) => k === key).map(([, v]) => v) };
}
export const absent = (name: string, what: string) => new Usage(`${name}: ${what}: このオプションは練習用の環境では使えません\n`, 2);
export const isRoot = (ctx: Ctx) => ctx.sh.cred.uid === 0;

// Rows under headings, columns as wide as their widest cell. A column whose heading starts with > is set to the right.
export function table(heads: readonly string[], rows: readonly (readonly string[])[], { heading = true, gap = ' ' } = {}): string {
  const width = (text: string) => [...text].reduce((n, c) => n + (c.charCodeAt(0) > 0x2fff ? 2 : 1), 0);
  const right = heads.map(head => head.startsWith('>')), names = heads.map(head => head.replace(/^>/, ''));
  const all = heading ? [names, ...rows] : rows;
  const widths = names.map((_, i) => Math.max(0, ...[names, ...rows].map(row => width(row[i] ?? ''))));
  return all.map(row => `${row.map((cell, i) => { const space = ' '.repeat(widths[i] - width(cell)); return right[i] ? space + cell : i === row.length - 1 ? cell : cell + space; }).join(gap)}\n`).join('');
}

// Block devices: whole disks, the partitions the kernel knows, logical volumes, loop devices.
export interface Block { key: string; name: string; path: string; bytes: number; major: number; minor: number; kind: 'disk' | 'part' | 'lvm' | 'loop' | 'rom'; disk?: Disk; part?: Part; group?: Group; volume?: Volume; loop?: Loop; parents: string[] }
export const mapperName = (group: string, volume: string) => `${group.replace(/-/g, '--')}-${volume.replace(/-/g, '--')}`;
export const partKey = (disk: Disk, part: Part) => `${disk.name}@${part.start}`;
export const dmMajor = (m: Machine) => m.distro === 'ubuntu' ? 252 : 253;
export function blocks(m: Machine): Block[] {
  const d = disks(m), out: Block[] = [];
  for (const loop of d.loops) out.push({ key: `file:${loop.ino}`, name: `loop${loop.n}`, path: `/dev/loop${loop.n}`, bytes: fileBytes(m, loop.ino), major: 7, minor: loop.n, kind: 'loop', loop, parents: [] });
  for (const disk of d.list) {
    out.push({ key: `${disk.name}@0`, name: disk.name, path: `/dev/${disk.name}`, bytes: disk.bytes, major: disk.major, minor: disk.minor, kind: disk.rom ? 'rom' : 'disk', disk, parents: [] });
    for (const part of [...disk.kernel].sort((a, b) => a.n - b.n)) out.push({ key: partKey(disk, part), name: partName(disk.name, part.n), path: `/dev/${partName(disk.name, part.n)}`, bytes: isExtended(part) ? 1024 : part.sectors * SECTOR, major: disk.major, minor: disk.minor + part.n, kind: 'part', disk, part, parents: [`${disk.name}@0`] });
  }
  for (const group of d.groups) for (const volume of group.lvs) if (volume.active) out.push({ key: `lv:${volume.uuid}`, name: `dm-${volume.minor}`, path: `/dev/mapper/${mapperName(group.name, volume.name)}`, bytes: volume.extents * group.extent, major: dmMajor(m), minor: volume.minor, kind: 'lvm', group, volume, parents: [...new Set(volume.segments.map(s => s.pv))] });
  return out;
}
export const fileBytes = (m: Machine, ino: number) => { const node = m.fs.nodes.get(ino); return node ? m.fs.sizeOf(node) : 0; };
// The device a path stands for: a device's file, a link to one, or a plain file used as one. Throws FsError when there is none.
export function blockAt(m: Machine, path: string, sh?: Shell): Block | null {
  const { node } = m.fs.resolve(path, sh?.cred ?? ROOT, sh?.cwd ?? '/');
  if (node.type === 'f') return { key: `file:${node.ino}`, name: path, path, bytes: m.fs.sizeOf(node), major: 0, minor: 0, kind: 'loop', parents: [] };
  if (node.type !== 'b') return null;
  return blocks(m).find(block => block.major === node.rdev?.[0] && block.minor === node.rdev?.[1]) ?? null;
}
export const contentOf = (m: Machine, block: Block | string): Content | undefined => disks(m).contents[typeof block === 'string' ? block : block.key];
export const blockOf = (m: Machine, key: string) => blocks(m).find(block => block.key === key);

// Why a device is in use: mounted, swapped to, part of a volume group with active volumes.
export function use(m: Machine, block: Block): 'mount' | 'swap' | 'lvm' | null {
  if (disks(m).mounts.some(mount => mount.key === block.key)) return 'mount';
  if (swap(m).areas.some(area => area.type === 'partition' ? swapKey(m, area.path) === block.key : block.key.startsWith('file:') && `file:${m.fs.has(area.path)?.ino}` === block.key)) return 'swap';
  return disks(m).groups.some(group => group.lvs.some(lv => lv.active && lv.segments.some(s => s.pv === block.key))) ? 'lvm' : null;
}
export const swapKey = (m: Machine, path: string) => { try { return blockAt(m, path)?.key; } catch { return undefined; } };
export const diskInUse = (m: Machine, disk: Disk) => blocks(m).some(block => block.disk === disk && use(m, block) !== null);

// File systems
export const isFs = (type: string) => !['swap', 'LVM2_member'].includes(type);
// Takes away what was on a device, its files too.
export function wipe(m: Machine, key: string) {
  const d = disks(m), old = d.contents[key];
  if (!old) return;
  if (old.root) drop(m, m.fs.nodes.get(old.root));
  delete d.contents[key];
}
export function drop(m: Machine, node: Inode | undefined) {
  if (!node) return;
  for (const ino of node.entries?.values() ?? []) { const child = m.fs.nodes.get(ino); if (child?.type === 'd' || (child && --child.nlink <= 0)) drop(m, child); }
  m.fs.nodes.delete(node.ino);
}
export function format(m: Machine, key: string, type: FsType, bytes: number, { label = '', uuid: id = '', reserved = 5, inodes }: { label?: string; uuid?: string; reserved?: number; inodes?: number } = {}): Content {
  wipe(m, key);
  const d = disks(m), fat = type === 'vfat' || type === 'exfat';
  const content: Content = { type, uuid: id || (fat ? serial(m) : uuid(m)), label, bytes, made: m.now(), dev: 0, root: 0 };
  if (isFs(type)) {
    const root = m.fs.create('d', 0o755, ROOT);
    content.dev = root.dev = ++d.next; content.root = root.ino;
    if (type === 'xfs') root.size = 6;
    if (type.startsWith('ext')) {
      const lost = m.fs.create('d', 0o700, ROOT);
      lost.size = 16384;
      m.fs.link(root, 'lost+found', lost); root.nlink++;
      Object.assign(content, { reserved, journal: type === 'ext2' ? 0 : journalBlocks(Math.floor(bytes / 4096)), writtenAt: m.now(), checkedAt: m.now(), mounts: 0, maxMounts: -1, interval: 0, ...inodes && { inodes } });
    }
  }
  d.contents[key] = content;
  return content;
}
const journalBlocks = (n: number) => n < 2048 ? 0 : n < 32768 ? 1024 : n < 262144 ? 4096 : n < 524288 ? 8192 : n < 4194304 ? 16384 : n < 8388608 ? 32768 : n < 16777216 ? 65536 : n < 33554432 ? 131072 : 262144;
export interface Geometry { blocks: number; groups: number; perGroup: number; inodes: number; gdt: number; reservedGdt: number; overhead: number; journal: number; backups: number[] }
// How mke2fs lays out a file system with 4 KiB blocks: small ones get an inode for every 4 KiB, others for every 16.
export function geometry(bytes: number, journal?: number, type = 'ext4', inodes?: number): Geometry {
  const n = Math.floor(bytes / 4096), groups = Math.max(1, Math.ceil(n / 32768));
  const perGroup = Math.ceil((inodes ?? n * 4096 / (bytes < 512 * MiB ? 4096 : 16384)) / groups / 16) * 16;
  const size = type === 'ext4' ? 64 : 32, gdt = Math.ceil(groups * size / 4096), reservedGdt = Math.min(1024, Math.ceil(Math.ceil(n * 1024 / 32768) * size / 4096) - gdt);
  const powers = new Set([0, 1]);
  for (const base of [3, 5, 7]) for (let p = base; p < groups; p *= base) powers.add(p);
  const backups = [...powers].filter(g => g < groups).sort((a, b) => a - b), j = journal ?? journalBlocks(n);
  return { blocks: n, groups, perGroup, inodes: perGroup * groups, gdt, reservedGdt, journal: j, backups, overhead: backups.length * (1 + gdt + reservedGdt) + groups * (2 + perGroup / 16) + j };
}
// Space and inodes on a mounted (or any) file system, in KiB. What the files here take, plus what the system's own do.
export interface Space { total: number; used: number; free: number; avail: number; inodes: number; iused: number }
export function space(m: Machine, dev: number, content?: Content, mount?: Mount): Space {
  let own = 0, count = 0;
  for (const node of m.fs.nodes.values()) if ((node.dev ?? 0) === dev) { own += m.fs.blocks(node); count++; }
  if (!content) {
    const total = mount?.size ?? 0, root = m.fs.nodes.get(mount?.root ?? 0);
    // A directory takes nothing on a tmpfs.
    const used = Math.min(total, mount?.type === 'tmpfs' ? own - countDirs(m, dev) * 4 + (mount.base ?? 0) : mount?.base ?? 0);
    return { total, used, free: total - used, avail: total - used, inodes: mount?.type === 'tmpfs' ? 501760 : 0, iused: root && mount?.type === 'tmpfs' ? count + (mount.base ? 540 : 0) : 0 };
  }
  const { base = 0, files = 0 } = content;
  const make = (total: number, used: number, kept: number, inodes: number, iused: number): Space => { used = Math.min(used, total); return { total, used, free: total - used, avail: Math.max(0, total - used - kept), inodes, iused }; };
  if (content.type.startsWith('ext')) {
    const g = geometry(content.bytes, content.journal, content.type, content.inodes);
    return make((g.blocks - g.overhead) * 4, own + base + 4, (Math.floor(g.blocks * (content.reserved ?? 5) / 100) + Math.min(4096, Math.floor(g.blocks / 50))) * 4, g.inodes, count + files + 9);
  }
  if (content.type === 'xfs') {
    const n = Math.floor(content.bytes / 4096), total = (n - xfsLog(content.bytes)) * 4;
    const meta = base ? 0 : xfsMeta(total);
    return make(total, own - 4 + base + meta, 0, n * 2, count + files + 2);
  }
  if (content.type === 'vfat' || content.type === 'exfat') {
    const cluster = content.bytes >= 8 * GiB ? 8 : 4, clusters = Math.floor((content.bytes / 1024 - 16) / (cluster + 1 / 128)), total = clusters * cluster;
    return make(total, own + base, 0, 0, 0);
  }
  if (content.type === 'btrfs') return make(content.bytes / 1024, 5920 + own - 4, Math.round(content.bytes / 1024 * 0.05) + 8192, 0, 0);
  return make(content.bytes / 1024, content.bytes / 1024, 0, 0, 0);
}
// What an empty xfs takes, in KiB, as measured on real ones.
const XFS_USED = [[241664, 20304], [446464, 34444], [983040, 51928], [1506304, 61916], [2031616, 71988], [3080192, 92084], [5177344, 132232], [10420224, 232620]];
function xfsMeta(total: number): number {
  const i = Math.max(1, Math.min(XFS_USED.length - 1, XFS_USED.findIndex(([size]) => size >= total) < 0 ? Infinity : XFS_USED.findIndex(([size]) => size >= total))), [a, b] = [XFS_USED[i - 1], XFS_USED[i]];
  return Math.round((a[1] + (total - a[0]) * (b[1] - a[1]) / (b[0] - a[0])) / 4) * 4;
}
const countDirs = (m: Machine, dev: number) => { let n = 0; for (const node of m.fs.nodes.values()) if ((node.dev ?? 0) === dev && node.type === 'd') n++; return n; };
export const xfsLog = (bytes: number) => Math.max(16384, Math.floor(bytes / 2048 / 4096));

// Mounts
export const mountAt = (m: Machine, path: string): Mount | undefined => disks(m).mounts.findLast(mount => mount.target === path);
// The mount a path lies on (the path with its links already followed).
export function mountOf(m: Machine, path: string): Mount {
  const list = disks(m).mounts;
  return [...list].reverse().sort((a, b) => b.target.length - a.target.length).find(mount => mount.target === '/' || path === mount.target || path.startsWith(`${mount.target}/`)) ?? list[0];
}
const GENERIC = ['ro', 'rw', 'nosuid', 'suid', 'nodev', 'dev', 'noexec', 'exec', 'sync', 'async', 'dirsync', 'noatime', 'atime', 'relatime', 'norelatime', 'strictatime', 'nodiratime', 'lazytime'];
const IGNORED = /^(defaults|auto|noauto|user|users|nouser|owner|group|nofail|_netdev|loop|remount|bind|rbind|comment=.*|x-.*|silent|loud|nostrictatime|noiversion)$/;
// The options a file system of its own takes, beyond the generic ones; null: not known, so the mount fails.
export const knownOption = (type: string, option: string) => GENERIC.includes(option) || IGNORED.test(option)
  || (type.startsWith('ext') && /^(errors=(remount-ro|continue|panic)|discard|nodiscard|acl|noacl|user_xattr|commit=\d+|data=\w+|barrier(=[01])?|nobarrier|usrquota|grpquota|quota|noquota|usrjquota=.*|grpjquota=.*|jqfmt=\w+)$/.test(option))
  || (type === 'xfs' && /^(inode64|noquota|uquota|gquota|pquota|usrquota|grpquota|prjquota|discard|nodiscard|logbufs=\d|logbsize=\w+|largeio|swalloc)$/.test(option))
  || (['vfat', 'exfat'].includes(type) && /^(uid=\w+|gid=\w+|umask=\d+|fmask=\d+|dmask=\d+|utf8|iocharset=[\w-]+|codepage=\d+|shortname=\w+|flush|quiet|errors=[\w-]+|discard)$/.test(option))
  || (type === 'btrfs' && /^(compress(-force)?(=.*)?|subvol=.*|subvolid=\d+|space_cache(=v[12])?|autodefrag|ssd|discard(=\w+)?)$/.test(option))
  || (type === 'tmpfs' && /^(size=\d+[kKmMgG%]?|mode=\d+|uid=\w+|gid=\w+|nr_inodes=\w+|inode64)$/.test(option));
// The options as /proc/mounts lists them.
export function shownOptions(m: Machine, type: string, given: readonly string[]): string[] {
  const last = (...names: string[]) => given.findLast(option => names.includes(option));
  const out = [last('ro', 'rw') === 'ro' || type === 'iso9660' ? 'ro' : 'rw'];
  const user = given.some(option => option === 'user' || option === 'users') ;
  if ((last('nosuid', 'suid') ?? (user ? 'nosuid' : '')) === 'nosuid') out.push('nosuid');
  if ((last('nodev', 'dev') ?? (user ? 'nodev' : '')) === 'nodev') out.push('nodev');
  if ((last('noexec', 'exec') ?? (user ? 'noexec' : '')) === 'noexec') out.push('noexec');
  if (last('sync', 'async') === 'sync') out.push('sync');
  const time = last('noatime', 'relatime', 'strictatime', 'atime');
  if (time === 'noatime') out.push('noatime'); else if (time !== 'strictatime') out.push('relatime');
  if (last('nodiratime')) out.push('nodiratime');
  if (m.distro === 'rhel' && !['vfat', 'exfat'].includes(type)) out.push('seclabel');
  const own = given.filter(option => !GENERIC.includes(option) && !IGNORED.test(option));
  if (type === 'xfs') out.push(...m.distro === 'rhel' ? ['attr2'] : [], 'inode64', 'logbufs=8', 'logbsize=32k', ...own.some(o => /quota/.test(o)) ? own.filter(o => /quota/.test(o)) : ['noquota']);
  else if (type === 'vfat') {
    const value = (name: string, or: string) => own.findLast(option => option.startsWith(`${name}=`))?.split('=')[1] ?? or;
    const umask = value('umask', '0022').padStart(4, '0');
    out.push(...own.filter(option => /^[ug]id=/.test(option)).map(option => `${option.slice(0, 4)}${idOf(m, option.slice(0, 3) as 'uid' | 'gid', option.slice(4))}`), `fmask=${value('fmask', umask).padStart(4, '0')}`, `dmask=${value('dmask', umask).padStart(4, '0')}`, 'codepage=437', `iocharset=${m.distro === 'ubuntu' ? 'iso8859-1' : 'ascii'}`, `shortname=${value('shortname', 'mixed')}`, 'errors=remount-ro');
  } else if (type === 'exfat') out.push('fmask=0022', 'dmask=0022', 'iocharset=utf8', 'errors=remount-ro');
  else if (type === 'btrfs') out.push(...own.filter(option => /^compress/.test(option)), 'space_cache=v2', 'subvolid=5', 'subvol=/');
  else if (type === 'tmpfs') out.push(...own.map(option => { const size = /^size=(\d+)([kKmMgG%]?)$/.exec(option); return size ? `size=${tmpfsSize(option)}k` : option; }), 'inode64');
  else out.push(...own.filter(option => !/^(acl|user_xattr|nodiscard|barrier|barrier=1|errors=continue)$/.test(option)));
  return out;
}
export function tmpfsSize(option: string): number {
  const size = /^size=(\d+)([kKmMgG%]?)$/.exec(option);
  if (!size) return 2007040;
  const unit = size[2].toLowerCase();
  return unit === '%' ? Math.floor(4014080 * Number(size[1]) / 100) : Math.ceil(Number(size[1]) * ({ '': 1 / 1024, k: 1, m: 1024, g: 1048576 } as Record<string, number>)[unit] / 4) * 4;
}
// Puts a file system's root over a directory.
export function attach(m: Machine, mount: Omit<Mount, 'id'>, given: readonly string[] = []): Mount {
  const d = disks(m), entry: Mount = { ...mount, id: ++d.next };
  if (entry.point !== undefined && entry.point !== entry.root) m.fs.mounts.set(entry.point, entry.root);
  d.mounts.push(entry);
  applyFlags(m, entry);
  const content = entry.key ? d.contents[entry.key] : undefined;
  if (content) { content.mountedAt = m.now(); content.mountedOn = entry.target; content.mounts = (content.mounts ?? 0) + 1; }
  const root = m.fs.nodes.get(entry.root);
  if (root && ['vfat', 'exfat'].includes(entry.type)) {
    const value = (name: string) => given.findLast(option => option.startsWith(`${name}=`))?.split('=')[1], mask = (name: string) => parseInt(value(name) ?? value('umask') ?? '0022', 8);
    entry.owner = { uid: idOf(m, 'uid', value('uid') ?? '0'), gid: idOf(m, 'gid', value('gid') ?? '0'), fmask: mask('fmask'), dmask: mask('dmask') };
    const all = (node: Inode) => { belong(node, entry.owner!); for (const ino of node.entries?.values() ?? []) all(m.fs.nodes.get(ino)!); };
    all(root);
  } else if (root && entry.type === 'tmpfs') for (const option of given) {
    const [name, value] = option.split('=');
    if (name === 'uid' || name === 'gid') root[name] = idOf(m, name, value);
    if (name === 'mode') root.mode = parseInt(value, 8);
  }
  return entry;
}
const idOf = (m: Machine, kind: 'uid' | 'gid', value: string) => /^\d+$/.test(value) ? Number(value) : (kind === 'uid' ? m.user(value)?.uid : m.group(value)?.gid) ?? 0;
const belong = (node: Inode, { uid, gid, fmask, dmask }: NonNullable<Mount['owner']>) => { node.uid = uid; node.gid = gid; node.mode = 0o777 & ~(node.type === 'd' ? dmask : fmask); };
// Where a file lies on such a file system, whose it is: chown and chmod cannot change it.
export const ownerOn = (m: Machine, node: Inode) => node.dev === undefined ? undefined : disks(m).mounts.find(mount => mount.dev === node.dev && mount.owner)?.owner;
const KEEPER: NonNullable<Machine['keeper']> = {
  admit(m, dir, type) {
    const mount = disks(m).mounts.find(entry => entry.dev === dir.dev), content = mount?.key ? contentOf(m, mount.key) : undefined;
    if (type === 'l' && mount?.owner) throw new FsError('EPERM');
    if (content?.type.startsWith('ext')) { const s = space(m, content.dev, content); if (s.iused >= s.inodes) throw new FsError('ENOSPC'); }
  },
  settled(m, node) { const owner = ownerOn(m, node); if (owner) belong(node, owner); },
};
export function applyFlags(m: Machine, mount: Mount) {
  const set = (list: Set<number>, on: boolean) => { if (on) list.add(mount.root); else list.delete(mount.root); };
  set(m.fs.readOnly, mount.options.includes('ro')); set(m.fs.noExec, mount.options.includes('noexec'));
}
export function detach(m: Machine, mount: Mount) {
  const d = disks(m);
  d.mounts = d.mounts.filter(other => other !== mount);
  if (mount.point !== undefined) {
    m.fs.mounts.delete(mount.point);
    const under = d.mounts.findLast(other => other.point === mount.point);
    if (under && under.point !== under.root) m.fs.mounts.set(mount.point, under.root);
  }
  if (!d.mounts.some(other => other.root === mount.root)) { m.fs.readOnly.delete(mount.root); m.fs.noExec.delete(mount.root); if (mount.type === 'tmpfs' && !mount.bind) drop(m, m.fs.nodes.get(mount.root)); }
  const content = mount.key ? d.contents[mount.key] : undefined;
  if (content) content.writtenAt = m.now();
  const loop = mount.key && d.loops.find(entry => entry.auto && `file:${entry.ino}` === mount.key);
  if (loop && !d.mounts.some(other => other.key === mount.key)) { d.loops = d.loops.filter(entry => entry !== loop); syncDevices(m); }
}

// /etc/fstab
export interface Entry { spec: string; file: string; type: string; options: string[]; dump: string; pass: string; line: number }
export function fstab(m: Machine): { entries: Entry[]; bad: number[] } {
  const entries: Entry[] = [], bad: number[] = [];
  const plain = (text: string) => text.replace(/\\(\d{3})/g, (_, c: string) => String.fromCharCode(parseInt(c, 8)));
  m.text('/etc/fstab').split('\n').forEach((text, i) => {
    if (!text.trim() || text.trim().startsWith('#')) return;
    const f = text.trim().split(/\s+/);
    if (f.length < 3 || (f[4] && !/^\d+$/.test(f[4])) || (f[5] && !/^\d+$/.test(f[5]))) { bad.push(i + 1); return; }
    entries.push({ spec: plain(f[0]).replace(/"/g, ''), file: f[1] === 'none' || f[1] === 'swap' ? f[1] : normalize(plain(f[1])), type: f[2], options: (f[3] ?? 'defaults').split(','), dump: f[4] ?? '0', pass: f[5] ?? '0', line: i + 1 });
  });
  return { entries, bad };
}
// The device "UUID=...", "LABEL=...", "PARTUUID=..." or a path names. Null: a tag nothing has.
export function tagged(m: Machine, spec: string): string | null {
  const tag = /^(UUID|LABEL|PARTUUID|PARTLABEL)=(.*)$/.exec(spec);
  if (!tag) return spec;
  const value = tag[2].replace(/^["']|["']$/g, '');
  const hit = blocks(m).find(block => {
    if (tag[1] === 'UUID') return contentOf(m, block)?.uuid.toLowerCase() === value.toLowerCase();
    if (tag[1] === 'LABEL') return contentOf(m, block)?.label === value;
    if (tag[1] === 'PARTLABEL') return block.part?.name === value;
    return block.part !== undefined && block.disk?.table !== null && partUuid(block.disk!.table!, block.part).toLowerCase() === value.toLowerCase();
  });
  return hit?.path ?? null;
}

// The files under /dev, /sys/block and /dev/disk follow the devices.
// The name udev makes of what a disk says of itself.
export const idSerial = (disk: Disk) => disk.rom ? 'QEMU_DVD-ROM_QM00003' : disk.usb ? `${disk.vendor}_${disk.model.replace(/ /g, '_')}_${disk.serial}-0:0` : `0QEMU_QEMU_HARDDISK_${disk.serial}`;
export function syncDevices(m: Machine) {
  const { fs } = m, d = disks(m), all = blocks(m), dev = fs.has('/dev');
  if (!dev) return;
  const wanted = new Map(all.map(block => [block.name, block]));
  const mode = 0o660, gid = m.group('disk')?.gid ?? 6;
  for (const name of fs.list(dev)) { const node = fs.nodes.get(dev.entries!.get(name)!)!; if (node.type === 'b' && !wanted.has(name)) { dev.entries!.delete(name); fs.nodes.delete(node.ino); } }
  for (const block of all) {
    const at = dev.entries!.get(block.name), old = at === undefined ? undefined : fs.nodes.get(at);
    // What was written on it by hand is gone once it holds a file system or a table.
    if (old?.type === 'b' && old.data && (d.contents[block.key] || (block.kind === 'disk' && block.disk?.table))) old.data = '';
    if (old?.type === 'b' && old.rdev?.[0] === block.major && old.rdev[1] === block.minor) continue;
    if (old) fs.nodes.delete(old.ino);
    const node = fs.create('b', mode, ROOT);
    node.rdev = [block.major, block.minor]; node.gid = block.kind === 'rom' ? m.group('cdrom')?.gid ?? 24 : gid;
    fs.link(dev, block.name, node);
  }
  const fresh = (path: string, links: [string, string][]) => {
    const old = fs.has(path);
    if (old) for (const name of fs.list(old)) { const node = fs.nodes.get(old.entries!.get(name)!)!; if (node.type === 'l') { old.entries!.delete(name); fs.nodes.delete(node.ino); } }
    if (!links.length && !old) return;
    fs.mkdirp(path);
    for (const [name, target] of links) if (!fs.has(joinPath(path, name), ROOT, '/', false)) fs.symlink(target, joinPath(path, name), ROOT);
  };
  const by = (pick: (block: Block) => string | undefined): [string, string][] => all.flatMap(block => { const name = pick(block); return name ? [[name.replace(/[^\w.:-]/g, c => `\\x${c.charCodeAt(0).toString(16)}`), `../../${block.name}`] as [string, string]] : []; });
  fresh('/dev/disk/by-uuid', by(block => { const c = contentOf(m, block); return c && c.type !== 'LVM2_member' && block.kind !== 'loop' ? c.uuid : undefined; }));
  fresh('/dev/disk/by-label', by(block => contentOf(m, block)?.label || undefined));
  fresh('/dev/disk/by-partuuid', by(block => block.part && block.disk?.table ? partUuid(block.disk.table, block.part) : undefined));
  fresh('/dev/disk/by-partlabel', by(block => block.part?.name));
  fresh('/dev/disk/by-id', by(block => block.disk ? `${block.disk.usb ? 'usb' : block.disk.rom ? 'ata' : 'scsi'}-${idSerial(block.disk)}${block.part ? `-part${block.part.n}` : ''}` : undefined));
  const names = [...new Set(disks(m).groups.map(group => group.name))];
  fresh('/dev/mapper', all.filter(block => block.kind === 'lvm').map(block => [mapperName(block.group!.name, block.volume!.name), `../${block.name}`]));
  if (fs.has('/dev/mapper') && !fs.has('/dev/mapper/control')) { const node = fs.create('c', 0o600, ROOT); node.rdev = [10, 236]; fs.link(fs.has('/dev/mapper')!, 'control', node); }
  // A volume group has a directory while a volume of it is active.
  for (const name of fs.list(dev)) { const node = fs.nodes.get(dev.entries!.get(name)!)!; if (node.type === 'd' && node.data === 'vg' && !(names.includes(name) && all.some(block => block.group?.name === name))) { fresh(`/dev/${name}`, []); dev.entries!.delete(name); dev.nlink--; fs.nodes.delete(node.ino); } }
  for (const name of names) {
    const links = all.filter(block => block.group?.name === name).map(block => [block.volume!.name, `../${block.name}`] as [string, string]);
    if (links.length) { fresh(`/dev/${name}`, links); fs.has(`/dev/${name}`)!.data = 'vg'; }
  }
  // /sys/block: a directory for each whole device, with its size in sectors.
  const sys = fs.has('/sys');
  if (!sys) return;
  fs.mkdirp('/sys/block');
  const block = fs.has('/sys/block')!, tops = all.filter(entry => entry.kind !== 'part');
  for (const name of fs.list(block)) if (!tops.some(entry => entry.name === name)) { drop(m, fs.nodes.get(block.entries!.get(name)!)); block.entries!.delete(name); block.nlink--; }
  for (const top of tops) {
    const at = `/sys/block/${top.name}`, put = (path: string, text: string) => { const node = m.put(path, `${text}\n`, { mode: 0o444 }); node.size = 4096; };
    put(`${at}/size`, String(top.bytes / SECTOR)); put(`${at}/dev`, `${top.major}:${top.minor}`); put(`${at}/ro`, '0'); put(`${at}/removable`, top.disk?.rom || top.disk?.usb ? '1' : '0'); put(`${at}/queue/rotational`, '1'); put(`${at}/queue/logical_block_size`, '512');
    if (top.disk) { put(`${at}/device/model`, top.disk.model.padEnd(16)); put(`${at}/device/vendor`, top.disk.vendor.padEnd(8)); }
    for (const part of all.filter(entry => entry.kind === 'part' && entry.disk === top.disk && top.disk)) { put(`${at}/${part.name}/size`, String(part.bytes / SECTOR)); put(`${at}/${part.name}/start`, String(part.part!.start)); put(`${at}/${part.name}/dev`, `${part.major}:${part.minor}`); put(`${at}/${part.name}/partition`, String(part.part!.n)); }
    for (const name of fs.list(fs.has(at)!)) if (/\d$/.test(name) && name.startsWith(top.name) && !all.some(entry => entry.name === name)) { const dir = fs.has(at)!; drop(m, fs.nodes.get(dir.entries!.get(name)!)); dir.entries!.delete(name); dir.nlink--; }
  }
}

// The computers' disks as they come. sda holds the system; sdb and sdc are empty, to practise on.
const UBUNTU_ROOT = '3c1b8a52-6f0e-4d6b-9a57-0c7f3e2d9b41';
function initial(m: Machine): Disks {
  const ubuntu = m.distro === 'ubuntu', disk = (name: string, bytes: number, minor: number, serial_: string): Disk => ({ name, bytes, major: 8, minor, model: 'QEMU HARDDISK', vendor: 'QEMU', serial: serial_, table: null, kernel: [] });
  const sda = disk('sda', 40 * GiB, 0, 'drive-scsi0');
  const part = (n: number, start: number, sectors: number, type: string, id: string, name?: string): Part => ({ n, start, sectors, type, uuid: id, ...(name && { name }) });
  sda.table = { kind: 'gpt', id: ubuntu ? '5B0C6E0F-3E1B-4B0E-9C59-6A1D7F24C8E3' : 'D3A7F6B2-81C4-4E5A-A0F7-2B9C6E1D5043', parts: ubuntu
    ? [part(1, 2048, 1048576, 'efi', 'b7a1f0c4-52d8-4f3a-8b0e-91c6d3e7a2f5'), part(2, 1050624, 82833408, 'linux', '0f9d2c6b-7e34-4a81-b5c2-6d8e1f3a4b70')]
    : [part(1, 2048, 1228800, 'efi', '8e2d7c1a-4b6f-4d09-a3e5-7f1c9b0d2e64', 'EFI System Partition'), part(2, 1230848, 2097152, 'linux', 'c5f3a9e1-0d72-4b8c-96fa-3e1b7d5c8a20'), part(3, 3328000, 80556032, 'lvm', '2a6e4f8c-b1d3-47e9-8c05-f9d7a3b1e6c4')] };
  sda.kernel = structuredClone(sda.table.parts);
  const sr0: Disk = { name: 'sr0', bytes: 1073741312, major: 11, minor: 0, model: 'QEMU DVD-ROM', vendor: 'QEMU', serial: 'QM00003', rom: true, table: null, kernel: [] };
  return { list: [sda, disk('sdb', 10 * GiB, 16, 'drive-scsi1'), disk('sdc', 5 * GiB, 32, 'drive-scsi2'), sr0], contents: {}, mounts: [], groups: [], loops: [], next: 1, booted: -1 };
}
const FSTAB = {
  ubuntu: `# /etc/fstab: static file system information.
#
# Use 'blkid' to print the universally unique identifier for a
# device; this may be used with UUID= as a more robust way to name devices
# that works even if disks are added and removed. See fstab(5).
#
# <file system> <mount point>   <type>  <options>       <dump>  <pass>
# / was on /dev/sda2 during curtin installation
/dev/disk/by-uuid/${UBUNTU_ROOT} / ext4 defaults 0 1
# /boot/efi was on /dev/sda1 during curtin installation
/dev/disk/by-uuid/C1F4-7A2E /boot/efi vfat defaults 0 1
/swap.img	none	swap	sw	0	0
`,
  rhel: `
#
# /etc/fstab
# Created by anaconda on Tue Dec  1 01:00:00 2026
#
# Accessible filesystems, by reference, are maintained under '/dev/disk/'.
# See man pages fstab(5), findfs(8), mount(8) and/or blkid(8) for more info.
#
# After editing this file, run 'systemctl daemon-reload' to update systemd
# units generated from this file.
#
/dev/mapper/almalinux-root /                       xfs     defaults        0 0
UUID=6d2f8b1e-94c3-4a57-8e0d-b7a5c1f39e28 /boot                   xfs     defaults        0 0
UUID=7E3B-91D5          /boot/efi               vfat    umask=0077,shortname=winnt 0 2
/dev/mapper/almalinux-swap none                    swap    defaults        0 0
`,
};
// What the kernel and systemd mount by themselves, in the order of /proc/mounts. `size` in KiB, with what is used of it.
interface Virtual { source: string; target: string; type: string; options: string; size?: number; base?: number; real?: boolean }
const VIRTUAL = (ubuntu: boolean): { before: Virtual[]; after: Virtual[] } => {
  const label = ubuntu ? '' : ',seclabel', quiet = 'rw,nosuid,nodev,noexec,relatime';
  const sysfs: Virtual = { source: 'sysfs', target: '/sys', type: 'sysfs', options: `${quiet}${label}`, real: true }, proc: Virtual = { source: 'proc', target: '/proc', type: 'proc', options: quiet, real: true };
  const devpts: Virtual = { source: 'devpts', target: '/dev/pts', type: 'devpts', options: `rw,nosuid,noexec,relatime${label},gid=5,mode=620,ptmxmode=000` }, shm: Virtual = { source: 'tmpfs', target: '/dev/shm', type: 'tmpfs', options: `rw,nosuid,nodev${label},inode64`, size: 2007040, real: true };
  const simple = (type: string, target: string, extra = ''): Virtual => ({ source: type, target, type, options: `${quiet}${['bpf', 'fusectl', 'configfs', 'securityfs', 'efivarfs'].includes(type) ? '' : label}${extra}` });
  const kernel = [simple('cgroup2', '/sys/fs/cgroup', ',nsdelegate,memory_recursiveprot'), simple('pstore', '/sys/fs/pstore')], bpf = simple('bpf', '/sys/fs/bpf', ',mode=700'), security = simple('securityfs', '/sys/kernel/security'), config = simple('configfs', '/sys/kernel/config');
  const rest: Virtual[] = [{ source: 'hugetlbfs', target: '/dev/hugepages', type: 'hugetlbfs', options: `rw,nosuid,nodev,relatime${label},pagesize=2M` }, simple('mqueue', '/dev/mqueue'), simple('debugfs', '/sys/kernel/debug'), simple('tracefs', '/sys/kernel/tracing'), simple('fusectl', '/sys/fs/fuse/connections')];
  if (ubuntu) return {
    before: [sysfs, proc, { source: 'udev', target: '/dev', type: 'devtmpfs', options: 'rw,nosuid,relatime,size=1958260k,nr_inodes=489565,mode=755,inode64', real: true }, devpts,
      { source: 'tmpfs', target: '/run', type: 'tmpfs', options: `${quiet},size=401408k,mode=755,inode64`, size: 401408, base: 1180, real: true }, { ...simple('efivarfs', '/sys/firmware/efi/efivars'), size: 256, base: 61 }],
    after: [security, shm, { source: 'tmpfs', target: '/run/lock', type: 'tmpfs', options: `${quiet},size=5120k,inode64`, size: 5120, real: true }, ...kernel, bpf, ...rest, config],
  };
  return {
    before: [proc, sysfs, { source: 'devtmpfs', target: '/dev', type: 'devtmpfs', options: 'rw,nosuid,seclabel,size=4096k,nr_inodes=489565,mode=755,inode64', size: 4096, real: true }, security, shm, devpts,
      { source: 'tmpfs', target: '/run', type: 'tmpfs', options: 'rw,nosuid,nodev,seclabel,size=802816k,nr_inodes=819200,mode=755,inode64', size: 802816, base: 8764, real: true }, ...kernel, simple('efivarfs', '/sys/firmware/efi/efivars'), bpf, config],
    after: rest,
  };
};
// Mounts one of those: a directory that is a file system of its own gets a place to be mounted over.
function mountVirtual(m: Machine, v: Virtual) {
  const { fs } = m, node = fs.mkdirp(v.target);
  if (!v.real) { attach(m, { source: v.source, target: v.target, type: v.type, options: v.options.split(','), dev: -1, root: node.ino, size: v.size, base: v.base }); return; }
  const { dir, name } = fs.parent(v.target, ROOT, '/'), point = fs.create('d', node.mode & 0o7777, ROOT);
  dir.entries!.set(name, point.ino);
  if (dir.dev !== undefined) point.dev = dir.dev;
  const dev = ++disks(m).next;
  move(m, node, dev);
  attach(m, { source: v.source, target: v.target, type: v.type, options: v.options.split(','), dev, root: node.ino, point: point.ino, size: v.size, base: v.base });
}
function move(m: Machine, node: Inode, dev: number) { node.dev = dev; for (const ino of node.entries?.values() ?? []) move(m, m.fs.nodes.get(ino)!, dev); }

function install(m: Machine) {
  const d = disks(m), { fs } = m, ubuntu = m.distro === 'ubuntu', root = fs.nodes.get(fs.root)!;
  // The root file system is what is there already: number 0, like every inode without a number of its own.
  const system = (key: string, type: FsType, bytes: number, id: string, base: number, files: number, own: Partial<Content> = {}) => {
    const content: Content = { type, uuid: id, label: '', bytes, made: m.now(), dev: 0, root: root.ino, base, files, ...own };
    d.contents[key] = content;
    return content;
  };
  const esp = d.list[0].table!.parts[0];
  if (ubuntu) {
    const part = d.list[0].table!.parts[1];
    system(partKey(d.list[0], part), 'ext4', part.sectors * SECTOR, UBUNTU_ROOT, 4_310_000, 98_400, { reserved: 5, journal: 65536, writtenAt: m.now(), checkedAt: m.now(), mounts: 6, maxMounts: -1, interval: 0 });
    const lost = fs.create('d', 0o700, ROOT); lost.size = 16384; fs.link(root, 'lost+found', lost); root.nlink++;
    const image = m.put('/swap.img', '', { mode: 0o600 }); image.size = 2 * GiB;
    d.contents[`file:${image.ino}`] = { type: 'swap', uuid: '9a4c7e15-2b8d-4f60-a1c3-5d7e9f0b2c46', label: '', bytes: 2 * GiB, made: m.now(), dev: 0, root: 0 };
  } else {
    const pv = d.list[0].table!.parts[2], boot = d.list[0].table!.parts[1], key = partKey(d.list[0], pv), extents = Math.floor((pv.sectors * SECTOR - MiB) / (4 * MiB));
    d.contents[key] = { type: 'LVM2_member', uuid: 'Yk3vWd-8sHq-Lm2T-0fRz-Xc7N-pB4e-Jg9QaU', label: '', bytes: pv.sectors * SECTOR, made: m.now(), dev: 0, root: 0 };
    const volume = (name: string, id: string, start: number, count: number, minor: number): Volume => ({ name, uuid: id, extents: count, segments: [{ pv: key, start, count }], minor, made: m.now(), active: true });
    d.groups.push({ name: 'almalinux', uuid: 'Rn6cVu-1xKe-Tz8H-m3Qw-Fa5J-dY0s-Lb2PoG', extent: 4 * MiB, seq: 3, pvs: [{ key, uuid: 'Yk3vWd-8sHq-Lm2T-0fRz-Xc7N-pB4e-Jg9QaU', extents }],
      lvs: [volume('swap', 'c8JtEz-5bWm-Qv1R-y7Lk-Ds3X-hN6o-Ug4FiA', 0, 512, 1), volume('root', 'Ze0pKw-9aTn-Hf4S-r2Mv-Bx8C-qI5u-Oj7DlY', 512, extents - 512, 0)] });
    system('lv:Ze0pKw-9aTn-Hf4S-r2Mv-Bx8C-qI5u-Oj7DlY', 'xfs', (extents - 512) * 4 * MiB, 'e1b7d3f9-5a08-4c62-b94e-8f2c0a6d7135', 2_140_000, 41_800);
    d.contents['lv:c8JtEz-5bWm-Qv1R-y7Lk-Ds3X-hN6o-Ug4FiA'] = { type: 'swap', uuid: '3f8a1c5d-e729-4b06-9d4f-c2b8e6a07193', label: '', bytes: 2 * GiB, made: m.now(), dev: 0, root: 0 };
    // /boot, with what is there already.
    const bootKey = partKey(d.list[0], boot), content = format(m, bootKey, 'xfs', boot.sectors * SECTOR, { uuid: '6d2f8b1e-94c3-4a57-8e0d-b7a5c1f39e28' });
    const under = fs.has('/boot')!, top = fs.nodes.get(content.root)!;
    for (const name of fs.list(under)) { const node = fs.nodes.get(under.entries!.get(name)!)!; under.entries!.delete(name); if (node.type === 'd') { under.nlink--; top.nlink++; } fs.link(top, name, node); }
    top.mode = 0o555; content.base = 318_000; content.files = 24;
  }
  const efi = format(m, partKey(d.list[0], esp), 'vfat', esp.sectors * SECTOR, { uuid: ubuntu ? 'C1F4-7A2E' : '7E3B-91D5' });
  efi.base = ubuntu ? 6216 : 7216;
  m.put('/etc/fstab', FSTAB[m.distro]);
  const { before, after } = VIRTUAL(ubuntu);
  for (const v of before) mountVirtual(m, v);
  syncDevices(m);
  const rootKey = Object.keys(d.contents).find(key => d.contents[key].root === root.ino)!, rootBlock = blockOf(m, rootKey)!;
  attach(m, { source: rootBlock.path, target: '/', type: ubuntu ? 'ext4' : 'xfs', options: shownOptions(m, ubuntu ? 'ext4' : 'xfs', []), key: rootKey, dev: 0, root: root.ino });
  for (const v of after) mountVirtual(m, v);
  if (!ubuntu) { const block = blockOf(m, partKey(d.list[0], d.list[0].table!.parts[1]))!, content = contentOf(m, block)!; attach(m, { source: block.path, target: '/boot', type: 'xfs', options: shownOptions(m, 'xfs', []), key: block.key, dev: content.dev, root: content.root, point: fs.has('/boot')!.ino }); }
  const point = fs.mkdirp('/boot/efi'), espKey = partKey(d.list[0], esp), options_ = ubuntu ? [] : ['umask=0077', 'shortname=winnt'];
  attach(m, { source: '/dev/sda1', target: '/boot/efi', type: 'vfat', options: shownOptions(m, 'vfat', options_), key: espKey, dev: efi.dev, root: efi.root, point: point.ino }, options_);
  if (!ubuntu) fs.nodes.get(efi.root)!.mode = 0o700;
  m.put(`/boot/efi/EFI/${ubuntu ? 'ubuntu' : 'almalinux'}/grubx64.efi`, '', { mode: 0o755 }).size = 2_657_672;
  m.put('/boot/efi/EFI/BOOT/BOOTX64.EFI', '', { mode: 0o755 }).size = 966_664;
  const user = fs.mkdirp('/run/user/1000'); user.mode = 0o700; user.uid = user.gid = 1000;
  mountVirtual(m, { source: 'tmpfs', target: '/run/user/1000', type: 'tmpfs', options: `rw,nosuid,nodev,relatime${ubuntu ? '' : ',seclabel'},size=401408k,nr_inodes=100352,mode=700,uid=1000,gid=1000,inode64`, size: 401408, base: 12, real: true });
  m.put(LOADED, '');
}
// systemd notes here when it last read fstab: mount says so when the file is newer.
export const LOADED = '/run/systemd/systemd-units-load';

// A computer that starts again: what was mounted by hand is gone, what fstab says is mounted, the kernel reads the tables anew.
export const BOOTERS: ((m: Machine) => void)[] = [];
ON_BOOT.push(m => {
  const d = m.parts.get('disks') as Disks | undefined;
  if (!d || d.booted === m.bootedAt) return;
  const first = d.booted < 0;
  d.booted = m.bootedAt;
  if (first) return;
  const { before, after } = VIRTUAL(m.distro === 'ubuntu'), own = new Set([...before, ...after].map(v => v.target));
  for (const mount of [...d.mounts].reverse()) if ((mount.key || mount.bind || !own.has(mount.target)) && mount.target !== '/' && !mount.target.startsWith('/run/user')) detach(m, mount);
  d.loops = [];
  for (const disk of d.list) disk.kernel = structuredClone(disk.table?.parts ?? []);
  for (const group of d.groups) for (const volume of group.lvs) volume.active = group.pvs.every(pv => d.contents[pv.key]?.uuid === pv.uuid);
  swap(m).areas = [];
  syncDevices(m);
  for (const boot of BOOTERS) boot(m);
  const loaded = m.put(LOADED, ''); loaded.mtime = m.now();
});
prepare(m => { m.keeper = KEEPER; install(m); disks(m).booted = m.bootedAt; });
