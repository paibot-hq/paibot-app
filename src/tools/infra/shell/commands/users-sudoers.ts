// /etc/sudoers: reading it as sudo does (its includes, aliases and the places where it is wrong), and deciding who may run what.
import type { Machine, User } from '../machine.ts';
import { globRegex } from '../expand.ts';

export interface Fault { path: string; line: number; column: number; message: string; source: string; length: number; caret: boolean }
interface Command { text: string; not: boolean; nopasswd: boolean; setenv: boolean; runas: string[] | null; runasGroups: string[] | null }
interface Rule { users: string[]; hosts: string[]; commands: Command[] }
export interface Default { name: string; value: string | null; not: boolean; text: string }
export interface Sudoers {
  rules: Rule[]; defaults: Default[]; aliases: Record<string, string[]>; faults: Fault[]; files: string[];
  // Files left out, and why.
  refused: string[];
  // For visudo: aliases never used, and ones used but not there.
  warnings: string[];
}
const TAGS = /^(NOPASSWD|PASSWD|SETENV|NOSETENV|EXEC|NOEXEC|LOG_INPUT|NOLOG_INPUT|LOG_OUTPUT|NOLOG_OUTPUT|FOLLOW|NOFOLLOW|MAIL|NOMAIL|INTERCEPT|NOINTERCEPT)\s*:/;
const KNOWN = new Set('always_query_group_plugin always_set_home authenticate badpass_message closefrom_override compress_io editor env_check env_delete env_editor env_file env_keep env_reset exempt_group fast_glob fqdn ignore_dot insults iolog_dir lecture lecture_file listpw log_allowed log_denied log_host log_input log_output log_year logfile long_otp_prompt loglinelen mail_all_cmnds mail_always mail_badpass mail_no_host mail_no_perms mail_no_user mailerpath mailfrom mailsub mailto match_group_by_gid noexec pam_login_class pam_session passprompt passprompt_override passwd_timeout passwd_tries path_info preserve_groups pwfeedback requiretty root_sudo rootpw runas_default runaspw secure_path set_home set_logname set_utmp setenv shell_noargs stay_setuid syslog syslog_badpri syslog_goodpri targetpw timestamp_timeout timestamp_type timestampdir timestampowner tty_tickets umask umask_override use_pty user_command_timeouts utmp_runas verifypw visiblepw'.split(' '));

class Wrong extends Error { at: number; length: number; caret: boolean; constructor(at: number, length = 1, message = 'syntax error', caret = true) { super(message); this.at = at; this.length = length; this.caret = caret; } }
class Reader {
  text: string; at = 0;
  constructor(text: string) { this.text = text; }
  space() { while (/\s/.test(this.text[this.at] ?? '')) this.at++; }
  end() { this.space(); return this.at >= this.text.length; }
  peek() { this.space(); return this.text[this.at]; }
  token(): string { this.space(); return /^(?:(?:\\.|"[^"]*"|[^\s,=:()!\\])+:?|.)/.exec(this.text.slice(this.at))?.[0] ?? ''; }
  wrong(): Wrong {
    const token = this.token();
    // A path takes all that follows as its arguments, so the fault shows after them.
    if (token.startsWith('/')) return new Wrong(this.at + /^(?:\\.|[^,:=\\])*/.exec(this.text.slice(this.at))![0].length);
    if (/^"[^"]*$/.test(this.text.slice(this.at))) return this.unclosed();
    return new Wrong(this.at, Math.max(1, token.length));
  }
  unclosed() { return new Wrong(this.text.length, 1, 'unexpected line break in string'); }
  want(char: string) { if (this.peek() !== char) throw this.wrong(); this.at++; }
  word(): string {
    this.space();
    const found = /^(?:\\.|"[^"]*"|[^\s,=:()!\\])+/.exec(this.text.slice(this.at))?.[0];
    if (!found) throw this.wrong();
    this.at += found.length;
    return found;
  }
  list(): string[] {
    const out: string[] = [];
    do { let not = ''; while (this.peek() === '!') { not = not ? '' : '!'; this.at++; } out.push(not + this.word()); } while (this.peek() === ',' && ++this.at);
    return out;
  }
  commands(): Command[] {
    const out: Command[] = [];
    let runas: string[] | null = null, runasGroups: string[] | null = null, nopasswd = false, setenv = false;
    do {
      if (this.peek() === '(') {
        this.at++; runas = []; runasGroups = null;
        if (this.peek() !== ':' && this.peek() !== ')') runas = this.list();
        if (this.peek() === ':') { this.at++; runasGroups = this.list(); }
        this.want(')');
      }
      for (;;) { this.space(); const tag = TAGS.exec(this.text.slice(this.at)); if (!tag) break; this.at += tag[0].length; if (tag[1].endsWith('PASSWD')) nopasswd = tag[1] === 'NOPASSWD'; if (tag[1].endsWith('SETENV')) setenv = tag[1] === 'SETENV'; }
      let not = false;
      while (this.peek() === '!') { not = !not; this.at++; }
      this.space();
      const rest = this.text.slice(this.at);
      let text: string;
      if (/^(\/|sudoedit\b|list\b)/.test(rest)) { text = /^(?:\\.|[^,:=\\])*/.exec(rest)![0]; this.at += text.length; text = text.trim().replace(/\\([,:=\\ ])/g, '$1'); }
      else {
        if (/^"[^"]*$/.test(rest)) throw this.unclosed();
        const from = this.at;
        text = this.word();
        if (text !== 'ALL' && !/^[A-Z][A-Z0-9_]*$/.test(text)) throw new Wrong(from, text.length, 'expected a fully-qualified path name');
      }
      out.push({ text, not, nopasswd, setenv, runas, runasGroups });
    } while (this.peek() === ',' && ++this.at);
    if (this.peek() !== ':' && !this.end()) throw this.wrong();
    return out;
  }
}

