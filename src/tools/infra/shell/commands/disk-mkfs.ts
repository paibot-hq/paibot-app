// Making, checking and resizing file systems, and naming what is on each device: mkfs.*, tune2fs, fsck, resize2fs, blkid, wipefs.
import { programs, quoted, type Ctx } from '../shell.ts';
import { FsError } from '../vfs.ts';
import { sbin } from '../world.ts';
import { formatDate } from '../zone.ts';
import { absent, blockAt, blocks, contentOf, disks, format, geometry, GiB, human, isRoot, MiB, options, partUuid, sizeOf, space, syncDevices, table, use, wipe, xfsLog, type Block, type Content, type FsType } from './disk-lib.ts';
import { ask } from './disk-part.ts';

const E2 = (ctx: Ctx) => ctx.m.distro === 'ubuntu' ? '1.47.0 (5-Feb-2023)' : '1.46.5 (30-Dec-2021)';
const date = (ctx: Ctx, ms: number) => formatDate(ctx.m, ctx.sh, ms, '%a %b %e %H:%M:%S %Y');
const ext = (type?: string) => type?.startsWith('ext') ?? false;
export const fsVersion = (content: Content) => content.type === 'vfat' ? 'FAT32' : content.type === 'swap' ? '1' : ext(content.type) ? '1.0' : content.type === 'exfat' ? '1.0' : content.type === 'LVM2_member' ? 'LVM2 001' : content.type === 'iso9660' ? 'Joliet Extension' : '';

type Found = { block: Block; writable: boolean };
function look(ctx: Ctx, path: string): Found | string {
  try {
    const { node } = ctx.m.fs.resolve(path, ctx.sh.cred, ctx.sh.cwd);
    if (node.type === 'd') return 'Is a directory';
    const block = blockAt(ctx.m, path, ctx.sh);
    if (!ctx.m.fs.can(node, 4, ctx.sh.cred)) return 'Permission denied';
    return block ? { block, writable: ctx.m.fs.can(node, 2, ctx.sh.cred) } : 'Inappropriate ioctl for device';
  } catch (error) { if (error instanceof FsError) return error.message; throw error; }
}
// Where it was last mounted, noted only once a file on it was opened: "/mnt on ".
const lastOn = ({ m }: Ctx, content: Content) => content.mountedOn && (m.fs.nodes.get(content.root)?.entries?.size ?? 0) > 1 ? `${content.mountedOn} on ` : '';
const labelled = (content: Content) => `${content.type} file system${content.label ? ` labelled '${content.label}'` : ''}`;

const EXT_USAGE = (name: string) => `Usage: ${name} [-c|-l filename] [-b block-size] [-C cluster-size]
	[-i bytes-per-inode] [-I inode-size] [-J journal-options]
	[-G flex-group-size] [-N number-of-inodes] [-d root-directory]
	[-m reserved-blocks-percentage] [-o creator-os]
	[-g blocks-per-group] [-L volume-label] [-M last-mounted-directory]
	[-O feature[,...]] [-r fs-revision] [-E extended-option[,...]]
	[-t fs-type] [-T usage-type ] [-U UUID] [-e errors_behavior][-z undo_file]
	[-jnqvDFSV] device [blocks-count]
`;
async function mke2fs(ctx: Ctx, args: string[], named?: FsType): Promise<number> {
  const { m } = ctx, opts = options(ctx, args, 't:L:m:b:U:N:jnqvF', {});
  const type = (opts.get('t') ?? named ?? (opts.has('j') ? 'ext3' : 'ext2')) as FsType, quiet = opts.has('q');
  if (!opts.rest.length) { ctx.err(EXT_USAGE(ctx.name)); return 1; }
  if (!ext(type)) { ctx.err(`\nYour mke2fs.conf file does not define the ${type} filesystem type.\nAborting...\n`); return 1; }
  const label = opts.get('L') ?? '', size = opts.get('b');
  if (size && size !== '4096') throw absent(ctx.name, `-b ${size}（練習用では 4096 だけ）`);
  const [path, count] = opts.rest;
  if (!quiet) ctx.err(`mke2fs ${E2(ctx)}\n`);
  if (label.length > 16) ctx.err(`Warning: label too long; will be truncated to '${label.slice(0, 16)}'\n\n`);
  const found = look(ctx, path);
  if (typeof found === 'string') { ctx.err(found === 'No such file or directory' ? `The file ${path} does not exist and no size was specified.\n` : found === 'Permission denied' ? `${ctx.name}: Permission denied while trying to determine filesystem size\n` : `${ctx.name}: ${found} while trying to determine filesystem size\n`); return 1; }
  const { block } = found, old = contentOf(m, block), busy = use(m, block);
  if (!found.writable) { ctx.err(`${ctx.name}: Permission denied while trying to determine filesystem size\n`); return 1; }
  const tabled = block.kind === 'disk' && block.disk?.table;
  if ((tabled || old) && !busy) {
    ctx.out(tabled ? `Found a ${tabled.kind} partition table in ${path}\n` : `${path} contains a ${labelled(old!)}\n${ext(old!.type) ? old!.mountedAt ? `\tlast mounted on ${lastOn(ctx, old!)}${date(ctx, old!.mountedAt)}\n` : `\tcreated on ${date(ctx, old!.made)}\n` : ''}`);
    if (!opts.has('F') && !await proceed(ctx)) return 1;
  }
  if (busy) { ctx.err(busy === 'mount' ? `${path} is mounted; will not make a filesystem here!\n` : `${path} is apparently in use by the system; will not make a filesystem here!\n`); return 1; }
  let bytes = Math.floor(block.bytes / 4096) * 4096;
  if (count) { const n = sizeOf(count, 1024); if (n === null) { ctx.err(`${ctx.name}: invalid blocks '${count}' on device '${path}'\n`); return 1; } bytes = Math.floor(n / 4096) * 4096; }
  if (opts.has('N') && !/^\d+$/.test(opts.get('N')!)) { ctx.err(`${ctx.name}: bad num inodes - ${opts.get('N')}\n`); return 1; }
  const inodes = Number(opts.get('N') ?? 0) || undefined;
  if (inodes && inodes * 256 > bytes) { ctx.err(`${ctx.name}: inode_size (256) * inodes_count (${inodes}) too big for a\n\tfilesystem with ${bytes / 4096} blocks, specify higher inode_ratio (-i)\n\tor lower inode count (-N).\n\n`); return 1; }
  const content = opts.has('n') ? null : (block.disk?.table && block.kind === 'disk' && (block.disk.table = null, block.disk.kernel = []), format(m, block.key, type, bytes, { label: label.slice(0, 16), uuid: opts.get('U'), reserved: Number(opts.get('m') ?? 5), inodes }));
  const g = geometry(bytes, type === 'ext2' ? 0 : undefined, type, inodes);
  if (type !== 'ext2' && !g.journal) ctx.err('\nFilesystem too small for a journal\n');
  syncDevices(m);
  if (quiet) return 0;
  const listed = g.backups.filter(n => n > 0).map(n => String(n * 32768)), done = `done${' '.repeat(28)}\n`;
  let lines = '\t';
  for (const [i, n] of listed.entries()) { if (lines.split('\n').at(-1)!.length + n.length > 73) lines += '\n\t'; lines += `${n}${i < listed.length - 1 ? ', ' : ''}`; }
  ctx.out(`Creating filesystem with ${g.blocks} 4k blocks and ${g.inodes} inodes\n${listed.length || g.blocks > 32768 ? `Filesystem UUID: ${content?.uuid ?? opts.get('U') ?? '00000000-0000-0000-0000-000000000000'}\nSuperblock backups stored on blocks: \n${lines}\n` : ''}\n`);
  if (!content) return 0;
  ctx.out(`Allocating group tables: ${done}Writing inode tables: ${done}${g.journal ? `Creating journal (${g.journal} blocks): done\n` : ''}Writing superblocks and filesystem accounting information: done\n\n`);
  return 0;
}
async function proceed(ctx: Ctx): Promise<boolean> {
  if (!ctx.in.tty && !ctx.outTty) return true;
  return /^y/i.test((await ask(ctx, 'Proceed anyway? (y,N) ')) ?? '');
}

