// update-alternatives (Ubuntu): which of several programs a common name stands for. /usr/bin/editor is a link to
// /etc/alternatives/editor, and that one to the program chosen.
import type { Machine } from '../machine.ts';
import { PROGRAMS, programs, type Ctx } from '../shell.ts';
import { ROOT } from '../vfs.ts';
import './vi.ts';
import { only, prepareLast } from '../world.ts';

interface Choice { path: string; priority: number; slaves?: Record<string, string> }
interface Group { link: string; auto: boolean; slaves: Record<string, string>; choices: Choice[] }
const LANGUAGES = ['', 'da', 'de', 'fr', 'it', 'ja', 'pl', 'ru', 'tr'];
const manual = (name: string, program: string, languages = LANGUAGES): [Record<string, string>, Record<string, string>] => {
  const key = (lang: string) => lang ? `${name}.${lang}.1.gz` : `${name}.1.gz`, page = (lang: string, of: string) => `/usr/share/man/${lang ? `${lang}/` : ''}man1/${of}.1.gz`;
  return [Object.fromEntries(languages.map(lang => [key(lang), page(lang, name)])), Object.fromEntries(languages.map(lang => [key(lang), page(lang, program)]))];
};
const groups = (m: Machine): Record<string, Group> => m.part('alternatives', () => {
  const all: Record<string, Group> = { awk: { link: '/usr/bin/awk', auto: true, slaves: manual('awk', 'mawk', [''])[0], choices: [{ path: '/usr/bin/mawk', priority: 5, slaves: manual('awk', 'mawk', [''])[1] }] } };
  const [slaves, vim] = manual('editor', 'vim');
  all.editor = { link: '/usr/bin/editor', auto: true, slaves, choices: [{ path: '/bin/nano', priority: 40, slaves: manual('editor', 'nano', [''])[1] }, { path: '/usr/bin/vim.basic', priority: 30, slaves: vim }] };
  all.pager = { link: '/usr/bin/pager', auto: true, slaves: manual('pager', '', [''])[0], choices: [{ path: '/bin/more', priority: 50, slaves: manual('pager', 'more', [''])[1] }, { path: '/usr/bin/less', priority: 77, slaves: manual('pager', 'less', [''])[1] }] };
  for (const name of ['vi', 'view', 'vim']) { const [own, page] = manual(name, 'vim', name === 'vim' ? [] : LANGUAGES); all[name] = { link: `/usr/bin/${name}`, auto: true, slaves: own, choices: [{ path: '/usr/bin/vim.basic', priority: 30, slaves: page }] }; }
  return { groups: all };
}).groups;
const best = (group: Group) => group.choices.reduce<Choice | null>((top, one) => !top || one.priority > top.priority ? one : top, null);
const pointed = (m: Machine, name: string) => m.fs.has(`/etc/alternatives/${name}`, ROOT, '/', false)?.target ?? '';
function point(m: Machine, name: string, group: Group, path: string) {
  const { fs } = m, own = `/etc/alternatives/${name}`;
  if (pointed(m, name) !== path) { if (fs.has(own, ROOT, '/', false)) fs.unlink(own, ROOT); fs.symlink(path, own, ROOT); }
  const there = fs.has(group.link, ROOT, '/', false);
  if (there?.type !== 'l') { if (there) fs.unlink(group.link, ROOT); fs.symlink(own, group.link, ROOT); }
}

