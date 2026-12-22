// Partition tables: fdisk, gdisk, parted, partprobe. They change a copy of the table, and write it to the disk when told to.
import { programs, type Ctx, Usage } from '../shell.ts';
import { FsError } from '../vfs.ts';
import { only, sbin } from '../world.ts';
import { absent, blockAt, blockOf, contentOf, diskId, diskInUse, disks, GiB, human, isExtended, isRoot, MiB, options, partKey, partName, partUuid, SECTOR, sizeOf, syncDevices, table, typeOf, TYPES, use, uuid, wipe, type Block, type Disk, type Part, type PartType, type Table } from './disk-lib.ts';

const GRAIN = 2048;
const up = (n: number) => Math.ceil(n / GRAIN) * GRAIN;
// A line typed at a prompt, or read from what is piped in.
export async function ask(ctx: Ctx, prompt: string): Promise<string | null> {
  if (ctx.in.tty) return ctx.sh.host.ask(prompt);
  ctx.out(prompt);
  return ctx.in.readLine();
}
export const lastSector = (disk: Disk) => disk.bytes / SECTOR - 1;
const usable = (disk: Disk, t: Table): [number, number] => t.kind === 'gpt' ? [GRAIN, lastSector(disk) - 33] : [GRAIN, lastSector(disk)];
const inOrder = (parts: readonly Part[]) => [...parts].sort((a, b) => a.start - b.start);
const end = (part: Part) => part.start + part.sectors - 1;
// The free stretches of a disk, or of its extended partition (each logical partition has a table of its own before it).
function gaps(disk: Disk, t: Table, inside?: Part): [number, number][] {
  const [from, to] = inside ? [inside.start + GRAIN, end(inside)] : usable(disk, t), out: [number, number][] = [];
  let at = from;
  for (const part of inOrder(t.parts.filter(part => t.kind === 'gpt' || (part.n > 4) === Boolean(inside)))) {
    if (part.start > at && (!inside || part.start - GRAIN > at)) out.push([at, inside ? part.start - GRAIN - 1 : part.start - 1]);
    at = Math.max(at, end(part) + 1 + (inside ? GRAIN : 0));
  }
  if (at <= to) out.push([at, to]);
  return out;
}
// "1,2,5-7": three or more in a row are joined.
function ranges(numbers: readonly number[]): string {
  const out: string[] = [];
  for (let i = 0; i < numbers.length;) {
    let j = i;
    while (numbers[j + 1] === numbers[j] + 1) j++;
    if (j - i >= 2) out.push(`${numbers[i]}-${numbers[j]}`); else for (let k = i; k <= j; k++) out.push(String(numbers[k]));
    i = j + 1;
  }
  return out.join(',');
}
// Writes a table to its disk. Returns the partitions that could not be changed for the kernel, because they are in use.
export function commit(ctx: Ctx, disk: Disk, next: Table | null, { wiped = [], reread = true }: { wiped?: readonly number[]; reread?: boolean } = {}): number[] {
  const { m } = ctx, parts = next?.parts ?? [];
  wipe(m, `${disk.name}@0`);
  for (const n of wiped) { const part = parts.find(entry => entry.n === n); if (part) wipe(m, partKey(disk, part)); }
  disk.table = next && structuredClone(next);
  if (!reread) return [];
  return tell(ctx, disk);
}
// The kernel takes over the table, but for a partition in use that is gone or has moved.
export function tell(ctx: Ctx, disk: Disk): number[] {
  const { m } = ctx, parts = disk.table?.parts ?? [];
  const stuck = disk.kernel.filter(old => { const block = blockOf(m, partKey(disk, old)), now = parts.find(part => part.n === old.n); return block && block.part?.n === old.n && use(m, block) && (!now || now.start !== old.start || now.sectors < old.sectors); });
  if (stuck.length) return stuck.map(part => part.n);
  disk.kernel = structuredClone(parts);
  syncDevices(m);
  return [];
}
// The disk a path names. Errors in the words of each program.
function open(ctx: Ctx, path: string): Block | string {
  try {
    const { node } = ctx.m.fs.resolve(path, ctx.sh.cred, ctx.sh.cwd);
    if (node.type === 'd') return 'Is a directory';
    if (!ctx.m.fs.can(node, 4, ctx.sh.cred)) return 'Permission denied';
    const block = blockAt(ctx.m, path, ctx.sh);
    return !block ? 'Inappropriate ioctl for device' : block.disk?.rom ? 'No medium found' : block;
  } catch (error) { if (error instanceof FsError) return error.message; throw error; }
}
// A partition or a file, as a disk of its own without a table.
const standIn = (block: Block): Disk => block.kind === 'disk' ? block.disk! : { name: block.path, bytes: Math.floor(block.bytes / SECTOR) * SECTOR, major: 0, minor: 0, model: '', vendor: '', serial: '', table: null, kernel: [] };

// fdisk
const HELP = (gpt: boolean) => `
Help:

${gpt ? `  GPT
   M   enter protective/hybrid MBR
` : `  DOS (MBR)
   a   toggle a bootable flag
   b   edit nested BSD disklabel
   c   toggle the dos compatibility flag
`}
  Generic
   d   delete a partition
   F   list free unpartitioned space
   l   list known partition types
   n   add a new partition
   p   print the partition table
   t   change a partition type
   v   verify the partition table
   i   print information about a partition

  Misc
   m   print this menu
${gpt ? '' : '   u   change display/entry units\n'}   x   extra functionality (experts only)

  Script
   I   load disk layout from sfdisk script file
   O   dump disk layout to sfdisk script file

  Save & Exit
   w   write table to disk and exit
   q   quit without saving changes

  Create a new label
   g   create a new empty GPT partition table
   G   create a new empty SGI (IRIX) partition table
   o   create a new empty MBR (DOS) partition table
   s   create a new empty Sun partition table

`;
const paint = (ctx: Ctx, code: number, text: string) => ctx.outTty ? `\x1b[${code}m${text}\x1b[0m` : text;
const COLUMNS: Record<string, [string, (disk: Disk, t: Table, part: Part, path: string) => string]> = {
  Device: ['Device', (_d, _t, part, path) => partName(path, part.n)], Boot: ['Boot', (_d, _t, part) => part.boot ? '*' : ''], Start: ['>Start', (_d, _t, part) => String(part.start)], End: ['>End', (_d, _t, part) => String(end(part))],
  Sectors: ['>Sectors', (_d, _t, part) => String(part.sectors)], Size: ['>Size', (_d, _t, part) => human(part.sectors * SECTOR)], Id: ['>Id', (_d, _t, part) => typeOf(part.type).hex ?? '83'],
  Type: ['Type', (_d, t, part) => t.kind === 'gpt' ? typeOf(part.type).name : typeOf(part.type).dos ?? typeOf(part.type).name], 'Type-UUID': ['Type-UUID', (_d, _t, part) => typeOf(part.type).guid ?? ''], UUID: ['UUID', (_d, t, part) => partUuid(t, part).toUpperCase()], Name: ['Name', (_d, _t, part) => part.name ?? ''],
};
export function describe(ctx: Ctx, disk: Disk, t: Table | null, path: string, { columns, details = false }: { columns?: string[]; details?: boolean } = {}): string {
  let out = `${paint(ctx, 1, `Disk ${path}: ${human(disk.bytes, true)}, ${disk.bytes} bytes, ${disk.bytes / SECTOR} sectors`)}\n`;
  if (disk.model) out += `Disk model: ${disk.model.padEnd(16)}\n`;
  out += 'Units: sectors of 1 * 512 = 512 bytes\nSector size (logical/physical): 512 bytes / 512 bytes\nI/O size (minimum/optimal): 512 bytes / 512 bytes\n';
  if (!t) return out;
  out += `Disklabel type: ${t.kind}\nDisk identifier: ${t.id}\n`;
  if (details && t.kind === 'gpt') out += `First usable LBA: ${GRAIN}\nLast usable LBA: ${lastSector(disk) - 33}\nAlternative LBA: ${lastSector(disk)}\nPartition entries starting LBA: 2\nAllocated partition entries: 128\nPartition entries ending LBA: 33\n`;
  if (!t.parts.length) return out;
  const names = columns ?? (details && t.kind === 'gpt' ? ['Device', 'Start', 'End', 'Sectors', 'Type-UUID', 'UUID', 'Name'] : t.kind === 'gpt' ? ['Device', 'Start', 'End', 'Sectors', 'Size', 'Type'] : ['Device', 'Boot', 'Start', 'End', 'Sectors', 'Size', 'Id', 'Type']);
  const parts = [...t.parts].sort((a, b) => a.n - b.n);
  // The device's column is at least ten wide, and sizes of four letters get one more.
  const cells = parts.map(part => names.map(name => COLUMNS[name][1](disk, t, part, path))), longest = Math.max(...cells.map(row => names.includes('Size') ? row[names.indexOf('Size')].length : 0));
  const [head, ...rows] = table(names.map(name => name === 'Device' ? 'Device    ' : name === 'Size' && longest === 4 ? '> Size' : COLUMNS[name][0]), cells).split('\n');
  out += `\n${paint(ctx, 1, head)}\n${rows.join('\n')}`;
  if (parts.some((part, i) => i > 0 && part.start < parts[i - 1].start && part.n <= 4)) out += '\nPartition table entries are not in disk order.\n';
  return out;
}
const typeList = (gpt: boolean) => gpt
  ? `${TYPES.filter(type => type.no).sort((a, b) => a.no! - b.no!).map(type => `${String(type.no).padStart(3)} ${type.name.padEnd(30)} ${type.guid}\n`).join('')}\nAliases:\n${TYPES.filter(type => type.alias && type.guid).map(type => `   ${type.alias!.padEnd(14)} - ${type.guid}\n`).join('')}（練習用に、よく使うものだけを並べています）\n`
  : `\n${TYPES.filter(type => type.hex).sort((a, b) => parseInt(a.hex!, 16) - parseInt(b.hex!, 16)).map(type => `${type.hex!.padStart(2, '0')}  ${type.dos}\n`).join('')}\nAliases:\n${TYPES.filter(type => type.alias && type.hex).map(type => `   ${type.alias!.padEnd(14)} - ${type.hex!.toUpperCase().padStart(2, '0')}\n`).join('')}（練習用に、よく使うものだけを並べています）\n`;
