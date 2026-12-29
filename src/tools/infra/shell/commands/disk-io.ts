// Files of a given size and copying by blocks: dd, truncate, fallocate, sync. A big file keeps only its size, not its bytes.
import { LARGE, programs, randomText, Usage, type Ctx, type Output } from '../shell.ts';
import { bin, byteLength as bytesOf, dirname, FsError, ROOT, unbin, type Inode } from '../vfs.ts';
import { log } from '../state.ts';
import { sbin } from '../world.ts';
import { blockAt, blocks, contentOf, disks, format, mountOf, options, sizeOf, syncDevices, use, wipe, type Block } from './disk-lib.ts';
import { spaceOf } from './disk-mount.ts';

const MANY = 256 * 1024;
// Part of a text, counted in bytes.
const cut = (text: string, from: number, to?: number) => from === 0 && to === undefined ? text : unbin(bin(text).slice(from, to));
// Free room, in bytes, where a path lies.
function roomAt(ctx: Ctx, path: string): number {
  const { m } = ctx;
  let at = path;
  try { at = m.fs.resolve(path, ROOT, ctx.sh.cwd).path; } catch { try { at = m.fs.resolve(dirname(path), ROOT, ctx.sh.cwd).path; } catch { return Infinity; } }
  const s = spaceOf(m, mountOf(m, at));
  return (ctx.sh.cred.uid === 0 ? s.free : s.avail) * 1024;
}
// Gives a file its size, keeping the bytes it has. What is added are zeros, kept as text while they are few.
function resize(node: Inode, size: number, solid: boolean) {
  const have = bytesOf(node.data), took = node.alloc ?? Math.ceil((node.size ?? have) / 4096) * 4;
  if (size <= have) { node.data = cut(node.data, 0, size); delete node.size; } else if (size - have <= 4096) { node.data += '\0'.repeat(size - have); delete node.size; } else node.size = size;
  if (solid) delete node.alloc; else node.alloc = Math.min(took, Math.ceil(size / 4096) * 4);
  if (node.alloc === Math.ceil(size / 4096) * 4) delete node.alloc;
}

