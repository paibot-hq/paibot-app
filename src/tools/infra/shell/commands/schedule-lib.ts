// What cron, at and anacron share: running a command with no terminal, and the mail its output goes to.
import type { Machine, User } from '../machine.ts';
import { Input, type Ctx } from '../shell.ts';
import { log } from '../state.ts';
import { formatDate } from '../zone.ts';
import { runAs, silentShell } from './systemd.ts';
import { caller } from './users-db.ts';

// A letter in a user's mailbox (/var/mail/NAME). A real computer has no mail program at first, and cron throws the output away
// ("No MTA installed, discarding output"); here Ubuntu's can always deliver to its own users, so that the output can be seen.
export function mail(m: Machine, to: string, headers: string[], body: string) {
  const user = m.user(to.replace(new RegExp(`@(localhost|${m.hostname.replace(/\./g, '\\.')})$`), ''));
  if (!user) return false;
  const dir = m.fs.has('/var/mail')?.type === 'd' ? '/var/mail' : '/var/spool/mail', path = `${dir}/${user.name}`, had = m.fs.has(path);
  m.append(path, `From root@${m.hostname}  ${formatDate(m, null, m.now(), '%a %b %e %H:%M:%S %Y')}\n${headers.join('\n')}\nDate: ${formatDate(m, null, m.now(), '%a, %d %b %Y %H:%M:%S %z')}\n\n${body.replace(/^From /gm, '>From ')}${body.endsWith('\n') || !body ? '' : '\n'}\n`, 0o660);
  if (!had) { const node = m.fs.has(path)!; node.uid = user.uid; node.gid = m.group('mail')?.gid ?? 8; }
  return true;
}
export interface Work { user: User; command: string[]; env: Record<string, string>; cwd?: string; input?: string; parent?: number }
// Runs a command to its end and gives what it printed. Its sleeps take the practice clock's time.
export async function runWork(m: Machine, { user, command, env, cwd = user.home, input = '', parent = 1 }: Work): Promise<{ output: string; status: number; pid: number }> {
  let output = '';
  const { sh, flush } = silentShell(m, user, env, line => { output += `${line}\n`; });
  sh.cwd = m.fs.has(cwd, sh.cred)?.type === 'd' ? cwd : '/'; sh.set('PWD', sh.cwd, true);
  const stdin = new Input(input); stdin.tty = false; sh.io.set(0, stdin);
  const main = m.spawn({ args: command.join(' '), comm: command[0].split('/').pop()!, uid: user.uid, ppid: parent, stat: 'Ss', rss: 1900 });
  const { status } = await runAs(sh, main, command);
  flush();
  return { output, status, pid: main.pid };
}
export const pam = (m: Machine, ident: string, pid: number, service: string, message: string, unit?: string) => log(m, ident, `pam_unix(${service}:session): session ${message}`, { pid, facility: 'authpriv', unit });
// crontab and at run as their owner (set-user-ID) but read files, and ask who may, as the person who typed them.
export async function asCaller(ctx: Ctx, fn: () => Promise<number>): Promise<number> {
  const { sh } = ctx, was = sh.cred, user = caller(ctx);
  if (user.uid !== was.uid) sh.cred = ctx.m.cred(user);
  try { return await fn(); } finally { sh.cred = was; }
}