const COMMANDS = ['install', 'remove', 'remove-all', 'auto', 'display', 'query', 'list', 'get-selections', 'set-selections', 'config', 'set', 'all'];
const HELP = `Usage: update-alternatives [<option> ...] <command>

Commands:
  --install <link> <name> <path> <priority>
                           add a group of alternatives to the system.
  --remove <name> <path>   remove <path> from the <name> group alternative.
  --remove-all <name>      remove <name> group from the alternatives system.
  --auto <name>            switch the master link <name> to automatic mode.
  --display <name>         display information about the <name> group.
  --query <name>           machine parseable version of --display <name>.
  --list <name>            display all targets of the <name> group.
  --get-selections         list master alternative names and their status.
  --config <name>          show alternatives for the <name> group and ask the
                           user to select which one to use.
  --set <name> <path>      set <path> as alternative for <name>.

（練習用の環境で使えるものだけを並べています）
`;
async function updateAlternatives(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, all = groups(m), error = (text: string) => { ctx.err(`update-alternatives: error: ${text}\n`); return 2; };
  const misuse = (text: string) => { ctx.err(`update-alternatives: ${text}\n\nUse 'update-alternatives --help' for program usage information.\n`); return 2; };
  const given = args.filter(arg => !['--force', '--skip-auto', '--verbose', '--quiet'].includes(arg)), quiet = args.includes('--quiet'), what = given[0]?.replace(/^--/, ''), [, name, path] = given;
  if (what === 'help') { ctx.out(HELP); return 0; }
  if (what === 'version') { ctx.out('update-alternatives version 1.22.6.\n\nThis is free software; see the GNU General Public License version 2 or\nlater for copying conditions. There is NO warranty.\n'); return 0; }
  if (what === undefined) return misuse('need --display, --query, --list, --get-selections, --config, --set, --set-selections, --install, --remove, --all, --remove-all or --auto');
  if (!given[0].startsWith('--') || !COMMANDS.includes(what)) return misuse(given[0].startsWith('-') ? `unknown option '${given[0]}'` : `unknown argument '${given[0]}'`);
  if (what === 'set-selections' || what === 'all') { ctx.err(`update-alternatives: --${what}: このオプションは練習用の環境では使えません\n`); return 2; }
  if (what === 'get-selections') { for (const key of Object.keys(all).sort()) ctx.out(`${key.padEnd(30)} ${(all[key].auto ? 'auto' : 'manual').padEnd(8)} ${pointed(m, key)}\n`); return 0; }
  if (what === 'install' ? given.length < 5 : ['set', 'remove'].includes(what) ? path === undefined : name === undefined) return misuse(`--${what} needs ${what === 'install' ? '<link> <name> <path> <priority>' : ['set', 'remove'].includes(what) ? '<name> <path>' : '<name>'}`);
  const group = all[name];
  if (what !== 'install' && !group) return error(`no alternatives for ${name}`);
  // Points a group at a program and tells of it; only root can.
  const use = (key: string, target: string, auto: boolean): number => {
    const of = all[key], same = pointed(m, key) === target;
    if (same && of.auto === auto) return 0;
    if (!quiet && (!same || !auto)) ctx.out(`update-alternatives: using ${target} to provide ${of.link} (${key}) in ${auto ? 'auto' : 'manual'} mode\n`);
    if (sh.cred.uid !== 0) return error(same ? `unable to create file '/var/lib/dpkg/alternatives/${key}.dpkg-tmp': Permission denied` : `error creating symbolic link '/etc/alternatives/${key}.dpkg-tmp': Permission denied`);
    of.auto = auto;
    point(m, key, of, target);
    return 0;
  };
  switch (what) {
    case 'list': for (const one of group.choices) ctx.out(`${one.path}\n`); return 0;
    case 'display': case 'query': {
      const now = pointed(m, name), top = best(group)!.path;
      if (what === 'query') {
        const slaves = (list: Record<string, string>) => { const lines = Object.entries(list).map(([key, page]) => ` ${key} ${page}\n`).join(''); return lines ? `Slaves:\n${lines}` : ''; };
        ctx.out(`Name: ${name}\nLink: ${group.link}\n${slaves(group.slaves)}Status: ${group.auto ? 'auto' : 'manual'}\nBest: ${top}\nValue: ${now}\n${group.choices.map(one => `\nAlternative: ${one.path}\nPriority: ${one.priority}\n${slaves(one.slaves ?? {})}`).join('')}`);
        return 0;
      }
      ctx.out(`${name} - ${group.auto ? 'auto' : 'manual'} mode\n  link best version is ${top}\n  link currently points to ${now}\n  link ${name} is ${group.link}\n${Object.entries(group.slaves).map(([key, page]) => `  slave ${key} is ${page}\n`).join('')}`);
      for (const one of group.choices) ctx.out(`${one.path} - priority ${one.priority}\n${Object.entries(one.slaves ?? {}).map(([key, page]) => `  slave ${key}: ${page}\n`).join('')}`);
      return 0;
    }
    case 'auto': return use(name, best(group)!.path, true);
    case 'set': return group.choices.some(one => one.path === path) ? use(name, path, false) : error(`alternative ${path} for ${name} not registered; not setting`);
    case 'install': {
      const [, link, key, target, priority] = given;
      if (!link.startsWith('/') || !target.startsWith('/')) return error(`alternative ${link.startsWith('/') ? 'path' : 'link'} is not absolute as it should be: ${link.startsWith('/') ? target : link}`);
      if (!/^-?\d+$/.test(priority)) return error(`priority '${priority}' must be an integer`);
      if (!m.fs.has(target)) return error(`alternative path ${target} doesn't exist`);
      if (sh.cred.uid !== 0) return error(`unable to create file '/var/lib/dpkg/alternatives/${key}.dpkg-tmp': Permission denied`);
      const made = all[key] ??= { link, auto: true, slaves: {}, choices: [] }, old = made.choices.find(one => one.path === target);
      if (old) old.priority = Number(priority); else made.choices.push({ path: target, priority: Number(priority) });
      made.choices.sort((a, b) => a.path < b.path ? -1 : 1);
      return made.auto ? use(key, best(made)!.path, true) || (point(m, key, made, best(made)!.path), 0) : 0;
    }
    case 'remove': case 'remove-all': {
      if (what === 'remove' && !group.choices.some(one => one.path === path)) return 0;
      if (sh.cred.uid !== 0) return error(`unable to create file '/var/lib/dpkg/alternatives/${name}.dpkg-tmp': Permission denied`);
      group.choices = what === 'remove' ? group.choices.filter(one => one.path !== path) : [];
      if (!group.choices.length) { for (const link of [group.link, `/etc/alternatives/${name}`]) if (m.fs.has(link, ROOT, '/', false)) m.fs.unlink(link, ROOT); delete all[name]; return 0; }
      if (pointed(m, name) !== path) return 0;
      if (!group.auto) ctx.err(`update-alternatives: removing manually selected alternative - switching ${name} to auto mode\n`);
      return use(name, best(group)!.path, true);
    }
  }
  // --config: asks until the answer is one of the numbers, or empty.
  const width = Math.max(15, ...group.choices.map(one => one.path.length + 1)), rows = [best(group)!, ...group.choices];
  for (;;) {
    const now = group.auto ? 0 : 1 + group.choices.findIndex(one => one.path === pointed(m, name)), n = group.choices.length;
    ctx.out(`There ${n === 1 ? 'is 1 choice' : `are ${n} choices`} for the alternative ${name} (providing ${group.link}).\n\n  ${'Selection'.padEnd(12)} ${'Path'.padEnd(width)} ${'Priority'.padEnd(10)} Status\n${'-'.repeat(60)}\n${rows.map((one, i) => `${i === now ? '*' : ' '} ${String(i).padEnd(12)} ${one.path.padEnd(width)} ${`${one.priority < 0 ? '' : ' '}${one.priority}`.padEnd(10)} ${i ? 'manual' : 'auto'} mode\n`).join('')}\n`);
    const prompt = 'Press <enter> to keep the current choice[*], or type selection number: ';
    let answer: string | null;
    if (ctx.in.tty) answer = await sh.host.ask(prompt); else { ctx.out(prompt); answer = await ctx.in.readLine(); }
    if (answer === null || answer.trim() === '') return 0;
    if (/^\d+$/.test(answer.trim()) && rows[Number(answer)]) return use(name, rows[Number(answer)].path, Number(answer) === 0);
  }
}

programs({ 'update-alternatives': updateAlternatives, 'vim.basic': PROGRAMS.get('vim')! });
only('ubuntu', 'update-alternatives', 'vim.basic');
prepareLast(m => {
  if (m.distro !== 'ubuntu') return;
  m.fs.mkdirp('/etc/alternatives');
  m.put('/etc/alternatives/README', 'Please read the update-alternatives(1) man page for information on this\ndirectory and its contents.\n');
  for (const [name, group] of Object.entries(groups(m))) point(m, name, group, best(group)!.path);
});