const XFS_USAGE = `Usage: mkfs.xfs
/* blocksize */		[-b size=num]
/* config file */	[-c options=xxx]
/* metadata */		[-m crc=0|1,finobt=0|1,uuid=xxx,rmapbt=0|1,reflink=0|1,
			    inobtcount=0|1,bigtime=0|1]
/* data subvol */	[-d agcount=n,agsize=n,file,name=xxx,size=num,
			    (sunit=value,swidth=value|su=num,sw=num|noalign),
			    sectsize=num
/* force overwrite */	[-f]
/* inode size */	[-i perblock=n|size=num,maxpct=n,attr=0|1|2,
			    projid32bit=0|1,sparse=0|1,nrext64=0|1]
/* no discard */	[-K]
/* log subvol */	[-l agnum=n,internal,size=num,logdev=xxx,version=n
			    sunit=value|su=num,sectsize=num,lazy-count=0|1]
/* label */		[-L label (maximum 12 characters)]
/* naming */		[-n size=num,version=2|ci,ftype=0|1]
/* no-op info only */	[-N]
/* prototype file */	[-p fname]
/* quiet */		[-q]
/* realtime subvol */	[-r extsize=num,size=num,rtdev=xxx]
/* sectorsize */	[-s size=num]
/* version */		[-V]
			devicename
<devicename> is required unless -d name=xxx is given.
<num> is xxx (bytes), xxxs (sectors), xxxb (fs blocks), xxxk (xxx KiB),
      xxxm (xxx MiB), xxxg (xxx GiB), xxxt (xxx TiB) or xxxp (xxx PiB).
<value> is xxx (512 byte blocks).
`;
export function xfsInfo(ctx: Ctx, path: string, content: Content, made = content.bytes): string {
  const n = Math.floor(content.bytes / 4096), size = Math.ceil(Math.floor(made / 4096) / 4), newer = ctx.m.distro === 'ubuntu';
  return `meta-data=${path.padEnd(22)} isize=512    agcount=${Math.ceil(n / size)}, agsize=${size} blks
         =                       sectsz=512   attr=2, projid32bit=1
         =                       crc=1        finobt=1, sparse=1, rmapbt=${newer ? 1 : 0}
         =                       reflink=1    bigtime=1 inobtcount=1 nrext64=0
data     =                       bsize=4096   blocks=${n}, imaxpct=25
         =                       sunit=0      swidth=0 blks
naming   =version 2              bsize=4096   ascii-ci=0, ftype=1
log      =internal log           bsize=4096   blocks=${xfsLog(made)}, version=2
         =                       sectsz=512   sunit=0 blks, lazy-count=1
realtime =none                   extsz=4096   blocks=0, rtextents=0
`;
}
function mkfsXfs(ctx: Ctx, args: string[]): number {
  const { m } = ctx, opts = options(ctx, args, 'fL:qKNd:'), [path] = opts.rest;
  if (!path) { ctx.err(`no device name given in argument list\n${XFS_USAGE}`); return 1; }
  const found = look(ctx, path), label = opts.get('L') ?? '';
  if (typeof found === 'string' || !found.writable) { ctx.err(`Error accessing specified device ${path}: ${typeof found === 'string' ? found : 'Permission denied'}\n${XFS_USAGE}`); return 1; }
  const { block } = found, old = contentOf(m, block);
  if (label.length > 12) { ctx.err(`Invalid value ${label} for -L option\n${XFS_USAGE}`); return 1; }
  if (use(m, block) === 'mount') { ctx.err(`mkfs.xfs: ${path} contains a mounted filesystem\n${XFS_USAGE}`); return 1; }
  if (use(m, block)) { ctx.err(`mkfs.xfs: cannot open ${path}: Device or resource busy\n`); return 1; }
  const table_ = block.kind === 'disk' && block.disk?.table;
  if ((old || table_) && !opts.has('f')) { ctx.err(table_ ? `mkfs.xfs: ${path} appears to contain a partition table (${table_.kind}).\nmkfs.xfs: Use the -f option to force overwrite.\n` : `mkfs.xfs: ${path} appears to contain an existing filesystem (${old!.type}).\nmkfs.xfs: Use the -f option to force overwrite.\n`); return 1; }
  const size = opts.get('d') === undefined ? null : /^size=(\S+)$/.exec(opts.get('d')!);
  if (opts.has('d') && !size) throw absent(ctx.name, `-d ${opts.get('d')}`);
  const bytes = size ? Math.min(block.bytes, sizeOf(size[1]) ?? 0) : block.bytes;
  if (bytes < 300 * MiB) { ctx.err(`Filesystem must be larger than 300MB.\n${XFS_USAGE}`); return 1; }
  if (table_) { block.disk!.table = null; block.disk!.kernel = []; }
  // agsize is a quarter, rounded down when the size does not divide evenly.
  const blocks_ = Math.floor(bytes / 4096), content = opts.has('N') ? { bytes } as Content : format(m, block.key, 'xfs', blocks_ * 4096, { label });
  syncDevices(m);
  if (!opts.has('q')) ctx.out(xfsInfo(ctx, path, content));
  return 0;
}
function mkfsFat(ctx: Ctx, args: string[]): number {
  const { m } = ctx, opts = options(ctx, args, 'F:n:Iv'), [path] = opts.rest;
  ctx.out('mkfs.fat 4.2 (2021-01-31)\n');
  if (!path) { ctx.err('No device specified.\nUsage: mkfs.fat [OPTIONS] TARGET [BLOCKS]\n'); return 1; }
  if (opts.has('F') && !['12', '16', '32'].includes(opts.get('F')!)) { ctx.err(`${ctx.name}: Bad FAT type : ${opts.get('F')}\n`); return 1; }
  const found = look(ctx, path);
  if (typeof found === 'string' || !found.writable) { ctx.err(`${ctx.name}: unable to open ${path}: ${typeof found === 'string' ? found : 'Permission denied'}\n`); return 1; }
  const { block } = found, label = opts.get('n') ?? '';
  if (use(m, block)) { ctx.err(use(m, block) === 'mount' ? `${ctx.name}: ${path} contains a mounted filesystem.\n` : `${ctx.name}: failed whilst writing reserved sector: Device or resource busy\n`); return 1; }
  if (block.kind === 'disk' && block.disk?.table && !opts.has('I')) { ctx.err(`${ctx.name}: Partitions or virtual mappings on device '${path}', not making filesystem (use -I to override)\n`); return 1; }
  if (label.length > 11) { ctx.err(`${ctx.name}: Label can be no longer than 11 characters\n`); return 1; }
  if (label !== label.toUpperCase()) ctx.err(`${ctx.name}: Warning: lowercase labels might not work properly on some systems\n`);
  if (block.disk && block.kind === 'disk') { block.disk.table = null; block.disk.kernel = []; }
  format(m, block.key, 'vfat', block.bytes, { label });
  syncDevices(m);
  return 0;
}
function mkfsExfat(ctx: Ctx, args: string[]): number {
  const { m } = ctx, opts = options(ctx, args, 'L:n:'), [path] = opts.rest;
  ctx.out(`exfatprogs version : ${m.distro === 'ubuntu' ? '1.2.2' : '1.2.4'}\n`);
  const found = path ? look(ctx, path) : 'No such file or directory';
  if (typeof found === 'string' || !found.writable) { ctx.err(`open failed : ${path ?? ''}, ${typeof found === 'string' ? found : 'Permission denied'}\n\nexFAT format fail!\n`); return 1; }
  if (use(m, found.block)) { ctx.err(`open failed : ${path}, Device or resource busy\n\nexFAT format fail!\n`); return 1; }
  format(m, found.block.key, 'exfat', found.block.bytes, { label: opts.get('L') ?? opts.get('n') ?? '' });
  syncDevices(m);
  ctx.out(`Creating exFAT filesystem(${path}, cluster size=${found.block.bytes > 32 * GiB ? 131072 : 32768})\n\nWriting volume boot record: done\nWriting backup volume boot record: done\nFat table creation: done\nAllocation bitmap creation: done\nUpcase table creation: done\nWriting root directory entry: done\nSynchronizing...\n\nexFAT format complete!\n`);
  return 0;
}
function mkfsBtrfs(ctx: Ctx, args: string[]): number {
  const { m } = ctx, opts = options(ctx, args, 'L:f'), [path] = opts.rest, two = (bytes: number) => bytes >= GiB ? `${(bytes / GiB).toFixed(2)}GiB` : `${(bytes / MiB).toFixed(2)}MiB`;
  ctx.out('btrfs-progs v6.6.3\nSee https://btrfs.readthedocs.io for more information.\n\n');
  if (!path) { ctx.err('ERROR: not enough arguments: 0 but at least 1 expected\n'); return 1; }
  const found = look(ctx, path);
  if (typeof found === 'string' || !found.writable) { ctx.err(`ERROR: cannot check mount status of ${path}: ${typeof found === 'string' ? found : 'Permission denied'}\n`); return 1; }
  const { block } = found, old = contentOf(m, block);
  if (use(m, block)) { ctx.err(`ERROR: ${path} is mounted\n`); return 1; }
  if (old && !opts.has('f')) { ctx.err(`ERROR: ${path} appears to contain an existing filesystem (${old.type})\nERROR: use the -f option to force overwrite of ${path}\n`); return 1; }
  if (block.bytes < 114294784) { ctx.err(`ERROR: '${path}' is too small to make a usable filesystem\nERROR: minimum size for each btrfs device is 114294784\n`); return 1; }
  const content = format(m, block.key, 'btrfs', block.bytes, { label: opts.get('L') });
  syncDevices(m);
  const meta = Math.max(32 * MiB, Math.min(256 * MiB, block.bytes / 20));
  ctx.out(`Label:              ${content.label || '(null)'}\nUUID:               ${content.uuid}\nNode size:          16384\nSector size:        4096\nFilesystem size:    ${two(block.bytes)}\nBlock group profiles:\n  Data:             single            8.00MiB\n  Metadata:         DUP ${two(meta).padStart(20)}\n  System:           DUP               8.00MiB\nSSD detected:       no\nZoned device:       no\nIncompat features:  extref, skinny-metadata, no-holes, free-space-tree\nRuntime features:   free-space-tree\nChecksum:           crc32c\nNumber of devices:  1\nDevices:\n   ID        SIZE  PATH     \n    1  ${two(block.bytes).padStart(10)}  ${path}\n\n`);
  return 0;
}
async function mkfs(ctx: Ctx, args: string[]): Promise<number> {
  let type = 'ext2', verbose = false;
  const rest: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '-t' || args[i] === '--type') type = args[++i] ?? ''; else if (/^-t./.test(args[i])) type = args[i].slice(2); else if (args[i].startsWith('--type=')) type = args[i].slice(7);
    else if (args[i] === '-V' || args[i] === '--verbose') verbose = true; else rest.push(args[i]);
  }
  if (!rest.length) { ctx.err("mkfs: no device specified\nTry 'mkfs --help' for more information.\n"); return 1; }
  if (verbose) ctx.out(`mkfs from util-linux ${ctx.m.distro === 'ubuntu' ? '2.39.3' : '2.37.4'}\nmkfs.${type} ${rest.map(quoted).join(' ')}\n`);
  if (!(type in MKFS)) { ctx.err(`mkfs: failed to execute mkfs.${type}: No such file or directory\n`); return 1; }
  return MKFS[type]({ ...ctx, name: `mkfs.${type}`, fail: (message, status = 1) => { ctx.err(`mkfs.${type}: ${message}\n`); return status; } }, rest);
}
const MKFS: Record<string, (ctx: Ctx, args: string[]) => number | Promise<number>> = {
  ext2: (ctx, args) => mke2fs(ctx, args, 'ext2'), ext3: (ctx, args) => mke2fs(ctx, args, 'ext3'), ext4: (ctx, args) => mke2fs(ctx, args, 'ext4'), xfs: mkfsXfs, vfat: mkfsFat, fat: mkfsFat, msdos: mkfsFat, exfat: mkfsExfat, btrfs: mkfsBtrfs,
};

