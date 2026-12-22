// Putting file systems into the tree and looking at them: mount, umount, findmnt, df, lsblk, mountpoint, losetup, swapon, swapoff.
import { swap, type SwapArea } from '../hardware.ts';
import type { Machine } from '../machine.ts';
import { log } from '../state.ts';
import { programs, type Ctx, type Shell } from '../shell.ts';
import { FsError, normalize, ROOT } from '../vfs.ts';
import { sbin } from '../world.ts';
import { absent, applyFlags, attach, blockAt, blocks, BOOTERS, contentOf, detach, disks, fstab, human, isFs, isRoot, knownOption, LOADED, mountAt, mountOf, options, partUuid, shownOptions, space, swapKey, syncDevices, table, tagged, tmpfsSize, use, type Block, type Entry, type Loop, type Mount, type Space, typeCode, typeName } from './disk-lib.ts';
import { fsVersion } from './disk-mkfs.ts';

const DMESG = (ctx: Ctx) => ctx.m.distro === 'ubuntu' ? '       dmesg(1) may have more information after failed mount system call.\n' : '';
const real = (ctx: Ctx, path: string): string => { try { return ctx.m.fs.resolve(path, ctx.sh.cred, ctx.sh.cwd).path; } catch { return normalize(path, ctx.sh.cwd); } };
// systemd makes units of fstab, so mount says when it has not read the newest one.
const stale = (m: Machine) => { const file = m.fs.has('/etc/fstab'), read = m.fs.has(LOADED); return Boolean(file && read && file.mtime > read.mtime); };
const OLD = "your fstab has been modified, but systemd still uses";

// One mount. Returns 0, or prints why not and returns the status.
function mountOne(ctx: Ctx, given: { source: string; target: string; type?: string; options: string[]; quiet?: boolean; verbose?: boolean; makeDir?: boolean }): number {
  const { m, sh } = ctx, { fs } = m, d = disks(m), wanted = given.options.filter(Boolean);
  const target = real(ctx, given.target), no = (message: string, dmesg = true) => { ctx.err(`mount: ${given.target}: ${message}\n${dmesg ? DMESG(ctx) : ''}`); return 32; };
  if (wanted.includes('remount')) return remount(ctx, given, target, wanted);
  if (given.makeDir && !fs.has(target)) fs.mkdirp(target);
  let point;
  try { point = fs.resolve(given.target, sh.cred, sh.cwd).node; } catch { return no('mount point does not exist.'); }
  if (wanted.includes('bind') || wanted.includes('rbind')) {
    let from;
    try { from = fs.resolve(given.source, sh.cred, sh.cwd); } catch { return no(`special device ${given.source} does not exist.`); }
    if ((from.node.type === 'd') !== (point.type === 'd')) return no(point.type === 'd' ? 'mount point is not a directory.' : 'mount point is not a directory.');
    const over = mountOf(m, from.path), inside = over.target === '/' ? from.path : from.path.slice(over.target.length) || '/';
    attach(m, { source: over.source, target, type: over.type, options: over.options, key: over.key, dev: over.dev, root: from.node.ino, point: point.ino, size: over.size, bind: inside });
    if (given.verbose) ctx.out(`mount: ${from.path} bound on ${target}.\n`);
    return 0;
  }
  if (point.type !== 'd') return no('mount point is not a directory.');
  if (given.type === 'tmpfs' || (!given.type && given.source === 'tmpfs')) {
    const wrong = wanted.find(option => !knownOption('tmpfs', option));
    if (wrong) return no(`wrong fs type, bad option, bad superblock on ${given.source}, missing codepage or helper program, or other error.`);
    const size = wanted.findLast(option => option.startsWith('size=')), root = fs.create('d', 0o1777, ROOT), dev = ++d.next;
    root.dev = dev;
    attach(m, { source: given.source, target, type: 'tmpfs', options: shownOptions(m, 'tmpfs', wanted), dev, root: root.ino, point: point.ino, size: size ? tmpfsSize(size) : 2007040 }, wanted);
    if (given.verbose) ctx.out(`mount: ${given.source} mounted on ${target}.\n`);
    return 0;
  }
  if (given.type && ['proc', 'sysfs', 'devtmpfs', 'devpts', 'nfs', 'nfs4', 'cifs', 'overlay', 'cgroup2', 'squashfs', 'ntfs', 'ntfs3'].includes(given.type)) { ctx.err(`mount: -t ${given.type}: この種類は練習用の環境では使えません\n`); return 2; }
  const path = tagged(m, given.source);
  if (path === null) { no(`can't find ${given.source}.`, false); return 1; }
  let block: Block | null;
  try { block = blockAt(m, path, sh); } catch (error) { if (!(error instanceof FsError)) throw error; return no(`special device ${given.source} does not exist.`); }
  if (!block) return no(`${given.source} is not a block device.`, false);
  if (block.disk?.rom && !contentOf(m, block)) return no(`no medium found on ${path}.`);
  const content = contentOf(m, block), known = ['ext2', 'ext3', 'ext4', 'xfs', 'vfat', 'exfat', 'btrfs', 'iso9660'];
  const wrong = () => no(`wrong fs type, bad option, bad superblock on ${loopName(m, block!) ?? path}, missing codepage or helper program, or other error.`);
  if (given.type && given.type !== 'auto' && !known.includes(given.type)) return no(`unknown filesystem type '${given.type}'.`);
  if (content && !isFs(content.type)) return no(`unknown filesystem type '${content.type}'.`);
  if (!content || content.bytes > block.bytes || (given.type && given.type !== 'auto' && content.type !== given.type && !(given.type === 'ext4' && content.type.startsWith('ext')))) return wrong();
  if (use(m, block) === 'lvm' || use(m, block) === 'swap') return no(`${path} already mounted or mount point busy.`);
  const type = given.type && given.type !== 'auto' ? given.type : content.type;
  if (wanted.some(option => !knownOption(type, option))) return wrong();
  if (d.mounts.some(mount => mount.key === block!.key && mount.target === target)) return no(`${path} already mounted on ${target}.`);
  // The same file system seen twice is one: its options too.
  const twin = d.mounts.find(mount => mount.key === block!.key && !mount.bind);
  if (content.type === 'xfs' && !twin && d.mounts.some(mount => mount.key && d.contents[mount.key]?.uuid === content.uuid)) return wrong();
  const image = block.key.startsWith('file:') && !block.loop ? newLoop(m, Number(block.key.slice(5)), real(ctx, path), true) : null, readOnly = wanted.includes('ro') && !wanted.includes('rw');
  if (image && readOnly) image.ro = true;
  if (block.loop?.ro && !readOnly) { ctx.err(`mount: ${given.target}: WARNING: source write-protected, mounted read-only.\n`); wanted.push('ro'); }
  attach(m, { source: image ? `/dev/loop${image.n}` : block.kind === 'lvm' ? block.path : block.kind === 'part' || block.kind === 'disk' ? block.path : path, target, type, options: twin ? twin.options : shownOptions(m, type, wanted), key: block.key, dev: content.dev, root: content.root, point: point.ino, ...image && { shown: image.path } }, wanted);
  if (image) syncDevices(m);
  if (type.startsWith('ext')) log(m, 'kernel', `EXT4-fs (${block.loop || image ? `loop${image?.n ?? block.loop!.n}` : block.name}): mounted filesystem ${content.uuid} ${wanted.includes('ro') ? 'ro' : 'r/w'} with ordered data mode. Quota mode: none.`, { facility: 'kern', priority: 6 });
  if (type === 'xfs') { log(m, 'kernel', `XFS (${block.name}): Mounting V5 Filesystem ${content.uuid}`, { facility: 'kern', priority: 5 }); log(m, 'kernel', `XFS (${block.name}): Ending clean mount`, { facility: 'kern', priority: 6 }); }
  if (given.verbose) ctx.out(`mount: ${image ? image.path : path} mounted on ${target}.\n`);
  return 0;
}
const loopName = (m: Machine, block: Block) => { const loop = disks(m).loops.find(entry => `file:${entry.ino}` === block.key); return block.key.startsWith('file:') ? `/dev/loop${loop?.n ?? freeLoop(m)}` : undefined; };
const freeLoop = (m: Machine) => { let n = 0; while (disks(m).loops.some(loop => loop.n === n)) n++; return n; };
function newLoop(m: Machine, ino: number, path: string, auto = false): Loop { const loop: Loop = { n: freeLoop(m), ino, path, ...auto && { auto } }; disks(m).loops.push(loop); return loop; }
function remount(ctx: Ctx, given: { target: string; verbose?: boolean }, target: string, wanted: string[]): number {
  const { m } = ctx, mount = mountAt(m, target) ?? disks(m).mounts.find(entry => entry.source === given.target);
  if (!mount) { ctx.err(`mount: ${given.target}: mount point not mounted or bad option.\n${DMESG(ctx)}`); return 32; }
  if (wanted.some(option => !knownOption(mount.type, option))) { ctx.err(`mount: ${given.target}: mount point not mounted or bad option.\n${DMESG(ctx)}`); return 32; }
  if (wanted.includes('ro') && disks(m).mounts.some(entry => entry.root === mount.root) && swap(m).areas.some(area => area.type === 'file' && mountOf(m, area.path).root === mount.root)) { ctx.err(`mount: ${given.target}: mount point is busy.\n${DMESG(ctx)}`); return 32; }
  const loop = disks(m).loops.find(entry => mount.source === `/dev/loop${entry.n}`);
  if (loop?.ro && wanted.includes('rw')) { ctx.err(`mount: ${given.target}: cannot remount ${mount.source} read-write, is write-protected.\n${DMESG(ctx)}`); return 32; }
  const said = wanted.filter(option => option !== 'remount'), has = (...names: string[]) => said.some(option => names.includes(option));
  // What is not said stays; exec, suid and dev come back only when said.
  const keep = mount.options.filter(option => !(option === 'ro' && has('rw')) && !(option === 'rw' && has('ro')) && !(option === 'noexec' && has('exec')) && !(option === 'nosuid' && has('suid')) && !(option === 'nodev' && has('dev')) && !(/atime$/.test(option) && has('noatime', 'relatime', 'strictatime')) && !(/^size=/.test(option) && said.some(entry => /^size=/.test(entry))));
  const size = said.findLast(option => option.startsWith('size='));
  if (mount.type === 'tmpfs') { if (size) mount.size = tmpfsSize(size); mount.options = [...new Set([...keep.filter(option => option !== 'inode64'), ...said.map(option => option.startsWith('size=') ? `size=${mount.size}k` : option).filter(option => option !== 'defaults'), 'inode64'])]; if (!mount.options.includes('ro') && !mount.options.includes('rw')) mount.options.unshift('rw'); } else mount.options = shownOptions(m, mount.type, [...keep.filter(option => option !== 'seclabel' && option !== 'attr2' && !/^(inode64|logbufs|logbsize|noquota|codepage|iocharset|space_cache|subvol)/.test(option)), ...said]);
  for (const twin of disks(m).mounts) if (twin.root === mount.root) twin.options = mount.options;
  applyFlags(m, mount);
  if (given.verbose) ctx.out(`mount: ${mount.source} mounted on ${mount.target}.\n`);
  return 0;
}
export const mountLine = (mount: Mount, label = '') => `${mount.shown ?? mount.source} on ${mount.target} type ${mount.type} (${mount.options.join(',')})${label}\n`;
const inUse = (entry: Entry, m: Machine) => disks(m).mounts.some(mount => mount.target === entry.file);

