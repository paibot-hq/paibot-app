// rsyslog: /var/log/syslog, auth.log, messages, secure and the like, written from the journal's entries by the rules in
// /etc/rsyslog.conf and /etc/rsyslog.d. The rules are read when the daemon starts, and its files stay open: one moved away is
// still written to until the daemon gets a HUP, as logrotate sends it.
import type { Machine } from '../machine.ts';
import type { Ctx } from '../shell.ts';
import { globRegex } from '../expand.ts';
import { address, findUnit, journal, log, LOG_LISTENERS, reach, startUnit, UNIT_HUP, UNIT_STARTED, type LogEntry } from '../state.ts';
import { dirname, FsError, ROOT, type Inode } from '../vfs.ts';
import { prepare, prepareLast, sbin } from '../world.ts';
import { formatDate } from '../zone.ts';
import { persistent, settle, systemd } from './systemd.ts';
import { options, textPrograms } from './text-lib.ts';

export const FACILITIES: Record<string, number> = { kern: 0, user: 1, mail: 2, daemon: 3, auth: 4, syslog: 5, lpr: 6, news: 7, uucp: 8, cron: 9, authpriv: 10, ftp: 11, security: 4, ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`local${i}`, 16 + i])) };
export const PRIORITIES: Record<string, number> = { emerg: 0, panic: 0, alert: 1, crit: 2, err: 3, error: 3, warning: 4, warn: 4, notice: 5, info: 6, debug: 7 };
export const FACILITY_NAMES = Array.from({ length: 24 }, (_, i) => Object.keys(FACILITIES).find(name => FACILITIES[name] === i) ?? String(i));
export const PRIORITY_NAMES = ['emerg', 'alert', 'crit', 'err', 'warning', 'notice', 'info', 'debug'];
const VERSION = { ubuntu: '8.2312.0', rhel: '8.2412.0-1.el9' };
const told = (m: Machine, code = 0) => ` [v${VERSION[m.distro]}${code ? ` try https://www.rsyslog.com/e/${code} ` : ''}]`;

// What the settings come to, as plain data.
type Operand = { prop: string } | { text: string };
type Cond = { k: 'pri'; masks: number[] } | { k: 'cmp'; left: Operand; op: string; right: Operand } | { k: 'both' | 'any'; a: Cond; b: Cond } | { k: 'not'; a: Cond };
type Act = { k: 'file'; path: string; dynamic?: boolean; template?: string } | { k: 'forward'; host: string; port: number; proto: 'tcp' | 'udp'; template?: string } | { k: 'users' } | { k: 'stop' };
type Step = { k: 'if'; when: Cond; then: Step[]; other: Step[] } | { k: 'do'; act: Act; id: number };
interface Settings { steps: Step[]; templates: Record<string, string>; inputs: { proto: 'tcp' | 'udp'; port: number }[]; modules: string[]; look: string; mode: number; dirMode: number; reduce: boolean; errors: string[]; fatal: boolean }
// One log line on its way: also one that came from another computer.
interface Message { at: number; host: string; ident: string; pid?: number; text: string; priority: number; facility: number; from: string; input: string; hops: number }
interface Rsyslog {
  settings?: Settings; files: Record<string, number>; waiting: LogEntry[]; boot: number; starting: boolean; quiet: boolean;
  // Targets that failed, and until when they are left alone; the last line of each action, and how often it came again.
  broken: Record<string, number>; last: Record<string, { text: string; key: string; again: number; message: Message }>;
}
export const rsyslog = (m: Machine): Rsyslog => m.part('rsyslog', () => ({ files: {}, waiting: [], boot: 0, starting: false, quiet: true, broken: {}, last: {} }));