// What tune2fs and its like say when there is no ext file system.
function extAt(ctx: Ctx, path: string, name = ctx.name): { block: Block; content: Content } | null {
  const found = look(ctx, path), content = typeof found === 'string' ? undefined : contentOf(ctx.m, found.block);
  if (typeof found === 'string') { ctx.err(`${name}: ${found} while trying to open ${path}\n${found === 'No such file or directory' || found === 'Permission denied' ? "Couldn't find valid filesystem superblock.\n" : ''}`); return null; }
  if (!content || !ext(content.type)) { ctx.err(`${name}: Bad magic number in super-block while trying to open ${path}\n${content ? `${path} contains a ${labelled(content)}\n` : ''}`); return null; }
  return { block: found.block, content };
}
function relabel(ctx: Ctx, content: Content, label: string) { content.label = label.slice(0, 16); if (label.length > 16) ctx.err(`Warning: label too long, truncating.\n`); syncDevices(ctx.m); }
function tune2fs(ctx: Ctx, args: string[]): number {
  const { m } = ctx, opts = options(ctx, args, 'lL:m:c:i:U:e:'), [path] = opts.rest;
  if (!path || !opts.list.length) { ctx.err(`tune2fs ${E2(ctx)}\nUsage: tune2fs [-c max_mounts_count] [-e errors_behavior] [-f] [-g group]\n\t[-i interval[d|m|w]] [-j] [-J journal_options] [-l]\n\t[-m reserved_blocks_percent] [-o [^]mount_options[,...]]\n\t[-r reserved_blocks_count] [-u user] [-C mount_count]\n\t[-L volume_label] [-M last_mounted_dir]\n\t[-O [^]feature[,...]] [-Q quota_options]\n\t[-E extended-option[,...]] [-T last_check_time] [-U UUID]\n\t[-I new_inode_size] [-z undo_file] device\n`); return 1; }
  ctx.out(`tune2fs ${E2(ctx)}\n`);
  const at = extAt(ctx, path);
  if (!at) return 1;
  const { content } = at, g = geometry(content.bytes, content.journal, content.type, content.inodes);
  for (const [key, value] of opts.list) {
    if (key !== 'l' && !isRoot(ctx)) { ctx.err(`tune2fs: Permission denied while trying to open ${path}\nCouldn't find valid filesystem superblock.\n`); return 1; }
    if (key === 'L') relabel(ctx, content, value);
    if (key === 'm') { const percent = Number(value); if (!(percent >= 0 && percent <= 50)) { ctx.err(`tune2fs: bad reserved blocks percent - ${value}\n`); return 1; } content.reserved = percent; ctx.out(`Setting reserved blocks percentage to ${percent}% (${Math.floor(g.blocks * percent / 100)} blocks)\n`); }
    if (key === 'c') { content.maxMounts = Number(value) || -1; ctx.out(`Setting maximal mount count to ${content.maxMounts}\n`); }
    if (key === 'i') { const interval = /^(\d+)([dwm]?)$/.exec(value); if (!interval) { ctx.err(`tune2fs: bad interval - ${value}\n`); return 1; } content.interval = Number(interval[1]) * ({ '': 86400, d: 86400, w: 604800, m: 2592000 } as Record<string, number>)[interval[2]]; ctx.out(`Setting interval between checks to ${content.interval} seconds\n`); }
    if (key === 'U') { if (!/^[0-9a-f-]{36}$/i.test(value) && value !== 'random') { ctx.err('tune2fs: Invalid UUID format\n'); return 1; } content.uuid = value === 'random' ? format(m, 'tmp', 'swap', 0).uuid : value.toLowerCase(); wipe(m, 'tmp'); syncDevices(m); }
    if (key === 'e') { if (!['continue', 'remount-ro', 'panic'].includes(value)) { ctx.err(`tune2fs: bad error behavior - ${value}\n`); return 1; } ctx.out(`Setting error behavior to ${({ continue: 1, 'remount-ro': 2, panic: 3 } as Record<string, number>)[value]}\n`); }
  }
  if (!opts.has('l')) return 0;
  const s = space(m, content.dev, content), rows: [string, string | number][] = [
    ['Filesystem volume name', content.label || '<none>'], ['Last mounted on', lastOn(ctx, content).slice(0, -4) || (content.base ? '/' : '<not available>')], ['Filesystem UUID', content.uuid], ['Filesystem magic number', '0xEF53'], ['Filesystem revision #', '1 (dynamic)'],
    ['Filesystem features', content.type === 'ext4' ? `has_journal ext_attr resize_inode dir_index ${m.distro === 'ubuntu' && content.base ? 'orphan_file ' : ''}filetype ${use(m, at.block) ? 'needs_recovery ' : ''}extent 64bit flex_bg sparse_super large_file huge_file dir_nlink extra_isize metadata_csum` : `${content.type === 'ext3' ? 'has_journal ' : ''}ext_attr resize_inode dir_index filetype ${use(m, at.block) && content.type === 'ext3' ? 'needs_recovery ' : ''}sparse_super large_file`],
    ['Filesystem flags', 'signed_directory_hash '], ['Default mount options', 'user_xattr acl'], ['Filesystem state', 'clean'], ['Errors behavior', 'Continue'], ['Filesystem OS type', 'Linux'],
    ['Inode count', g.inodes], ['Block count', g.blocks], ['Reserved block count', Math.floor(g.blocks * (content.reserved ?? 5) / 100)], ['Overhead clusters', g.overhead], ['Free blocks', Math.floor(s.free / 4)], ['Free inodes', g.inodes - s.iused],
    ['First block', 0], ['Block size', 4096], ['Fragment size', 4096], ...content.type === 'ext4' ? [['Group descriptor size', 64]] as [string, number][] : [], ['Reserved GDT blocks', g.reservedGdt], ['Blocks per group', 32768], ['Fragments per group', 32768], ['Inodes per group', g.perGroup], ['Inode blocks per group', g.perGroup / 16], ...content.type === 'ext4' ? [['Flex block group size', 16]] as [string, number][] : [],
    ['Filesystem created', date(ctx, content.made)], ['Last mount time', content.mountedAt ? date(ctx, content.mountedAt) : 'n/a'], ['Last write time', date(ctx, Math.max(content.writtenAt ?? 0, content.mountedAt ?? 0))], ['Mount count', content.mounts ?? 0], ['Maximum mount count', content.maxMounts ?? -1], ['Last checked', date(ctx, content.checkedAt ?? content.made)],
    ['Check interval', content.interval ? `${content.interval} (${content.interval % 2592000 === 0 ? `${content.interval / 2592000} month${content.interval > 2592000 ? 's' : ''}` : content.interval % 604800 === 0 ? `${content.interval / 604800} week${content.interval > 604800 ? 's' : ''}` : `${content.interval / 86400} day${content.interval > 86400 ? 's' : ''}`})` : '0 (<none>)'], ...content.interval ? [['Next check after', date(ctx, (content.checkedAt ?? content.made) + content.interval * 1000)]] as [string, string][] : [], ['Lifetime writes', content.base ? '19 GB' : '4137 kB'],
    ['Reserved blocks uid', '0 (user root)'], ['Reserved blocks gid', '0 (group root)'], ['First inode', 11], ['Inode size', ''], ['Required extra isize', 32], ['Desired extra isize', 32], ...content.type !== 'ext2' ? [['Journal inode', 8]] as [string, number][] : [], ['Default directory hash', 'half_md4'], ['Directory Hash Seed', `${content.uuid.slice(9, 13)}${content.uuid.slice(0, 4)}-${content.uuid.slice(14, 18)}-${content.uuid.slice(9, 13)}-${content.uuid.slice(19, 23)}-${content.uuid.slice(24).split('').reverse().join('')}`],
    ...content.type !== 'ext2' ? [['Journal backup', 'inode blocks']] as [string, string][] : [], ...content.type === 'ext4' ? [['Checksum type', 'crc32c'], ['Checksum', `0x${content.uuid.slice(0, 8)}`]] as [string, string][] : [],
  ];
  ctx.out(rows.map(([name, value]) => name === 'Inode size' ? 'Inode size:\t          256\n' : `${`${name}:`.padEnd(26)}${value}\n`).join(''));
  return 0;
}
function e2label(ctx: Ctx, args: string[]): number {
  const [path, label] = args;
  if (!path || args.length > 2) { ctx.err('Usage: e2label device [newlabel]\n'); return 1; }
  const at = extAt(ctx, path);
  if (!at) return 1;
  if (label === undefined) { ctx.out(`${at.content.label}\n`); return 0; }
  if (!isRoot(ctx)) { ctx.err(`e2label: Permission denied while trying to open ${path}\nCouldn't find valid filesystem superblock.\n`); return 1; }
  relabel(ctx, at.content, label);
  return 0;
}