const findType = (text: string, gpt: boolean): PartType | undefined => {
  const low = text.toLowerCase(), pool = TYPES.filter(type => gpt ? type.guid : type.hex);
  return pool.find(type => type.alias === low) ?? pool.find(type => gpt ? type.no === Number(text) || type.guid === text.toUpperCase() || type.name.toLowerCase() === low : type.hex === low.replace(/^0(?=.)/, ''));
};

async function fdisk(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx;
  if (args.includes('--version') || args.includes('-V')) { ctx.out(`fdisk from util-linux ${m.distro === 'ubuntu' ? '2.39.3' : '2.37.4'}\n`); return 0; }
  const opts = options(ctx, args, 'lxo:su', { list: 'l', 'list-details': 'x', output: 'o', getsz: 's' });
  if (opts.has('l') || opts.has('x')) {
    const paths = opts.rest.length ? opts.rest : [...disks(m).list.filter(disk => !disk.rom).map(disk => `/dev/${disk.name}`), ...disks(m).groups.flatMap(group => group.lvs.filter(lv => lv.active).map(lv => `/dev/mapper/${group.name.replace(/-/g, '--')}-${lv.name.replace(/-/g, '--')}`)), ...disks(m).loops.map(loop => `/dev/loop${loop.n}`)];
    const columns = opts.get('o')?.split(',');
    const wrong = columns?.find(name => !Object.keys(COLUMNS).some(key => key.toLowerCase() === name.toLowerCase()));
    if (wrong) { ctx.err(`fdisk: unknown column: ${wrong}\n`); return 1; }
    let shown = 0, status = 0;
    for (const path of paths) {
      const block = open(ctx, path);
      if (typeof block === 'string') { ctx.err(`fdisk: cannot open ${path}: ${block}\n`); if (opts.rest.length) status = 1; continue; }
      const disk = standIn(block);
      ctx.out(`${shown++ ? '\n\n' : ''}${describe(ctx, disk, disk.table, path, { columns: columns?.map(name => Object.keys(COLUMNS).find(key => key.toLowerCase() === name.toLowerCase())!), details: opts.has('x') })}`);
    }
    return status;
  }
  if (opts.has('s')) { for (const path of opts.rest) { const block = open(ctx, path); if (typeof block === 'string') { ctx.err(`fdisk: cannot open ${path}: ${block}\n`); return 1; } ctx.out(`${block.bytes / 1024}\n`); } return 0; }
  if (opts.rest.length !== 1) { ctx.err("fdisk: bad usage\nTry 'fdisk --help' for more information.\n"); return 1; }
  const [path] = opts.rest;
  ctx.out(`\n${paint(ctx, 32, `Welcome to fdisk (util-linux ${m.distro === 'ubuntu' ? '2.39.3' : '2.37.4'}).`)}\nChanges will remain in memory only, until you decide to write them.\nBe careful before using the write command.\n\n`);
  const block = open(ctx, path);
  if (typeof block === 'string') { ctx.err(`fdisk: cannot open ${path}: ${block}\n`); return 1; }
  if (block.kind !== 'disk') { ctx.err(`${path}: このデバイスを区切る練習は、この環境ではできません。ディスク全体（/dev/sdb など）を指定してください\n`); return 1; }
  const disk = block.disk!, used = diskInUse(m, disk), whole = contentOf(m, block);
  if (used) ctx.out(paint(ctx, 31, 'This disk is currently in use - repartitioning is probably a bad idea.\nIt\'s recommended to umount all file systems, and swapoff all swap\npartitions on this disk.') + '\n\n');
  if (whole && !disk.table) ctx.out(`The device contains '${whole.type}' signature and it will be removed by a write command. See fdisk(8) man page and --wipe option for more details.\n\n`);
  let t: Table = disk.table ? structuredClone(disk.table) : { kind: 'dos', id: diskId(m), parts: [] };
  if (!disk.table) ctx.out(`Device does not contain a recognized partition table.\nCreated a new DOS (MBR) disklabel with disk identifier ${t.id}.\n`);
  const wiped = new Set<number>();
  // A blank line comes before a message that follows a number or a choice typed at a prompt.
  let blank = false;
  const say = (text: string) => { ctx.out(`${blank ? '\n' : ''}${text}\n`); blank = false; };
  const bad = (text: string) => ctx.err(`${paint(ctx, 31, text)}\n`);
  class Eof extends Error {}
  const line = async (prompt: string) => { const text = await ask(ctx, prompt); if (text === null) throw new Eof(); return text.trim(); };
  const number = async (what: string, from: string, fallback: number, ok: (n: number) => boolean): Promise<number> => {
    for (;;) {
      const text = await line(`${what} (${from}, default ${fallback}): `);
      const n = text === '' ? fallback : /^\d+$/.test(text) ? Number(text) : NaN;
      if (Number.isNaN(n)) continue;
      if (ok(n)) { blank = true; return n; }
      bad('Value out of range.');
    }
  };
  const pick = async (): Promise<Part | null> => {
    const numbers = t.parts.map(part => part.n).sort((a, b) => a - b);
    if (!numbers.length) { say('No partition is defined yet!'); return null; }
    if (numbers.length === 1) { say(`Selected partition ${numbers[0]}`); return t.parts[0]; }
    const n = await number('Partition number', ranges(numbers), numbers.at(-1)!, n_ => numbers.includes(n_));
    return t.parts.find(part => part.n === n)!;
  };
  const add = async () => {
    const extended = t.parts.find(isExtended);
    let n: number, kind = 'linux', inside: Part | undefined;
    const primaryRoom = gaps(disk, t).some(([a, b]) => up(a) <= b), logicalRoom = extended && gaps(disk, t, extended).some(([a, b]) => up(a) <= b);
    if (t.kind === 'gpt') {
      if (!primaryRoom) { say('No free sectors available.'); return; }
      const free = Array.from({ length: 128 }, (_, i) => i + 1).filter(k => !t.parts.some(part => part.n === k));
      n = await number('Partition number', ranges(free), free[0], k => free.includes(k));
    } else {
      const free = [1, 2, 3, 4].filter(k => !t.parts.some(part => part.n === k)), next = Math.max(4, ...t.parts.map(part => part.n)) + 1;
      const logical = () => { say(`Adding logical partition ${next}`); return next; };
      if (!free.length || !primaryRoom) {
        if (!extended || !logicalRoom) { say(!free.length && !extended ? 'To create more partitions, first replace a primary with an extended partition.' : !free.length && !primaryRoom ? 'No free sectors available.' : 'All space for primary partitions is in use.'); return; }
        say(`All ${free.length ? 'space for ' : ''}primary partitions ${free.length ? 'is' : 'are'} in use.`);
        n = logical(); inside = extended;
      } else {
        const primaries = t.parts.filter(part => part.n <= 4 && !isExtended(part)).length;
        const menu = `   p   primary (${primaries} primary, ${extended ? 1 : 0} extended, ${free.length} free)\n   ${extended ? 'l   logical (numbered from 5)' : 'e   extended (container for logical partitions)'}\n`;
        const fallback = !extended && free.length === 1 ? 'e' : 'p';
        ctx.out(`Partition type\n${menu}`);
        let choice: string;
        for (;;) {
          choice = await line(`Select (default ${fallback}): `);
          if (choice === '') { choice = fallback; blank = true; say(`Using default response ${fallback}.`); }
          if (['p', extended ? 'l' : 'e'].includes(choice)) break;
          bad('Value out of range.'); ctx.out(menu);
        }
        if (choice === 'l') {
          if (!logicalRoom) { say('No free sectors available.'); return; }
          blank = true; n = logical(); inside = extended;
        } else {
          if (choice === 'e') kind = 'extended';
          if (free.length === 1) { say(`Selected partition ${free[0]}`); n = free[0]; } else n = await number('Partition number', ranges(free), free[0], k => free.includes(k));
        }
      }
    }
    const open_ = gaps(disk, t, inside), low = open_[0][0], high = open_.at(-1)![1];
    const start = await number('First sector', `${low}-${high}`, up(open_.find(([a, b]) => up(a) <= b)![0]), k => k >= low && k <= high);
    const gap = open_.find(([a, b]) => start >= a && start <= b);
    if (!gap) { bad(`Sector ${start} is already allocated.`); return; }
    const aligned = Math.floor((gap[1] + 1) / GRAIN) * GRAIN - 1, fallback = t.kind === 'gpt' && aligned > start ? aligned : gap[1];
    let stop = 0;
    for (;;) {
      const text = await line(`Last sector, +/-sectors or +/-size{K,M,G,T,P} (${start}-${gap[1]}, default ${fallback}): `);
      if (text === '') stop = fallback;
      else {
        const size = /^([+-]?)(\d+(?:\.\d+)?)([KMGTP](?:i?B)?|S)?$/i.exec(text);
        if (!size || (!size[1] && size[3])) continue;
        const sectors = !size[3] || /^s$/i.test(size[3]) ? Number(size[2]) : Math.floor(sizeOf(size[2] + size[3])! / SECTOR);
        if (!size[1]) stop = sectors;
        else {
          stop = size[1] === '+' ? start + sectors : gap[1] - sectors;
          if (size[3] && sectors >= GRAIN) stop = Math.max(start + 1, Math.round(stop / GRAIN) * GRAIN) - 1;
        }
      }
      if (stop >= start && stop <= gap[1]) break;
      bad('Value out of range.');
    }
    blank = true;
    const part: Part = { n, start, sectors: stop - start + 1, type: kind, uuid: uuid(m) };
    t.parts.push(part);
    say(`Created a new partition ${n} of type '${t.kind === 'gpt' ? typeOf(kind).name : typeOf(kind).dos}' and of size ${human(part.sectors * SECTOR, true)}.`);
    const old = disks(m).contents[partKey(disk, part)];
    if (old && kind !== 'extended') {
      say(`Partition #${n} contains a ${old.type} signature.`);
      let reply = '';
      while (!/^[yn]/i.test(reply)) reply = await line('\nDo you want to remove the signature? [Y]es/[N]o: ');
      if (/^y/i.test(reply)) { wiped.add(n); blank = true; say('The signature will be removed by a write command.'); }
    }
  };
  try {
    for (;;) {
      blank = false;
      const command = (await line(`\nCommand (m for help): `)).slice(0, 1);
      switch (command) {
        case '': break;
        case 'm': ctx.out(HELP(t.kind === 'gpt')); break;
        case 'p': ctx.out(describe(ctx, disk, t, path)); if (wiped.size) ctx.out(`\n${[...wiped].map(n => `Filesystem/RAID signature on partition ${n} will be wiped.\n`).join('')}`); break;
        case 'n': await add(); break;
        case 'd': {
          const part = await pick();
          if (!part) break;
          t.parts = t.parts.filter(other => other !== part && !(isExtended(part) && other.n > 4));
          // Logical partitions close up.
          if (t.kind === 'dos' && part.n > 4) for (const other of t.parts) if (other.n > part.n) other.n--;
          wiped.delete(part.n);
          say(`Partition ${part.n} has been deleted.`);
          break;
        }
        case 't': {
          const part = await pick();
          if (!part) break;
          const gpt = t.kind === 'gpt';
          for (;;) {
            const text = await line(`${gpt ? 'Partition type or alias' : 'Hex code or alias'} (type L to list all): `);
            if (/^l$/i.test(text)) { ctx.out(typeList(gpt)); continue; }
            const type = findType(text, gpt), name = (key: string) => gpt ? typeOf(key).name : typeOf(key).dos ?? typeOf(key).name;
            if (!type && !text) continue;
            if (!type && !gpt) { ctx.out(`${blank ? '\n' : ''}Type 0 means free space to many systems. Having partitions of type 0 is probably unwise.\n\nChanged type of partition '${name(part.type)}' to 'unknown'.\n`); part.type = 'empty'; break; }
            if (!type) { say(`Type of partition ${part.n} is unchanged: ${name(part.type)}.`); break; }
            say(`Changed type of partition '${name(part.type)}' to '${name(type.key)}'.`); part.type = type.key;
            break;
          }
          break;
        }
        case 'a': {
          if (t.kind === 'gpt') { bad('a: unknown command'); break; }
          const part = await pick();
          if (part) { part.boot = !part.boot; say(`The bootable flag on partition ${part.n} is ${part.boot ? 'enabled' : 'disabled'} now.`); }
          break;
        }
        case 'l': ctx.out(typeList(t.kind === 'gpt')); break;
        case 'i': {
          const part = await pick();
          if (!part) break;
          const type = typeOf(part.type), rows: [string, string | number][] = [['Device', partName(path, part.n)], ...part.boot ? [['Boot', '*'] as [string, string]] : [], ['Start', part.start], ['End', end(part)], ['Sectors', part.sectors], ...t.kind === 'dos' ? [['Cylinders', Math.ceil(part.sectors / 16065)] as [string, number]] : [], ['Size', human(part.sectors * SECTOR)],
            ...t.kind === 'dos' ? [['Id', type.hex ?? '83'], ['Type', type.dos ?? type.name], ['Start-C/H/S', chs(part.start)], ['End-C/H/S', chs(end(part))]] as [string, string][] : [['Type', type.name], ['Type-UUID', type.guid ?? ''], ['UUID', part.uuid.toUpperCase()], ...part.name ? [['Name', part.name]] : []] as [string, string][]];
          say(rows.map(([name, value]) => `${name.padStart(15)}: ${value}`).join('\n'));
          break;
        }
        case 'F': {
          const extended = t.parts.find(isExtended), free = [...gaps(disk, t), ...extended ? gaps(disk, t, extended) : []].filter(([a, b]) => b - a >= GRAIN - 1), sum = free.reduce((total, [a, b]) => total + b - a + 1, 0);
          ctx.out(`${paint(ctx, 1, `Unpartitioned space ${path}: ${human(sum * SECTOR, true)}, ${sum * SECTOR} bytes, ${sum} sectors`)}\nUnits: sectors of 1 * 512 = 512 bytes\nSector size (logical/physical): 512 bytes / 512 bytes\n${free.length ? `\n${table(['>Start', '>End', '>Sectors', '>Size'], free.map(([a, b]) => [String(a), String(b), String(b - a + 1), human((b - a + 1) * SECTOR)]))}` : ''}`);
          break;
        }
        case 'v': {
          const free = gaps(disk, t).filter(([a, b]) => b > a), sum = free.reduce((total, [a, b]) => total + b - a + 1, 0);
          ctx.out(t.kind === 'gpt' ? `No errors detected.\nHeader version: 1.0\nUsing ${t.parts.length} out of 128 partitions.\nA total of ${sum} free sectors is available in ${free.length} segment${free.length === 1 ? '' : 's'}.\n`
            : `No errors detected.\nRemaining ${lastSector(disk) - t.parts.filter(part => !isExtended(part)).reduce((total, part) => total + part.sectors + (part.n > 4 ? GRAIN : 0), 0)} unallocated 512-byte sectors.\n`);
          break;
        }
        case 'g': case 'o':
          t = { kind: command === 'g' ? 'gpt' : 'dos', id: command === 'g' ? uuid(m).toUpperCase() : diskId(m), parts: [] }; wiped.clear();
          say(command === 'g' ? `Created a new GPT disklabel (GUID: ${t.id}).` : `Created a new DOS (MBR) disklabel with disk identifier ${t.id}.`);
          if (disk.table && disk.table.kind !== t.kind) ctx.out(`The device contains '${disk.table.kind}' signature and it will be removed by a write command. See fdisk(8) man page and --wipe option for more details.\n`);
          break;
        case 'w': {
          if (!ctx.m.fs.can(ctx.m.fs.resolve(path, ctx.sh.cred, ctx.sh.cwd).node, 2, ctx.sh.cred)) { bad('fdisk: failed to write disklabel: Bad file descriptor'); break; }
          const stuck = commit(ctx, disk, t, { wiped: [...wiped] });
          ctx.out('The partition table has been altered.\n');
          if (!used) ctx.out('Calling ioctl() to re-read partition table.\n');
          else if (stuck.length) { for (const n of stuck) ctx.err(`Failed to remove partition ${n} from system: Device or resource busy\n`); ctx.out('\nThe kernel still uses the old partitions. The new table will be used at the next reboot. \n'); }
          ctx.out('Syncing disks.\n\n');
          return 0;
        }
        case 'q': ctx.out('\n'); return 0;
        case 'b': case 'c': case 'u': case 'x': case 'I': case 'O': case 'G': case 's': case 'M': ctx.err(`${command}: このコマンドは練習用の環境では使えません\n`); break;
        default: bad(`${command}: unknown command`);
      }
    }
  } catch (error) {
    if (!(error instanceof Eof)) throw error;
    ctx.out('\n');
    return 1;
  }
}
const chs = (sector: number) => { const s = sector % 63 + 1, h = Math.floor(sector / 63) % 255, c = Math.min(1023, Math.floor(sector / 16065)); return `${c}/${h}/${s}`; };

