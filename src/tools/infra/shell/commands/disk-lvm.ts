// LVM: physical volumes, volume groups and logical volumes.
import { programs, Usage, type Ctx } from '../shell.ts';
import { FsError } from '../vfs.ts';
import { sbin } from '../world.ts';
import { formatDate } from '../zone.ts';
import { blockAt, blockOf, blocks, contentOf, disks, dmMajor, format, isRoot, lvmId, mapperName, MiB, options, sizeOf, syncDevices, use, wipe, type Block, type Group, type Volume } from './disk-lib.ts';
import { growExt, growXfs, signatureOffset } from './disk-mkfs.ts';
import { ask } from './disk-part.ts';

// Sizes as LVM shows them: "<2.00g" is a little less than 2.
function size(bytes: number, long = false, unit = ''): string {
  if (!bytes) return long ? '0   ' : '0 ';
  let power = unit ? 'bkmgt'.indexOf(unit) : 0;
  if (!unit) while (power < 4 && bytes >= 1024 ** (power + 1)) power++;
  const value = bytes / 1024 ** power, text = value.toFixed(2);
  return `${!unit && Number(text) > value + 1e-9 ? '<' : ''}${text}${long ? ` ${'BKMGT'[power]}iB` : 'bkmgt'[power]}`;
}
const rows = (heads: string[], body: string[][], heading = true) => {
  const right = heads.map(head => head.startsWith('>')), names = heads.map(head => head.replace(/^>/, '')), all = heading ? [names, ...body] : body;
  const widths = names.map((_, i) => Math.max(0, ...[names, ...all].map(row => row[i].length)));
  return all.map((row, k) => `  ${row.map((cell, i) => right[i] && !(heading && k === 0) ? cell.padStart(widths[i]) : cell.padEnd(widths[i])).join(' ')}\n`).join('');
};
const freeOf = (group: Group, key?: string) => group.pvs.filter(pv => !key || pv.key === key).reduce((n, pv) => n + pv.extents, 0) - group.lvs.flatMap(lv => lv.segments).filter(s => !key || s.pv === key).reduce((n, s) => n + s.count, 0);
const total = (group: Group) => group.pvs.reduce((n, pv) => n + pv.extents, 0);
const groupOf = (ctx: Ctx, key: string) => disks(ctx.m).groups.find(group => group.pvs.some(pv => pv.key === key));
const pathOf = (ctx: Ctx, key: string) => blockOf(ctx.m, key)?.path ?? '[unknown]';
const usage = (name: string, syntax: string) => new Usage(`  No command with matching syntax recognised.  Run '${name} --help' for more information.\n${syntax ? `  Correct command syntax is:\n  ${name} ${syntax}\n\n` : ''}`, 3);
class Fail extends Error { status: number; constructor(message: string, status = 5) { super(message); this.status = status; } }
// -q says less than usual, which is no less here; -qq nothing at all, and answers no to every question.
const SILENT = new WeakSet<Ctx>();
function quietly(ctx: Ctx, args: string[], fn: (ctx: Ctx, args: string[]) => number | Promise<number>): number | Promise<number> {
  const n = args.reduce((sum, arg) => sum + (arg === '--quiet' ? 1 : /^-q+$/.test(arg) ? arg.length - 1 : 0), 0), rest = args.filter(arg => arg !== '--quiet' && !/^-q+$/.test(arg));
  if (n < 2 || /s$|display$/.test(ctx.name)) return fn(ctx, rest);
  const silent = Object.assign(Object.create(ctx) as Ctx, { out() { /* not shown */ } });
  SILENT.add(silent);
  return fn(silent, rest);
}
// Everything here needs root.
function guard(fn: (ctx: Ctx, args: string[]) => number | Promise<number>) {
  return async (ctx: Ctx, args: string[]): Promise<number> => {
    if (!isRoot(ctx)) {
      const word = /^(lv|vgs|vgdisplay)/.test(ctx.name) ? args.find((arg, i) => !arg.startsWith('-') && !/^-[LlnosS]$/.test(args[i - 1] ?? '')) : undefined, name = word?.replace(/^\/dev\//, '').split('/')[0];
      ctx.err(`  WARNING: Running as a non-root user. Functionality may be unavailable.\n  /run/lock/lvm/${name ? `V_${name}` : 'P_global'}:aux: open failed: Permission denied\n${name ? `  Can't get lock for ${name}.\n  Cannot process volume group ${name}\n` : ''}`);
      return 5;
    }
    try { return await quietly(ctx, args, fn); } catch (error) { if (error instanceof Fail) { ctx.err(error.message); return error.status; } throw error; }
  };
}
const missing = (name: string) => new Fail(`  Volume group "${name}" not found\n  Cannot process volume group ${name}\n`);
const theGroup = (ctx: Ctx, name: string): Group => { const clean = name.replace(/^\/dev\//, ''), found = disks(ctx.m).groups.find(group => group.name === clean); if (!found) throw missing(clean); return found; };
// "vg/lv", "/dev/vg/lv", "/dev/mapper/vg-lv".
function theVolume(ctx: Ctx, text: string, { create = false, quiet = false } = {}): { group: Group; volume: Volume } {
  const { groups } = disks(ctx.m), mapper = /^\/dev\/(?:mapper\/(.+)|(dm-\d+))$/.exec(text);
  for (const group of groups) for (const volume of group.lvs) if (mapper ? mapperName(group.name, volume.name) === mapper[1] || `dm-${volume.minor}` === mapper[2] : text.replace(/^\/dev\//, '') === `${group.name}/${volume.name}`) return { group, volume };
  const parts = text.replace(/^\/dev\//, '').split('/');
  if (parts.length !== 2) throw new Fail(`  "${text}": Invalid path for Logical Volume.\n  Run \`${ctx.name} --help' for more information.\n`, 3);
  theGroup(ctx, parts[0]);
  throw new Fail(create || quiet ? `  Failed to find logical volume "${parts[0]}/${parts[1]}"\n` : `  Logical volume ${parts[1]} not found in volume group ${parts[0]}.\n`);
}
function device(ctx: Ctx, path: string): Block {
  try { const block = blockAt(ctx.m, path, ctx.sh); if (block && !(block.key.startsWith('file:') && !block.loop)) return block; } catch (error) { if (!(error instanceof FsError)) throw error; }
  throw new Fail(`  No device found for ${path}.\n`);
}
async function confirm(ctx: Ctx, question: string, yes: boolean): Promise<boolean> {
  if (yes) return true;
  if (SILENT.has(ctx)) return false;
  for (;;) {
    const reply = await ask(ctx, `${question} [y/n]: `);
    if (reply === null) { ctx.err(`  ${ctx.in.tty ? '' : '[n]\n'}`); return false; }
    if (/^y(es)?$/i.test(reply.trim())) return true;
    if (/^no?$/i.test(reply.trim())) return false;
    ctx.err(`  WARNING: Invalid input '${reply.slice(0, 10)}'.\n`);
  }
}

// Physical volumes
async function initialize(ctx: Ctx, path: string, yes: boolean, force = false): Promise<Block> {
  const { m } = ctx, block = device(ctx, path), group = groupOf(ctx, block.key), old = contentOf(m, block);
  if (group) throw new Fail(`  Can't initialize physical volume "${path}" of volume group "${group.name}" without -ff\n  ${path}: physical volume not initialized.\n`);
  if (block.kind === 'disk' && (block.disk?.table || block.disk?.kernel.length)) throw new Fail(`  Cannot use ${path}: device is partitioned\n`);
  if (block.disk?.rom) throw new Fail(`  No device found for ${path}.\n`);
  if (use(m, block)) throw new Fail(`  Can't open ${path} exclusively.  Mounted filesystem?\n  Can't open ${path} exclusively.  Mounted filesystem?\n`);
  if (old && old.type !== 'LVM2_member') {
    if (!await confirm(ctx, `WARNING: ${old.type} signature detected on ${path} at offset ${signatureOffset(old.type)}. Wipe it?`, yes || force)) throw new Fail(`  Aborted wiping of ${old.type}.\n  1 existing signature left on the device.\n`);
    ctx.out(`  Wiping ${old.type} signature on ${path}.\n`);
  }
  format(m, block.key, 'LVM2_member', block.bytes, { uuid: lvmId(m) });
  syncDevices(m);
  ctx.out(`  Physical volume "${path}" successfully created.\n`);
  return block;
}
async function pvcreate(ctx: Ctx, args: string[]): Promise<number> {
  const opts = options(ctx, args, 'yf', { yes: 'y', force: 'f' });
  if (!opts.rest.length) throw usage('pvcreate', 'PV ...');
  let status = 0;
  for (const path of opts.rest) try { await initialize(ctx, path, opts.has('y'), opts.has('f')); } catch (error) { if (!(error instanceof Fail)) throw error; ctx.err(error.message); status = 5; }
  return status;
}
function pvremove(ctx: Ctx, args: string[]): number {
  const { m } = ctx, opts = options(ctx, args, 'yf', { yes: 'y', force: 'f' });
  if (!opts.rest.length) throw usage('pvremove', 'PV ...');
  let status = 0;
  for (const path of opts.rest) {
    const block = device(ctx, path), group = groupOf(ctx, block.key);
    if (group) { ctx.err(`  PV ${path} is used by VG ${group.name} so please use vgreduce first.\n  (If you are certain you need pvremove, then confirm by using --force twice.)\n  ${path}: physical volume label not removed.\n`); status = 5; continue; }
    if (contentOf(m, block)?.type !== 'LVM2_member') { ctx.err(`  No PV found on device ${path}.\n`); status = 5; continue; }
    wipe(m, block.key); syncDevices(m);
    ctx.out(`  Labels on physical volume "${path}" successfully wiped.\n`);
  }
  return status;
}
interface Physical { key: string; path: string; group?: Group; extents: number; free: number; bytes: number; uuid: string; raw: number }
function physicals(ctx: Ctx): Physical[] {
  const { m } = ctx;
  return blocks(m).filter(block => contentOf(m, block)?.type === 'LVM2_member').map(block => {
    const group = groupOf(ctx, block.key), pv = group?.pvs.find(entry => entry.key === block.key);
    return { key: block.key, path: block.path, group, extents: pv?.extents ?? 0, free: group ? freeOf(group, block.key) : 0, bytes: group ? pv!.extents * group.extent : block.bytes, uuid: contentOf(m, block)!.uuid, raw: block.bytes };
  }).sort((a, b) => a.path < b.path ? -1 : 1);
}
const chosen = (ctx: Ctx, args: string[]) => {
  const all = physicals(ctx);
  if (!args.length) return all;
  return args.flatMap(path => { const block = device(ctx, path), hit = all.find(pv => pv.key === block.key); if (!hit) throw new Fail(`  Failed to find physical volume "${path}".\n`); return [hit]; });
};
// The columns of pvs, vgs and lvs by the names -o takes.
type Fields<T> = Record<string, [string, (item: T, unit: string) => string]>;
function report<T>(ctx: Ctx, args: string[], fields: Fields<T>, normal: string[], items: (rest: string[]) => T[]): number {
  const opts = options(ctx, args, 'o:avP', { options: 'o', noheadings: 'n', 'units=': 'u', all: 'a', nosuffix: 'x', verbose: 'v' });
  const given = opts.get('o'), names = given ? [...given.startsWith('+') ? normal : [], ...given.replace(/^\+/, '').split(',')] : normal, unit = opts.get('u')?.toLowerCase().replace(/^[hr]$/, '') ?? '';
  const wrong = names.find(name => !(name in fields));
  if (wrong) { ctx.err(`  Unrecognised field: ${wrong}\n`); return 3; }
  const list = items(opts.rest);
  if (list.length) ctx.out(rows(names.map(name => fields[name][0]), list.map(item => names.map(name => { const text = fields[name][1](item, unit); return opts.has('x') ? text.replace(/[bkmgt]$/, '') : text; })), !opts.has('n')));
  return 0;
}
const PV: Fields<Physical> = {
  pv_name: ['PV        ', pv => pv.path], vg_name: ['VG', pv => pv.group?.name ?? ''], pv_fmt: ['Fmt', () => 'lvm2'], pv_attr: ['Attr', pv => pv.group ? 'a--' : '---'], pv_size: ['>PSize', (pv, unit) => size(pv.bytes, false, unit)], pv_free: ['>PFree', (pv, unit) => size(pv.group ? pv.free * pv.group.extent : pv.bytes, false, unit)],
  pv_used: ['>Used', (pv, unit) => size(pv.group ? (pv.extents - pv.free) * pv.group.extent : 0, false, unit)], pv_uuid: ['PV UUID', pv => pv.uuid], pv_pe_count: ['>PE', pv => String(pv.extents)], pv_pe_alloc_count: ['>Alloc', pv => String(pv.extents - pv.free)],
};
const VG: Fields<Group> = {
  vg_name: ['VG', group => group.name], pv_count: ['>#PV', group => String(group.pvs.length)], lv_count: ['>#LV', group => String(group.lvs.length)], snap_count: ['>#SN', () => '0'], vg_attr: ['Attr', () => 'wz--n-'], vg_size: ['>VSize', (group, unit) => size(total(group) * group.extent, false, unit)], vg_free: ['>VFree', (group, unit) => size(freeOf(group) * group.extent, false, unit)],
  vg_uuid: ['VG UUID', group => group.uuid], vg_extent_size: ['>Ext', (group, unit) => size(group.extent, false, unit)], vg_extent_count: ['>#Ext', group => String(total(group))], vg_free_count: ['>Free', group => String(freeOf(group))],
};
type Logical = { ctx: Ctx; group: Group; volume: Volume };
const opened = ({ ctx, volume }: Logical) => { const block = blockOf(ctx.m, `lv:${volume.uuid}`); return Boolean(block && use(ctx.m, block)); };
const LV: Fields<Logical> = {
  lv_name: ['LV  ', lv => lv.volume.name], vg_name: ['VG', lv => lv.group.name], lv_attr: ['Attr', lv => `-wi-${lv.volume.active ? 'a' : '-'}${opened(lv) ? 'o' : '-'}----`], lv_size: ['>LSize', (lv, unit) => size(lv.volume.extents * lv.group.extent, false, unit)], pool_lv: ['Pool', () => ''], origin: ['Origin', () => ''], data_percent: ['>Data% ', () => ''], metadata_percent: ['>Meta% ', () => ''], move_pv: ['Move', () => ''], mirror_log: ['Log', () => ''], copy_percent: ['>Cpy%Sync', () => ''], convert_lv: ['Convert', () => ''],
  devices: ['Devices', lv => lv.volume.segments.map(s => `${pathOf(lv.ctx, s.pv)}(${s.start})`).join(',')], lv_path: ['Path', lv => `/dev/${lv.group.name}/${lv.volume.name}`], lv_uuid: ['LV UUID', lv => lv.volume.uuid], lv_dm_path: ['DMPath', lv => `/dev/mapper/${mapperName(lv.group.name, lv.volume.name)}`], segtype: ['Type', () => 'linear'], seg_count: ['>#Seg', lv => String(lv.volume.segments.length)],
};
const volumes = (ctx: Ctx, names: string[], quiet = false): Logical[] => names.length ? names.flatMap(name => {
  const group = disks(ctx.m).groups.find(entry => entry.name === name.replace(/^\/dev\//, ''));
  if (group) return byName(group).map(volume => ({ ctx, group, volume }));
  if (!name.replace(/^\/dev\//, '').includes('/')) throw missing(name);
  return [{ ctx, ...theVolume(ctx, name, { quiet: true, create: quiet }) }];
}) : [...disks(ctx.m).groups].sort((a, b) => a.name < b.name ? -1 : 1).flatMap(group => byName(group).map(volume => ({ ctx, group, volume })));
const byName = (group: Group) => [...group.lvs].sort((a, b) => a.name < b.name ? -1 : 1);
const groupsNamed = (ctx: Ctx, names: string[]) => names.length ? names.map(name => theGroup(ctx, name)) : [...disks(ctx.m).groups].sort((a, b) => a.name < b.name ? -1 : 1);

const line = (name: string, value: string | number) => `  ${name.padEnd(22)}${value}\n`;
function pvdisplay(ctx: Ctx, args: string[]): number {
  const opts = options(ctx, args, 'sm', { short: 's', maps: 'm' });
  for (const pv of chosen(ctx, opts.rest)) {
    if (opts.has('s')) { ctx.out(`  Device "${pv.path}" has a capacity of ${size(pv.group ? pv.free * pv.group.extent : pv.bytes, true)}\n`); continue; }
    if (!pv.group) { ctx.out(`  "${pv.path}" is a new physical volume of "${size(pv.bytes, true)}"\n  --- NEW Physical volume ---\n${line('PV Name', pv.path)}${line('VG Name', '')}${line('PV Size', size(pv.bytes, true))}${line('Allocatable', 'NO')}${line('PE Size', '0   ')}${line('Total PE', 0)}${line('Free PE', 0)}${line('Allocated PE', 0)}${line('PV UUID', pv.uuid)}   \n`); continue; }
    ctx.out(`  --- Physical volume ---\n${line('PV Name', pv.path)}${line('VG Name', pv.group.name)}${line('PV Size', `${size(pv.raw, true)} / not usable ${size(pv.raw - pv.bytes, true)}`)}${line('Allocatable', pv.free ? 'yes ' : 'yes (but full)')}${line('PE Size', size(pv.group.extent, true))}${line('Total PE', pv.extents)}${line('Free PE', pv.free)}${line('Allocated PE', pv.extents - pv.free)}${line('PV UUID', pv.uuid)}   \n`);
  }
  return 0;
}
function vgdisplay(ctx: Ctx, args: string[]): number {
  const opts = options(ctx, args, 'sv', { short: 's', verbose: 'v' });
  for (const group of groupsNamed(ctx, opts.rest)) {
    const all = total(group), free = freeOf(group), s = (n: number) => size(n * group.extent, true);
    if (opts.has('s')) { ctx.out(`  "${group.name}" ${s(all)}  [${s(all - free).padEnd(9)} used / ${s(free)} free]\n`); continue; }
    ctx.out(`  --- Volume group ---\n${line('VG Name', group.name)}${line('System ID', '')}${line('Format', 'lvm2')}${line('Metadata Areas', group.pvs.length)}${line('Metadata Sequence No', group.seq)}${line('VG Access', 'read/write')}${line('VG Status', 'resizable')}${line('MAX LV', 0)}${line('Cur LV', group.lvs.length)}${line('Open LV', group.lvs.filter(volume => opened({ ctx, group, volume })).length)}${line('Max PV', 0)}${line('Cur PV', group.pvs.length)}${line('Act PV', group.pvs.length)}${line('VG Size', s(all))}${line('PE Size', size(group.extent, true))}${line('Total PE', all)}${line('Alloc PE / Size', `${all - free} / ${s(all - free)}`)}${line('Free  PE / Size', `${free} / ${s(free)}`)}${line('VG UUID', group.uuid)}   \n`);
  }
  return 0;
}
function lvdisplay(ctx: Ctx, args: string[]): number {
  const opts = options(ctx, args, 'mv', { maps: 'm' });
  for (const lv of volumes(ctx, opts.rest)) {
    const { group, volume } = lv, row = (name: string, value: string | number) => `  ${name.padEnd(23)}${value}\n`, open = blockOf(ctx.m, `lv:${volume.uuid}`);
    ctx.out(`  --- Logical volume ---\n${row('LV Path', `/dev/${group.name}/${volume.name}`)}${row('LV Name', volume.name)}${row('VG Name', group.name)}${row('LV UUID', volume.uuid)}${row('LV Write Access', 'read/write')}  LV Creation host, time ${ctx.m.hostname}, ${formatDate(ctx.m, ctx.sh, volume.made, '%Y-%m-%d %H:%M:%S %z')}\n${row('LV Status', volume.active ? 'available' : 'NOT available')}${volume.active ? row('# open', open && opened(lv) ? contentOf(ctx.m, open)?.type === 'swap' ? 2 : 1 : 0) : ''}${row('LV Size', size(volume.extents * group.extent, true))}${row('Current LE', volume.extents)}${row('Segments', volume.segments.length)}${row('Allocation', 'inherit')}${row('Read ahead sectors', 'auto')}${volume.active ? `${row('- currently set to', 256)}${row('Block device', `${dmMajor(ctx.m)}:${volume.minor}`)}` : ''}   \n`);
  }
  return 0;
}
function scan(ctx: Ctx): number {
  if (ctx.name === 'vgscan') { for (const group of groupsNamed(ctx, [])) ctx.out(`  Found volume group "${group.name}" using metadata type lvm2\n`); return 0; }
  if (ctx.name === 'lvscan') { for (const { group, volume } of volumes(ctx, [])) ctx.out(`  ${(volume.active ? 'ACTIVE' : 'inactive').padEnd(18)}'/dev/${group.name}/${volume.name}' [${size(volume.extents * group.extent, true)}] inherit\n`); return 0; }
  const all = physicals(ctx);
  if (!all.length) { ctx.out('  No matching physical volumes found\n'); return 0; }
  const wide = Math.max(...all.map(pv => pv.path.length)), names = Math.max(13, ...all.map(pv => pv.group?.name.length ?? 0)), sum = (list: Physical[]) => list.reduce((n, pv) => n + pv.bytes, 0), used = all.filter(pv => pv.group), loose = all.filter(pv => !pv.group);
  for (const pv of all) ctx.out(`  PV ${pv.path.padEnd(wide)}   ${(pv.group ? `VG ${pv.group.name}` : '').padEnd(names + 3)}   lvm2 [${size(pv.bytes, true)}${pv.group ? ` / ${size(pv.free * pv.group.extent, true)} free` : ''}]\n`);
  ctx.out(`  Total: ${all.length} [${size(sum(all), true)}] / in use: ${used.length} [${size(sum(used), true)}] / in no VG: ${loose.length} [${size(sum(loose), true)}]\n`);
  return 0;
}

// Volume groups
const addTo = (ctx: Ctx, group: Group, block: Block) => { const content = contentOf(ctx.m, block)!; group.pvs.push({ key: block.key, uuid: content.uuid, extents: Math.floor((block.bytes - MiB) / group.extent) }); };
const badName = (name: string) => !/^[A-Za-z0-9_+.][A-Za-z0-9_+.-]*$/.test(name) || name === '.' || name === '..';
async function vgcreate(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx, opts = options(ctx, args, 'yfs:', { yes: 'y', force: 'f', physicalextentsize: 's' }), [name, ...paths] = opts.rest;
  if (!name || !paths.length) throw usage('vgcreate', 'VG_new PV ...');
  if (badName(name)) throw new Fail(`  New volume group name "${name}" is invalid.\n  Run \`vgcreate --help' for more information.\n`, 3);
  if (disks(m).groups.some(group => group.name === name)) throw new Fail(`  A volume group called ${name} already exists.\n`);
  if (m.fs.has(`/dev/${name}`)) throw new Fail(`  /dev/${name}: already exists in filesystem\n  New volume group name "${name}" is invalid.\n  Run \`vgcreate --help' for more information.\n`, 3);
  const extent = opts.has('s') ? sizeOf(opts.get('s')!, MiB) : 4 * MiB;
  if (!extent || Math.log2(extent) % 1 !== 0) throw new Fail(`  Physical extent size must be a power of 2.\n`, 3);
  const taken = await gather(ctx, paths, opts.has('y'), name);
  const group: Group = { name, uuid: lvmId(m), extent, seq: 1, pvs: [], lvs: [] };
  for (const block of taken) addTo(ctx, group, block);
  disks(m).groups.push(group);
  ctx.out(`  Volume group "${name}" successfully created\n`);
  return 0;
}
// The devices for a group: those that are no physical volumes yet are made ones on the way.
async function gather(ctx: Ctx, paths: string[], yes: boolean, name: string): Promise<Block[]> {
  const out: Block[] = [];
  for (const path of paths) {
    const block = device(ctx, path), other = groupOf(ctx, block.key);
    if (other) throw new Fail(`  Physical volume '${path}' is already in volume group '${other.name}'\n  Unable to add physical volume '${path}' to volume group '${name}'\n  ${path}: physical volume not initialized.\n`);
    out.push(contentOf(ctx.m, block)?.type === 'LVM2_member' ? block : await initialize(ctx, path, yes));
  }
  return out;
}
async function vgextend(ctx: Ctx, args: string[]): Promise<number> {
  const opts = options(ctx, args, 'yf', { yes: 'y' }), [name, ...paths] = opts.rest;
  if (!name || !paths.length) throw usage('vgextend', 'VG PV ...');
  const group = disks(ctx.m).groups.find(entry => entry.name === name), taken = await gather(ctx, paths, opts.has('y'), name);
  if (!group) throw missing(name);
  for (const block of taken) addTo(ctx, group, block);
  group.seq++;
  ctx.out(`  Volume group "${name}" successfully extended\n`);
  return 0;
}
function vgreduce(ctx: Ctx, args: string[]): number {
  const opts = options(ctx, args, 'a', { all: 'a' }), [name, ...paths] = opts.rest;
  if (!name || (!paths.length && !opts.has('a'))) throw usage('vgreduce', 'VG PV ...');
  const group = theGroup(ctx, name);
  let status = 0;
  for (const path of opts.has('a') ? group.pvs.map(pv => pathOf(ctx, pv.key)) : paths) {
    const block = device(ctx, path);
    if (!group.pvs.some(pv => pv.key === block.key)) { ctx.err(`  Physical Volume "${path}" not found in Volume Group "${name}"\n`); status = 5; continue; }
    if (group.lvs.some(lv => lv.segments.some(s => s.pv === block.key))) { ctx.err(`  Physical volume "${path}" still in use\n`); status = 5; continue; }
    if (group.pvs.length === 1) { ctx.err(`  Can't remove final physical volume "${path}" from volume group "${name}"\n`); status = 5; continue; }
    group.pvs = group.pvs.filter(pv => pv.key !== block.key); group.seq++;
    ctx.out(`  Removed "${path}" from volume group "${name}"\n`);
  }
  return status;
}
async function vgremove(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx, opts = options(ctx, args, 'yf', { yes: 'y', force: 'f' });
  if (!opts.rest.length) throw usage('vgremove', 'VG ...');
  for (const name of opts.rest) {
    const group = theGroup(ctx, name), sure = opts.has('y') || opts.has('f');
    if (group.lvs.length && !await confirm(ctx, `Do you really want to remove volume group "${name}" containing ${group.lvs.length} logical volumes?`, sure)) throw new Fail(`  Volume group "${name}" not removed\n`);
    for (const volume of [...group.lvs]) await removeVolume(ctx, group, volume, sure);
    disks(m).groups = disks(m).groups.filter(other => other !== group);
    syncDevices(m);
    ctx.out(`  Volume group "${name}" successfully removed\n`);
  }
  return 0;
}
function vgrename(ctx: Ctx, args: string[]): number {
  const [from, to] = args;
  if (!from || !to) throw usage('vgrename', '');
  const group = theGroup(ctx, from);
  if (disks(ctx.m).groups.some(other => other.name === to)) throw new Fail(`  New volume group "${to}" already exists\n`);
  if (badName(to)) throw new Fail(`  New volume group name "${to}" is invalid.\n`);
  group.name = to; group.seq++; syncDevices(ctx.m); rename(ctx);
  ctx.out(`  Volume group "${from}" successfully renamed to "${to}"\n`);
  return 0;
}
// A mounted volume keeps its place under its new name.
function rename(ctx: Ctx) { for (const mount of disks(ctx.m).mounts) if (mount.key?.startsWith('lv:')) mount.source = blockOf(ctx.m, mount.key)?.path ?? mount.source; }
function change(ctx: Ctx, args: string[]): number {
  const { m } = ctx, opts = options(ctx, args, 'a:', { activate: 'a' }), volumes_ = ctx.name === 'lvchange', wanted = opts.get('a');
  if (wanted === undefined || !/^(a?y|n)$/.test(wanted)) throw usage(ctx.name, '');
  const list = volumes(ctx, opts.rest);
  let status = 0;
  for (const lv of list) {
    if (wanted === 'n' && opened(lv)) { ctx.err(`  Logical volume ${lv.group.name}/${lv.volume.name} in use.\n`); status = 5; continue; }
    lv.volume.active = wanted !== 'n';
  }
  syncDevices(m);
  if (!volumes_) for (const group of groupsNamed(ctx, opts.rest)) { if (status) ctx.err(`  Can't deactivate volume group "${group.name}" with ${group.lvs.filter(volume => opened({ ctx, group, volume })).length} open logical volume(s)\n`); else ctx.out(`  ${group.lvs.filter(volume => volume.active).length} logical volume(s) in volume group "${group.name}" now active\n`); }
  return status;
}

// Logical volumes
// Free extents, from the first physical volume on (or from those named).
function allocate(group: Group, count: number, only?: string[], after?: Volume): Volume['segments'] {
  const out: Volume['segments'] = [];
  const take = (pv: string, from: number, to: number) => { const n = Math.min(count, to - from); if (n > 0) { out.push({ pv, start: from, count: n }); count -= n; } };
  // An extended volume grows on from its end when it can.
  const last = after?.segments.at(-1), order = [...group.pvs].sort((a, b) => Number(b.key === last?.pv) - Number(a.key === last?.pv));
  for (const pv of order) {
    if (only && !only.includes(pv.key)) continue;
    const used = group.lvs.flatMap(lv => lv.segments).filter(s => s.pv === pv.key).sort((a, b) => a.start - b.start), holes: [number, number][] = [];
    let at = 0;
    for (const s of used) { if (s.start > at) holes.push([at, s.start]); at = Math.max(at, s.start + s.count); }
    holes.push([at, pv.extents]);
    if (last?.pv === pv.key) holes.sort((a, b) => Number(b[0] === last.start + last.count) - Number(a[0] === last.start + last.count));
    for (const [from, to] of holes) take(pv.key, from, to);
  }
  return out;
}
function join(segments: Volume['segments']): Volume['segments'] { const out: Volume['segments'] = []; for (const s of segments) { const last = out.at(-1); if (last && last.pv === s.pv && last.start + last.count === s.start) last.count += s.count; else out.push({ ...s }); } return out; }
// How many extents -L or -l asks for. `sign` when it is relative.
function wanted(ctx: Ctx, group: Group, opts: { get(key: string): string | undefined }, volume?: Volume, only?: string[]): { extents: number; sign: string } | null {
  const bytes = opts.get('L'), extents = opts.get('l');
  if (bytes !== undefined) {
    const m = /^([+-]?)(\d+(?:\.\d+)?)([a-zA-Z]*)$/.exec(bytes), n = m && sizeOf(m[2] + m[3].replace(/i?b$/i, ''), MiB);
    if (!m || !n) throw new Fail(`  ${/^[+-]?\d/.test(bytes) ? "Can't parse size argument." : 'Size requires number argument.'}\n  Invalid argument for --size: ${bytes}\n  Error during parsing of command line.\n`, 3);
    const count = Math.ceil(n / group.extent);
    if (count * group.extent !== n) ctx.out(volume ? `  Rounding size to boundary between physical extents: ${size(count * group.extent, true)}.\n` : `  Rounding up size to full physical extent ${size(count * group.extent, true)}\n`);
    return { extents: count, sign: m[1] };
  }
  if (extents === undefined) return null;
  const m = /^([+-]?)(\d+)(?:%(FREE|VG|PVS|LV))?$/i.exec(extents);
  if (!m) throw new Fail(`  Invalid argument for --extents: ${extents}\n  Error during parsing of command line.\n`, 3);
  const n = Number(m[2]), kind = m[3]?.toUpperCase();
  if (!kind) return { extents: n, sign: m[1] };
  const free = group.pvs.filter(pv => !only || only.includes(pv.key)).reduce((sum, pv) => sum + freeOf(group, pv.key), 0), base = kind === 'FREE' ? free : kind === 'LV' ? volume?.extents ?? 0 : total(group);
  let count = Math.floor(base * n / 100);
  if (!volume && count > free) { ctx.out(`  Reducing ${n}%${kind} to remaining free space ${size(free * group.extent, true)} in VG.\n`); count = free; }
  return { extents: count, sign: m[1] };
}
async function lvcreate(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx, opts = options(ctx, args, 'L:l:n:yW:Z:', { size: 'L', extents: 'l', name: 'n', yes: 'y' }), [name, ...paths] = opts.rest;
  if (!name || (!opts.has('L') && !opts.has('l'))) throw usage('lvcreate', '');
  const only = paths.length ? paths.map(path => device(ctx, path).key) : undefined, label = opts.get('n')?.replace(/^.*\//, '');
  if (label !== undefined && badName(label)) throw new Fail(`  Logical volume name "${label}" is invalid.\n  Run \`lvcreate --help' for more information.\n`, 3);
  // A size that cannot be read is told before the group is looked for.
  if (opts.has('L') && !/^\d/.test(opts.get('L')!)) wanted(ctx, { extent: 4 * MiB } as Group, opts);
  const group = theGroup(ctx, name);
  const { extents } = wanted(ctx, group, opts, undefined, only)!;
  if (label && group.lvs.some(volume => volume.name === label)) throw new Fail(`  Logical Volume "${label}" already exists in volume group "${group.name}"\n`);
  if (!extents) throw new Fail(`  Calculated size of logical volume is 0 extents. Needs to be larger.\n`);
  if (extents > freeOf(group)) throw new Fail(`  Volume group "${group.name}" has insufficient free space (${freeOf(group)} extents): ${extents} required.\n`);
  const segments = allocate(group, extents, only);
  if (segments.reduce((n, s) => n + s.count, 0) < extents) throw new Fail(`  Insufficient suitable allocatable extents for logical volume ${label ?? 'lvol0'}: ${extents} more required\n`);
  let n = 0;
  while (group.lvs.some(volume => volume.name === `lvol${n}`)) n++;
  let minor = 0;
  while (disks(m).groups.some(other => other.lvs.some(volume => volume.minor === minor))) minor++;
  const volume: Volume = { name: label ?? `lvol${n}`, uuid: lvmId(m), extents, segments: join(segments), minor, made: m.now(), active: true };
  group.lvs.push(volume); group.seq++;
  syncDevices(m);
  ctx.out(`  Logical volume "${volume.name}" created.\n`);
  return 0;
}
async function lvresize(ctx: Ctx, args: string[]): Promise<number> {
  const { m, name } = ctx, opts = options(ctx, args, 'L:l:ryfn', { size: 'L', extents: 'l', resizefs: 'r', yes: 'y', force: 'f' }), [path, ...paths] = opts.rest;
  if (!opts.has('L') && !opts.has('l')) throw usage(name, '');
  if (!path) throw new Fail(`  No command with matching syntax recognised.  Run '${name} --help' for more information.\n  Nearest similar command has syntax:\n  ${name} -L|--size [${name === 'lvreduce' ? '-' : '+'}]Size[m|UNIT] LV\n  ${name === 'lvreduce' ? 'Reduce the size of an LV' : 'Extend an LV by a specified size'}.\n\n`, 3);
  if (opts.has('L') && !/^[+-]?\d+(\.\d+)?([bskmgtpe](i?b)?)?$/i.test(opts.get('L')!)) wanted(ctx, { extent: 4 * MiB } as Group, opts);
  const { group, volume } = theVolume(ctx, path), only = paths.length ? paths.map(p => device(ctx, p).key) : undefined, have = volume.extents;
  const { extents, sign } = wanted(ctx, group, opts, volume, only)!, to = sign === '+' ? have + extents : sign === '-' ? have - extents : extents;
  const s = (n: number) => `${size(n * group.extent, true)} (${n} extents)`;
  if (to === have) throw new Fail(`  New size (${to} extents) matches existing size (${have} extents).\n`);
  if (name === 'lvextend' && to < have) throw new Fail(`  New size given (${to} extents) not larger than existing size (${have} extents)\n`);
  if (name === 'lvreduce' && to > have) throw new Fail(`  New size given (${to} extents) not less than existing size (${have} extents)\n`);
  if (to <= 0) throw new Fail(`  Unable to reduce ${have} extents by ${extents} extents\n`);
  if (to > have && to - have > freeOf(group)) throw new Fail(`  Insufficient free space: ${to - have} extents needed, but only ${freeOf(group)} available\n`);
  const content = contentOf(m, `lv:${volume.uuid}`), mount = disks(m).mounts.find(entry => entry.key === `lv:${volume.uuid}`), dev = `/dev/mapper/${mapperName(group.name, volume.name)}`;
  if (to < have) {
    if (opts.has('r') && content?.type === 'xfs') throw new Fail(`  fsadm: Xfs filesystem shrinking is unsupported.\n  fsadm failed: 1\n  Filesystem resize failed.\n`);
    if (opts.has('r') && content?.type.startsWith('ext')) {
      if (mount) throw new Fail(`Do you want to unmount "${mount.target}" ? [Y|n] n\n  fsadm: Cannot proceed with mounted filesystem "${mount.target}".\n  fsadm failed: 1\n  Filesystem resize failed.\n`);
      content.checkedAt = m.now();
      const status = growExt({ ...ctx, name: 'resize2fs' }, dev, Math.floor(to * group.extent / 4096));
      if (status) throw new Fail('  fsadm failed: 1\n  Filesystem resize failed.\n');
    } else {
      ctx.err(`  WARNING: Reducing active${mount ? ' and open' : ''} logical volume to ${size(to * group.extent, true)}.\n  THIS MAY DESTROY YOUR DATA (filesystem etc.)\n`);
      if (!await confirm(ctx, `Do you really want to reduce ${group.name}/${volume.name}?`, opts.has('y') || opts.has('f'))) throw new Fail(`  Logical volume ${group.name}/${volume.name} NOT reduced.\n`);
    }
    let left = to;
    volume.segments = volume.segments.flatMap(entry => { const count = Math.min(left, entry.count); left -= count; return count ? [{ ...entry, count }] : []; });
  } else volume.segments = join([...volume.segments, ...allocate(group, to - have, only, volume)]);
  volume.extents = to; group.seq++;
  syncDevices(m);
  ctx.out(`  Size of logical volume ${group.name}/${volume.name} changed from ${s(have)} to ${s(to)}.\n  Logical volume ${group.name}/${volume.name} successfully resized.\n`);
  if (!opts.has('r') || to < have) return 0;
  if (content?.type.startsWith('ext')) { content.checkedAt = Math.max(content.checkedAt ?? 0, m.now()); return growExt({ ...ctx, name: 'resize2fs' }, dev); }
  if (content?.type === 'xfs') { if (!mount) { ctx.err('  fsadm: XFS は、マウントしてから広げます（練習用の環境では自動でマウントしません）\n'); return 5; } return growXfs(ctx, dev); }
  ctx.err('  fsadm failed: 3\n  Filesystem resize failed.\n');
  return 5;
}
async function removeVolume(ctx: Ctx, group: Group, volume: Volume, yes: boolean): Promise<void> {
  const { m } = ctx;
  if (opened({ ctx, group, volume })) throw new Fail(`  Logical volume ${group.name}/${volume.name} ${disks(m).mounts.some(mount => mount.key === `lv:${volume.uuid}`) ? 'contains a filesystem in use.' : 'is used by another device.'}\n`);
  if (volume.active && !await confirm(ctx, `Do you really want to remove active logical volume ${group.name}/${volume.name}?`, yes)) throw new Fail(`  Logical volume ${group.name}/${volume.name} not removed.\n`);
  wipe(m, `lv:${volume.uuid}`);
  group.lvs = group.lvs.filter(other => other !== volume); group.seq++;
  syncDevices(m);
  ctx.out(`  Logical volume "${volume.name}" successfully removed.\n`);
}
async function lvremove(ctx: Ctx, args: string[]): Promise<number> {
  const opts = options(ctx, args, 'yf', { yes: 'y', force: 'f' });
  if (!opts.rest.length) throw usage('lvremove', 'VG|LV|Tag|Select ...');
  for (const { group, volume } of volumes(ctx, opts.rest, true)) await removeVolume(ctx, group, volume, opts.has('y') || opts.has('f'));
  return 0;
}
function lvrename(ctx: Ctx, args: string[]): number {
  const [a, b, c] = args;
  if (!a || !b) throw usage('lvrename', '');
  const { group, volume } = theVolume(ctx, c ? `${a}/${b.replace(/^.*\//, '')}` : a, { quiet: true }), to = (c ?? b).replace(/^.*\//, ''), from = volume.name;
  if (group.lvs.some(other => other.name === to)) throw new Fail(`  Logical Volume "${to}" already exists in volume group "${group.name}"\n`);
  if (badName(to)) throw new Fail(`  Logical volume name "${to}" is invalid.\n`);
  volume.name = to; group.seq++; syncDevices(ctx.m); rename(ctx);
  ctx.out(`  Renamed "${from}" to "${to}" in volume group "${group.name}"\n`);
  return 0;
}
// Moves what is on one physical volume to the others of its group.
function pvmove(ctx: Ctx, args: string[]): number {
  const [path, to] = args;
  if (!path) throw usage('pvmove', 'PV');
  const block = device(ctx, path), group = groupOf(ctx, block.key);
  if (!group) throw new Fail(`  Failed to find physical volume "${path}".\n`);
  const target = to ? device(ctx, to).key : undefined, others = group.pvs.filter(pv => pv.key !== block.key && (!target || pv.key === target)).map(pv => pv.key), moving = group.lvs.flatMap(lv => lv.segments).filter(s => s.pv === block.key).reduce((n, s) => n + s.count, 0);
  if (!moving) throw new Fail(`  No data to move for ${group.name}.\n`);
  if (moving > others.reduce((n, key) => n + freeOf(group, key), 0)) throw new Fail(`  Insufficient free space: ${moving} extents needed, but only ${others.reduce((n, key) => n + freeOf(group, key), 0)} available\n  Unable to allocate mirror extents for ${group.name}/pvmove0.\n  Failed to convert pvmove LV to mirrored.\n`);
  for (const lv of group.lvs) for (let i = 0; i < lv.segments.length; i++) if (lv.segments[i].pv === block.key) { const fresh = allocate(group, lv.segments[i].count, others); lv.segments.splice(i, 1, ...fresh); i += fresh.length - 1; }
  group.seq++;
  ctx.out(`  ${path}: Moved: 0.39%\n  ${path}: Moved: 100.00%\n`);
  return 0;
}
function pvresize(ctx: Ctx, args: string[]): number {
  if (!args.length) throw usage('pvresize', 'PV ...');
  let changed = 0;
  for (const path of args) {
    const block = device(ctx, path), content = contentOf(ctx.m, block), pv = groupOf(ctx, block.key)?.pvs.find(entry => entry.key === block.key), group = groupOf(ctx, block.key);
    if (content?.type !== 'LVM2_member') { ctx.err(`  Failed to find physical volume "${path}".\n`); continue; }
    if (pv && group) pv.extents = Math.max(pv.extents - freeOf(group, block.key), Math.floor((block.bytes - MiB) / group.extent));
    ctx.out(`  Physical volume "${path}" changed\n`); changed++;
  }
  ctx.out(`  ${changed} physical volume(s) resized or updated / 0 physical volume(s) not resized\n`);
  return changed ? 0 : 5;
}

sbin('pvs', 'vgs', 'lvs', 'pvcreate', 'vgcreate', 'lvcreate', 'pvremove', 'vgremove', 'lvremove', 'vgextend', 'vgreduce', 'lvextend', 'lvreduce', 'lvresize', 'pvdisplay', 'vgdisplay', 'lvdisplay', 'pvscan', 'vgscan', 'lvscan', 'vgchange', 'lvchange', 'vgrename', 'lvrename', 'pvmove', 'pvresize');
programs({
  pvs: guard((ctx, args) => report(ctx, args, PV, ['pv_name', 'vg_name', 'pv_fmt', 'pv_attr', 'pv_size', 'pv_free'], rest => chosen(ctx, rest))),
  vgs: guard((ctx, args) => report(ctx, args, VG, ['vg_name', 'pv_count', 'lv_count', 'snap_count', 'vg_attr', 'vg_size', 'vg_free'], rest => groupsNamed(ctx, rest))),
  lvs: guard((ctx, args) => report(ctx, args, LV, ['lv_name', 'vg_name', 'lv_attr', 'lv_size', 'pool_lv', 'origin', 'data_percent', 'metadata_percent', 'move_pv', 'mirror_log', 'copy_percent', 'convert_lv'], rest => volumes(ctx, rest))),
  pvcreate: guard(pvcreate), pvremove: guard(pvremove), pvdisplay: guard(pvdisplay), pvscan: guard(scan), pvmove: guard(pvmove), pvresize: guard(pvresize),
  vgcreate: guard(vgcreate), vgextend: guard(vgextend), vgreduce: guard(vgreduce), vgremove: guard(vgremove), vgrename: guard(vgrename), vgdisplay: guard(vgdisplay), vgscan: guard(scan), vgchange: guard(change),
  lvcreate: guard(lvcreate), lvextend: guard(lvresize), lvreduce: guard(lvresize), lvresize: guard(lvresize), lvremove: guard(lvremove), lvrename: guard(lvrename), lvdisplay: guard(lvdisplay), lvscan: guard(scan), lvchange: guard(change),
});