// Numbers as dd takes them: 512, 4K, 1M, 10MB, 2x512.
const count = (text: string): number | null => { let n = 1; for (const part of text.split('x')) { const one = /^\d+(c|w|b|[kKMGTP](i?B)?)?$/.test(part) ? sizeOf(part) : null; if (one === null) return null; n *= one; } return n; };
function si(bytes: number, base: 1000 | 1024): string {
  let value = bytes, power = 0;
  while (value >= base) { value /= base; power++; }
  const text = value < 9.95 ? value.toFixed(1) : String(Math.round(value));
  return `${text} ${base === 1000 ? 'kMGTPE'[power - 1] ?? '' : `${'KMGTPE'[power - 1]}i`}B`;
}
const general = (n: number) => { const text = n.toPrecision(6); return /e/.test(text) || n < 1e-4 ? Number(n.toPrecision(6)).toExponential().replace(/e([+-])(\d)$/, 'e$10$2') : String(Number(text)); };
// Many zeros into a file opened by the shell: its size is enough. Into a pipe they go, up to what can be made.
function holes(ctx: Ctx, n: number) {
  const { ino } = ctx.io.get(1) as Output, node = ino === undefined ? undefined : ctx.m.fs.nodes.get(ino);
  if (node?.data === '') { node.size = (node.size ?? 0) + n; node.mtime = node.ctime = ctx.m.now(); } else ctx.out('\0'.repeat(Math.min(n, LARGE)));
}
async function dd(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, o: Record<string, string> = {}, sizes: Record<string, number> = {};
  for (const arg of args) {
    const at = arg.indexOf('='), key = arg.slice(0, at), value = arg.slice(at + 1);
    if (at < 0 || !['if', 'of', 'bs', 'ibs', 'obs', 'cbs', 'count', 'skip', 'seek', 'iseek', 'oseek', 'status', 'conv', 'iflag', 'oflag'].includes(key)) throw new Usage(`dd: unrecognized operand '${arg}'\nTry 'dd --help' for more information.\n`);
    if (['bs', 'ibs', 'obs', 'count', 'skip', 'seek'].includes(key)) { const n = count(value); if (n === null || (n === 0 && /bs$/.test(key))) { ctx.err(`dd: invalid number: '${value}'\n`); return 1; } sizes[key] = n; }
    o[key] = value;
  }
  if (o.status !== undefined && !['none', 'noxfer', 'progress'].includes(o.status)) throw new Usage(`dd: invalid status level: ‘${o.status}’\nTry 'dd --help' for more information.\n`);
  const conv = o.conv?.split(',') ?? [], wrong = conv.find(name => !['notrunc', 'ucase', 'lcase', 'sync', 'noerror', 'fsync', 'fdatasync', 'sparse', 'excl', 'nocreat'].includes(name));
  if (wrong !== undefined) throw new Usage(`dd: invalid conversion: '${wrong}'\nTry 'dd --help' for more information.\n`);
  const ibs = sizes.bs ?? sizes.ibs ?? 512, obs = sizes.bs ?? sizes.obs ?? 512, most = sizes.count === undefined ? Infinity : sizes.count * (o.iflag?.includes('count_bytes') ? 1 : ibs), skip = (sizes.skip ?? 0) * ibs, seek = (sizes.seek ?? 0) * obs;
  // What is read: its bytes when they are few, else only how many.
  let have: number, text: string | null = null, zero = false, from: Block | null = null;
  if (o.if === undefined) { if (skip) await ctx.in.bytes(skip); if (ctx.in.endless && (most > LARGE)) { have = most; zero = true; } else { text = Number.isFinite(most) ? await ctx.in.bytes(most) : await ctx.in.all(); have = bytesOf(text); } } else {
    let node: Inode;
    try { node = m.fs.resolve(o.if, sh.cred, sh.cwd).node; if (!m.fs.can(node, 4, sh.cred)) throw new FsError('EACCES'); } catch (error) { if (!(error instanceof FsError)) throw error; ctx.err(`dd: failed to open '${o.if}': ${error.message}\n`); return 1; }
    if (node.type === 'd') { ctx.err(`dd: error reading '${o.if}': Is a directory\n0+0 records in\n0+0 records out\n0 bytes copied, 0.000112 s, 0.0 kB/s\n`); return 1; }
    if (node.type === 'c') { const kind = node.rdev?.join(':'); have = kind === '1:5' || kind === '1:7' || kind === '1:8' || kind === '1:9' ? most : 0; zero = kind === '1:5' || kind === '1:7'; if (!zero && have && have <= 1 << 23) text = randomText(() => m.world.random(), have); } else if (node.type === 'b') { from = blockAt(m, o.if, sh); have = Math.max(0, Math.min(most, (from?.bytes ?? 0) - skip)); if (have <= MANY) { text = cut(node.data, skip, skip + have); text += '\0'.repeat(have - bytesOf(text)); } } else {
      const all = m.fs.text(node), size = m.fs.sizeOf(node);
      have = Math.max(0, Math.min(most, (node.gen ? bytesOf(all) : size) - skip));
      if (all !== '' && node.data === '' && !node.gen) zero = true; else if (bytesOf(all) >= skip + have) text = cut(all, skip, skip + have);
      else zero = all === '';
    }
  }
  if (text !== null) text = cut(text, 0, Number.isFinite(most) ? most : undefined);
  if (conv.includes('ucase')) text = text?.toUpperCase() ?? null;
  if (conv.includes('lcase')) text = text?.toLowerCase() ?? null;
  if (conv.includes('sync') && have % ibs) { text = text === null ? null : text + '\0'.repeat(ibs - have % ibs); have += ibs - have % ibs; }
  const report = (full: number) => {
    if (o.status === 'none') return;
    const partial = full % ibs ? 1 : 0, out = full % obs ? 1 : 0, seconds = full / 2.6e9 * (0.8 + m.world.random() * 0.4) + 4.5e-5 + m.world.random() * 2e-5;
    ctx.err(`${Math.floor(full / ibs)}+${partial} records in\n${Math.floor(full / obs)}+${out} records out\n`);
    if (o.status !== 'noxfer') ctx.err(`${full} byte${full === 1 ? '' : 's'}${full >= 1000 ? ` (${si(full, 1000)}${full >= 1024 ? `, ${si(full, 1024)}` : ''})` : ''} copied, ${general(seconds)} s, ${si(full / seconds, 1000)}/s\n`);
  };
  if (o.of === undefined) { if (!Number.isFinite(have)) { ctx.err('dd: 終わりのない入力です。count= で量を決めてください（練習用の環境では止めます）\n'); return 1; } if (text === null && have > LARGE / 4) holes(ctx, have); else ctx.out(text ?? '\0'.repeat(have)); report(have); return 0; }
  let to: Inode | null = null, block: Block | null = null;
  try {
    to = m.fs.has(o.of, sh.cred, sh.cwd);
    if (to?.type === 'b') { if (!m.fs.can(to, 2, sh.cred)) throw new FsError('EACCES'); block = blockAt(m, o.of, sh); }
    else {
      if (to?.type === 'd') throw new FsError('EISDIR');
      const keep = seek > 0 || conv.includes('notrunc');
      to = m.fs.write(o.of, '', sh.cred, sh.cwd, { append: keep, mode: 0o666 & ~sh.umask });
    }
  } catch (error) { if (!(error instanceof FsError)) throw error; ctx.err(`dd: failed to open '${o.of}': ${error.message}\n`); return 1; }
  if (to.type === 'c') { if (to.rdev?.join(':') === '1:7') { ctx.err(`dd: error writing '${o.of}': No space left on device\n1+0 records in\n0+0 records out\n0 bytes copied, 0.000164 s, 0.0 kB/s\n`); return 1; } if (!Number.isFinite(have)) { ctx.err('dd: 終わりのない入力です。count= で量を決めてください（練習用の環境では止めます）\n'); return 1; } report(have); return 0; }
  const room = block ? block.bytes - seek : roomAt(ctx, o.of) + (seek ? 0 : 0), full = have > room;
  if (full) { have = Math.max(0, Math.floor(room / 4096) * 4096); text = null; }
  if (block) {
    // Writing over the start of a device destroys what was there.
    if (use(m, block) === null || block.kind === 'disk') {
      if (seek < 65536 && have > 0) { wipe(m, block.key); if (block.kind === 'disk' && block.disk && (have > 446 || !zero)) block.disk.table = null; }
      if (have > MANY && block.kind === 'disk' && block.disk) for (const part of block.disk.kernel) if (part.start * 512 < seek + have && !disks(m).mounts.some(mount => mount.key === `${block!.disk!.name}@${part.start}`)) wipe(m, `${block.disk.name}@${part.start}`);
      const image = o.if && !from ? m.fs.has(o.if, sh.cred, sh.cwd) : null, inside = image?.type === 'f' ? contentOf(m, `file:${image.ino}`) : from ? contentOf(m, from) : undefined;
      if (seek + have <= MANY && text !== null) { const before = cut(to.data, 0, seek); to.data = before + '\0'.repeat(Math.max(0, seek - bytesOf(before))) + text + cut(to.data, seek + have); } else if (seek < MANY) to.data = cut(to.data, 0, seek);
      if (inside && seek === 0 && !skip && inside.type !== 'LVM2_member') format(m, block.key, inside.type, Math.min(inside.bytes, block.bytes), { label: inside.label, uuid: inside.uuid });
      if (block.kind === 'disk' && block.disk && !block.disk.table && !block.disk.kernel.some(part => { const at = `${block!.disk!.name}@${part.start}`; return disks(m).mounts.some(mount => mount.key === at); })) block.disk.kernel = [];
      syncDevices(m);
    }
  } else {
    const node = to;
    if (text !== null && (have <= MANY || !zero) && seek <= MANY) {
      const old = node.size !== undefined && node.size > bytesOf(node.data) && node.size <= MANY ? node.data + '\0'.repeat(node.size - bytesOf(node.data)) : node.data, before = cut(old, 0, seek);
      const after = conv.includes('notrunc') ? cut(old, seek + have) : '', big = node.size;
      node.data = before + '\0'.repeat(Math.max(0, seek - bytesOf(before))) + text + after;
      if (big !== undefined && big > bytesOf(node.data) && conv.includes('notrunc')) node.size = big; else delete node.size;
    } else if (seek + have > 0) {
      const keep = conv.includes('notrunc') ? Math.max(m.fs.sizeOf(node), seek + have) : seek + have, before = bytesOf(node.data);
      if (keep <= 65536 && zero) { node.data = cut(node.data, 0, seek) + '\0'.repeat(Math.max(0, keep - Math.min(before, seek))); delete node.size; } else { if (!seek) node.data = ''; node.size = keep; if (seek > before) node.alloc = Math.ceil((before + have) / 4096) * 4; }
    }
    node.mtime = node.ctime = m.now();
  }
  if (have > 2e8) await sh.wait(Math.min(20, have / 2.6e9));
  if (full) ctx.err(`dd: error writing '${o.of}': No space left on device\n`);
  report(have);
  return full ? 1 : 0;
}