// Reading the settings
class Fault extends Error {}
class Reader {
  at = 0; text: string; path: string;
  constructor(text: string, path: string) { this.text = text; this.path = path; }
  get line() { return this.text.slice(0, this.at).split('\n').length; }
  get rest() { return this.text.slice(this.at); }
  space() { this.take(/^(?:\s+|#[^\n]*|\/\*[\s\S]*?\*\/)*/); }
  take(re: RegExp): RegExpExecArray | null { const found = re.exec(this.rest); if (found) this.at += found[0].length; return found; }
  // The rest of the line, one that ends in \ going on.
  row(): string { const found = this.take(/^(?:\\\n|[^\n])*/)!; return found[0].replace(/\\\n\s*/g, '').trim(); }
}
const DIRECTIVES = /^(IncludeConfig|ModLoad|ModuleLoad|RepeatedMsgReduction|FileOwner|FileGroup|FileCreateMode|DirCreateMode|DirOwner|DirGroup|Umask|PrivDropTo\w+|WorkDirectory|ActionFileDefaultTemplate|ActionForwardDefaultTemplate|ActionFileEnableSync|UDPServerAddress|UDPServerRun|InputTCPServerRun|InputTCPMaxSessions|KLogPermitNonKernelFacility|OmitLocalLogging|IMJournalStateFile|template|Template|AllowedSender|MaxMessageSize|ActionQueue\w+|ActionResume\w+|MainMsgQueue\w+|SystemLogRateLimit\w+|IMUXSockRateLimit\w+|imjournalRatelimit\w+|PreserveFQDN|EscapeControlCharacters\w*|CreateDirs|DefaultNetstreamDriver\w*|ActionSendStreamDriver\w*|InputFile\w+|InputRunFileMonitor)$/i;
const MODULES = /^(im(uxsock|klog|udp|tcp|journal|mark|file|ptcp|relp|pstats)|(builtin:)?om(file|fwd|usrmsg|relp|prog|mail)|mm\w+|lmnsd_gtls)(\.so)?$/;
export function readSettings(m: Machine, main = '/etc/rsyslog.conf'): Settings {
  const s: Settings = { steps: [], templates: {}, inputs: [], modules: [], look: 'RSYSLOG_FileFormat', mode: 0o644, dirMode: 0o700, reduce: false, errors: [], fatal: false };
  let count = 0;
  const say = (text: string, code = 0) => s.errors.push(`${text}${told(m, code)}`);
  const parsing = (r: Reader, text: string) => say(`error during parsing file ${r.path}, on or before line ${r.line}: ${text}`, 2207);
  const strange = (r: Reader, text: string) => s.errors.push(`${r.path}:${r.line}: ${text}: この書き方は練習用の環境では使えません`);
  const module = (name: string) => { const known = name.replace(/\.so$/, ''); if (!MODULES.test(name)) say(`could not load module '${name}', errors: trying to load module /usr/lib${m.distro === 'ubuntu' ? '/x86_64-linux-gnu' : '64'}/rsyslog/${name}.so: /usr/lib${m.distro === 'ubuntu' ? '/x86_64-linux-gnu' : '64'}/rsyslog/${name}.so: cannot open shared object file: No such file or directory`, 2066); else s.modules.push(known); };
  const listen = (r: Reader, proto: 'tcp' | 'udp', port: string) => { if (!s.modules.includes(`im${proto}`)) say(`input module name 'im${proto}' is unknown`, 2209); else if (!/^\d+$/.test(port)) parsing(r, `parameter 'port' must be a number but is '${port}'`); else s.inputs.push({ proto, port: Number(port) }); };
  const include = (pattern: string) => {
    const dir = dirname(pattern), node = m.fs.has(dir), wanted = globRegex(pattern.slice(pattern.lastIndexOf('/') + 1));
    if (node?.type === 'd') for (const name of m.fs.list(node)) if (wanted.test(name) && !name.startsWith('.') && m.fs.has(`${dir}/${name}`)?.type === 'f') file(`${dir}/${name}`);
  };
  const act = (one: Act): Step => ({ k: 'do', act: one, id: count++ });
  // Where a rule's lines go, as written after the selector.
  const target = (r: Reader, text: string): Step[] => {
    const [, what, template] = /^(.*?)(?:;\s*([\w-]+))?$/.exec(text)!;
    if (/^-?\/dev\/(console|tty\d*|null)$/.test(what)) return [act({ k: 'users' })];
    if (/^-?\//.test(what)) return [act({ k: 'file', path: what.replace(/^-/, '').trim(), ...(template && { template }) })];
    if (what.startsWith('?') || what.startsWith('-?')) return [act({ k: 'file', path: what.replace(/^-?\?/, ''), dynamic: true, ...(template && { template }) })];
    const remote = /^(@@?)(?:\([^)]*\))?(\[[^\]]+\]|[^:\s]+)(?::(\d+))?$/.exec(what);
    if (remote) return [act({ k: 'forward', host: remote[2].replace(/[[\]]/g, ''), port: Number(remote[3] ?? 514), proto: remote[1] === '@@' ? 'tcp' : 'udp', ...(template && { template }) })];
    if (what === '~' || what === 'stop') return [act({ k: 'stop' })];
    if (/^(:omusrmsg:)?(\*|[a-z_][\w-]*(,[a-z_][\w-]*)*)$/.test(what)) return [act({ k: 'users' })];
    if (/^[|^]/.test(what)) { strange(r, what); return []; }
    parsing(r, `warnings occurred in file '${r.path}' around line ${r.line}`);
    return [];
  };
  // name(key="value" ...), over as many lines as it takes.
  const params = (r: Reader): Record<string, string> => {
    const out: Record<string, string> = {};
    r.space();
    if (!r.take(/^\(/)) throw new Fault(near(r));
    for (;;) {
      r.space();
      if (r.take(/^\)/)) return out;
      const pair = r.take(/^([\w.]+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|'([^']*)'|\[[^\]]*\])/);
      if (!pair) throw new Fault(near(r));
      out[pair[1].toLowerCase()] = (pair[2] ?? pair[3] ?? '').replace(/\\(.)/g, (_, c: string) => c === 'n' ? '\n' : c === 't' ? '\t' : c);
    }
  };
  const near = (r: Reader) => `syntax error on token '${/^[^\s(),;]+|^\S/.exec(r.rest)?.[0] ?? ''}'`;
  const action = (r: Reader): Step[] => {
    const p = params(r), template = p.template && { template: p.template }, type = (p.type ?? '').replace('builtin:', '');
    if (type === 'omfile') { if (p.file) return [act({ k: 'file', path: p.file, ...template })]; if (p.dynafile) return [act({ k: 'file', path: p.dynafile, dynamic: true, ...template })]; parsing(r, 'omfile: either the "file" or "dynafile" parameter must be given'); parsing(r, `errors occurred in file '${r.path}' around line ${r.line}`); return []; }
    if (type === 'omfwd') { if (!p.target) { parsing(r, "parameter 'target' required but not specified - fix config"); return []; } return [act({ k: 'forward', host: p.target, port: Number(p.port ?? 514), proto: p.protocol?.toLowerCase() === 'tcp' ? 'tcp' : 'udp', ...template })]; }
    if (type === 'omusrmsg') return [act({ k: 'users' })];
    if (!type) { say('module name missing in action', 3000); return []; }
    if (/^om(relp|prog|mail|elasticsearch|journal)$/.test(type)) strange(r, type); else say(`module name '${type}' is unknown`, 2209);
    return [];
  };
  // RainerScript's conditions
  const operand = (r: Reader): Operand => {
    r.space();
    const found = r.take(/^(?:\$([\w!.-]+)|'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|(-?\d+))/);
    if (!found) throw new Fault(near(r));
    return found[1] ? { prop: found[1].replace(/^!?/, '') } : { text: (found[2] ?? found[3] ?? found[4]).replace(/\\(.)/g, '$1') };
  };
  const term = (r: Reader): Cond => {
    r.space();
    if (r.take(/^not\b/i)) return { k: 'not', a: term(r) };
    if (r.take(/^\(/)) { const inner = expression(r); r.space(); if (!r.take(/^\)/)) throw new Fault(near(r)); return inner; }
    if (r.take(/^prifilt\s*\(/i)) { const text = operand(r); r.space(); r.take(/^\)/); return { k: 'pri', masks: selector(r, 'text' in text ? text.text : '') ?? [] }; }
    if (r.take(/^re_match\s*\(/i)) { const left = operand(r); r.space(); r.take(/^,/); const right = operand(r); r.space(); r.take(/^\)/); return { k: 'cmp', left, op: 'regex', right }; }
    const left = operand(r);
    r.space();
    const op = r.take(/^(==|!=|<>|<=|>=|<|>|contains_i\b|contains\b|startswith_i\b|startswith\b)/i);
    if (!op) throw new Fault(near(r));
    return { k: 'cmp', left, op: op[1].toLowerCase(), right: operand(r) };
  };
  const expression = (r: Reader): Cond => {
    let a = both(r);
    for (;;) { r.space(); if (!r.take(/^or\b/i)) return a; a = { k: 'any', a, b: both(r) }; }
  };
  const both = (r: Reader): Cond => { let a = term(r); for (;;) { r.space(); if (!r.take(/^and\b/i)) return a; a = { k: 'both', a, b: term(r) }; } };
  // mail,news.=info;*.!err: for each kind of message, the weights let through, a bit for each.
  const selector = (r: Reader, text: string): number[] | null => {
    const masks = Array.from({ length: 24 }, () => 0);
    for (const part of text.split(';').filter(Boolean)) {
      const dot = part.lastIndexOf('.');
      if (dot <= 0) { parsing(r, `warnings occurred in file '${r.path}' around line ${r.line}`); return null; }
      const [, not, only, name] = /^(!?)(=?)(.*)$/.exec(part.slice(dot + 1))!, weight = PRIORITIES[name.toLowerCase()] ?? (/^[0-7]$/.test(name) ? Number(name) : undefined);
      if (name !== '*' && name.toLowerCase() !== 'none' && weight === undefined) { say(`unknown priority name "${name}"`); return null; }
      for (const kind of part.slice(0, dot).split(',')) {
        const at = kind === '*' ? masks.map((_, i) => i) : FACILITIES[kind.toLowerCase()] !== undefined ? [FACILITIES[kind.toLowerCase()]] : null;
        if (!at) { say(`unknown facility name "${kind}"`); return null; }
        for (const i of at) {
          if (name.toLowerCase() === 'none') { masks[i] = 0; continue; }
          const bits = weight === undefined ? 255 : only ? 1 << weight : (2 << weight) - 1;
          masks[i] = not ? masks[i] & ~bits : masks[i] | bits;
        }
      }
    }
    return masks;
  };
  const directive = (r: Reader, name: string, value: string) => {
    if (!DIRECTIVES.test(name)) { say(`invalid or yet-unknown config file command '${name}' - have you forgotten to load a module?`, 3003); return; }
    const on = /^on$/i.test(value);
    switch (name.toLowerCase()) {
      case 'includeconfig': include(value); return;
      case 'modload': case 'moduleload': module(value); return;
      case 'repeatedmsgreduction': s.reduce = on; return;
      case 'filecreatemode': s.mode = Number.parseInt(value, 8); return;
      case 'dircreatemode': s.dirMode = Number.parseInt(value, 8); return;
      case 'actionfiledefaulttemplate': s.look = value; return;
      case 'udpserverrun': listen(r, 'udp', value); return;
      case 'inputtcpserverrun': listen(r, 'tcp', value); return;
      case 'template': { const found = /^([\w-]+)\s*,\s*"((?:[^"\\]|\\.)*)"/.exec(value); if (found) s.templates[found[1]] = found[2].replace(/\\(.)/g, (_, c: string) => c === 'n' ? '\n' : c === 't' ? '\t' : c); else parsing(r, `warnings occurred in file '${r.path}' around line ${r.line}`); }
    }
  };
  // One statement; `into` gets what `&` on the next line adds to.
  const step = (r: Reader, into: Step[]): void => {
    let found: RegExpExecArray | null;
    if ((found = r.take(/^\$(\w+)[ \t]*/))) { directive(r, found[1], r.row().replace(/\s+#.*$/, '')); return; }
    if ((found = r.take(/^(module|input|global|include|template|timezone|main_queue|parser)(?=\s*\()/i))) {
      const p = params(r);
      switch (found[1].toLowerCase()) {
        case 'module': if (p.load) { module(p.load); if (p.load === 'builtin:omfile' && p.template) s.look = p.template; if (p.load === 'builtin:omfile' && p.filecreatemode) s.mode = Number.parseInt(p.filecreatemode, 8); } return;
        case 'input': if (p.type === 'imudp' || p.type === 'imtcp') listen(r, p.type.slice(2) as 'tcp' | 'udp', p.port ?? '514'); else if (p.type === 'imfile') strange(r, 'imfile'); else say(`input module name '${p.type ?? ''}' is unknown`, 2209); return;
        case 'include': include(p.file ?? ''); return;
        case 'template': {
          if (p.type !== 'list') { s.templates[p.name] = p.string ?? ''; return; }
          r.space(); r.take(/^\{/);
          let text = '';
          for (;;) { r.space(); if (r.take(/^\}/)) break; const part = r.take(/^(property|constant)(?=\s*\()/i); if (!part) throw new Fault(near(r)); const q = params(r); text += part[1].toLowerCase() === 'constant' ? q.value ?? '' : `%${q.name}${q.dateformat ? `:::date-${q.dateformat}` : ''}%`; }
          s.templates[p.name] = text;
          return;
        }
      }
      return;
    }
    if (r.take(/^action(?=\s*\()/i)) { into.push(...action(r)); return; }
    if ((found = r.take(/^(ruleset|call|set|unset|foreach|queue)\b/i))) { strange(r, found[1]); r.row(); return; }
    if (r.take(/^if\b/i)) {
      const when = expression(r);
      r.space();
      if (!r.take(/^then\b/i)) throw new Fault(near(r));
      const then = block(r);
      const mark = r.at;
      r.space();
      const other = r.take(/^else\b/i) ? block(r) : (r.at = mark, []);
      into.push({ k: 'if', when, then, other });
      return;
    }
    if (r.take(/^stop\b/i) ) { into.push(act({ k: 'stop' })); return; }
    if (r.take(/^continue\b/i)) return;
    if ((found = r.take(/^&[ \t]*/))) {
      const last = into.at(-1), more = /^action\s*\(/.test(r.rest) ? (r.take(/^action/), action(r)) : target(r, r.row());
      if (last?.k === 'if') last.then.push(...more); else into.push(...more);
      return;
    }
    if ((found = r.take(/^:([\w-]+)\s*,\s*(!?)(\w+)\s*,\s*"((?:[^"\\]|\\.)*)"[ \t]*/))) {
      const [, prop, not, op, value] = found;
      const kind = ({ contains: 'contains', isequal: '==', startswith: 'startswith', regex: 'regex', ereregex: 'regex', contains_i: 'contains_i' } as Record<string, string>)[op.toLowerCase()];
      const test: Cond = { k: 'cmp', left: { prop }, op: kind ?? '==', right: { text: value.replace(/\\(.)/g, '$1') } };
      const then = block(r, true);
      if (!kind) { say(`error: invalid compare operation '${op}' - ignoring selector`); return; }
      into.push({ k: 'if', when: not ? { k: 'not', a: test } : test, then, other: [] });
      return;
    }
    if ((found = r.take(/^([\w*][^\s"'(){}]*)(?:[ \t]+|(?=\n|$))/)) && found[1].includes('.')) {
      const masks = selector(r, found[1]);
      if (/^\s*(\n|$)/.test(r.rest)) throw new Fault("syntax error on token ''");
      const then = block(r, true);
      if (masks) into.push({ k: 'if', when: { k: 'pri', masks }, then, other: [] });
      return;
    }
    if (found) { r.row(); parsing(r, `warnings occurred in file '${r.path}' around line ${r.line}`); return; }
    throw new Fault(near(r));
  };
  // What follows a condition: { several steps }, or one.
  const block = (r: Reader, sameLine = false): Step[] => {
    const out: Step[] = [];
    if (sameLine) r.take(/^[ \t]*/); else r.space();
    if (r.take(/^\{/)) { for (;;) { r.space(); if (r.take(/^\}/)) return out; if (!r.rest) throw new Fault("syntax error on token ''"); step(r, out); } }
    if (/^(action\s*\(|if\b|stop\b|continue\b)/i.test(r.rest)) { step(r, out); return out; }
    return target(r, r.row().replace(/\s+#.*$/, ''));
  };
  const file = (path: string) => {
    const r = new Reader(m.text(path), path);
    for (;;) { r.space(); if (!r.rest) return; step(r, s.steps); }
  };
  try { file(main); } catch (error) {
    if (!(error instanceof Fault)) throw error;
    s.fatal = true; s.steps = []; s.inputs = [];
    say(`error during parsing file ${main}, on or before line ${m.text(main).split('\n').length}: ${error.message}`, 2207);
    say(`could not interpret master config file '${main}'.`, 2207);
  }
  return s;
}

// Writing
const tagOf = (message: Message) => `${message.ident}${message.pid === undefined ? '' : `[${message.pid}]`}:`;
function property(m: Machine, message: Message, name: string): string {
  const date = (format: string) => formatDate(m, null, message.at, format);
  switch (name.toLowerCase()) {
    case 'msg': return ` ${message.text}`; case 'rawmsg': return `<${message.facility * 8 + message.priority}>${date('%b %e %H:%M:%S')} ${tagOf(message)} ${message.text}`;
    case 'hostname': case 'source': return message.host; case 'fromhost': return message.from === '127.0.0.1' ? m.hostname : m.world.machines.find(other => address(other) === message.from)?.hostname ?? message.from;
    case 'fromhost-ip': return message.from; case 'syslogtag': return tagOf(message); case 'programname': case 'app-name': return message.ident.replace(/[/:[].*/, '') || message.ident; case 'procid': return message.pid === undefined ? '-' : String(message.pid);
    case 'pri': return String(message.facility * 8 + message.priority); case 'pri-text': return `${FACILITY_NAMES[message.facility]}.${PRIORITY_NAMES[message.priority]}`;
    case 'syslogfacility': return String(message.facility); case 'syslogfacility-text': return FACILITY_NAMES[message.facility];
    case 'syslogseverity': case 'syslogpriority': return String(message.priority); case 'syslogseverity-text': case 'syslogpriority-text': return PRIORITY_NAMES[message.priority];
    case 'timestamp': case 'timereported': case 'timegenerated': return date('%b %e %H:%M:%S'); case 'inputname': return message.input;
    case '$now': return date('%Y-%m-%d'); case '$year': return date('%Y'); case '$month': return date('%m'); case '$day': return date('%d'); case '$hour': return date('%H'); case '$minute': return date('%M'); case '$myhostname': return m.hostname;
  }
  return '';
}
const precise = (m: Machine, at: number) => formatDate(m, null, at, '%Y-%m-%dT%H:%M:%S.%6N%:z');
function fill(m: Machine, message: Message, template: string, path = false): string {
  return template.replace(/%(\$?[\w-]+)(?::([^:%]*):([^:%]*)(?::([\w,-]*))?)?%/g, (_, name: string, from?: string, to?: string, how = '') => {
    let text = property(m, message, name);
    if (/^time/i.test(name)) { if (/rfc3339/.test(how)) text = precise(m, message.at); else if (/date-(year|month|day|hour|minute|second|unixtimestamp|mysql)/.test(how)) text = formatDate(m, null, message.at, { year: '%Y', month: '%m', day: '%d', hour: '%H', minute: '%M', second: '%S', unixtimestamp: '%s', mysql: '%Y%m%d%H%M%S' }[/date-(\w+)/.exec(how)![1]]!); }
    if (from && /^\d+$/.test(from)) text = text.slice(Number(from) - 1, to && to !== '$' ? Number(to) : undefined);
    if (how.includes('uppercase')) text = text.toUpperCase(); if (how.includes('lowercase')) text = text.toLowerCase();
    return path ? text.replace(/\//g, '_') : text;
  });
}
const LOOKS: Record<string, string> = {
  RSYSLOG_FileFormat: '%TIMESTAMP:::date-rfc3339% %HOSTNAME% %syslogtag%%msg%\n', RSYSLOG_TraditionalFileFormat: '%TIMESTAMP% %HOSTNAME% %syslogtag%%msg%\n',
  RSYSLOG_SyslogProtocol23Format: '<%PRI%>1 %TIMESTAMP:::date-rfc3339% %HOSTNAME% %APP-NAME% %PROCID% - -%msg%\n', RSYSLOG_DebugFormat: "Debug line with all properties:\nFROMHOST: '%FROMHOST%', fromhost-ip: '%fromhost-ip%', HOSTNAME: '%HOSTNAME%', PRI: %PRI%,\nsyslogtag '%syslogtag%', programname: '%programname%', APP-NAME: '%APP-NAME%', PROCID: '%PROCID%'\nmsg: '%msg%'\n\n",
};
function holds(m: Machine, message: Message, cond: Cond): boolean {
  if (cond.k === 'pri') return ((cond.masks[message.facility] ?? 0) >> message.priority & 1) === 1;
  if (cond.k === 'both' || cond.k === 'any') { const a = holds(m, message, cond.a); return cond.k === 'both' ? a && holds(m, message, cond.b) : a || holds(m, message, cond.b); }
  if (cond.k === 'not') return !holds(m, message, cond.a);
  if (cond.k !== 'cmp') return false;
  const text = (one: Operand) => 'prop' in one ? property(m, message, one.prop) : one.text, a = text(cond.left), b = text(cond.right);
  const order = /^-?\d+$/.test(a) && /^-?\d+$/.test(b) ? Number(a) - Number(b) : a < b ? -1 : a > b ? 1 : 0;
  switch (cond.op) {
    case '==': return order === 0; case '!=': case '<>': return order !== 0; case '<': return order < 0; case '>': return order > 0; case '<=': return order <= 0; case '>=': return order >= 0;
    case 'contains': return a.includes(b); case 'contains_i': return a.toLowerCase().includes(b.toLowerCase()); case 'startswith': return a.startsWith(b); case 'startswith_i': return a.toLowerCase().startsWith(b.toLowerCase());
    case 'regex': try { return new RegExp(b).test(a); } catch { return false; }
  }
  return false;
}
const complain = (m: Machine, text: string, code = 0) => log(m, 'rsyslogd', `${text}${told(m, code)}`, { pid: findUnit(m, 'rsyslog')?.pid, unit: 'rsyslog.service', facility: 'syslog', priority: 3 });
// A target that fails is left alone for a while.
function suspend(m: Machine, s: Rsyslog, id: number, kind: string, target: string, why: string, code: number) {
  s.broken[target] = m.now() + 30_000;
  complain(m, why, code);
  complain(m, `action 'action-${id}-builtin:${kind}' suspended (module 'builtin:${kind}'), next retry is ${formatDate(m, null, m.now() + 30_000, '%c')}, retry nbr 0. There should be messages before this one giving the reason for suspension.`, 2007);
}
function append(m: Machine, s: Rsyslog, path: string, line: string, id: number) {
  const { fs } = m, settings = s.settings!, user = m.distro === 'ubuntu' ? m.user('syslog') : undefined, cred = user ? m.cred(user) : ROOT;
  let node: Inode | null | undefined = s.files[path] === undefined ? undefined : fs.nodes.get(s.files[path]);
  // Its file was removed: the lines go nowhere until it is opened again.
  if (s.files[path] !== undefined && !node) return;
  if (!node) {
    if ((s.broken[path] ?? 0) > m.now()) return;
    try {
      node = fs.has(path);
      if (node && !fs.can(node, 2, cred)) throw new FsError('EACCES');
      if (node?.type === 'd') throw new FsError('EISDIR');
      if (!node) { fs.mkdirp(dirname(path), 0o755, cred); node = fs.write(path, '', cred, '/', { mode: settings.mode }); node.mode = settings.mode; if (user) node.gid = m.group('adm')?.gid ?? 4; }
    } catch (error) { if (!(error instanceof FsError)) throw error; suspend(m, s, id, 'omfile', path, `file '${path}': open error: ${error.message}`, 2433); return; }
    s.files[path] = node.ino; delete s.broken[path];
  }
  if (node.type !== 'f') return;
  node.data += line; node.mtime = node.ctime = m.now(); delete node.size; delete node.alloc;
}
function carry(m: Machine, s: Rsyslog, message: Message, act: Exclude<Act, { k: 'stop' }>, id: number) {
  if (act.k === 'users') return;
  const { settings } = s, render = (one: Message) => { const name = act.template ?? settings!.look; return fill(m, one, settings!.templates[name] ?? LOOKS[name] ?? LOOKS.RSYSLOG_FileFormat); };
  if (act.k === 'file') {
    const path = act.dynamic ? fill(m, message, settings!.templates[act.path] ?? '', true) : act.path;
    if (!path) return;
    // $RepeatedMsgReduction: a line that comes again is counted, and told of when another one comes.
    if (settings!.reduce && !act.dynamic) {
      const last = s.last[id], key = `${message.host} ${tagOf(message)}`;
      if (last?.text === message.text && last.key === key) { last.again++; last.message = message; return; }
      s.last[id] = { text: message.text, key, again: 0, message };
      if (last?.again) append(m, s, path, render(last.again > 1 ? { ...last.message, text: `message repeated ${last.again} times: [ ${last.text}]` } : last.message), id);
    }
    append(m, s, path, render(message), id);
    return;
  }
  const target = `${act.proto} ${act.host}:${act.port}`;
  if ((s.broken[target] ?? 0) > m.now() || message.hops > 2) return;
  const got = reach(m, act.host, act.port, act.proto);
  if (!got.ok) {
    if (act.proto === 'tcp') suspend(m, s, id, 'omfwd', target, got.why === 'dns' ? `could not get addrinfo for hostname '${act.host}':'${act.port}': Name or service not known` : `cannot connect to ${act.host}:${act.port}: ${got.why === 'refused' ? 'Connection refused' : got.why === 'timeout' ? 'Connection timed out' : 'No route to host'}`, got.why === 'dns' ? 2007 : 2027);
    return;
  }
  if (s.broken[target]) { delete s.broken[target]; complain(m, `action 'action-${id}-builtin:omfwd' resumed (module 'builtin:omfwd')`, 2359); }
  if (got.machine) receive(got.machine, { ...message, from: got.machine === m ? '127.0.0.1' : address(m), input: `im${act.proto}`, hops: message.hops + 1 }, act);
}
function receive(m: Machine, message: Message, { port, proto }: { port: number; proto: 'tcp' | 'udp' }) {
  const s = rsyslog(m);
  if (findUnit(m, 'rsyslog')?.active === 'active' && s.settings?.inputs.some(input => input.port === port && input.proto === proto)) run(m, s, message, s.settings.steps);
}
// A line sent straight to a computer's rsyslog (logger -n).
export function accept(from: Machine, to: Machine, { ident, pid, text, facility, priority }: { ident: string; pid?: number; text: string; facility: string; priority: number }, way: { port: number; proto: 'tcp' | 'udp' }) {
  receive(to, { at: from.now(), host: from.hostname, ident, pid, text: escape(text), priority, facility: FACILITIES[facility] ?? 1, from: from === to ? '127.0.0.1' : address(from), input: `im${way.proto}`, hops: 1 }, way);
}
function run(m: Machine, s: Rsyslog, message: Message, steps: Step[]): boolean {
  for (const step of steps) {
    if (step.k === 'if') { if (run(m, s, message, holds(m, message, step.when) ? step.then : step.other)) return true; continue; }
    if (step.act.k === 'stop') return true;
    carry(m, s, message, step.act, step.id);
  }
  return false;
}
// The name alone, where the program does not write its number itself (the journal always knows it).
const PLAIN = new Set(['sudo', 'rsyslogd', 'kernel']);
const escape = (text: string) => text.replace(/[\u0000-\u001f\u007f]/g, c => `#${c.charCodeAt(0).toString(8).padStart(3, '0')}`);
function deliver(m: Machine, entry: LogEntry, at = entry.at) {
  const s = rsyslog(m), pid = m.distro === 'ubuntu' && (entry.bare || PLAIN.has(entry.ident)) ? undefined : entry.pid;
  if (!s.settings) return;
  run(m, s, { at, host: entry.host, ident: entry.ident, pid, text: escape(entry.message), priority: entry.priority, facility: FACILITIES[entry.facility] ?? 3, from: '127.0.0.1', input: m.distro === 'ubuntu' ? 'imuxsock' : 'imjournal', hops: 0 }, s.settings.steps);
}
LOG_LISTENERS.push((m, entry) => {
  const s = rsyslog(m);
  if (s.quiet) return;
  const unit = findUnit(m, 'rsyslog');
  if (!unit) return;
  // Another start of the computer: what the last one left is told of only where the journal is kept on the disk.
  if (s.boot !== entry.boot) { s.boot = entry.boot; s.files = {}; s.last = {}; s.settings = undefined; if (m.distro === 'ubuntu' || !persistent(m)) s.waiting = []; }
  if (unit.active === 'active' && s.settings) { deliver(m, entry); return; }
  const { booting } = systemd(m), socket = findUnit(m, 'syslog.socket')?.active === 'active';
  // AlmaLinux's reads the journal on from where it stopped; Ubuntu's gets what waits in its socket, which also starts it.
  if (m.distro === 'rhel' || booting || socket) s.waiting.push(entry);
  if (s.waiting.length > 3000) s.waiting.shift();
  if (m.distro === 'ubuntu' && socket && !booting && !s.starting && unit.active === 'inactive' && unit.enabled !== 'masked') { s.starting = true; startUnit(m, 'rsyslog.service'); s.starting = false; }
});
UNIT_STARTED['rsyslog.service'] = (m, unit) => {
  const s = rsyslog(m);
  Object.assign(s, { settings: readSettings(m), files: {}, broken: {}, last: {} });
  unit.ports = s.settings!.inputs.flatMap(({ proto, port }) => [{ proto, port }]);
  if (s.quiet) return;
  const { waiting } = s;
  s.waiting = [];
  for (const entry of waiting) deliver(m, entry, m.distro === 'ubuntu' ? m.now() : entry.at);
  for (const text of s.settings!.errors) log(m, 'rsyslogd', text, { pid: unit.pid, unit: unit.name, facility: 'syslog', priority: 3 });
};
UNIT_HUP['rsyslog.service'] = (m, unit) => {
  Object.assign(rsyslog(m), { files: {}, broken: {} });
  log(m, 'rsyslogd', `[origin software="rsyslogd" swVersion="${VERSION[m.distro]}" x-pid="${unit.pid}" x-info="https://www.rsyslog.com"] rsyslogd was HUPed`, { pid: unit.pid, unit: unit.name, facility: 'syslog' });
};

textPrograms({
  rsyslogd(ctx: Ctx, args: string[]) {
    const { m, sh } = ctx, version = VERSION[m.distro], usage = 'usage: rsyslogd [options]\nuse "man rsyslogd" for details. To run rsyslog interactively, use "rsyslogd -n"\nto run it in debug mode use "rsyslogd -dn"\nFor further information see https://www.rsyslog.com/doc/\n';
    const o = options(ctx, args, ['N=', 'f=', 'v', 'n', 'd', 'i=', 'D', '!u', '!M', '!S', '!C', '!o', '!e', '!x', '!q'], { usage: '[OPTIONS]', does: 'reliable and extended syslogd', tail: usage });
    if (o.has('v')) { ctx.out(`rsyslogd  ${version} (aka ${m.distro === 'ubuntu' ? '2023.12' : '2024.12'}) compiled with:\n\tPLATFORM:\t\t\t\tx86_64-pc-linux-gnu\n\tFEATURE_REGEXP:\t\t\t\tYes\n\tGSSAPI Kerberos 5 support:\t\tYes\n\tFEATURE_DEBUG (debug build, slow code):\tNo\n\t32bit Atomic operations supported:\tYes\n\t64bit Atomic operations supported:\tYes\n\tmemory allocator:\t\t\tsystem default\n\tRuntime Instrumentation (slow code):\tNo\n\tuuid support:\t\t\t\tYes\n\tsystemd support:\t\t\tYes\n\tConfig file:\t\t\t\t/etc/rsyslog.conf\n\tPID file:\t\t\t\t/${m.distro === 'ubuntu' ? 'run' : 'var/run'}/${m.distro === 'ubuntu' ? 'rsyslogd' : 'syslogd'}.pid\n\tNumber of Bits in RainerScript integers: 64\n\nSee https://www.rsyslog.com for more information.\n`); return 0; }
    if (!o.has('N')) { ctx.err('rsyslogd: 練習用の環境では、systemctl start rsyslog で動かしてください（設定の確認は rsyslogd -N1）\n'); return 2; }
    const main = o.get('f') ? sh.path(o.get('f')!) : '/etc/rsyslog.conf', node = m.fs.has(main, sh.cred);
    ctx.err(`rsyslogd: version ${version}, config validation run (level ${o.get('N')}), master config ${main}\n`);
    if (!node) { ctx.err(`rsyslogd: could not open config file '${main}': No such file or directory${told(m, 2104)}\nrsyslogd: run failed with error -2104 (see rsyslog.h or try https://www.rsyslog.com/e/2104 to learn what that number means)\n`); return 1; }
    const { errors } = readSettings(m, main);
    ctx.err(errors.length ? errors.map(text => `rsyslogd: ${text}\n`).join('') : 'rsyslogd: End of config validation run. Bye.\n');
    return errors.length ? 1 : 0;
  },
});
sbin('rsyslogd');

const UBUNTU = `# /etc/rsyslog.conf configuration file for rsyslog （練習用に短くしてあります）
#
# For more information install rsyslog-doc and see
# /usr/share/doc/rsyslog-doc/html/configuration/index.html
#
# Default logging rules can be found in /etc/rsyslog.d/50-default.conf


#################
#### MODULES ####
#################

module(load="imuxsock") # provides support for local system logging
#module(load="immark")  # provides --MARK-- message capability

# provides UDP syslog reception
#module(load="imudp")
#input(type="imudp" port="514")

# provides TCP syslog reception
#module(load="imtcp")
#input(type="imtcp" port="514")

# provides kernel logging support and enable non-kernel klog messages
module(load="imklog" permitnonkernelfacility="on")

###########################
#### GLOBAL DIRECTIVES ####
###########################

# Filter duplicated messages
$RepeatedMsgReduction on

#
# Set the default permissions for all log files.
#
$FileOwner syslog
$FileGroup adm
$FileCreateMode 0640
$DirCreateMode 0755
$Umask 0022
$PrivDropToUser syslog
$PrivDropToGroup syslog

#
# Where to place spool and state files
#
$WorkDirectory /var/spool/rsyslog

#
# Include all config files in /etc/rsyslog.d/
#
$IncludeConfig /etc/rsyslog.d/*.conf
`;
const DEFAULT = `#  Default rules for rsyslog.
#
#			For more information see rsyslog.conf(5) and /etc/rsyslog.conf

#
# First some standard log files.  Log by facility.
#
auth,authpriv.*			/var/log/auth.log
*.*;auth,authpriv.none		-/var/log/syslog
#cron.*				/var/log/cron.log
#daemon.*			-/var/log/daemon.log
kern.*				-/var/log/kern.log
#lpr.*				-/var/log/lpr.log
mail.*				-/var/log/mail.log
#user.*				-/var/log/user.log

#
# Logging for the mail system.  Split it up so that
# it is easy to write scripts to parse these files.
#
#mail.info			-/var/log/mail.info
#mail.warn			-/var/log/mail.warn
mail.err			/var/log/mail.err

#
# Emergencies are sent to everybody logged in.
#
*.emerg				:omusrmsg:*
`;
const RHEL = `# rsyslog configuration file （練習用に短くしてあります）

# For more information see /usr/share/doc/rsyslog-*/rsyslog_conf.html

#### GLOBAL DIRECTIVES ####

# Where to place auxiliary files
global(workDirectory="/var/lib/rsyslog")

# Include all config files in /etc/rsyslog.d/
include(file="/etc/rsyslog.d/*.conf" mode="optional")

#### MODULES ####

# Use default timestamp format
module(load="builtin:omfile" Template="RSYSLOG_TraditionalFileFormat")

module(load="imuxsock" 	  # provides support for local system logging (e.g. via logger command)
       SysSock.Use="off") # Turn off message reception via local log socket;
module(load="imjournal" 	    # provides access to the systemd journal
       UsePid="system" # PID nummber is retrieved as the ID of the process the journal entry originates from
       FileCreateMode="0644" # Set the access permissions for the state file
       StateFile="imjournal.state") # File to store the position in the journal
#module(load="imklog") # reads kernel messages (the same are read from journald)
#module(load="immark") # provides --MARK-- message capability

# Provides UDP syslog reception
# for parameters see http://www.rsyslog.com/doc/imudp.html
#module(load="imudp") # needs to be done just once
#input(type="imudp" port="514")

# Provides TCP syslog reception
# for parameters see http://www.rsyslog.com/doc/imtcp.html
#module(load="imtcp") # needs to be done just once
#input(type="imtcp" port="514")

#### RULES ####

# Log all kernel messages to the console.
# Logging much else clutters up the screen.
#kern.*                                                 /dev/console

# Log anything (except mail) of level info or higher.
# Don't log private authentication messages!
*.info;mail.none;authpriv.none;cron.none                /var/log/messages

# The authpriv file has restricted access.
authpriv.*                                              /var/log/secure

# Log all the mail messages in one place.
mail.*                                                  -/var/log/maillog

# Log cron stuff
cron.*                                                  /var/log/cron

# Everybody gets emergency messages
*.emerg                                                 :omusrmsg:*

# Save news errors of level crit and higher in a special file.
uucp,news.crit                                          /var/log/spooler

# Save boot messages also to boot.log
local7.*                                                /var/log/boot.log

# ### sample forwarding rule ###
#action(type="omfwd"
# Remote Logging (we use TCP for reliable delivery)
#Target="remote_host" Port="XXX" Protocol="tcp")
`;
const FILES = { ubuntu: ['syslog', 'auth.log', 'kern.log', 'mail.log'], rhel: ['messages', 'secure', 'maillog', 'cron', 'spooler', 'boot.log'] };
prepare(m => {
  if (m.distro === 'ubuntu') {
    m.put('/etc/rsyslog.conf', UBUNTU); m.put('/etc/rsyslog.d/50-default.conf', DEFAULT);
    m.put('/etc/rsyslog.d/20-ufw.conf', '# Log kernel generated UFW log messages to file\n:msg,contains,"[UFW " /var/log/ufw.log\n\n# Uncomment the following to stop logging anything that matches the last rule.\n# Doing this will stop logging kernel generated UFW log messages to the file\n# normally containing kern.* messages (eg, /var/log/kern.log)\n#& stop\n');
    m.put('/usr/lib/rsyslog/rsyslog-rotate', '#!/bin/sh\n\nif [ -d /run/systemd/system ]; then\n    systemctl kill -s HUP rsyslog.service\nfi\n', { mode: 0o755 });
    m.put('/usr/lib/systemd/journald.conf.d/syslog.conf', '[Journal]\nForwardToSyslog=yes\n');
    const top = m.fs.has('/var/log')!; top.gid = m.group('syslog')?.gid ?? 0; top.mode = 0o775;
    const spool = m.fs.mkdirp('/var/spool/rsyslog'); spool.uid = m.user('syslog')?.uid ?? 0; spool.gid = 4; spool.mode = 0o700;
  } else { m.put('/etc/rsyslog.conf', RHEL); m.fs.mkdirp('/etc/rsyslog.d'); m.fs.mkdirp('/var/lib/rsyslog').mode = 0o700; m.put('/etc/sysconfig/rsyslog', '# Options for rsyslogd\n# Syslogd options are deprecated since rsyslog v3.\n# If you want to use them, switch to compatibility mode 2 by "-c 2"\n# See rsyslogd(8) for more details\nSYSLOGD_OPTIONS=""\n'); }
  // Filled in below; here already so that locate knows them.
  for (const name of FILES[m.distro]) if (name !== 'mail.log') m.put(`/var/log/${name}`, '', m.distro === 'ubuntu' ? { mode: 0o640, uid: m.user('syslog')?.uid ?? 0, gid: 4 } : { mode: 0o600 });
});
// The files as the computer's days so far have left them.
prepareLast(m => {
  const s = rsyslog(m), { world } = m, saved = world.clock, j = journal(m);
  settle(m);
  const { entries } = j;
  Object.assign(s, { settings: readSettings(m), quiet: false, boot: entries.at(-1)?.boot ?? 0 });
  for (const entry of [...entries].sort((a, b) => a.at - b.at)) { world.clock = entry.at; deliver(m, entry); }
  world.clock = saved;
});