export function readSudoers(m: Machine, path = '/etc/sudoers', { text, any = false }: { text?: string; any?: boolean } = {}): Sudoers {
  const out: Sudoers = { rules: [], defaults: [], aliases: {}, faults: [], files: [], refused: [], warnings: [] };
  const places: { name: string; kind: string; where: string }[] = [], used: { name: string; kind: string; where: string }[] = [];
  const file = (name: string, body: string | null, depth = 0) => {
    if (body === null) {
      const node = m.fs.has(name);
      if (!node) return;
      if (!any && node.uid !== 0) { out.refused.push(`${name} is owned by uid ${node.uid}, should be 0`); return; }
      if (!any && node.mode & 0o002) { out.refused.push(`${name} is world writable`); return; }
      if (!any && (node.mode & 0o020) && node.gid !== 0) { out.refused.push(`${name} is owned by gid ${node.gid}, should be 0`); return; }
      body = m.fs.text(node);
    }
    out.files.push(name);
    const lines = body.split('\n');
    for (let n = 0; n < lines.length; n++) {
      const first = n + 1;
      let line = lines[n];
      while (line.endsWith('\\') && n + 1 < lines.length) line = `${line.slice(0, -1)} ${lines[++n]}`;
      const include = /^\s*[@#]include(dir)?\s+(?:"([^"]+)"|(\S+))/.exec(line);
      if (include) {
        const target = include[2] ?? include[3];
        if (depth > 20) continue;
        if (!include[1]) { file(target, null, depth + 1); continue; }
        const dir = m.fs.has(target);
        if (dir?.type === 'd') for (const entry of m.fs.list(dir)) if (!entry.includes('.') && !entry.endsWith('~') && m.fs.has(`${target}/${entry}`)?.type === 'f') file(`${target}/${entry}`, null, depth + 1);
        continue;
      }
      const source = line.replace(/(^|\s)#(?!\d).*$/, '$1');
      if (!source.trim()) continue;
      try { statement(new Reader(source), `${name}:${first}`); } catch (error) {
        if (!(error instanceof Wrong)) throw error;
        out.faults.push({ path: name, line: first, column: error.at + 1, message: error.message, source, length: error.length, caret: error.caret });
      }
    }
  };
  const mention = (kind: string, items: readonly (string | null)[], where: string) => { for (const item of items) { const bare = item?.replace(/^!/, ''); if (bare && bare !== 'ALL' && /^[A-Z][A-Z0-9_]*$/.test(bare)) used.push({ name: bare, kind, where }); } };
  const statement = (r: Reader, where: string) => {
    const alias = /^\s*(User|Runas|Host|Cmnd|Cmd)_Alias\s+/.exec(r.text);
    if (alias) {
      const kind = alias[1] === 'Cmd' ? 'Cmnd' : alias[1];
      r.at = alias[0].length;
      do {
        const at = r.at, name = r.word();
        if (!/^[A-Z][A-Z0-9_]*$/.test(name)) throw new Wrong(at + /^\s*/.exec(r.text.slice(at))![0].length, name.length);
        r.want('=');
        const items = kind === 'Cmnd' ? r.commands().map(c => `${c.not ? '!' : ''}${c.text}`) : r.list();
        out.aliases[`${kind}:${name}`] = items; places.push({ name, kind, where: `${where}:${at + 1}` });
        mention(kind, items, `${where}:${at + 1}`);
      } while (r.peek() === ':' && ++r.at);
      if (!r.end()) throw r.wrong();
      return;
    }
    const setting = /^\s*Defaults(?:[@:>!]\S+)?(?:\s+|$)/.exec(r.text);
    if (setting) {
      let at = setting[0].length;
      for (const item of r.text.slice(at).match(/(?:"[^"]*"|[^,"])+/g) ?? []) {
        const clean = item.trim(), found = /^(!?)([\w]+)\s*(?:([-+]?=)\s*([\s\S]*))?$/.exec(clean);
        if (!found) throw new Wrong(at);
        if (!KNOWN.has(found[2])) throw new Wrong(at + /^\s*/.exec(item)![0].length + found[2].length, 1, `unknown defaults entry "${found[2]}"`, false);
        const value = found[4]?.replace(/^"(.*)"$/, '$1') ?? null;
        if (/^(timestamp_timeout|passwd_tries|passwd_timeout|loglinelen|umask)$/.test(found[2]) && value !== null && !/^-?\d+(\.\d+)?$/.test(value)) throw new Wrong(r.text.indexOf(found[4], at), 1, `value "${value}" is invalid for option "${found[2]}"`, false);
        out.defaults.push({ name: found[2], value, not: found[1] === '!', text: `${found[1]}${found[2]}${value === null ? '' : `${found[3]}${/\s/.test(value) ? `"${value}"` : value.replace(/([:=,\\])/g, '\\$1')}`}` });
        at += item.length + 1;
      }
      return;
    }
    const users = r.list();
    if (r.end()) throw new Wrong(r.text.length);
    const col = `${where}:${r.text.length + 1}`;
    // "who host = commands : host = commands"
    const named: string[] = [];
    do {
      const hosts = r.list();
      named.push(...hosts);
      if (r.end()) throw new Wrong(r.text.length);
      r.want('=');
      if (r.end()) throw new Wrong(r.text.length);
      const commands = r.commands();
      out.rules.push({ users, hosts, commands });
      for (const c of commands) { mention('Runas', c.runas ?? [], col); mention('Cmnd', [c.text], col); }
      if (r.peek() === ':' && !r.text.slice(r.at + 1).trim()) throw new Wrong(r.text.length);
    } while (r.peek() === ':' && ++r.at);
    mention('User', users, col);
    mention('Host', named, col);
  };
  file(path, text ?? null);
  for (const text of new Set(used.filter(one => !out.aliases[`${one.kind}:${one.name}`]).map(({ name, kind, where }) => `${where}: ${kind}_Alias "${name}" referenced but not defined`))) out.warnings.push(text);
  for (const { name, kind, where } of places) if (!used.some(u => u.name === name && u.kind === kind)) out.warnings.push(`Warning: ${where}: unused ${kind}_Alias "${name}"`);
  return out;
}
export const showFault = (f: Fault) => `${f.path}:${f.line}:${f.column}: ${f.message}\n${f.caret ? `${f.source}\n${' '.repeat(f.column - 1)}^${'~'.repeat(Math.max(0, f.length - 1))}\n` : ''}`;