// Checking
async function e2fsck(ctx: Ctx, args: string[], type?: string): Promise<number> {
  const { m } = ctx, opts = options(ctx, args, 'fypnvaC:'), [path] = opts.rest, name = type ? `fsck.${type}` : ctx.name;
  if (!path) { ctx.err(`Usage: ${name} [-panyrcdfktvDFV] [-b superblock] [-B blocksize]\n\t\t[-l|-L bad_blocks_file] [-C fd] [-j external_journal]\n\t\t[-E extended-options] [-z undo_file] device\n`); return 16; }
  if (!opts.has('p') && !opts.has('a')) ctx.err(`e2fsck ${E2(ctx)}\n`);
  const found = look(ctx, path), content = typeof found === 'string' ? undefined : contentOf(m, found.block);
  if (typeof found === 'string') { ctx.err(`${name}: ${found} while trying to open ${path}\n${found === 'No such file or directory' ? 'Possibly non-existent device?\n' : found === 'Permission denied' ? `You must have r/w access to the filesystem or be root\n` : ''}`); return 8; }
  if (use(m, found.block) === 'mount' && !opts.has('n')) { ctx.err(`${path} is mounted.\ne2fsck: Cannot continue, aborting.\n\n\n`); return 8; }
  if (!content || !ext(content.type)) {
    ctx.err(`ext2fs_open2: Bad magic number in super-block\n${name}: Superblock invalid, trying backup blocks...\n${name}: Bad magic number in super-block while trying to open ${path}\n\nThe superblock could not be read or does not describe a valid ext2/ext3/ext4\nfilesystem.  If the device is valid and it really contains an ext2/ext3/ext4\nfilesystem (and not swap or ufs or something else), then the superblock\nis corrupt, and you might try running e2fsck with an alternate superblock:\n    e2fsck -b 8193 <device>\n or\n    e2fsck -b 32768 <device>\n\n`);
    if (content) ctx.out(`${path} contains a ${labelled(content)}\n`); else if (typeof found !== 'string' && found.block.disk?.table && found.block.kind === 'disk') ctx.out(`Found a ${found.block.disk.table.kind} partition table in ${path}\n`);
    return 8;
  }
  const g = geometry(content.bytes, content.journal, content.type, content.inodes), s = space(m, content.dev, content), shown = content.label || path, used = g.blocks - Math.floor(s.free / 4);
  if (!opts.has('n')) content.checkedAt = m.now();
  if (!opts.has('f')) { ctx.out(`${shown}: clean, ${s.iused}/${g.inodes} files, ${used}/${g.blocks} blocks\n`); return 0; }
  content.mounts = 0;
  ctx.out(`Pass 1: Checking inodes, blocks, and sizes\nPass 2: Checking directory structure\nPass 3: Checking directory connectivity\nPass 4: Checking reference counts\nPass 5: Checking group summary information\n${shown}: ${s.iused}/${g.inodes} files (0.0% non-contiguous), ${used}/${g.blocks} blocks\n`);
  return 0;
}
async function fsck(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx, own: string[] = [], paths: string[] = [];
  let type = '', dry = false, all = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '-t') type = args[++i] ?? ''; else if (arg === '-N') dry = true; else if (arg === '-A') all = true; else if (/^-[TVMRC]$/.test(arg)) continue; else if (arg.startsWith('-')) own.push(arg); else paths.push(arg);
  }
  ctx.out(`fsck from util-linux ${m.distro === 'ubuntu' ? '2.39.3' : '2.37.4'}\n`);
  if (all || !paths.length) for (const line of m.text('/etc/fstab').split('\n')) { const f = line.trim().split(/\s+/); if (f[5] && Number(f[5]) > 0 && !f[0].startsWith('#')) paths.push(blocks(m).find(block => contentOf(m, block)?.uuid === f[0].replace(/^(UUID=|\/dev\/disk\/by-uuid\/)/, ''))?.path ?? f[0]); }
  let status = 0;
  for (const given of paths) {
    const tag = /^(UUID|LABEL)=(.*)$/.exec(given), path = tag ? blocks(m).find(block => { const c = contentOf(m, block); return tag[1] === 'UUID' ? c?.uuid === tag[2] : c?.label === tag[2]; })?.path ?? given : given;
    const found = look(ctx, path), kind = type || (typeof found === 'string' ? 'ext2' : contentOf(m, found.block)?.type ?? 'ext2');
    if (dry) { ctx.out(`[/usr/sbin/fsck.${kind} (1) -- ${path}] fsck.${kind} ${[...own, path].join(' ')} \n`); continue; }
    status |= await fsckAs(ctx, kind, [...own, path]);
  }
  return status;
}
async function fsckAs(ctx: Ctx, type: string, args: string[]): Promise<number> {
  const { m } = ctx;
  if (ext(type)) return e2fsck(ctx, args, type);
  if (type === 'xfs') { ctx.out('If you wish to check the consistency of an XFS filesystem or\nrepair a damaged filesystem, see xfs_repair(8).\n'); return 0; }
  if (type === 'btrfs') { ctx.out('If you wish to check the consistency of a BTRFS filesystem or\nrepair a damaged filesystem, see btrfs(8) subcommand \'check\'.\n'); return 0; }
  if (type === 'vfat') {
    const path = args.at(-1)!, found = look(ctx, path);
    ctx.out('fsck.fat 4.2 (2021-01-31)\n');
    if (typeof found === 'string') { ctx.err(`open: ${found}\n`); return 6; }
    const content = contentOf(m, found.block);
    if (content?.type !== 'vfat') { ctx.out('Logical sector size is zero.\n'); return 1; }
    const s = space(m, content.dev, content);
    ctx.out(`${path}: ${[...m.fs.nodes.values()].filter(node => node.dev === content.dev && node.type === 'f').length} files, ${Math.ceil(s.used / 4) + 1}/${s.total / 4} clusters\n`);
    return 0;
  }
  ctx.err(`fsck: fsck.${type} not found\nfsck: error 2 (No such file or directory) while executing fsck.${type} for ${args.at(-1)}\n`);
  return 8;
}
function xfsRepair(ctx: Ctx, args: string[]): number {
  const opts = options(ctx, args, 'nLv'), [path] = opts.rest;
  if (!path) { ctx.err('Usage: xfs_repair [options] device\n'); return 1; }
  const found = look(ctx, path);
  if (typeof found === 'string') { ctx.err(`${path}: ${found}\n${path}: ${found}\n\nfatal error -- couldn't initialize XFS library\n`); return 1; }
  const content = contentOf(ctx.m, found.block);
  if (use(ctx.m, found.block)) { ctx.err(`xfs_repair: ${path} contains a mounted and writable filesystem\n\nfatal error -- couldn't initialize XFS library\n`); return 1; }
  ctx.out('Phase 1 - find and verify superblock...\n');
  if (content?.type !== 'xfs') { ctx.out('bad primary superblock - bad magic number !!!\n\nattempting to find secondary superblock...\n................................Sorry, could not find valid secondary superblock\nExiting now.\n'); return 1; }
  const dry = opts.has('n');
  ctx.out(`Phase 2 - using internal log\n        - zero log...\n        - scan filesystem freespace and inode maps...\n        - found root inode chunk\nPhase 3 - for each AG...\n        - scan ${dry ? '(but don\'t clear)' : 'and clear'} agi unlinked lists...\n        - process known inodes and perform inode discovery...\n        - agno = 0\n        - agno = 1\n        - agno = 2\n        - agno = 3\n        - process newly discovered inodes...\nPhase 4 - check for duplicate blocks...\n        - setting up duplicate extent list...\n        - check for inodes claiming duplicate blocks...\n        - agno = 0\n        - agno = 1\n        - agno = 2\n        - agno = 3\n${dry ? 'No modify flag set, skipping phase 5\nPhase 6 - check inode connectivity...\n        - traversing filesystem ...\n        - traversal finished ...\n        - moving disconnected inodes to lost+found ...\nPhase 7 - verify link counts...\nNo modify flag set, skipping filesystem flush and exiting.\n' : 'Phase 5 - rebuild AG headers and trees...\n        - reset superblock...\nPhase 6 - check inode connectivity...\n        - resetting contents of realtime bitmap and summary inodes\n        - traversing filesystem ...\n        - traversal finished ...\n        - moving disconnected inodes to lost+found ...\nPhase 7 - verify and correct link counts...\ndone\n'}`);
  return 0;
}

