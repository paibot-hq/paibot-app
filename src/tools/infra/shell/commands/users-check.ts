// pwck and grpck (whether the account files hold together), vipw and vigr (editing them with the lock held).
import { absent, getopt } from './getopt.ts';
import { GROUP, GSHADOW, members, PASSWD, row, rows, save, SHADOW } from './users-db.ts';
import { programs, type Ctx } from '../shell.ts';
import { ROOT } from '../vfs.ts';
import { sbin } from '../world.ts';

const HELP = (name: string, files: string) => `Usage: ${name} [options] [${files}]\n\nOptions:\n${name === 'pwck' ? '  -b, --badname                 allow bad names\n' : ''}  -h, --help                    display this help message and exit\n${name === 'pwck' ? '  -q, --quiet                   report errors only\n' : ''}  -r, --read-only               display errors and warnings\n                                but do not change files\n  -R, --root CHROOT_DIR         directory to chroot into\n${name === 'pwck' ? '  -s, --sort                    sort entries by UID\n' : '  -s, --sort                    sort entries by GID\n'}\n`;
async function check(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh, name } = ctx, users = name === 'pwck', file = users ? PASSWD : GROUP, secret = users ? SHADOW : GSHADOW, help = HELP(name, users ? 'passwd [shadow]' : 'group [gshadow]');
  const { list, rest, error } = getopt(args, users ? 'bhqrR:s' : 'hrR:s', { badname: 'b', help: 'h', quiet: 'q', 'read-only': 'r', root: 'R', sort: 's' });
  // It reads its options twice, and complains each time.
  if (error) { ctx.err(`${`${name}: ${error}\n`.repeat(2)}${help}`); return 1; }
  const has = (key: string) => list.some(([k]) => k === key);
  if (has('h')) { ctx.out(help); return 0; }
  if (has('R')) return absent(ctx, 'R');
  if (rest.length) return absent(ctx, rest[0]);
  const fixing = !has('r');
  if (fixing && sh.cred.uid !== 0) { ctx.err(`${name}: Permission denied.\n${name}: cannot lock ${file}; try again later.\n`); return 4; }
  if (sh.cred.uid !== 0 && !m.fs.can(m.fs.has(secret)!, 4, sh.cred)) { ctx.err(`${name}: cannot open ${secret}\n`); return 3; }
  if (has('s')) { const by = (fields: string[]) => Number(fields[2]); save(m, file, rows(m, file).sort((a, b) => by(a) - by(b))); return 0; }
  let wrong = false, changed = false;
  const tell = (text: string) => { wrong = true; ctx.out(`${text}\n`); };
  const ask = async (question: string): Promise<boolean> => {
    if (!fixing) { ctx.out(`${question} No\n`); return false; }
    const answer = ctx.in.tty ? await sh.host.ask(`${question} `) : (ctx.out(`${question} `), await ctx.in.readLine());
    return /^[yY]/.test(answer ?? '');
  };
  const kept: string[][] = [], list_ = rows(m, file);
  for (const [i, fields] of list_.entries()) {
    const line = fields.join(':'), [who, , id, gid, , home, shell] = fields, before = kept.length;
    kept.push(fields);
    const drop = () => { kept.length = before; changed = true; };
    if (fields.length !== (users ? 7 : 4)) { tell(`invalid ${users ? 'password' : 'group'} file entry`); if (await ask(`delete line '${line}'?`)) drop(); continue; }
    if (list_.some((other, k) => k !== i && other[0] === who)) { tell(`duplicate ${users ? 'password' : 'group'} entry`); if (await ask(`delete line '${line}'?`)) { drop(); list_[i] = ['']; continue; } }
    if (!/^[a-z_][a-z0-9_.-]*\$?$/i.test(who) && !has('b')) tell(`invalid ${users ? 'user' : 'group'} name '${who}'`);
    if (!users) {
      for (const member of members(fields[3])) if (!row(m, PASSWD, member)) { tell(`group ${who}: no user ${member}`); if (await ask(`delete member '${member}'?`)) { kept[before] = [...fields.slice(0, 3), members(kept[before][3]).filter(one => one !== member).join(',')]; changed = true; } }
    } else {
      if (id === '4294967295') tell(`invalid user ID '${id}'`);
      if (!rows(m, GROUP).some(group => group[2] === gid) && !has('q')) tell(`user '${who}': no group ${gid}`);
      if (!m.fs.has(home || '/') && home !== '/nonexistent' && !has('q')) tell(`user '${who}': directory '${home}' does not exist`);
      if (shell && !m.fs.has(shell) && !has('q')) tell(`user '${who}': program '${shell}' does not exist`);
    }
    if (!row(m, secret, who)) {
      tell(`no matching ${users ? 'password' : 'group'} file entry in ${secret}`);
      if (await ask(`add ${users ? 'user' : 'group'} '${who}' in ${secret}?`)) { save(m, secret, [...rows(m, secret), users ? [who, fields[1], String(Math.floor(m.now() / 86400_000)), '0', '99999', '7', '', '', ''] : [who, '*', '', fields[3]]]); changed = true; }
    }
  }
  for (const fields of rows(m, secret)) if (!kept.some(([who]) => who === fields[0])) { tell(`no matching ${users ? 'password' : 'group'} file entry in ${file}`); if (await ask(`delete line '${fields.join(':')}'?`)) { save(m, secret, rows(m, secret).filter(one => one.join(':') !== fields.join(':'))); changed = true; } }
  if (kept.length !== list_.length || kept.some((fields, i) => fields !== list_[i])) save(m, file, kept);
  if (changed) ctx.out(`${name}: the files have been updated\n`); else if (wrong) ctx.out(`${name}: no changes\n`);
  return wrong ? 2 : 0;
}