function mount(ctx: Ctx, args: string[]): number {
  const { m } = ctx, opts = options(ctx, args, 'at:o:rwvlnfL:U:BO:', { all: 'a', types: 't', options: 'o', 'read-only': 'r', rw: 'w', 'read-write': 'w', verbose: 'v', 'show-labels': 'l', bind: 'B', rbind: 'R', label: 'L', uuid: 'U', mkdir: 'm', version: 'V', 'no-mtab': 'n', fake: 'f', 'source=': 'S', 'target=': 'T' });
  if (opts.has('V')) { ctx.out(m.distro === 'ubuntu' ? 'mount from util-linux 2.39.3 (libmount 2.39.3: selinux, smack, btrfs, verity, namespaces, idmapping, statx, assert, debug)\n' : 'mount from util-linux 2.37.4 (libmount 2.37.4: selinux, btrfs, verity, namespaces, assert, debug)\n'); return 0; }
  const said = opts.all('o').flatMap(text => text.split(',')), verbose = opts.has('v');
  if (opts.has('r')) said.push('ro');
  if (opts.has('w')) said.push('rw');
  if (opts.has('B')) said.push('bind');
  if (opts.has('R')) said.push('rbind');
  const words = [...opts.has('L') ? [`LABEL=${opts.get('L')}`] : opts.has('U') ? [`UUID=${opts.get('U')}`] : [], ...opts.rest], types = opts.get('t')?.split(',');
  if (!words.length && !opts.has('a')) {
    for (const entry of disks(m).mounts) if (!types || types.includes(entry.type)) ctx.out(mountLine(entry, opts.has('l') && entry.key && contentOf(m, entry.key)?.label ? ` [${contentOf(m, entry.key)!.label}]` : ''));
    return 0;
  }
  if (words.length > 2) { ctx.err("mount: bad usage\nTry 'mount --help' for more information.\n"); return 1; }
  const hint = (status: number) => { if (ctx.sh.io.get(2) && (ctx.sh.io.get(2) as { tty?: boolean }).tty && stale(m)) ctx.err(`mount: (hint) ${OLD}\n       the old version; use 'systemctl daemon-reload' to reload.\n`); return status; };
  const { entries, bad } = fstab(m), complain = () => { for (const line of bad) ctx.err(`mount: /etc/fstab: parse error at line ${line} -- ignored\n`); };
  if (opts.has('a')) {
    complain();
    if (!isRoot(ctx)) { ctx.err('mount: only root can use "--all" option\n'); return 1; }
    let done = 0, failed = 0;
    for (const entry of entries) {
      const note = (text: string) => { if (verbose) ctx.out(`${entry.file.padEnd(25)}: ${text}\n`); };
      if (entry.type === 'swap' || entry.options.includes('noauto') || entry.file === '/' || (types && !types.includes(entry.type))) { note('ignored'); continue; }
      if (inUse(entry, m)) { note('already mounted'); continue; }
      const path = entry.options.includes('nofail') ? tagged(m, entry.spec) : '';
      if (path === null || (path && path !== entry.spec ? false : path && path.startsWith('/') && !m.fs.has(path))) { note('ignored'); continue; }
      if (mountOne(ctx, { source: entry.spec, target: entry.file, type: entry.type, options: [...entry.options, ...said] })) failed++; else { done++; note('successfully mounted'); }
    }
    const status = failed ? done ? 64 : 32 : 0;
    return done || failed ? hint(status) : status;
  }
  if (words.length === 1 || (said.includes('remount') && words.length === 1)) {
    const [word] = words, path = real(ctx, word);
    if (!isRoot(ctx) && !entries.some(entry => (entry.file === path || entry.spec === word) && entry.options.some(option => /^(user|users|owner|group)$/.test(option)))) { complain(); const known = entries.some(entry => entry.file === path || entry.spec === word); ctx.err(known || said.includes('remount') ? `mount: ${word}: must be superuser to use mount.\n${DMESG(ctx)}` : `mount: ${word}: can't find in /etc/fstab.\n`); return hint(said.includes('remount') || known ? 32 : 1); }
    const entry = entries.find(line => line.file === path || line.file === word) ?? entries.find(line => line.spec === word || tagged(m, line.spec) === word);
    if (said.includes('remount')) return hint(mountOne(ctx, { source: '', target: entry && entry.file !== path ? entry.file : word, options: said, verbose }));
    complain();
    if (!entry) { ctx.err(`mount: ${word}: can't find in /etc/fstab.\n`); return hint(1); }
    return hint(mountOne(ctx, { source: entry.spec, target: entry.file, type: types?.[0] ?? entry.type, options: [...entry.options, ...said], verbose, makeDir: opts.has('m') }));
  }
  if (!isRoot(ctx)) { ctx.err(`mount: ${words[1]}: must be superuser to use mount.\n${DMESG(ctx)}`); return hint(32); }
  return hint(mountOne(ctx, { source: words[0], target: words[1], type: types?.[0], options: said, verbose, makeDir: opts.has('m') }));
}