// Growing
export function growExt(ctx: Ctx, path: string, wanted?: number): number {
  const { m } = ctx;
  ctx.err(`resize2fs ${E2(ctx)}\n`);
  const found = look(ctx, path);
  if (typeof found === 'string') { ctx.err(`open: ${found} while opening ${path}\n`); return 1; }
  const content = contentOf(m, found.block), mount = disks(m).mounts.find(entry => entry.key === found.block.key);
  if (!content || !ext(content.type)) { ctx.err(`resize2fs: Bad magic number in super-block while trying to open ${path}\nCouldn't find valid filesystem superblock.\n`); return 1; }
  if (!found.writable) { ctx.err(`open: Permission denied while opening ${path}\n`); return 1; }
  const have = Math.floor(content.bytes / 4096), room = Math.floor(found.block.bytes / 4096), to = wanted ?? room;
  if (to > room) { ctx.err(`The containing partition (or device) is only ${room} (4k) blocks.\nYou requested a new size of ${to} blocks.\n\n`); return 1; }
  if (to === have) { ctx.err(`The filesystem is already ${have} (4k) blocks long.  Nothing to do!\n\n`); return 0; }
  const s = space(m, content.dev, content), least = have - Math.floor(s.free / 4);
  if (mount) {
    ctx.out(`Filesystem at ${path} is mounted on ${mount.target}; on-line resizing required\n`);
    if (to < have) { ctx.err('resize2fs: On-line shrinking not supported\n'); return 1; }
    ctx.out(`old_desc_blocks = ${geometry(have * 4096).gdt}, new_desc_blocks = ${geometry(to * 4096).gdt}\n`);
  } else {
    if ((content.mountedAt ?? 0) > (content.checkedAt ?? 0)) { ctx.err(`Please run 'e2fsck -f ${path}' first.\n\n`); return 1; }
    if (to < least) { ctx.err(`resize2fs: New size smaller than minimum (${least})\n\n`); return 1; }
    ctx.out(`Resizing the filesystem on ${path} to ${to} (4k) blocks.\n`);
  }
  // Each new group brings as many inodes as the others have.
  if (content.inodes) { const g = geometry(have * 4096, content.journal, content.type, content.inodes); content.inodes = g.perGroup * Math.max(1, Math.ceil(to / 32768)); }
  content.bytes = to * 4096;
  ctx.out(`The filesystem on ${path} is now ${to} (4k) blocks long.\n\n`);
  return 0;
}
function resize2fs(ctx: Ctx, args: string[]): number {
  const opts = options(ctx, args, 'fpM'), [path, size] = opts.rest;
  if (!path) { ctx.err(`resize2fs ${E2(ctx)}\nUsage: resize2fs [-d debug_flags] [-f] [-F] [-M] [-P] [-p] device [-b|-s|new_size] [-S RAID-stride] [-z undo_file]\n\n`); return 1; }
  if (size !== undefined && sizeOf(size, 4096) === null) { ctx.err(`resize2fs ${E2(ctx)}\nresize2fs: Invalid new size: ${size}\n\n`); return 1; }
  if (opts.has('f')) { const found = look(ctx, path), content = typeof found === 'string' ? undefined : contentOf(ctx.m, found.block); if (content) content.checkedAt = ctx.m.now(); }
  return growExt(ctx, path, size === undefined ? undefined : Math.floor(sizeOf(size, 4096)! / 4096));
}
export function growXfs(ctx: Ctx, path: string): number {
  const { m } = ctx, at = path.replace(/(?<=.)\/+$/, ''), mount = disks(m).mounts.find(entry => entry.type === 'xfs' && (entry.target === at || entry.source === at || (m.fs.has(at)?.type === 'b' && blockAt(m, at)?.key === entry.key)));
  if (!mount?.key) { ctx.err(`xfs_growfs: ${path} is not a mounted XFS filesystem\n`); return 1; }
  if (!isRoot(ctx)) { ctx.err(`xfs_growfs: cannot open ${mount.source}: Permission denied\n`); return 1; }
  const content = disks(m).contents[mount.key], block = blocks(m).find(entry => entry.key === mount.key)!, have = Math.floor(content.bytes / 4096), to = Math.floor(block.bytes / 4096);
  ctx.out(xfsInfo(ctx, mount.source, content));
  if (to > have) { content.bytes = to * 4096; ctx.out(`data blocks changed from ${have} to ${to}\n`); }
  return 0;
}
function xfsInfoCommand(ctx: Ctx, args: string[]): number {
  const { m } = ctx, [path] = args;
  if (!path) { ctx.err('Usage: xfs_info [-V] [-t mtab] [mountpoint|device|file]\n'); return 2; }
  const mount = disks(m).mounts.find(entry => entry.target === path.replace(/(?<=.)\/+$/, '')), found = mount ? null : look(ctx, path), key = mount?.key ?? (found && typeof found !== 'string' ? found.block.key : ''), content = disks(m).contents[key];
  if (content?.type !== 'xfs') { ctx.err(found === null || typeof found !== 'string' ? `xfs_info: ${path} is not a valid XFS filesystem (unexpected SB magic number 0x00000000)\n` : `${path}: ${found}\n\nfatal error -- couldn't initialize XFS library\n`); return 1; }
  ctx.out(xfsInfo(ctx, mount?.source ?? path, content));
  return 0;
}