async function editFile(ctx: Ctx, args: string[]): Promise<number> {
  const { m, m: { fs }, sh, name } = ctx, help = `Usage: ${name} [options]\n\nOptions:\n  -g, --group                   edit group database\n  -h, --help                    display this help message and exit\n  -p, --passwd                  edit passwd database\n  -q, --quiet                   quiet mode\n  -R, --root CHROOT_DIR         directory to chroot into\n  -s, --shadow                  edit shadow or gshadow database\n\n`;
  const { list, error } = getopt(args, 'ghpqR:s', { group: 'g', help: 'h', passwd: 'p', quiet: 'q', root: 'R', shadow: 's' });
  if (error) { ctx.err(`${name}: ${error}\n${help}`); return 1; }
  const has = (key: string) => list.some(([k]) => k === key);
  if (has('h')) { ctx.out(help); return 0; }
  if (has('R')) return absent(ctx, 'R');
  const group = has('g') || (name === 'vigr' && !has('p')), file = has('s') ? group ? GSHADOW : SHADOW : group ? GROUP : PASSWD, unchanged = () => { if (!has('q')) ctx.out(`${name}: ${file} is unchanged\n`); };
  if (sh.cred.uid !== 0) { ctx.err(`${name}: Permission denied.\n${name}: Couldn't lock file: Permission denied\n${name}: ${file} is unchanged\n`); return 5; }
  const { edit } = await import('./vi.ts'), copy = `${file}.edit`, old = fs.has(file)!, before = fs.text(old);
  m.put(copy, before, { mode: old.mode, gid: old.gid });
  const editor = sh.env('VISUAL') || sh.env('EDITOR') || 'vi', word = editor.trim().split(/\s+/)[0].split('/').pop()!;
  let status = 0;
  if (/^(vi|vim|view|nano|editor|vim\.\w+)$/.test(word)) await edit(ctx, copy); else { const child = sh.fork(); status = await child.isolated(() => child.runText(`${editor} ${copy}`)); }
  const after = m.text(copy);
  if (fs.has(copy)) fs.unlink(copy, ROOT);
  if (status) { ctx.err(`${name}: ${editor} returned with status ${status}\n`); unchanged(); return 1; }
  if (after === before) { unchanged(); return 0; }
  m.put(`${file}-`, before, { mode: old.mode, gid: old.gid });
  fs.write(file, after, ROOT);
  if (!has('q')) {
    const other = has('s') ? group ? GROUP : PASSWD : group ? GSHADOW : SHADOW;
    ctx.out(`You have modified ${file}.\nYou may need to modify ${other} for consistency.\nPlease use the command '${group ? 'vigr' : 'vipw'}${has('s') ? '' : ' -s'}' to do so.\n`);
  }
  return 0;
}
programs({ pwck: check, grpck: check, vipw: editFile, vigr: editFile });
sbin('pwck', 'grpck', 'vipw', 'vigr');