// gdisk
const GHELP = `b\tback up GPT data to a file
c\tchange a partition's name
d\tdelete a partition
i\tshow detailed information on a partition
l\tlist known partition types
n\tadd a new partition
o\tcreate a new empty GUID partition table (GPT)
p\tprint the partition table
q\tquit without saving changes
r\trecovery and transformation options (experts only)
s\tsort partitions
t\tchange a partition's type code
v\tverify disk
w\twrite table to disk and exit
x\textra functionality (experts only)
?\tprint this menu
`;
// Its sizes: "1024.0 MiB", "10.0 GiB".
function gsize(sectors: number): string {
  let value = sectors * SECTOR, power = 0;
  while (Math.floor(value) > 1024 && power < 6) { value /= 1024; power++; }
  return power ? `${value.toFixed(1)} ${'KMGTPE'[power - 1]}iB` : `${value} bytes`;
}
const gfree = (disk: Disk, t: Table) => { const out: [number, number][] = []; let at = 34; for (const part of inOrder(t.parts)) { if (part.start > at) out.push([at, part.start - 1]); at = end(part) + 1; } if (at <= lastSector(disk) - 33) out.push([at, lastSector(disk) - 33]); return out; };
function gprint(disk: Disk, t: Table, path: string): string {
  const free = gfree(disk, t).reduce((sum, [a, b]) => sum + b - a + 1, 0);
  return `Disk ${path}: ${disk.bytes / SECTOR} sectors, ${gsize(disk.bytes / SECTOR)}\n${disk.model ? `Model: ${disk.model.padEnd(16)}\n` : ''}Sector size (logical/physical): 512/512 bytes\nDisk identifier (GUID): ${t.id}\nPartition table holds up to 128 entries\nMain partition table begins at sector 2 and ends at sector 33\nFirst usable sector is 34, last usable sector is ${lastSector(disk) - 33}\nPartitions will be aligned on 2048-sector boundaries\nTotal free space is ${free} sectors (${gsize(free)})\n\nNumber  Start (sector)    End (sector)  Size       Code  Name\n${[...t.parts].sort((a, b) => a.n - b.n).map(part => `${String(part.n).padStart(4)}  ${String(part.start).padStart(14)}  ${String(end(part)).padStart(14)}   ${gsize(part.sectors).padEnd(11)} ${(typeOf(part.type).code ?? '8300').padEnd(4)}  ${part.name ?? ''}\n`).join('')}`;
}
async function gdisk(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx, opts = options(ctx, args, 'l');
  ctx.out(`GPT fdisk (gdisk) version ${m.distro === 'ubuntu' ? '1.0.10' : '1.0.7'}\n\n`);
  let [path] = opts.rest;
  if (!path && opts.has('l')) return 0;
  if (!path) { path = (await ask(ctx, 'Type device filename, or press <Enter> to exit: ')) ?? ''; if (!path) return 0; }
  const block = open(ctx, path);
  if (typeof block === 'string') { ctx.err(block === 'Permission denied' ? `Problem opening ${path} for reading! Error is 13.\nYou must run this program as root or use sudo!\n` : `Problem opening ${path} for reading! Error is 2.\nThe specified file does not exist!\n`); return opts.has('l') ? 1 : 0; }
  if (block.kind !== 'disk') { ctx.err(`${path}: このデバイスを区切る練習は、この環境ではできません。ディスク全体（/dev/sdb など）を指定してください\n`); return 1; }
  const disk = block.disk!, old = disk.table;
  let t: Table = old?.kind === 'gpt' ? structuredClone(old) : { kind: 'gpt', id: uuid(m).toUpperCase(), parts: (old?.parts ?? []).filter(part => !isExtended(part)).map(part => ({ ...part, uuid: uuid(m), name: typeOf(part.type).gdisk })) };
  ctx.out(`Partition table scan:\n  MBR: ${old ? old.kind === 'gpt' ? 'protective' : 'MBR only' : 'not present'}\n  BSD: not present\n  APM: not present\n  GPT: ${old?.kind === 'gpt' ? 'present' : 'not present'}\n\n`);
  const l = opts.has('l');
  ctx.out(old?.kind === 'gpt' ? 'Found valid GPT with protective MBR; using GPT.\n' : !old ? 'Creating new GPT entries in memory.\n'
    : `\n***************************************************************\nFound invalid GPT and valid MBR; converting MBR to GPT format\nin memory. ${l ? '' : "THIS OPERATION IS POTENTIALLY DESTRUCTIVE! Exit by\ntyping 'q' if you don't want to convert your MBR partitions\nto GPT format!"}\n***************************************************************\n\n`);
  if (l) { ctx.out(gprint(disk, t, path)); return 0; }
  const last = lastSector(disk) - 33;
  const line = async (prompt: string) => (await ask(ctx, prompt))?.trim() ?? null;
  const choose = async (): Promise<Part | null> => {
    const numbers = t.parts.map(part => part.n).sort((a, b) => a - b);
    if (!numbers.length) { ctx.out('No partitions\n'); return null; }
    if (numbers.length === 1) { ctx.out(`Using ${numbers[0]}\n`); return t.parts[0]; }
    for (;;) {
      const text = await line(`Partition number (${numbers[0]}-${numbers.at(-1)}): `);
      if (text === null) return null;
      const part = t.parts.find(entry => entry.n === Number(text));
      if (part || (/^\d+$/.test(text) && Number(text) >= numbers[0] && Number(text) <= numbers.at(-1)!)) return part ?? null;
    }
  };
  const retype = async (part: Part): Promise<void> => {
    ctx.out(`Current type is ${typeOf(part.type).code} (${typeOf(part.type).gdisk})\n`);
    for (;;) {
      const text = await line('Hex code or GUID (L to show codes, Enter = 8300): ');
      if (text === null) return;
      if (/^l$/i.test(text)) { ctx.out(`${TYPES.filter(type => type.code).sort((a, b) => a.code! < b.code! ? -1 : 1).map(type => `${type.code!.toLowerCase()} ${type.gdisk}\n`).join('')}（練習用に、よく使うものだけを並べています）\n`); continue; }
      const type = TYPES.find(entry => entry.code && (entry.code === (text || '8300').toUpperCase().padStart(4, '0') || entry.guid === text.toUpperCase()));
      if (!type) { ctx.out('Unknown type code\n'); continue; }
      part.type = type.key; part.name = type.gdisk;
      ctx.out(`Changed type of partition to '${type.gdisk}'\n`);
      return;
    }
  };
  // A sector, or a size from the start (+) or the end (-) of what is free.
  const sector = async (prompt: string, low: number, high: number, fallback: number, plus: number): Promise<number | null> => {
    for (;;) {
      const text = await line(prompt);
      if (text === null) return null;
      if (text === '') return fallback;
      const size = /^([+-]?)(\d+)([KMGTP]?)$/i.exec(text);
      if (!size) continue;
      const count = size[3] ? sizeOf(size[2] + size[3])! / SECTOR : Number(size[2]);
      const n = size[1] === '+' ? plus + count : size[1] === '-' ? high - count + 1 : count;
      if (n >= low && n <= high) return n;
      if (n === 0) return fallback;
    }
  };
  for (;;) {
    const command = await line('\nCommand (? for help): ');
    if (command === null) return 0;
    switch (command[0]?.toLowerCase()) {
      case 'p': ctx.out(gprint(disk, t, path)); break;
      case 'n': {
        const free = Array.from({ length: 128 }, (_, i) => i + 1).filter(k => !t.parts.some(part => part.n === k)), room = gfree(disk, t).filter(([a, b]) => up(a) <= b);
        if (!room.length) { ctx.out('No free sectors available\n'); break; }
        let n = free[0];
        for (;;) { const text = await line(`Partition number (${free[0]}-128, default ${free[0]}): `); if (text === null) return 0; if (text === '') break; n = Number(text); if (free.includes(n)) break; if (/^\d+$/.test(text) && n >= free[0] && n <= 128) { ctx.out(`Value out of range\n`); } else if (/^\d+$/.test(text)) ctx.out('Value out of range\n'); }
        // It offers the first of the largest free stretch.
        const best = room.reduce((a, b) => b[1] - b[0] > a[1] - a[0] ? b : a);
        let start = await sector(`First sector (34-${last}, default = ${up(best[0])}) or {+-}size{KMGTP}: `, 34, last, up(best[0]), up(best[0]));
        if (start === null) return 0;
        const gap = gfree(disk, t).find(([a, b]) => start! >= a && start! <= b);
        if (!gap) { ctx.out('Sector is already used\n'); break; }
        if (start % GRAIN && up(start) <= gap[1]) { ctx.out(`Information: Moved requested sector from ${start} to ${up(start)} in\norder to align on 2048-sector boundaries.\nUse 'l' on the experts' menu to adjust alignment\n`); start = up(start); }
        const aligned = Math.floor((gap[1] + 1) / GRAIN) * GRAIN - 1, fallback = aligned > start ? aligned : gap[1];
        const stop = await sector(`Last sector (${start}-${gap[1]}, default = ${fallback}) or {+-}size{KMGTP}: `, start, gap[1], fallback, start - 1);
        if (stop === null) return 0;
        const part: Part = { n, start, sectors: stop - start + 1, type: 'linux', uuid: uuid(m), name: 'Linux filesystem' };
        t.parts.push(part);
        await retype(part);
        break;
      }
      case 'd': { const part = await choose(); if (part) t.parts = t.parts.filter(other => other !== part); break; }
      case 't': { const part = await choose(); if (part) await retype(part); break; }
      case 'c': { const part = await choose(); if (part) { const name = await line('Enter name: '); if (name !== null) part.name = name; } break; }
      case 'i': {
        const part = await choose();
        if (part) ctx.out(`Partition GUID code: ${typeOf(part.type).guid} (${typeOf(part.type).gdisk})\nPartition unique GUID: ${part.uuid.toUpperCase()}\nFirst sector: ${part.start} (at ${gsize(part.start)})\nLast sector: ${end(part)} (at ${gsize(end(part))})\nPartition size: ${part.sectors} sectors (${gsize(part.sectors)})\nAttribute flags: 0000000000000000\nPartition name: '${part.name ?? ''}'\n`);
        break;
      }
      case 'l': ctx.out(`${TYPES.filter(type => type.code).map(type => `${type.code!.toLowerCase()} ${type.gdisk}\n`).join('')}（練習用に、よく使うものだけを並べています）\n`); break;
      case 'o': {
        const sure = await line('This option deletes all partitions and creates a new protective MBR.\nProceed? (Y/N): ');
        if (/^y/i.test(sure ?? '')) t = { kind: 'gpt', id: uuid(m).toUpperCase(), parts: [] };
        break;
      }
      case 's': t.parts = inOrder(t.parts).map((part, i) => ({ ...part, n: i + 1 })); ctx.out('You may need to edit /etc/fstab and/or your boot loader configuration!\n'); break;
      case 'v': { const free = gfree(disk, t), sum = free.reduce((total, [a, b]) => total + b - a + 1, 0), most = Math.max(0, ...free.map(([a, b]) => b - a + 1)); ctx.out(`\nNo problems found. ${sum} free sectors (${gsize(sum)}) available in ${free.length}\nsegments, the largest of which is ${most} (${gsize(most)}) in size.\n`); break; }
      case 'w': {
        const sure = await line('\nFinal checks complete. About to write GPT data. THIS WILL OVERWRITE EXISTING\nPARTITIONS!!\n\nDo you want to proceed? (Y/N): ');
        if (!/^y/i.test(sure ?? '')) { ctx.out('Aborting write of new partition table.\n'); break; }
        ctx.out(`OK; writing new GUID partition table (GPT) to ${path}.\n`);
        if (commit(ctx, disk, t).length) ctx.out('Warning: The kernel is still using the old partition table.\nThe new table will be used at the next reboot or after you\nrun partprobe(8) or kpartx(8)\n');
        ctx.out('The operation has completed successfully.\n');
        return 0;
      }
      case 'q': return 0;
      case 'b': case 'r': case 'x': ctx.err(`${command[0]}: このコマンドは練習用の環境では使えません\n`); break;
      default: ctx.out(GHELP);
    }
  }
}