// Names
function facts(ctx: Ctx, block: Block): [string, string][] {
  const content = contentOf(ctx.m, block), t = block.disk?.table, out: [string, string][] = [];
  if (content) {
    if (content.label) { if (content.type === 'vfat') out.push(['LABEL_FATBOOT', content.label]); out.push(['LABEL', content.label]); }
    out.push(['UUID', content.uuid]);
    if (!['swap', 'LVM2_member', 'btrfs'].includes(content.type)) out.push(['BLOCK_SIZE', ext(content.type) ? '4096' : content.type === 'iso9660' ? '2048' : '512']);
    if (content.type === 'btrfs') out.push(['UUID_SUB', content.uuid.split('').reverse().join('').replace(/-/g, '').replace(/(.{8})(.{4})(.{4})(.{4})(.*)/, '$1-$2-$3-$4-$5')], ['BLOCK_SIZE', '4096']);
    out.push(['TYPE', content.type]);
  }
  if (block.part && t) { if (block.part.name) out.push(['PARTLABEL', block.part.name]); out.push(['PARTUUID', partUuid(t, block.part)]); }
  if (block.kind === 'disk' && t) out.push(['PTUUID', t.kind === 'gpt' ? t.id.toLowerCase() : t.id.slice(2)], ['PTTYPE', t.kind]);
  return out;
}
function blkid(ctx: Ctx, args: string[]): number {
  const { m } = ctx, opts = options(ctx, args, 's:o:L:U:t:pc:gkl', { label: 'L', uuid: 'U', probe: 'p', output: 'o', 'match-tag': 's', 'match-token': 't' });
  const tag = opts.get('L') !== undefined ? ['LABEL', opts.get('L')!] : opts.get('U') !== undefined ? ['UUID', opts.get('U')!] : null;
  if (tag) { const hit = blocks(m).find(block => facts(ctx, block).some(([k, v]) => k === tag[0] && v === tag[1])); if (!hit) return 2; ctx.out(`${hit.path}\n`); return 0; }
  const list: Block[] = [];
  if (opts.rest.length) for (const path of opts.rest) { const found = look(ctx, path); if (typeof found !== 'string') list.push({ ...found.block, path }); else if (opts.has('p')) ctx.err(`blkid: error: ${path}: ${found}\n`); }
  else list.push(...blocks(m).filter(block => !(block.kind === 'disk' && block.disk?.kernel.length)));
  const only_ = opts.all('s'), form = opts.get('o') ?? 'full', token = opts.get('t')?.split('=');
  let shown = 0;
  for (const block of list) {
    let all = facts(ctx, block);
    if (token && !all.some(([k, v]) => k === token[0] && v === (token[1] ?? '').replace(/"/g, ''))) continue;
    if (!all.length) continue;
    shown++;
    if (only_.length) all = all.filter(([k]) => only_.includes(k));
    if (!all.length) continue;
    if (form === 'export') ctx.out(`${shown > 1 ? '\n' : ''}DEVNAME=${block.path}\n${all.map(([k, v]) => `${k}=${v}\n`).join('')}`);
    else if (form === 'value') ctx.out(all.map(([, v]) => `${v}\n`).join(''));
    else if (form === 'device') ctx.out(`${block.path}\n`);
    else if (form === 'full') ctx.out(`${block.path}: ${all.map(([k, v]) => `${k}="${v}"`).join(' ')}\n`);
    else { ctx.err(`blkid: unsupported output format ${form}\n`); return 4; }
  }
  return shown ? 0 : 2;
}
const MAGIC: Record<string, [number, string]> = { ext2: [1080, '53 ef'], ext3: [1080, '53 ef'], ext4: [1080, '53 ef'], xfs: [0, '58 46 53 42'], vfat: [82, '46 41 54 33 32 20 20 20'], exfat: [3, '45 58 46 41 54 20 20 20'], btrfs: [65600, '5f 42 48 52 66 53 5f 4d'], swap: [4086, '53 57 41 50 53 50 41 43 45 32'], LVM2_member: [536, '4c 56 4d 32 20 30 30 31'], iso9660: [32769, '43 44 30 30 31'] };
export const signatureOffset = (type: string) => MAGIC[type]?.[0] ?? 0;
function wipefs(ctx: Ctx, args: string[]): number {
  const { m } = ctx, opts = options(ctx, args, 'afnq', { all: 'a', force: 'f', 'no-act': 'n', quiet: 'q' });
  if (!opts.rest.length) { ctx.err("wipefs: no device specified\nTry 'wipefs --help' for more information.\n"); return 1; }
  let status = 0;
  const rows: string[][] = [];
  for (const path of opts.rest) {
    const found = look(ctx, path);
    if (typeof found === 'string') { ctx.err(`wipefs: error: ${path}: probing initialization failed: ${found}\n`); status = 1; continue; }
    const { block } = found, content = contentOf(m, block), t = block.kind === 'disk' ? block.disk?.table : null, name = block.path.replace('/dev/', '');
    if (!opts.has('a')) {
      if (t) { if (t.kind === 'gpt') rows.push([name, '0x200', 'gpt', '', ''], [name, `0x${(block.bytes - 512).toString(16)}`, 'gpt', '', '']); rows.push([name, '0x1fe', t.kind === 'gpt' ? 'PMBR' : 'dos', '', '']); }
      if (content) rows.push([name, `0x${signatureOffset(content.type).toString(16)}`, content.type, content.uuid, content.label]);
      continue;
    }
    if (!found.writable) { ctx.err(`wipefs: error: ${path}: probing initialization failed: Permission denied\n`); status = 1; continue; }
    if ((use(m, block) || (block.kind === 'disk' && block.disk!.kernel.length)) && !opts.has('f')) { ctx.err(`wipefs: error: ${path}: probing initialization failed: Device or resource busy\n`); status = 1; continue; }
    const erased = (offset: number, type: string, bytes: string) => { if (!opts.has('q')) ctx.out(`${path}: ${bytes.split(' ').length} bytes were erased at offset 0x${offset.toString(16).padStart(8, '0')} (${type}): ${bytes}\n`); };
    if (content) { erased(signatureOffset(content.type), content.type, MAGIC[content.type][1]); if (!opts.has('n')) wipe(m, block.key); }
    if (t) {
      if (t.kind === 'gpt') { erased(512, 'gpt', '45 46 49 20 50 41 52 54'); erased(block.bytes - 512, 'gpt', '45 46 49 20 50 41 52 54'); erased(510, 'PMBR', '55 aa'); } else erased(510, 'dos', '55 aa');
      if (!opts.has('q')) ctx.out(`${path}: calling ioctl to re-read partition table: Success\n`);
      if (!opts.has('n')) { block.disk!.table = null; block.disk!.kernel = []; }
    }
    syncDevices(m);
  }
  if (rows.length) ctx.out(table(['DEVICE', 'OFFSET', 'TYPE', 'UUID', 'LABEL'], rows));
  return status;
}

// Swap areas are made here; swapon is in disk-mount.ts.
function mkswap(ctx: Ctx, args: string[]): number {
  const { m } = ctx, opts = options(ctx, args, 'L:U:f', { label: 'L', uuid: 'U', force: 'f' }), [path] = opts.rest;
  if (!path) { ctx.err("mkswap: error: Nowhere to set up swap on?\nTry 'mkswap --help' for more information.\n"); return 1; }
  const found = look(ctx, path);
  if (typeof found === 'string' || !found.writable) { ctx.err(`mkswap: cannot open ${path}: ${typeof found === 'string' ? found : 'Permission denied'}\n`); return 1; }
  const { block } = found, old = contentOf(m, block), node = m.fs.resolve(path, ctx.sh.cred, ctx.sh.cwd).node;
  if (use(m, block)) { ctx.err(`mkswap: error: ${path} is mounted; will not make swapspace\n`); return 1; }
  if (block.bytes < 40960) { ctx.err('mkswap: error: swap area needs to be at least 40 KiB\n'); return 1; }
  if (node.type === 'f') {
    if (node.mode & 0o77) ctx.err(`mkswap: ${path}: insecure permissions ${(node.mode & 0o7777).toString(8).padStart(4, '0')}, fix with: chmod 0600 ${path}\n`);
    if (node.uid !== 0) ctx.err(`mkswap: ${path}: insecure file owner ${node.uid}, fix with: chown 0:0 ${path}\n`);
    if (node.alloc !== undefined && node.alloc < block.bytes / 1024) ctx.err(`\nmkswap: ${path} contains holes or other unsupported extents.\n        This swap file can be rejected by kernel on swap activation!\n        Use --verbose for more details.\n\n`);
  }
  if (old) ctx.err(old.type === 'swap' ? `mkswap: ${path}: warning: wiping old swap signature.\n` : `mkswap: ${path}: warning: wiping old ${old.type} signature.\n`);
  const bytes = Math.floor(block.bytes / 4096) * 4096, content = format(m, block.key, 'swap', bytes, { label: opts.get('L') ?? '', uuid: opts.get('U') });
  syncDevices(m);
  ctx.out(`Setting up swapspace version 1, size = ${human(bytes - 4096, true)} (${bytes - 4096} bytes)\n${content.label ? `LABEL=${content.label}` : 'no label'}, UUID=${content.uuid}\n`);
  return 0;
}

sbin('mkfs', 'mke2fs', 'mkfs.ext2', 'mkfs.ext3', 'mkfs.ext4', 'mkfs.xfs', 'mkfs.vfat', 'mkfs.fat', 'mkfs.exfat', 'mkfs.btrfs', 'tune2fs', 'e2label', 'e2fsck', 'fsck', 'fsck.ext2', 'fsck.ext3', 'fsck.ext4', 'fsck.xfs', 'fsck.vfat', 'xfs_repair', 'resize2fs', 'xfs_growfs', 'xfs_info', 'blkid', 'wipefs', 'mkswap');
programs({
  mkfs, mke2fs: (ctx, args) => mke2fs(ctx, args), 'mkfs.ext2': MKFS.ext2, 'mkfs.ext3': MKFS.ext3, 'mkfs.ext4': MKFS.ext4, 'mkfs.xfs': mkfsXfs, 'mkfs.vfat': mkfsFat, 'mkfs.fat': mkfsFat, 'mkfs.exfat': mkfsExfat, 'mkfs.btrfs': mkfsBtrfs,
  tune2fs, e2label, e2fsck: (ctx, args) => e2fsck(ctx, args), fsck, 'fsck.ext2': (ctx, args) => e2fsck(ctx, args, 'ext2'), 'fsck.ext3': (ctx, args) => e2fsck(ctx, args, 'ext3'), 'fsck.ext4': (ctx, args) => e2fsck(ctx, args, 'ext4'), 'fsck.xfs': (ctx, args) => fsckAs(ctx, 'xfs', args), 'fsck.vfat': (ctx, args) => fsckAs(ctx, 'vfat', args),
  xfs_repair: xfsRepair, resize2fs, xfs_growfs: (ctx, args) => { const opts = options(ctx, args, 'dn'); if (!opts.rest.length) { ctx.err('Usage: xfs_growfs [options] mountpoint\n'); return 2; } return growXfs(ctx, opts.rest[0]); }, xfs_info: xfsInfoCommand, blkid, wipefs, mkswap,
});