// The directories the shells stand in: this one, those it came from.
function standing(sh: Shell): string[] { const out: string[] = []; for (let at: Shell | undefined = sh; at; at = at.origin) out.push(at.cwd, at.root().cwd); return out; }
export function busy(ctx: Ctx, mount: Mount): boolean {
  const { m } = ctx, under = (path: string) => path === mount.target || path.startsWith(`${mount.target}/`);
  if (standing(ctx.sh).some(path => { const at = m.fs.has(path) ? m.fs.resolve(path, ROOT, '/').path : path; return mountOf(m, at) === mount; })) return true;
  if (disks(m).mounts.some(other => other !== mount && other.target !== mount.target && other.target.startsWith(`${mount.target === '/' ? '' : mount.target}/`))) return true;
  if (swap(m).areas.some(area => area.type === 'file' && under(area.path) && mountOf(m, area.path) === mount)) return true;
  return disks(m).loops.some(loop => mountOf(m, loop.path) === mount);
}
function umount(ctx: Ctx, args: string[]): number {
  const { m } = ctx, opts = options(ctx, args, 'alfrvRt:n', { all: 'a', lazy: 'l', force: 'f', 'read-only': 'r', verbose: 'v', recursive: 'R', types: 't' });
  let words = opts.rest;
  if (opts.has('a')) words = [...disks(m).mounts].reverse().filter(entry => entry.key && entry.target !== '/' && (!opts.get('t') || opts.get('t')!.split(',').includes(entry.type))).map(entry => entry.target);
  if (!words.length && !opts.has('a')) { ctx.err("umount: bad usage\nTry 'umount --help' for more information.\n"); return 1; }
  let status = 0;
  for (const word of words) {
    const path = real(ctx, word);
    let mounted = disks(m).mounts.findLast(entry => entry.target === path);
    if (!mounted) { const key = (() => { try { return blockAt(m, tagged(m, word) ?? word, ctx.sh)?.key; } catch { return undefined; } })(); if (key) mounted = disks(m).mounts.findLast(entry => entry.key === key); }
    if (!mounted) { ctx.err(m.fs.has(word, ctx.sh.cred, ctx.sh.cwd) ? `umount: ${word}: not mounted.\n` : `umount: ${word}: no mount point specified.\n`); status = 32; continue; }
    if (!isRoot(ctx) && !fstab(m).entries.some(entry => entry.file === mounted.target && entry.options.some(option => /^users?$/.test(option)))) { ctx.err(`umount: ${word}: must be superuser to unmount.\n`); status = 32; continue; }
    if (opts.has('R')) for (const inner of disks(m).mounts.filter(entry => entry.target.startsWith(`${mounted.target}/`)).reverse()) detach(m, inner);
    if (mounted.target === '/' || (!opts.has('l') && busy(ctx, mounted))) { ctx.err(`umount: ${mounted.target}: target is busy.\n`); status = 32; continue; }
    detach(m, mounted);
    if (opts.has('v')) ctx.out(`umount: ${mounted.target} unmounted\n`);
  }
  return status;
}
function mountpoint(ctx: Ctx, args: string[]): number {
  const opts = options(ctx, args, 'qdx', { quiet: 'q', fs_devno: 'd' }), [path] = opts.rest;
  if (!path) { ctx.err("mountpoint: bad usage\nTry 'mountpoint --help' for more information.\n"); return 1; }
  const node = ctx.m.fs.has(path, ctx.sh.cred, ctx.sh.cwd);
  if (!node) { if (!opts.has('q')) ctx.err(`mountpoint: ${path}: No such file or directory\n`); return 1; }
  const found = mountAt(ctx.m, real(ctx, path));
  if (!opts.has('q')) ctx.out(`${path} is ${found ? '' : 'not '}a mountpoint\n`);
  return found ? 0 : 32;
}