function truncate(ctx: Ctx, args: string[]): number {
  const { m, sh } = ctx, opts = options(ctx, args, 'cs:r:', { size: 's', reference: 'r', 'no-create': 'c' }), help = "Try 'truncate --help' for more information.\n";
  if (!opts.has('s') && !opts.has('r')) { ctx.err(`truncate: you must specify either ‘--size’ or ‘--reference’\n${help}`); return 1; }
  if (!opts.rest.length) { ctx.err(`truncate: missing file operand\n${help}`); return 1; }
  const given = /^([+\-<>/%]?)(.*)$/.exec((opts.get('s') ?? '').trim())!, n = opts.has('s') ? sizeOf(given[2]) : 0;
  if (n === null) { ctx.err(`truncate: Invalid number: ‘${given[2]}’\n`); return 1; }
  let base: number | null = null;
  if (opts.has('r')) { const other = m.fs.has(opts.get('r')!, sh.cred, sh.cwd); if (!other) { ctx.err(`truncate: cannot stat '${opts.get('r')}': No such file or directory\n`); return 1; } base = m.fs.sizeOf(other); }
  let status = 0;
  for (const path of opts.rest) {
    try {
      const old = m.fs.has(path, sh.cred, sh.cwd);
      if (!old && opts.has('c')) continue;
      if (old && old.type === 'f' && !m.fs.can(old, 2, sh.cred)) throw new FsError('EACCES');
      const node = old?.type === 'f' ? old : m.fs.write(path, '', sh.cred, sh.cwd, { append: true, mode: 0o666 & ~sh.umask });
      const full = m.fs.resolve(path, sh.cred, sh.cwd).path;
      m.fs.checkRo(full); m.fs.checkGuard(full, node, sh.cred);
      const have = base ?? m.fs.sizeOf(node), size = !opts.has('s') ? base! : given[1] === '+' ? have + n : given[1] === '-' ? Math.max(0, have - n) : given[1] === '<' ? Math.min(have, n) : given[1] === '>' ? Math.max(have, n) : given[1] === '/' ? Math.floor(have / n) * n : given[1] === '%' ? Math.ceil(have / n) * n : n;
      if (node.bin) delete node.bin;
      if (m.fs.sizeOf(node) !== size) resize(node, size, false);
      node.mtime = node.ctime = m.now();
    } catch (error) { if (!(error instanceof FsError)) throw error; ctx.err(`truncate: cannot open '${path}' for writing: ${error.message}\n`); status = 1; }
  }
  return status;
}
function fallocate(ctx: Ctx, args: string[]): number {
  const { m, sh } = ctx, opts = options(ctx, args, 'l:o:nv', { length: 'l', offset: 'o', 'keep-size': 'n', verbose: 'v' }), [path] = opts.rest;
  if (!opts.has('l')) { ctx.err('fallocate: no length argument specified\n'); return 1; }
  if (!path) { ctx.err('fallocate: no filename specified\n'); return 1; }
  const length = sizeOf(opts.get('l')!), offset = sizeOf(opts.get('o') ?? '0');
  if (length === null || length <= 0) { ctx.err('fallocate: invalid length value specified\n'); return 1; }
  let node: Inode;
  try { node = m.fs.write(path, '', sh.cred, sh.cwd, { append: true, mode: 0o666 & ~sh.umask }); } catch (error) { if (!(error instanceof FsError)) throw error; ctx.err(`fallocate: cannot open ${path}: ${error.message}\n`); return 1; }
  const have = m.fs.sizeOf(node), to = Math.max(have, (offset ?? 0) + length);
  if (to - have > roomAt(ctx, path)) { ctx.err('fallocate: fallocate failed: No space left on device\n'); return 1; }
  if (!opts.has('n')) resize(node, to, true);
  if (opts.has('v')) ctx.out(`${path}: ${si(length, 1024).replace('.0', '')} (${length} bytes) allocated.\n`);
  return 0;
}
function sync(ctx: Ctx, args: string[]): number {
  const opts = options(ctx, args, 'df', { data: 'd', 'file-system': 'f' });
  let status = 0;
  for (const path of opts.rest) try { ctx.m.fs.resolve(path, ctx.sh.cred, ctx.sh.cwd); } catch (error) { ctx.err(`sync: error opening '${path}': ${(error as Error).message}\n`); status = 1; }
  return status;
}