// parted
const PHELP = `  align-check TYPE N                       check partition N for TYPE(min|opt)
        alignment
  help [COMMAND]                           print general help, or help on
        COMMAND
  mklabel,mktable LABEL-TYPE               create a new disklabel (partition
        table)
  mkpart PART-TYPE [FS-TYPE] START END     make a partition
  name NUMBER NAME                         name partition NUMBER as NAME
  print [devices|free|list,all]            display the partition table, or
        available devices, or free space, or all found partitions
  quit                                     exit program
  rescue START END                         rescue a lost partition near START
        and END
  resizepart NUMBER END                    resize partition NUMBER
  rm NUMBER                                delete partition NUMBER
  select DEVICE                            choose the device to edit
  disk_set FLAG STATE                      change the FLAG on selected device
  disk_toggle [FLAG]                       toggle the state of FLAG on selected
        device
  set NUMBER FLAG STATE                    change the FLAG on partition NUMBER
  toggle [NUMBER [FLAG]]                   toggle the state of FLAG on partition
        NUMBER
  type NUMBER TYPE-ID or TYPE-UUID         type set TYPE-ID or TYPE-UUID of
        partition NUMBER
  unit UNIT                                set the default unit to UNIT
  version                                  display the version number and
        copyright information of GNU Parted
`;
const UNITS: Record<string, number> = { b: 1, s: 512, kb: 1e3, mb: 1e6, gb: 1e9, tb: 1e12, kib: 1024, mib: MiB, gib: GiB, tib: 1024 * GiB, k: 1e3, m: 1e6, g: 1e9, t: 1e12 };
const UNIT_NAMES: Record<string, string> = { b: 'B', s: 's', kb: 'kB', mb: 'MB', gb: 'GB', tb: 'TB', kib: 'kiB', mib: 'MiB', gib: 'GiB', tib: 'TiB' };
// A place on the disk in the chosen unit; "compact" takes the one that suits.
function place(bytes: number, unit: string, disk: Disk): string {
  if (unit === 's') return `${Math.floor(bytes / SECTOR)}s`;
  if (unit === '%') return `${(bytes / disk.bytes * 100).toFixed(bytes / disk.bytes * 100 < 9.995 ? 2 : bytes / disk.bytes < 0.9995 ? 1 : 0)}%`;
  if (unit === 'compact') unit = bytes >= 1e13 ? 'tb' : bytes >= 1e10 ? 'gb' : bytes >= 1e7 ? 'mb' : bytes >= 1e4 ? 'kb' : 'b';
  if (unit === 'b' && bytes) return `${bytes}B`;
  const value = bytes / UNITS[unit];
  return `${value.toFixed(value < 9.995 ? 2 : value < 99.95 ? 1 : 0)}${UNIT_NAMES[unit]}`;
}
const LABELS = ['aix', 'amiga', 'bsd', 'dvh', 'gpt', 'mac', 'msdos', 'pc98', 'sun', 'atari', 'loop'];
const FLAGS = ['boot', 'esp', 'lvm', 'raid', 'swap', 'bios_grub', 'legacy_boot', 'hidden', 'msftdata', 'lba', 'root'];
const FILE_SYSTEMS = ['ext2', 'ext3', 'ext4', 'xfs', 'btrfs', 'fat16', 'fat32', 'linux-swap', 'ntfs', 'hfs', 'hfs+', 'jfs', 'reiserfs', 'udf'];
const FLAG_TYPE: Record<string, string> = { boot: 'efi', esp: 'efi', lvm: 'lvm', raid: 'raid', swap: 'swap', bios_grub: 'bios', msftdata: 'msdata' };
const flagsOf = (t: Table, part: Part) => t.kind === 'gpt' ? ({ efi: ['boot', 'esp'], lvm: ['lvm'], raid: ['raid'], swap: ['swap'], bios: ['bios_grub'], msdata: ['msftdata'] } as Record<string, string[]>)[part.type] ?? [] : [...part.boot ? ['boot'] : [], ...({ lvm: ['lvm'], raid: ['raid'], swap: ['swap'], efi: ['esp'], extlba: ['lba'], fat32lba: ['lba'] } as Record<string, string[]>)[part.type] ?? []];
class Stop extends Error { status: number; constructor(message: string, status = 1) { super(message); this.status = status; } }