// findmnt
const FIND: Record<string, (m: Machine, mount: Mount, sizes: () => Space) => string> = {
  TARGET: (_m, mount) => mount.target, SOURCE: (_m, mount) => `${mount.source}${mount.bind && mount.bind !== '/' ? `[${mount.bind}]` : ''}`, FSTYPE: (_m, mount) => mount.type, OPTIONS: (_m, mount) => mount.options.join(','), 'FS-OPTIONS': (_m, mount) => mount.options.join(','),
  LABEL: (m, mount) => mount.key ? contentOf(m, mount.key)?.label ?? '' : '', UUID: (m, mount) => mount.key ? contentOf(m, mount.key)?.uuid ?? '' : '', PROPAGATION: () => 'shared', ID: (_m, mount) => String(mount.id), 'MAJ:MIN': (m, mount) => { const block = blocks(m).find(entry => entry.key === mount.key); return block ? `${block.major}:${block.minor}` : `0:${mount.id}`; },
  SIZE: (_m, _mount, sizes) => human(sizes().total * 1024), USED: (_m, _mount, sizes) => human(sizes().used * 1024), AVAIL: (_m, _mount, sizes) => human(sizes().avail * 1024), 'USE%': (_m, _mount, sizes) => percent(sizes().used, sizes().avail),
};
const percent = (used: number, avail: number) => used + avail ? `${Math.ceil(used * 100 / (used + avail))}%` : '-';
function findmnt(ctx: Ctx, args: string[]): number {
  const { m } = ctx, d = disks(m), opts = options(ctx, args, 'st:o:nlrT:Dx', { fstab: 's', types: 't', output: 'o', noheadings: 'n', list: 'l', raw: 'r', target: 'T', df: 'D', verify: 'x', 'mountpoint=': 'M', 'source=': 'S', kernel: 'k', evaluate: 'e', real: 'R', submounts: 'b' });
  if (opts.has('x')) return verify(ctx);
  const types = opts.get('t')?.split(','), names = (opts.get('o') ?? (opts.has('D') ? 'SOURCE,FSTYPE,SIZE,USED,AVAIL,USE%,TARGET' : 'TARGET,SOURCE,FSTYPE,OPTIONS')).toUpperCase().split(',');
  const wrong = names.find(name => !(name in FIND));
  if (wrong) { ctx.err(`findmnt: unknown column: ${wrong}\n`); return 1; }
  if (opts.has('s')) {
    const rows = fstab(m).entries.filter(entry => (!types || types.includes(entry.type)) && (!opts.rest[0] || entry.file === opts.rest[0] || entry.spec === opts.rest[0])).map(entry => names.map(name => ({ TARGET: entry.file, SOURCE: entry.spec, FSTYPE: entry.type, OPTIONS: entry.options.join(',') } as Record<string, string>)[name] ?? ''));
    if (!rows.length) return 1;
    ctx.out(table(names, rows, { heading: !opts.has('n') }));
    return 0;
  }
  let list = [...d.mounts];
  const [first, second] = opts.rest, at = opts.get('T') ?? opts.get('M');
  if (opts.has('T')) { try { list = [mountOf(m, m.fs.resolve(at!, ctx.sh.cred, ctx.sh.cwd).path)]; } catch { return 1; } } else if (at) list = list.filter(mount => mount.target === real(ctx, at));
  const matches = (mount: Mount, word: string) => mount.target === real(ctx, word) || mount.source === word || (mount.key !== undefined && (() => { try { const path = tagged(m, word); return path !== null && blockAt(m, path)?.key === mount.key; } catch { return false; } })());
  if (first) list = list.filter(mount => matches(mount, first));
  if (second) list = list.filter(mount => mount.target === real(ctx, second));
  if (opts.has('S')) list = list.filter(mount => matches(mount, opts.get('S')!));
  if (types) list = list.filter(mount => types.includes(mount.type));
  if (opts.has('R') || opts.has('D')) list = list.filter(mount => mount.key || ['tmpfs', 'devtmpfs', 'efivarfs'].includes(mount.type) && opts.has('D'));
  if (!list.length) return 1;
  const flat = Boolean(first || at || types || opts.has('l') || opts.has('r') || opts.has('S') || opts.has('D') || !names.includes('TARGET'));
  // A tree of the targets, each under the mount it stands on.
  const rows: { mount: Mount; lead: string }[] = [];
  if (flat) list.forEach(mount => rows.push({ mount, lead: '' }));
  else {
    const parent = (mount: Mount) => list.filter(other => other !== mount && (other.target === '/' ? mount.target !== '/' : mount.target.startsWith(`${other.target}/`))).sort((a, b) => b.target.length - a.target.length)[0];
    const walk = (mount: Mount, lead: string, stem: string) => { rows.push({ mount, lead }); const children = list.filter(other => parent(other) === mount); children.forEach((child, i) => walk(child, `${stem}${i === children.length - 1 ? '└─' : '├─'}`, `${stem}${i === children.length - 1 ? '  ' : '│ '}`)); };
    for (const mount of list) if (!parent(mount)) walk(mount, '', '');
  }
  const body = rows.map(({ mount, lead }) => names.map(name => (name === 'TARGET' ? lead : '') + FIND[name](m, mount, () => spaceOf(m, mount))));
  const heads = names.map(name => ['SIZE', 'USED', 'AVAIL', 'USE%'].includes(name) ? `>${name}` : name);
  // On a terminal a first column narrower than its heading puts the other headings on the next line.
  const narrow = ctx.outTty && !opts.has('n') && !opts.has('l') && names[0] === 'TARGET' && names.length > 1 && body.every(row => row[0].length < 6);
  const text = opts.has('r') ? [...opts.has('n') ? [] : [names], ...body].map(row => `${row.join(' ')}\n`).join('') : narrow ? `TARGET\n${table(['', ...heads.slice(1)], body)}` : table(heads, body, { heading: !opts.has('n') });
  // On a terminal a line that is too long is cut at its end.
  ctx.out(ctx.outTty ? text.split('\n').map(line => names.at(-1) === 'OPTIONS' && !opts.has('r') ? [...line].slice(0, Math.max(ctx.sh.host.columns, line.length - (body[0].at(-1)?.length ?? 0) + 20)).join('') : line).join('\n') : text);
  return 0;
}
function verify(ctx: Ctx): number {
  const { m } = ctx, { entries, bad } = fstab(m);
  let errors = 0, warnings = 0;
  for (const line of bad) ctx.err(`findmnt: /etc/fstab: parse error at line ${line} -- ignored\n`);
  for (const entry of entries) {
    const notes: string[] = [], warn = (text: string) => { warnings++; notes.push(`   [W] ${text}\n`); }, error = (text: string) => { errors++; notes.push(`   [E] ${text}\n`); };
    const path = tagged(m, entry.spec), isSwap = entry.type === 'swap', virtual = ['tmpfs', 'proc', 'sysfs', 'devpts'].includes(entry.type);
    if (!isSwap && entry.file.startsWith('/')) { const node = m.fs.has(entry.file); if (!node) error(`unreachable on boot required target: No such file or directory`); else if (node.type !== 'd') error('target is not a directory'); }
    if (path === null) error(`unreachable on boot required source: ${entry.spec}`);
    else if (!virtual && !entry.options.includes('bind')) {
      let block: Block | null | undefined;
      try { block = blockAt(m, path); } catch { warn(`unreachable source: ${path}: No such file or directory`); warn('cannot detect on-disk filesystem type (No such file or directory)'); }
      const found = block ? contentOf(m, block) : undefined;
      if (block && !found) warn('cannot detect on-disk filesystem type');
      else if (found && entry.type !== 'auto' && found.type !== entry.type) (isSwap ? error : warn)(`${entry.type} does not match with on-disk ${found.type}`);
    }
    if (notes.length) ctx.out(`${entry.file}\n${notes.join('')}`);
  }
  if (stale(m)) { warnings++; ctx.out(`   [W] ${OLD} the old version;\n       use 'systemctl daemon-reload' to reload\n`); }
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  if (!bad.length && !errors && !warnings) ctx.out('Success, no errors or warnings detected\n'); else ctx.err(`\n${plural(bad.length, 'parse error')}, ${plural(errors, 'error')}, ${plural(warnings, 'warning')}\n`);
  return bad.length && !errors ? 0 : errors ? 1 : 0;
}

