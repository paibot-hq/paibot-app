// systemd-run: a command as a service of its own, now or when a timer says. Its units are files under /run that go when they are done.
import { programs, type Ctx } from '../shell.ts';
import { NEEDS_AUTH, parseSpan } from './systemd-lib.ts';
import { parseCalendar } from './systemd-calendar.ts';
import { during, complain } from './services.ts';
import { drop, locate, reloadQuietly, runOf, start, TRANSIENT, unitOf } from './systemd.ts';
import { absent, getopt } from './getopt.ts';

const NOTE = '# This is a transient unit file, created programmatically via the systemd API. Do not edit.\n';
const TIMES = { 'on-active': 'OnActiveSec', 'on-boot': 'OnBootSec', 'on-startup': 'OnStartupSec', 'on-unit-active': 'OnUnitActiveSec', 'on-unit-inactive': 'OnUnitInactiveSec', 'on-calendar': 'OnCalendar' } as const;
const HELP = 'systemd-run [OPTIONS...] COMMAND [ARGUMENTS...]\nsystemd-run [OPTIONS...] [TIMER OPTIONS...] COMMAND [ARGUMENTS...]\n\n（練習用に、使えるオプションだけを載せています）\n     --unit=UNIT             ユニットの名前\n  -p --property=NAME=VALUE   サービスの設定\n     --description=TEXT      説明\n     --uid=USER              実行する利用者\n     --working-directory=PATH\n  -q --quiet                 知らせを出さない\n     --wait                  終わるまで待つ\n  -r --remain-after-exit     終わったあとも残す\n     --on-active=SECONDS     今から数えて動かす\n     --on-boot=SECONDS       起動から数えて動かす\n     --on-unit-active=SECONDS  くり返す間隔\n     --on-calendar=SPEC      日時で動かす\n';
async function run(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx;
  const { list, rest, error } = getopt(args, 'u:p:qrtPhdGSE:H:M:', { 'unit=': 'u', 'property=': 'p', 'description=': 'D', 'uid=': 'U', 'working-directory=': 'W', quiet: 'q', wait: 'w', 'remain-after-exit': 'r', pty: 't', pipe: 'P', help: 'h', collect: 'G', 'same-dir': 'd', shell: 'S', 'setenv=': 'E', user: '1', scope: '2', 'timer-property=': '3', 'gid=': '4', 'service-type=': '5', 'nice=': '6', 'slice=': '7', 'no-block': '8', ...Object.fromEntries(Object.keys(TIMES).map(name => [`${name}=`, name])) }, { first: true });
  if (error) { ctx.err(`systemd-run: ${error}\n`); return 1; }
  const has = (key: string) => list.some(([k]) => k === key), get = (key: string) => list.findLast(([k]) => k === key)?.[1], all = (key: string) => list.filter(([k]) => k === key).map(([, value]) => value!);
  if (has('h')) { ctx.out(HELP); return 0; }
  for (const [key, shown] of Object.entries({ t: '--pty', P: '--pipe', S: '--shell', H: '-H', M: '-M', 1: '--user', 2: '--scope', 4: '--gid', 7: '--slice', 8: '--no-block' })) if (has(key)) return absent(ctx, shown);
  const fail = (text: string) => { complain(ctx, text); return 1; };
  const timer: string[] = [];
  for (const [name, key] of Object.entries(TIMES)) for (const value of all(name)) {
    if (key === 'OnCalendar' ? !parseCalendar(value) : parseSpan(value) === null) return fail(`Failed to parse ${key}=${value}: Invalid argument`);
    timer.push(`${key}=${value}${key !== 'OnCalendar' && /^\d+$/.test(value) ? 's' : ''}`);
  }
  if (!rest.length) return fail('Command line to execute required.');
  const found = sh.find(rest[0]);
  if (typeof found === 'string') return fail(`Failed to find executable ${rest[0]}: ${found.endsWith('denied') ? 'Permission denied' : 'No such file or directory'}`);
  const kind = timer.length ? 'timer' : 'service';
  if (sh.cred.uid !== 0) return fail(`Failed to start transient ${kind} unit: ${NEEDS_AUTH}`);
  const id = () => Array.from({ length: 32 }, () => Math.floor(m.world.random() * 16).toString(16)).join('');
  const given = get('u')?.replace(/\.(service|timer)$/, ''), stem = given ?? `run-${kind === 'timer' ? 'r' : 'u'}${kind === 'timer' ? id() : m.nextPid}`;
  const names = timer.length ? [`${stem}.timer`, `${stem}.service`] : [`${stem}.service`];
  const taken = names.find(name => locate(m, name));
  if (taken) return fail(`Failed to start transient ${kind} unit: Unit ${taken} was already loaded or has a fragment file.`);
  const words = [found.path, ...rest.slice(1)], text = get('D') ?? words.join(' ');
  const quoted = words.map(word => `"${word.replace(/[\\"]/g, '\\$&').replace(/%/g, '%%').replace(/\$/g, '$$$$')}"`).join(' ');
  const more = [...all('p'), ...(has('U') ? [`User=${get('U')}`] : []), ...(has('W') || has('d') ? [`WorkingDirectory=${get('W') ?? sh.cwd}`] : []), ...all('E').map(pair => `Environment="${pair}"`), ...(has('r') ? ['RemainAfterExit=yes'] : []), ...(has('5') ? [`Type=${get('5')}`] : []), ...(has('6') ? [`Nice=${get('6')}`] : [])];
  m.put(`${TRANSIENT}/${stem}.service`, `${NOTE}[Unit]\nDescription=${text}\n\n[Service]\n${more.map(line => `${line}\n`).join('')}ExecStart=\nExecStart=${quoted}\n`);
  if (timer.length) m.put(`${TRANSIENT}/${stem}.timer`, `${NOTE}[Unit]\nDescription=${text}\n\n[Timer]\n${[...timer, ...all('3')].map(line => `${line}\n`).join('')}RemainAfterElapse=no\n`);
  reloadQuietly(m);
  const outcome = await during(ctx, start(m, names[0]));
  if (!outcome.ok && outcome.why !== 'failed') { for (const name of names) drop(m, name); return fail(`Failed to start transient ${kind} unit: Unit ${names[0]} has a bad unit file setting.`); }
  if (!has('q')) ctx.err(timer.length ? `Running timer as unit: ${stem}.timer\nWill run service as unit: ${stem}.service\n` : `Running as unit: ${stem}.service${m.distro === 'ubuntu' ? `; invocation ID: ${id()}` : ''}\n`);
  if (!has('w') || timer.length) return 0;
  const record = runOf(m, `${stem}.service`);
  while (['active', 'activating'].includes(unitOf(m, `${stem}.service`)?.active ?? '')) await sh.wait(0.1);
  const { main, result } = record;
  if (!has('q')) ctx.err(`Finished with result: ${result}\nMain processes terminated with: code=${main?.signal ? 'killed' : 'exited'}/status=${main?.signal ?? main?.status ?? 0}\nService runtime: ${Math.max(1, Math.round((record.endedAt ?? 0) - (record.startedAt ?? 0)))}ms\n`);
  return main?.signal ? 128 + main.signal : main?.status ?? 0;
}
programs({ 'systemd-run': run });