async function parted(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx;
  if (args.some(arg => arg === '--version' || arg === '-v')) { ctx.out(`parted (GNU parted) ${m.distro === 'ubuntu' ? '3.6' : '3.5'}\nCopyright (C) 2023 Free Software Foundation, Inc.\n`); return 0; }
  const opts = options(ctx, args, 'sla:', { script: 's', list: 'l', align: 'a' }, { first: true });
  const script = opts.has('s'), words = [...opts.rest];
  if (!isRoot(ctx)) ctx.err('WARNING: You are not superuser.  Watch out for permissions.\n');
  let unit = 'compact', changed = false, disk: Disk | null = null, path = '';
  const fail = (text: string, status = 1): never => { throw new Stop(`Error: ${text}\n`, status); };
  const select = (name: string) => {
    const block = open(ctx, name);
    if (typeof block === 'string') return fail(block === 'No medium found' ? `Error opening ${name}: No medium found` : block === 'No such file or directory' ? `Could not stat device ${name} - No such file or directory.` : `Error opening ${name}: ${block}`);
    if (block.kind !== 'disk') return fail(`${name}: この環境では、ディスク全体（/dev/sdb など）を指定してください`);
    disk = block.disk!; path = name;
  };
  // The file system named for a new partition shows until parted reads the disk again.
  const named = new Map<string, string>();
  const print = (d: Disk, name: string, free = false) => {
    const t = d.table, content = disks(m).contents[`${d.name}@0`];
    if (!t && !content) ctx.err(`Error: ${name}: unrecognised disk label\n`);
    ctx.out(`Model: ${d.model ? `${d.vendor} ${d.model}` : 'Unknown'} (scsi)\nDisk ${name}: ${place(d.bytes, unit, d)}\nSector size (logical/physical): 512B/512B\nPartition Table: ${t ? t.kind === 'gpt' ? 'gpt' : 'msdos' : content ? 'loop' : 'unknown'}\nDisk Flags: \n`);
    if (!t) { if (content) ctx.out(`\n${rows(['Number', 'Start', 'End', 'Size', 'File system', 'Flags'], [[' 1', place(0, unit, d), place(d.bytes - (unit === 's' ? 1 : 0), unit, d), place(d.bytes, unit, d), content.type, '']])}\n`); return; }
    const gpt = t.kind === 'gpt';
    const line = (number: string, start: number, sectors: number, fs: string, part?: Part) => [number, place(start * SECTOR, unit, d), place(unit === 's' ? (start + sectors - 1) * SECTOR : (start + sectors) * SECTOR - (unit === 'b' ? 1 : 0), unit, d), place(sectors * SECTOR, unit, d),
      ...gpt ? [fs, part?.name ?? ''] : [part ? isExtended(part) ? 'extended' : part.n > 4 ? 'logical' : 'primary' : '', fs], part ? flagsOf(t, part).join(', ') : ''];
    const parts = inOrder(t.parts).map(part => ({ start: part.start, row: line(String(part.n).padStart(2), part.start, part.sectors, isExtended(part) ? '' : fsName(contentOf(m, partKey(d, part))?.type) || named.get(part.uuid) || '', part) }));
    if (free) {
      const extended = t.parts.find(isExtended);
      let at = gpt ? 34 : 2;
      const holes: [number, number][] = [];
      for (const part of inOrder(t.parts.filter(entry => gpt || entry.n <= 4))) { if (part.start > at) holes.push([at, part.start - 1]); at = end(part) + 1; }
      if (at <= lastSector(d) - (gpt ? 33 : 0)) holes.push([at, lastSector(d) - (gpt ? 33 : 0)]);
      if (extended) {
        at = extended.start + 2;
        for (const part of inOrder(t.parts.filter(entry => entry.n > 4))) { const to = Math.floor(part.start / 2040) * 2040 - 1; if (to > at) holes.push([at, to]); at = end(part) + 1; }
        if (at < end(extended)) holes.push([at, end(extended)]);
      }
      for (const [a, b] of holes) parts.push({ start: a, row: line('', a, b - a + 1, 'Free Space') });
      parts.sort((a, b) => a.start - b.start);
    }
    ctx.out(`\n${rows(gpt ? ['Number', 'Start', 'End', 'Size', 'File system', 'Name', 'Flags'] : ['Number', 'Start', 'End', 'Size', 'Type', 'File system', 'Flags'], parts.map(part => part.row))}\n`);
  };
  if (opts.has('l')) { for (const d of disks(m).list.filter(entry => !entry.rom)) { if (!isRoot(ctx)) continue; print(d, `/dev/${d.name}`); ctx.out('\n'); } return 0; }
  const interactive = words.length < 2 && !script;
  // A word of the command line, or typed at a prompt; what is typed further on the line answers the next prompts.
  const next = async (prompt: string, missing: string, fallback?: string): Promise<string> => {
    if (words.length) return words.shift()!;
    if (script) return fail(missing);
    for (;;) {
      const text = await ask(ctx, `${prompt}${fallback !== undefined ? `  [${fallback}]` : ''}? `);
      if (text === null) throw new Stop('\n');
      if (!text.trim() && fallback === undefined) continue;
      words.push(...split(text.trim() || fallback || "''"));
      return words.shift() ?? '';
    }
  };
  const yes = async (kind: string, text: string, choices: [string, string]): Promise<boolean> => {
    if (script) return fail(text.split('\n').join('\n'));
    ctx.out(`${kind}: ${text}\n`);
    for (;;) {
      const reply = words.length ? words.shift()! : await ask(ctx, `${choices.join('/')}? `);
      if (reply === null) throw new Stop('\n');
      for (const word of split(reply)) {
        const hit = choices.findIndex(choice => word && choice.toLowerCase().startsWith(word.toLowerCase()));
        if (hit >= 0) return hit === 0;
        ctx.err(`parted: invalid token: ${word}\n`);
      }
    }
  };
  const label = (): Table => disk!.table ?? fail(`${path}: unrecognised disk label`);
  const numbered = async (): Promise<Part> => {
    const t = label(), text = await next('Partition number', 'Expecting a partition number.');
    if (!/^\d+$/.test(text)) return fail('Expecting a partition number.');
    return t.parts.find(part => part.n === Number(text)) ?? fail("Partition doesn't exist.");
  };
  // Where on the disk. A round number of MiB is meant to the sector; others move to the nearest 1 MiB boundary.
  const where = (text: string, closing: boolean): number => {
    const size = /^(-?)(\d+(?:\.\d+)?)(%|[a-zA-Z]+)?$/.exec(text);
    if (!size || (size[3] && size[3] !== '%' && !(size[3].toLowerCase() in UNITS))) return fail(`Invalid number.`);
    const name = size[3]?.toLowerCase() ?? (unit === 'compact' ? 'mb' : unit);
    let bytes = name === '%' ? disk!.bytes * Number(size[2]) / 100 : Number(size[2]) * UNITS[name];
    if (size[1]) bytes = disk!.bytes - bytes;
    if (bytes > disk!.bytes) return fail(`The location ${text} is outside of the device ${path}.`);
    if (name === 's' || name === 'b') return Math.floor(bytes / SECTOR);
    const near = Math.round(bytes / MiB) * GRAIN;
    return closing ? Math.min(near, lastSector(disk!) + 1) - 1 : near;
  };
  const save = (t: Table | null) => {
    changed = true;
    const stuck = commit(ctx, disk!, t);
    if (stuck.length) ctx.err(`Error: Partition(s) ${stuck.join(', ')} on ${path} have been written, but we have been unable to inform the kernel of the change, probably because it/they are in use.  As a result, the old partition(s) will remain in use.  You should reboot now before making further changes.\n`);
  };
  const run = async (command: string): Promise<'quit' | void> => {
    const all: Record<string, string> = { print: 'print', mklabel: 'mklabel', mktable: 'mklabel', mkpart: 'mkpart', rm: 'rm', name: 'name', set: 'set', toggle: 'toggle', resizepart: 'resizepart', unit: 'unit', select: 'select', quit: 'quit', help: 'help', '?': 'help', version: 'version', 'align-check': 'align-check', rescue: 'rescue', type: 'type', disk_set: 'disk_set', disk_toggle: 'disk_toggle' };
    const hits = command in all ? [command] : Object.keys(all).filter(name => name.startsWith(command));
    if (!command || !hits.length || (new Set(hits.map(hit => all[hit])).size > 1 && command !== 'p')) { ctx.out(interactive ? PHELP : `Usage: parted [OPTION]... [DEVICE [COMMAND [PARAMETERS]...]...]\nApply COMMANDs with PARAMETERS to DEVICE.  If no COMMAND(s) are given, run in\ninteractive mode.\n\nCOMMANDs:\n${PHELP}\nReport bugs to bug-parted@gnu.org\n`); words.length = 0; return; }
    switch (command === 'p' ? 'print' : all[hits[0]]) {
      case 'print': {
        const what = ['free', 'all', 'list', 'devices'].includes(words[0] ?? '') ? words.shift() : '';
        if (what === 'devices') ctx.out(disks(m).list.filter(d => !d.rom).map(d => `/dev/${d.name} (${place(d.bytes, 'compact', d)})\n`).join(''));
        else if (what === 'all' || what === 'list') for (const d of disks(m).list.filter(entry => !entry.rom)) { print(d, `/dev/${d.name}`); ctx.out('\n'); }
        else print(disk!, path, what === 'free');
        break;
      }
      case 'mklabel': {
        if (diskInUse(m, disk!)) fail(`Partition(s) on ${path} are being used.`);
        const kind = await next('New disk label type', 'Expecting a disk label type.');
        if (!LABELS.includes(kind)) { ctx.err(`parted: invalid token: ${kind}\n`); fail('Expecting a disk label type.'); }
        if (kind !== 'gpt' && kind !== 'msdos') fail(`${kind}: 練習用の環境で作れるのは gpt と msdos だけです`);
        if (disk!.table && !script && !await yes('Warning', `The existing disk label on ${path} will be destroyed and all data on\nthis disk will be lost. Do you want to continue?`, ['Yes', 'No'])) { words.length = 0; throw new Stop(''); }
        save({ kind: kind === 'gpt' ? 'gpt' : 'dos', id: kind === 'gpt' ? uuid(m).toUpperCase() : diskId(m), parts: [] });
        break;
      }
      case 'mkpart': {
        const t = structuredClone(label()), gpt = t.kind === 'gpt';
        let name = '', kind = 'primary', fs = '';
        if (gpt) name = await next('Partition name', 'Expecting a partition name.', '');
        else { kind = await next('Partition type', 'Expecting a partition type.', undefined); if (!['primary', 'extended', 'logical'].includes(kind)) { ctx.err(`parted: invalid token: ${kind}\n`); fail('Expecting a partition type.'); } }
        if (name === "''") name = '';
        if (kind !== 'extended') {
          if (words.length && FILE_SYSTEMS.includes(words[0].replace(/\(.*/, ''))) fs = words.shift()!;
          else if (!words.length && !script) fs = await next('File system type', 'Expecting a file system type.', 'ext2');
          else if (words.length && !/^-?[\d.]/.test(words[0])) { ctx.err(`parted: invalid token: ${words[0]}\n`); fail('Expecting a file system type.'); }
        }
        const first = await next('Start', 'Expecting a partition start.'), last = await next('End', 'Expecting a partition end.');
        let start = where(first, false), stop = where(last, true);
        const parts = t.parts, extended = parts.find(isExtended);
        if (kind === 'logical' && !extended) fail('No Implementation: This isn\'t supported: there is no extended partition.');
        if (stop <= start) fail("Can't have the end before the start! (start sector=" + `${start} length=${stop - start + 1})`);
        const free = kind === 'logical' ? gaps(disk!, t, extended) : gaps(disk!, t), wanted = [start, stop];
        const low = kind === 'logical' ? extended!.start : gpt ? 34 : 1;
        // What was asked for moves a little to fit: past the table at the disk's start, off the reserved end.
        if (start < GRAIN && (first === '0%' || kind === 'logical')) start = GRAIN;
        if (kind === 'logical' && start - extended!.start < GRAIN) start = extended!.start + GRAIN;
        let gap = free.find(([a, b]) => Math.max(a, start) - start <= (kind === 'logical' ? GRAIN * 2 : 0) && start <= b);
        if (gap) { start = Math.max(start, gap[0]); if (stop > gap[1] && /^(100%|-)/.test(last)) stop = Math.floor((gap[1] + 1) / GRAIN) * GRAIN - 1; }
        if (!gap || stop > gap[1]) {
          const used = parts.find(part => !isExtended(part) && wanted[0] >= part.start && wanted[0] <= end(part));
          const near: [number, number] = gap ? [start, gap[1]] : start < GRAIN && !used ? [low, Math.min(GRAIN - 1, stop)] : free.length ? [free[0][0], free[0][0]] : [0, 0];
          if (!free.length) fail(`Can't create any more partitions.`);
          const at = (sector: number) => place(sector * SECTOR, 'compact', disk!), wrap = `You requested a partition from ${first === '0' ? '0.00B' : place(rawBytes(first, unit), 'compact', disk!)} to ${place(rawBytes(last, unit), 'compact', disk!)} (sectors${script ? ' ' : '\n'}${Math.floor(rawBytes(first, unit) / SECTOR)}..${Math.floor(rawBytes(last, unit) / SECTOR)}).\nThe closest location we can manage is ${at(near[0])} to ${at(near[1])}${script ? ' ' : ' '}(sectors${script ? ' ' : '\n'}${near[0]}..${near[1]}).`;
          if (script) fail(wrap);
          if (!await yes('Warning', `${wrap}\nIs this still acceptable to you?`, ['Yes', 'No'])) throw new Stop('');
          [start, stop] = near; gap = undefined;
        }
        if (start % GRAIN && !script && !await yes('Warning', `The resulting partition is not properly aligned for best performance: ${start}s % 2048s != 0s`, ['Ignore', 'Cancel'])) throw new Stop('');
        const taken = new Set(parts.map(part => part.n));
        let n = kind === 'logical' ? 5 : 1;
        while (taken.has(n)) n++;
        if (!gpt && kind !== 'logical' && n > 4) fail('Too many primary partitions.');
        parts.push({ n, start, sectors: stop - start + 1, type: kind === 'extended' ? 'extlba' : fs.startsWith('linux-swap') ? 'swap' : /^fat/.test(fs) && !gpt ? 'fat32lba' : /^(fat|ntfs)/.test(fs) ? 'msdata' : 'linux', uuid: uuid(m), ...name && { name } });
        if (fs && fs !== 'linux-swap') named.set(parts.at(-1)!.uuid, fs);
        save(t);
        break;
      }
      case 'rm': { const part = await numbered(); if (disks(m).mounts.some(mount => mount.key === partKey(disk!, part)) && !await yes('Warning', `Partition ${partName(path, part.n)} is being used. Are you sure you want to continue?`, ['Yes', 'No'])) throw new Stop(''); save({ ...disk!.table!, parts: disk!.table!.parts.filter(other => other !== part && !(isExtended(part) && other.n > 4)).map(other => disk!.table!.kind === 'dos' && part.n > 4 && other.n > part.n ? { ...other, n: other.n - 1 } : other) }); break; }
      case 'name': { const part = await numbered(); if (label().kind !== 'gpt') fail('msdos disk labels do not support partition names.'); part.name = await next('Partition name', 'Expecting a partition name.', part.name ?? ''); save(structuredClone(disk!.table)); break; }
      case 'resizepart': {
        const part = await numbered(), stop = where(await next('End', 'Expecting a partition end.', words.length ? undefined : place((end(part) + 1) * SECTOR, 'compact', disk!)), true);
        const limit = (inOrder(label().parts).find(other => other.start > part.start)?.start ?? usable(disk!, label())[1] + 1) - 1, to = Math.min(stop, limit === usable(disk!, label())[1] ? Math.floor((limit + 1) / GRAIN) * GRAIN - 1 : Infinity);
        if (to > limit) fail("Can't have overlapping partitions.");
        if (to < end(part) && !await yes('Warning', 'Shrinking a partition can cause data loss, are you sure you want to\ncontinue?', ['Yes', 'No'])) throw new Stop('');
        named.clear();
        const t = structuredClone(label());
        t.parts.find(other => other.n === part.n)!.sectors = to - part.start + 1;
        save(t);
        break;
      }
      case 'set': case 'toggle': {
        const part = await numbered(), flag = await next('Flag to Invert', 'Expecting a flag.');
        if (!FLAGS.includes(flag)) { ctx.err(`parted: invalid token: ${flag}\n`); fail('Unknown flag.'); }
        const now = flagsOf(label(), part).includes(flag), state = hits[0] === 'toggle' ? now ? 'off' : 'on' : words.length || script ? words.shift() ?? fail('Expecting a state.') : await next('New state', 'Expecting a state.', now ? '[on]/off' : 'on/[off]');
        const t = structuredClone(label()), mine = t.parts.find(other => other.n === part.n)!;
        if (t.kind === 'dos' && flag === 'boot') mine.boot = state === 'on';
        else if (flag in FLAG_TYPE) mine.type = state === 'on' ? FLAG_TYPE[flag] : 'linux';
        save(t);
        break;
      }
      case 'unit': { const text = (await next('Unit', 'Expecting a unit.', 'compact')).toLowerCase(); if (text !== 'compact' && text !== '%' && !(text in UNIT_NAMES)) fail('Expecting a unit.'); unit = text; break; }
      case 'select': select(await next('New device', 'Expecting a device.', path)); ctx.out(`Using ${path}\n`); break;
      case 'align-check': { const kind = await next('alignment type(min/opt)', 'Expecting an alignment type.', 'optimal'), part = await numbered(), good = part.start % (kind.startsWith('o') ? GRAIN : 1) === 0; ctx.out(good ? `${part.n} aligned\n` : `${part.n} not aligned: ${part.start}s % ${GRAIN}s != 0s\n`); if (!good) throw new Stop(''); break; }
      case 'help': ctx.out(PHELP); words.length = 0; break;
      case 'version': ctx.out(`GNU Parted ${m.distro === 'ubuntu' ? '3.6' : '3.5'}\n`); break;
      case 'quit': return 'quit';
      default: words.length = 0; throw absent('parted', hits[0]);
    }
  };
  try {
    select(words.shift() ?? (`/dev/${disks(m).list[0].name}`));
  } catch (error) { if (!(error instanceof Stop)) throw error; ctx.err(error.message); return error.status; }
  if (script || words.length) {
    let status = 0;
    try { while (words.length) if (await run(words.shift()!) === 'quit') break; } catch (error) { if (!(error instanceof Stop)) throw error; ctx.err(error.message); status = error.status; }
    if (changed && !script) ctx.out('Information: You may need to update /etc/fstab.\n\n');
    return status;
  }
  ctx.out(`GNU Parted ${m.distro === 'ubuntu' ? '3.6' : '3.5'}\nUsing ${path}\nWelcome to GNU Parted! Type 'help' to view a list of commands.\n`);
  for (;;) {
    const text = await ask(ctx, '(parted) ');
    if (text === null) { ctx.out('\n'); break; }
    words.push(...split(text.trim()));
    if (!words.length) continue;
    try { if (await run(words.shift()!) === 'quit') break; } catch (error) {
      if (error instanceof Usage) { ctx.err(error.message); continue; }
      if (!(error instanceof Stop)) throw error;
      ctx.err(error.message); words.length = 0;
    }
  }
  if (changed) ctx.out('Information: You may need to update /etc/fstab.\n\n');
  return 0;
}
const rawBytes = (text: string, unit: string) => { const size = /^-?([\d.]+)([a-zA-Z]*)/.exec(text); return size ? Number(size[1]) * (UNITS[size[2].toLowerCase()] ?? (unit === 'compact' ? 1e6 : UNITS[unit] ?? 1e6)) : 0; };
const split = (text: string) => (text.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map(word => word.length > 2 ? word.replace(/^(["'])(.*)\1$/, '$2') : word);
const fsName = (type?: string) => !type || type === 'LVM2_member' ? '' : type === 'swap' ? 'linux-swap(v1)' : type === 'vfat' ? 'fat32' : type === 'exfat' ? '' : type;
const rows = (heads: string[], body: string[][]) => table(heads, body, { gap: '  ' });

function partprobe(ctx: Ctx, args: string[]): number {
  const { m } = ctx, opts = options(ctx, args, 'sd', { summary: 's', 'dry-run': 'd' });
  let status = 0;
  for (const path of opts.rest.length ? opts.rest : disks(m).list.filter(disk => !disk.rom).map(disk => `/dev/${disk.name}`)) {
    const block = open(ctx, path);
    if (typeof block === 'string') { ctx.err(block === 'No such file or directory' ? `Error: Could not stat device ${path} - No such file or directory.\n` : `Error: Error opening ${path}: ${block}\n`); status = 1; continue; }
    if (!block.disk || block.kind !== 'disk') continue;
    const t = block.disk.table;
    if (opts.has('s') && t) ctx.out(`${path}: ${t.kind === 'gpt' ? 'gpt' : 'msdos'} partitions${[...t.parts].sort((a, b) => a.n - b.n).filter(part => t.kind === 'gpt' || part.n <= 4).map(part => ` ${part.n}${isExtended(part) ? ` <${t.parts.filter(other => other.n > 4).map(other => other.n).join(' ')}>` : ''}`).join('')}\n`);
    if (opts.has('d')) continue;
    const stuck = tell(ctx, block.disk);
    if (stuck.length) { ctx.err(`Error: Partition(s) ${stuck.join(', ')} on ${path} have been written, but we have been unable to inform the kernel of the change, probably because it/they are in use.  As a result, the old partition(s) will remain in use.  You should reboot now before making further changes.\n`); status = 1; }
  }
  return status;
}
// Only its listings: -l as fdisk does, -d to write a table down.
function sfdisk(ctx: Ctx, args: string[]): Promise<number> | number {
  const opts = options(ctx, args, 'ld', { list: 'l', dump: 'd' });
  if (opts.has('l')) return fdisk({ ...ctx, name: 'fdisk' }, ['-l', ...opts.rest]);
  if (!opts.has('d')) throw absent('sfdisk', '-l と -d のほか');
  for (const path of opts.rest) {
    const block = open(ctx, path);
    if (typeof block === 'string') { ctx.err(`sfdisk: cannot open ${path}: ${block}\n`); return 1; }
    const disk = standIn(block), t = disk.table;
    if (!t) { ctx.err(`sfdisk: ${path}: does not contain a recognized partition table\n`); return 1; }
    ctx.out(`label: ${t.kind}\nlabel-id: ${t.id}\ndevice: ${path}\nunit: sectors\n${t.kind === 'gpt' ? `first-lba: 2048\nlast-lba: ${lastSector(disk) - 33}\n` : ''}sector-size: 512\n\n${[...t.parts].sort((a, b) => a.n - b.n).map(part => `${partName(path, part.n)} : start=${String(part.start).padStart(12)}, size=${String(part.sectors).padStart(12)}, type=${t.kind === 'gpt' ? `${typeOf(part.type).guid}, uuid=${part.uuid.toUpperCase()}` : typeOf(part.type).hex}${part.name && t.kind === 'gpt' ? `, name="${part.name}"` : ''}${part.boot ? ', bootable' : ''}\n`).join('')}`);
  }
  return 0;
}

sbin('fdisk', 'gdisk', 'parted', 'partprobe', 'sfdisk');
only('ubuntu', 'gdisk');
programs({ fdisk, gdisk, parted, partprobe, sfdisk });