// df
export const spaceOf = (m: Machine, mount: Mount): Space => space(m, mount.dev, mount.key ? contentOf(m, mount.key) : undefined, mount);
// Rounded up, as ls -h does: "974M", "4.9G".
function short(kib: number, base: 1000 | 1024): string {
  let value = kib * 1024, power = 0;
  while (value >= base) { value /= base; power++; }
  if (!power) return String(value);
  const text = value < 9.95 ? (Math.ceil(value * 10 - 1e-9) / 10).toFixed(1) : String(Math.ceil(value - 1e-9));
  if (Number(text) >= base) return `1.0${'KMGTPE'[power]}`;
  return `${text === '10.0' ? '10' : text}${(base === 1000 ? 'kMGTPE' : 'KMGTPE')[power - 1]}`;
}
function df(ctx: Ctx, args: string[]): number {
  const { m } = ctx, opts = options(ctx, args, 'ahHikmTPlB:t:x:', { all: 'a', 'human-readable': 'h', si: 'H', inodes: 'i', 'print-type': 'T', portability: 'P', local: 'l', 'block-size': 'B', type: 't', 'exclude-type': 'x', total: 'o', 'output=?': 'O', sync: 's', 'no-sync': 's' });
  const human_ = opts.list.findLast(([key]) => ['h', 'H', 'k', 'm', 'B'].includes(key)), inodes = opts.has('i');
  let unit = 1024, suffix = '', head = '1K-blocks', style: 0 | 1000 | 1024 = 0;
  if (human_?.[0] === 'h') style = 1024; else if (human_?.[0] === 'H') style = 1000; else if (human_?.[0] === 'm') { unit = 1024 ** 2; head = '1M-blocks'; } else if (human_?.[0] === 'B') {
    const size = /^(\d*)([KMGT]?)(B|iB)?$/i.exec(human_[1].trim());
    if (!size || !human_[1]) { ctx.err(`df: invalid -B argument '${human_[1]}'\n`); return 1; }
    const base = size[3] === 'B' ? 1000 : 1024;
    unit = Number(size[1] || 1) * (size[2] ? base ** ('KMGT'.indexOf(size[2].toUpperCase()) + 1) : 1);
    suffix = size[1] ? '' : size[2].toUpperCase().replace('K', base === 1000 ? 'k' : 'K') + (size[3] === 'B' ? 'B' : ''); head = `${size[1] || 1}${size[2].toUpperCase()}${size[3] === 'B' ? 'B' : ''}-blocks`;
  }
  const show = (kib: number) => style ? short(kib, style) : `${Math.ceil(kib * 1024 / unit)}${suffix}`, count = (n: number) => style ? n < style ? String(n) : short(n / 1024, style) : String(n);
  let status = 0, list = [...disks(m).mounts];
  if (opts.rest.length) {
    list = [];
    for (const path of opts.rest) {
      try {
        const { node, path: at } = m.fs.resolve(path, ctx.sh.cred, ctx.sh.cwd);
        const block = node.type === 'b' ? blockAt(m, at) : null;
        list.push((block && disks(m).mounts.find(mount => mount.key === block.key)) || mountOf(m, at));
      } catch (error) { if (!(error instanceof FsError)) throw error; ctx.err(`df: ${path}: ${error.message}\n`); status = 1; }
    }
    if (!list.length) return 1;
  } else if (!opts.has('a')) {
    const seen = new Set<number>();
    list = list.filter(mount => { if (mount.bind || !spaceOf(m, mount).total || seen.has(mount.dev)) return false; if (mount.dev !== -1) seen.add(mount.dev); return true; });
  }
  const types = opts.all('t'), without = opts.all('x');
  list = list.filter(mount => (!types.length || types.includes(mount.type)) && !without.includes(mount.type));
  if (!list.length) { ctx.err('df: no file systems processed\n'); return 1; }
  const cells = list.map(mount => ({ mount, s: spaceOf(m, mount) }));
  if (opts.has('o')) { const sum = (pick: (s: Space) => number) => cells.reduce((n, { s }) => n + pick(s), 0); cells.push({ mount: { source: 'total', target: '-', type: '-' } as Mount, s: { total: sum(s => s.total), used: sum(s => s.used), free: sum(s => s.free), avail: sum(s => s.avail), inodes: sum(s => s.inodes), iused: sum(s => s.iused) } }); }
  type Column = { head: string; right?: boolean; min: number; text: (mount: Mount, s: Space) => string };
  const none = (mount: Mount, s: Space) => s.total === 0 && mount.target !== '-' , size = style || suffix === undefined ? 'Size' : opts.has('P') ? unit === 1024 ? '1024-blocks' : head : head;
  const C: Record<string, Column> = {
    source: { head: 'Filesystem', min: 14, text: mount => mount.source }, fstype: { head: 'Type', min: 4, text: mount => mount.type },
    size: { head: style ? 'Size' : size, right: true, min: 5, text: (_mount, s) => show(s.total) }, used: { head: 'Used', right: true, min: 5, text: (_mount, s) => show(s.used) }, avail: { head: style ? 'Avail' : 'Available', right: true, min: 5, text: (_mount, s) => show(s.avail) },
    pcent: { head: opts.has('P') ? 'Capacity' : 'Use%', right: true, min: 4, text: (mount, s) => none(mount, s) ? '-' : percent(s.used, s.avail) },
    itotal: { head: 'Inodes', right: true, min: 5, text: (_mount, s) => count(s.inodes) }, iused: { head: 'IUsed', right: true, min: 5, text: (_mount, s) => count(s.iused) }, iavail: { head: 'IFree', right: true, min: 5, text: (_mount, s) => count(s.inodes - s.iused) }, ipcent: { head: 'IUse%', right: true, min: 4, text: (_mount, s) => percent(s.iused, s.inodes - s.iused) },
    target: { head: 'Mounted on', min: 0, text: mount => mount.target }, file: { head: 'File', min: 0, text: () => '-' },
  };
  const given = opts.get('O'), names = given !== undefined ? given ? given.split(',') : ['source', 'fstype', 'itotal', 'iused', 'iavail', 'ipcent', 'size', 'used', 'avail', 'pcent', 'file', 'target'] : ['source', ...opts.has('T') ? ['fstype'] : [], ...inodes ? ['itotal', 'iused', 'iavail', 'ipcent'] : ['size', 'used', 'avail', 'pcent'], 'target'];
  const wrong = names.find(name => !(name in C));
  if (wrong !== undefined) { ctx.err(`df: option --output: field '${wrong}' unknown\nTry 'df --help' for more information.\n`); return 1; }
  if (given !== undefined) C.avail.head = 'Avail';
  const columns = names.map(name => C[name]), body = cells.map(({ mount, s }) => columns.map(column => column.text(mount, s)));
  const widths = columns.map((column, i) => Math.max(column.min, column.head.length, ...body.map(row => row[i].length)));
  ctx.out([columns.map(column => column.head), ...body].map(row => `${row.map((cell, i) => columns[i].right ? cell.padStart(widths[i]) : i === row.length - 1 ? cell : cell.padEnd(widths[i])).join(' ')}\n`).join(''));
  return status;
}