// A USB stick to plug in and pull out: only here, for the lessons. It has a FAT file system with two files on it.
function usb(ctx: Ctx, args: string[]): number {
  const { m } = ctx, d = disks(m), there = d.list.find(disk => disk.usb);
  if (args[0] === 'plug') {
    if (there) { ctx.err('USB メモリは、もう挿してあります\n'); return 1; }
    const sectors = 2 * 1024 ** 3 / 512, disk = { name: 'sdd', bytes: sectors * 512, major: 8, minor: 48, model: 'USB HARDDRIVE', vendor: 'QEMU', serial: '1-0000:00:05.0-2', usb: true, table: { kind: 'dos' as const, id: '0x5c3f1e7a', parts: [{ n: 1, start: 2048, sectors: sectors - 2048, type: 'fat32lba', uuid: '' }] }, kernel: [{ n: 1, start: 2048, sectors: sectors - 2048, type: 'fat32lba', uuid: '' }] };
    d.list.splice(d.list.findIndex(entry => entry.rom), 0, disk);
    if (!d.contents['sdd@2048']) {
      const content = format(m, 'sdd@2048', 'vfat', (sectors - 2048) * 512, { label: 'USBSTICK', uuid: '4A7D-0C1B' }), root = m.fs.nodes.get(content.root)!;
      for (const [name, text] of [['README.TXT', 'USB メモリの練習用ファイルです。\n'], ['memo.txt', '買い物: 牛乳、パン\n']]) { const node = m.fs.create('f', 0o755, ROOT); node.data = text; m.fs.link(root, name, node); }
    }
    syncDevices(m);
    const kernel = (line: string) => log(m, 'kernel', line, { facility: 'kern' }), says = (key: string, value: string) => kernel(`usb 1-2: ${key}: ${value}`), sd = (line: string) => kernel(`sd 3:0:0:0: ${line}`);
    kernel('usb 1-2: new high-speed USB device number 3 using xhci_hcd');
    kernel('usb 1-2: New USB device found, idVendor=46f4, idProduct=0001, bcdDevice= 0.00');
    kernel('usb 1-2: New USB device strings: Mfr=1, Product=2, SerialNumber=3');
    says('Product', 'QEMU USB HARDDRIVE'); says('Manufacturer', 'QEMU'); says('SerialNumber', disk.serial);
    kernel('usb-storage 1-2:1.0: USB Mass Storage device detected');
    kernel('scsi host3: usb-storage 1-2:1.0');
    kernel('scsi 3:0:0:0: Direct-Access     QEMU     QEMU HARDDISK    2.5+ PQ: 0 ANSI: 5');
    sd('Attached scsi generic sg4 type 0');
    sd(`[sdd] ${sectors} 512-byte logical blocks: (${(disk.bytes / 1e9).toFixed(2)} GB/${(disk.bytes / 1024 ** 3).toFixed(2)} GiB)`);
    sd('[sdd] Write Protect is off'); sd("[sdd] Write cache: enabled, read cache: enabled, doesn't support DPO or FUA");
    kernel(` sdd:${blocks(m).filter(block => block.kind === 'part' && block.disk?.name === 'sdd').map(block => ` ${block.name}`).join('')}`);
    sd('[sdd] Attached SCSI disk');
    ctx.out('USB メモリを挿しました（/dev/sdd）\n');
    return 0;
  }
  if (args[0] === 'unplug') {
    if (!there) { ctx.err('USB メモリは、挿してありません\n'); return 1; }
    if (d.mounts.some(mount => mount.key?.startsWith('sdd@'))) ctx.err('注意: マウントしたまま抜くと、書いたものが失われることがあります。先に umount してください\n');
    if (d.mounts.some(mount => mount.key?.startsWith('sdd@'))) return 1;
    d.list = d.list.filter(disk => !disk.usb);
    syncDevices(m);
    log(m, 'kernel', 'usb 1-2: USB disconnect, device number 3', { facility: 'kern' });
    ctx.out('USB メモリを抜きました\n');
    return 0;
  }
  ctx.err('使い方: practice-usb plug | unplug （練習用: USB メモリを挿す・抜く）\n');
  return 2;
}

sbin('practice-usb');
programs({ dd, truncate, fallocate, sync, 'practice-usb': usb });