export class Policy {
  m: Machine; s: Sudoers;
  constructor(m: Machine, s: Sudoers) { this.m = m; this.s = s; }
  setting(name: string): Default | undefined { return this.s.defaults.findLast(entry => entry.name === name); }
  // Whether an item of a list stands for this user: the last one that fits decides.
  private fits(list: readonly string[], one: (item: string) => boolean | null, kind: string, depth = 0): boolean | null {
    let answer: boolean | null = null;
    for (const item of list) {
      const not = item.startsWith('!'), bare = not ? item.slice(1) : item, alias = this.s.aliases[`${kind}:${bare}`];
      const hit = bare === 'ALL' ? true : alias && depth < 10 ? this.fits(alias, one, kind, depth + 1) : one(bare);
      if (hit !== null && hit !== false) answer = !not; else if (hit === false && alias) answer = not;
    }
    return answer;
  }
  user(list: readonly string[], user: User, kind = 'User'): boolean {
    const groups = this.m.cred(user).groups;
    return this.fits(list, item => item === user.name || item === `#${user.uid}` || (item.startsWith('%#') ? groups.includes(Number(item.slice(2))) : item.startsWith('%') && groups.some(gid => this.m.groupName(gid) === item.slice(1))), kind) === true;
  }
  rules(user: User): Rule[] {
    const host = this.m.hostname;
    return this.s.rules.filter(rule => this.user(rule.users, user) && this.fits(rule.hosts, item => item === host || item === host.split('.')[0], 'Host') === true);
  }
  // The command as sudoers writes it, against a program's path and its arguments.
  private command(spec: string, path: string, args: string[]): boolean {
    const [program, ...rest] = spec.split(/\s+/), canon = (name: string) => { try { return this.m.fs.resolve(name, { uid: 0, gid: 0, groups: [0] }, '/').path; } catch { return name; } };
    const here = canon(path);
    if (program.endsWith('/')) return here.slice(0, here.lastIndexOf('/')) === canon(program.slice(0, -1)) && !rest.length;
    if (/[*?[]/.test(program) ? !(globRegex(program).test(path) || globRegex(program).test(here)) || program.split('/').length !== path.split('/').length : canon(program) !== here) return false;
    if (!rest.length) return true;
    const wanted = rest.join(' ');
    return wanted === '""' ? args.length === 0 : globRegex(wanted).test(args.join(' '));
  }
  // The rule that decides (the last that fits), or null when nothing lets them.
  allows(user: User, path: string, args: string[], as: User, asGroup: string | null): { nopasswd: boolean; setenv: boolean; all: boolean } | null {
    if (user.uid === 0 && !this.rules(user).length) return null;
    let answer: { nopasswd: boolean; setenv: boolean; all: boolean } | null = null;
    for (const rule of this.rules(user)) for (const c of rule.commands) {
      const runas = c.runas === null ? as.uid === 0 : c.runas.length ? this.user(c.runas, as, 'Runas') : as.uid === user.uid;
      const group = asGroup === null || this.m.cred(as).groups.some(gid => this.m.groupName(gid) === asGroup) || (c.runasGroups !== null && this.fits(c.runasGroups, item => item === asGroup, 'Runas') === true);
      if (!(runas || (asGroup !== null && as.uid === user.uid && c.runasGroups !== null)) || !group) continue;
      const hit = this.fits([c.text], item => this.command(item, path, args), 'Cmnd');
      if (hit === null || hit === false) continue;
      answer = c.not ? null : { nopasswd: c.nopasswd, setenv: c.setenv || c.text === 'ALL', all: c.text === 'ALL' };
    }
    return answer;
  }
  // A command, or the commands an alias stands for.
  private spell(text: string, not: boolean, depth = 0): string {
    const list = this.s.aliases[`Cmnd:${text}`];
    return list && depth < 10 ? list.map(item => this.spell(item.replace(/^!/, ''), item.startsWith('!') !== not, depth + 1)).join(', ') : `${not ? '!' : ''}${text}`;
  }
  // How sudo -l shows what a user may run.
  listing(user: User): string {
    let out = '';
    for (const rule of this.rules(user)) {
      let lastWho = '', lastTags = '', line = '';
      for (const c of rule.commands) {
        const who = `(${c.runas === null ? 'root' : c.runas.length ? c.runas.join(', ') : user.name}${c.runasGroups ? ` : ${c.runasGroups.join(', ')}` : ''})`, tags = `${c.setenv ? 'SETENV: ' : ''}${c.nopasswd ? 'NOPASSWD: ' : ''}`;
        const text = this.spell(c.text, c.not);
        if (who !== lastWho) { if (line) out += `    ${line}\n`; line = `${who} ${tags}${text}`; } else line += `, ${tags === lastTags ? '' : tags || 'PASSWD: '}${text}`;
        lastWho = who; lastTags = tags;
      }
      out += `    ${line}\n`;
    }
    return out;
  }
}