// lsblk
const LS: Record<string, { right?: boolean; text: (m: Machine, block: Block, bytes: boolean) => string }> = {
  NAME: { text: (_m, block) => block.name }, KNAME: { text: (_m, block) => block.name }, PATH: { text: (_m, block) => block.path }, 'MAJ:MIN': { text: (_m, block) => `${String(block.major).padStart(3)}:${String(block.minor).padEnd(3)}` }, RM: { right: true, text: (_m, block) => block.disk?.rom || block.disk?.usb ? '1' : '0' },
  SIZE: { right: true, text: (_m, block, bytes) => bytes ? String(block.bytes) : human(block.bytes) }, RO: { right: true, text: (_m, block) => block.loop?.ro ? '1' : '0' }, TYPE: { text: (_m, block) => block.kind },
  MOUNTPOINTS: { text: (m, block) => points(m, block).join('\n') }, MOUNTPOINT: { text: (m, block) => points(m, block).at(-1) ?? '' },
  FSTYPE: { text: (m, block) => contentOf(m, block)?.type ?? '' }, FSVER: { text: (m, block) => { const content = contentOf(m, block); return content ? fsVersion(content) : ''; } }, LABEL: { text: (m, block) => contentOf(m, block)?.label ?? '' }, UUID: { text: (m, block) => contentOf(m, block)?.uuid ?? '' },
  FSAVAIL: { right: true, text: (m, block) => { const mount = disks(m).mounts.find(entry => entry.key === block.key); return mount ? human(spaceOf(m, mount).avail * 1024) : ''; } }, 'FSUSE%': { right: true, text: (m, block) => { const mount = disks(m).mounts.find(entry => entry.key === block.key); if (!mount) return ''; const s = spaceOf(m, mount); return `${s.total ? Math.floor(s.used * 100 / s.total) : 0}%`; } },
  FSSIZE: { right: true, text: (m, block) => { const mount = disks(m).mounts.find(entry => entry.key === block.key); return mount ? human(spaceOf(m, mount).total * 1024) : ''; } }, FSUSED: { right: true, text: (m, block) => { const mount = disks(m).mounts.find(entry => entry.key === block.key); return mount ? human(spaceOf(m, mount).used * 1024) : ''; } },
  PARTUUID: { text: (_m, block) => block.part && block.disk?.table ? partUuid(block.disk.table, block.part) : '' }, PARTLABEL: { text: (_m, block) => block.part?.name ?? '' }, PARTTYPE: { text: (_m, block) => block.part && block.disk?.table ? typeCode(block.disk.table, block.part) : '' }, PARTTYPENAME: { text: (_m, block) => block.part && block.disk?.table ? typeName(block.disk.table, block.part) : '' }, PARTN: { right: true, text: (_m, block) => block.part ? String(block.part.n) : '' }, PTTYPE: { text: (_m, block) => block.disk?.table?.kind ?? '' },
  MODEL: { text: (_m, block) => block.kind === 'part' ? '' : block.disk?.model ?? '' }, SERIAL: { text: (_m, block) => block.kind === 'part' ? '' : block.disk?.serial ?? '' }, VENDOR: { text: (_m, block) => block.kind === 'part' ? '' : (block.disk?.vendor ?? '').padEnd(block.disk ? 8 : 0) }, TRAN: { text: (_m, block) => block.kind === 'part' ? '' : block.disk?.usb ? 'usb' : block.disk?.rom ? 'ata' : '' }, ROTA: { right: true, text: () => '1' }, OWNER: { text: () => 'root' }, GROUP: { text: (_m, block) => block.kind === 'rom' ? 'cdrom' : 'disk' }, MODE: { text: () => 'brw-rw----' }, PKNAME: { text: (_m, block) => block.kind === 'part' ? block.disk!.name : '' },
};
function points(m: Machine, block: Block): string[] {
  const found = disks(m).mounts.filter(mount => mount.key === block.key).map(mount => mount.target);
  if (swap(m).areas.some(area => area.type === 'partition' && swapKey(m, area.path) === block.key)) found.push('[SWAP]');
  return found;
}
function lsblk(ctx: Ctx, args: string[]): number {
  const { m } = ctx, opts = options(ctx, args, 'afbpo:nlrdimtSe:I:P', { all: 'a', fs: 'f', bytes: 'b', paths: 'p', output: 'o', noheadings: 'n', list: 'l', raw: 'r', nodeps: 'd', ascii: 'i', perms: 'm', scsi: 'S', exclude: 'e', include: 'I', pairs: 'P' });
  const extra = opts.get('o')?.startsWith('+') ? opts.get('o')!.slice(1).toUpperCase().split(',') : [];
  let names = opts.has('f') ? ['NAME', 'FSTYPE', 'FSVER', 'LABEL', 'UUID', 'FSAVAIL', 'FSUSE%', 'MOUNTPOINTS'] : opts.has('m') ? ['NAME', 'SIZE', 'OWNER', 'GROUP', 'MODE'] : opts.has('S') ? ['NAME', 'TYPE', 'MODEL', 'VENDOR', 'SERIAL', 'TRAN'] : ['NAME', 'MAJ:MIN', 'RM', 'SIZE', 'RO', 'TYPE', 'MOUNTPOINTS'];
  if (opts.has('t')) throw absent('lsblk', '-t');
  if (opts.has('o') && !extra.length) names = opts.get('o')!.toUpperCase().split(',');
  names = [...names, ...extra];
  const wrong = names.find(name => !(name in LS));
  if (wrong !== undefined) { ctx.err(`lsblk: unknown column: ${wrong}\n`); return 1; }
  const all = blocks(m), list: { block: Block; lead: string }[] = [];
  const kids = (block: Block) => all.filter(other => other.parents.includes(block.key));
  const branch = opts.has('i') ? ['`-', '|-', '| '] : ['└─', '├─', '│ '];
  const walk = (block: Block, lead: string, stem: string) => {
    list.push({ block, lead });
    if (opts.has('d')) return;
    const children = kids(block);
    children.forEach((child, i) => walk(child, `${stem}${i === children.length - 1 ? branch[0] : branch[1]}`, `${stem}${i === children.length - 1 ? '  ' : branch[2]}`));
  };
  let status = 0;
  if (opts.rest.length) for (const path of opts.rest) {
    try {
      const block = blockAt(m, path, ctx.sh);
      if (!block || (block.key.startsWith('file:') && !block.loop)) { ctx.err(`lsblk: ${path}: not a block device\n`); status = 32; } else walk(block, '', '');
    } catch (error) { if (!(error instanceof FsError)) throw error; ctx.err(`lsblk: ${path}: not a block device\n`); status = 32; }
  } else for (const block of all) if (!block.parents.length && !(opts.has('S') && !block.disk)) walk(block, '', '');
  if (!list.length) return status;
  const flat = opts.has('l') || opts.has('r') || opts.has('P'), full = opts.has('p'), seen = new Set<string>();
  const body = list.filter(({ block }) => !flat || (!seen.has(block.name) && seen.add(block.name))).map(({ block, lead }) => names.map(name => {
    if (name !== 'NAME' && name !== 'PKNAME') return LS[name].text(m, block, opts.has('b'));
    if (name === 'PKNAME') return LS[name].text(m, block, false);
    return `${flat ? '' : lead}${full ? block.path : block.kind === 'lvm' ? block.path.slice(12) : block.name}`;
  }));
  if (opts.has('P')) { ctx.out(body.map(row => `${row.map((cell, i) => `${names[i]}="${cell.trim()}"`).join(' ')}\n`).join('')); return status; }
  if (opts.has('r')) { ctx.out([...opts.has('n') ? [] : [names], ...body].map(row => `${row.map(cell => cell.trim().replace(/ /g, '\\x20').replace(/\n/g, '\\x0a')).join(' ')}\n`).join('')); return status; }
  // A device mounted at several places takes a line for each.
  const rows = body.flatMap(row => { const lines = Math.max(...row.map(cell => cell.split('\n').length)); return Array.from({ length: lines }, (_, k) => row.map((cell, i) => cell.split('\n')[k] ?? (i === 0 && k > 0 ? '' : ''))); });
  ctx.out(table(names.map(name => LS[name].right ? `>${name}` : name), rows, { heading: !opts.has('n') }));
  return status;
}

function losetup(ctx: Ctx, args: string[]): number {
  const { m } = ctx, d = disks(m), opts = options(ctx, args, 'afd:DlrPj:', { all: 'a', find: 'f', detach: 'd', 'detach-all': 'D', list: 'l', show: 's', associated: 'j', partscan: 'P', 'read-only': 'r' });
  const line = (loop: { n: number; ino: number; path: string }) => `/dev/loop${loop.n}: [2050]:${loop.ino} (${loop.path})\n`;
  if (opts.has('a')) { ctx.out(d.loops.map(line).join('')); return 0; }
  if (opts.has('j')) { ctx.out(d.loops.filter(loop => loop.path === real(ctx, opts.get('j')!)).map(line).join('')); return 0; }
  if (opts.has('d') || opts.has('D')) {
    for (const loop of [...d.loops]) if (opts.has('D') || opts.get('d') === `/dev/loop${loop.n}`) { if (use(m, blocks(m).find(block => block.loop === loop)!)) { loop.auto = true; continue; } d.loops = d.loops.filter(other => other !== loop); syncDevices(m); if (!opts.has('D')) return 0; }
    if (opts.has('d') && !/^\/dev\/loop\d+$/.test(opts.get('d')!)) { ctx.err(`losetup: ${opts.get('d')}: detach failed: No such device or address\n`); return 1; }
    return 0;
  }
  if (!opts.list.length && !opts.rest.length || opts.has('l')) { if (d.loops.length) ctx.out(table(['NAME', '>SIZELIMIT', '>OFFSET', '>AUTOCLEAR', '>RO', 'BACK-FILE', '>DIO', '>LOG-SEC'], d.loops.map(loop => [`/dev/loop${loop.n}`, '0', '0', loop.auto ? '1' : '0', loop.ro ? '1' : '0', loop.path, '0', '512']))); return 0; }
  const file = opts.has('f') ? opts.rest[0] : opts.rest[1];
  if (!file) { ctx.out(opts.has('f') ? `/dev/loop${freeLoop(m)}\n` : ''); return 0; }
  if (!isRoot(ctx)) { ctx.err(`losetup: ${file}: failed to set up loop device: Permission denied\n`); return 1; }
  const node = m.fs.has(file, ctx.sh.cred, ctx.sh.cwd);
  if (!node || node.type !== 'f') { ctx.err(`losetup: ${file}: failed to set up loop device: No such file or directory\n`); return 1; }
  const loop = newLoop(m, node.ino, real(ctx, file));
  if (opts.has('r')) loop.ro = true;
  if (!opts.has('f')) loop.n = Number(/(\d+)$/.exec(opts.rest[0])?.[1] ?? loop.n);
  syncDevices(m);
  if (opts.has('s')) ctx.out(`/dev/loop${loop.n}\n`);
  return 0;
}

// swapon, swapoff
export const swapTable = (m: Machine) => `Filename\t\t\t\tType\t\tSize\t\tUsed\t\tPriority\n${swap(m).areas.map(area => `${area.path.padEnd(39)} ${area.type}${area.type === 'file' ? '\t' : ''}\t${area.size}\t${area.size < 10_000_000 ? '\t' : ''}${area.used}\t${area.used < 10_000_000 ? '\t' : ''}${area.priority}\n`).join('')}`;
function swapOne(ctx: Ctx, given: string, { priority, verbose = false, again = false }: { priority?: number; verbose?: boolean; again?: boolean } = {}): number {
  const { m, sh } = ctx, areas = swap(m).areas, path = tagged(m, given);
  if (path === null) { ctx.err(`swapon: cannot find the device for ${given}\n`); return 255; }
  let at: string, block: Block | null;
  try { const found = m.fs.resolve(path, sh.cred, sh.cwd); at = found.path; block = blockAt(m, path, sh); if (!m.fs.can(found.node, 4, sh.cred)) throw new FsError('EACCES'); } catch (error) { if (!(error instanceof FsError)) throw error; ctx.err(`swapon: cannot open ${path}: ${error.message}\n`); return 255; }
  if (!block) { ctx.err(`swapon: ${path}: swapon failed: Invalid argument\n`); return 255; }
  const node = m.fs.nodes.get(m.fs.resolve(at, ROOT, '/').node.ino)!, content = contentOf(m, block), file = node.type === 'f';
  const active = areas.some(area => area.path === at || (area.type === 'partition' && swapKey(m, area.path) === block!.key));
  if (active && again) { if (verbose) ctx.out(`swapon: ${path}: already active -- ignored\n`); return 0; }
  if (file && (node.mode & 0o77)) ctx.err(`swapon: ${at}: insecure permissions ${(node.mode & 0o7777).toString(8).padStart(4, '0')}, 0600 suggested.\n`);
  if (file && node.uid !== 0) ctx.err(`swapon: ${at}: insecure file owner ${node.uid}, 0 (root) suggested.\n`);
  if (content?.type !== 'swap') { ctx.err(`swapon: ${at}: read swap header failed\n`); return 255; }
  if (file && node.alloc !== undefined && node.alloc < block.bytes / 1024) { ctx.err(`swapon: ${at}: skipping - it appears to have holes.\n`); return 255; }
  if (verbose) ctx.out(`swapon: ${path}: found signature [pagesize=4096, signature=swap]\nswapon: ${path}: pagesize=4096, swapsize=${content.bytes}, devsize=${block.bytes}\nswapon ${path}\n`);
  if (!isRoot(ctx)) { ctx.err(`swapon: ${path}: swapon failed: Operation not permitted\n`); return 255; }
  if (active) { ctx.err(`swapon: ${path}: swapon failed: Device or resource busy\n`); return 255; }
  if (block.kind === 'lvm') at = `/dev/${block.name}`;
  areas.push({ path: at, type: file ? 'file' : 'partition', size: Math.floor(content.bytes / 1024) - 4, used: 0, priority: priority ?? Math.min(-1, ...areas.map(area => area.priority)) - 1 });
  log(m, 'kernel', `Adding ${Math.floor(content.bytes / 1024) - 4}k swap on ${at}.  Priority:${areas.at(-1)!.priority} extents:1 across:${Math.floor(content.bytes / 1024) - 4}k`, { facility: 'kern', priority: 6 });
  return 0;
}
const AREA: Record<string, (area: SwapArea, bytes: boolean) => string> = { NAME: area => area.path, TYPE: area => area.type, SIZE: (area, bytes) => bytes ? String(area.size * 1024) : human(area.size * 1024), USED: (area, bytes) => bytes ? String(area.used * 1024) : human(area.used * 1024), PRIO: area => String(area.priority) };
function swapon(ctx: Ctx, args: string[]): number {
  const { m } = ctx, opts = options(ctx, args, 'asvep:L:U:o:', { all: 'a', summary: 's', 'show=?': 'S', verbose: 'v', noheadings: 'n', bytes: 'b', raw: 'r', ifexists: 'e', priority: 'p', options: 'o' });
  if (opts.has('s')) { if (swap(m).areas.length) ctx.out(swapTable(m)); return 0; }
  if (opts.has('S') || (!opts.has('a') && !opts.rest.length && !opts.has('L') && !opts.has('U'))) {
    const names = (opts.get('S') || 'NAME,TYPE,SIZE,USED,PRIO').toUpperCase().split(','), wrong = names.find(name => !(name in AREA));
    if (wrong) { ctx.err(`swapon: unknown column: ${wrong}\n`); return 1; }
    if (swap(m).areas.length) ctx.out(table(names.map(name => ['SIZE', 'USED', 'PRIO'].includes(name) ? `>${name}` : name), swap(m).areas.map(area => names.map(name => AREA[name](area, opts.has('b')))), { heading: !opts.has('n') }));
    return 0;
  }
  const priority = opts.has('p') ? Number(opts.get('p')) : undefined, verbose = opts.has('v');
  let status = 0;
  if (opts.has('a')) for (const entry of fstab(m).entries) {
    if (entry.type !== 'swap' || entry.options.includes('noauto')) continue;
    if (entry.options.includes('nofail') && (tagged(m, entry.spec) === null || !m.fs.has(tagged(m, entry.spec)!))) continue;
    const own = entry.options.map(option => /^pri=(\d+)$/.exec(option)?.[1]).find(Boolean);
    status = swapOne(ctx, entry.spec, { priority: own ? Number(own) : priority, verbose, again: true }) || status;
  }
  for (const path of [...opts.has('L') ? [`LABEL=${opts.get('L')}`] : [], ...opts.has('U') ? [`UUID=${opts.get('U')}`] : [], ...opts.rest]) status = swapOne(ctx, path, { priority, verbose }) || status;
  return status;
}
function swapoff(ctx: Ctx, args: string[]): number {
  const { m } = ctx, opts = options(ctx, args, 'avL:U:', { all: 'a', verbose: 'v' }), part = swap(m);
  if (!opts.has('a') && !opts.rest.length && !opts.has('L') && !opts.has('U')) { ctx.err("swapoff: bad usage\nTry 'swapoff --help' for more information.\n"); return 16; }
  let status = 0;
  const words = opts.has('a') ? part.areas.map(area => area.path) : [...opts.has('L') ? [`LABEL=${opts.get('L')}`] : [], ...opts.has('U') ? [`UUID=${opts.get('U')}`] : [], ...opts.rest];
  for (const word of words) {
    const path = tagged(m, word) ?? word;
    if (opts.has('v')) ctx.out(`swapoff ${path}\n`);
    if (!isRoot(ctx)) { ctx.err('swapoff: Not superuser.\n'); return 16; }
    const node = m.fs.has(path, ctx.sh.cred, ctx.sh.cwd);
    if (!node) { ctx.err(`swapoff: ${path}: swapoff failed: No such file or directory\n`); status = 4; continue; }
    const at = real(ctx, path), key = swapKey(m, at), area = part.areas.find(entry => entry.path === at || (entry.type === 'partition' && swapKey(m, entry.path) === key));
    if (!area) { ctx.err(`swapoff: ${path}: swapoff failed: Invalid argument\n`); status = 4; continue; }
    part.areas = part.areas.filter(entry => entry !== area);
  }
  return status;
}

// When the computer starts: what fstab says.
BOOTERS.push(m => {
  const user = m.user(0)!, quiet = { write() {} }, ctx = { m, sh: { cred: m.cred(user), cwd: '/', io: new Map(), host: { columns: 80 } } as unknown as Shell, name: 'mount', io: new Map(), in: undefined as never, out: quiet.write, err: quiet.write, fail: () => 1, outTty: false } as Ctx;
  for (const entry of fstab(m).entries) {
    if (entry.options.includes('noauto')) continue;
    if (entry.type === 'swap') { swapOne(ctx, entry.spec); continue; }
    if (entry.file === '/' || inUse(entry, m)) { const root = mountAt(m, entry.file); if (root && entry.file === '/') { root.options = shownOptions(m, root.type, entry.options); applyFlags(m, root); } continue; }
    if (!m.fs.has(entry.file)) m.fs.mkdirp(entry.file);
    const unit = `${entry.file.slice(1).replace(/-/g, '\\x2d').replace(/\//g, '-')}.mount`;
    if (mountOne(ctx, { source: entry.spec, target: entry.file, type: entry.type, options: entry.options })) log(m, 'systemd', entry.options.includes('nofail') ? `${unit}: Mount process exited, code=exited, status=32/n/a` : `Dependency failed for local-fs.target - Local File Systems.`, { pid: 1, priority: 3 });
    else log(m, 'systemd', `Mounted ${unit} - ${entry.file}.`, { pid: 1 });
  }
});

sbin('swapon', 'swapoff', 'losetup');
programs({ mount, umount, mountpoint, findmnt, df, lsblk, losetup, swapon, swapoff });
