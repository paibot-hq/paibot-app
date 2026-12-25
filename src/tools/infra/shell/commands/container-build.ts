// docker build, history and push, and what an image made here is: the image it stands on, the layers its Dockerfile put on top (what each changed of the files),
// and its settings. All of it is plain data of the computer. Loaded when first asked for (./container.ts), so that the Linux book carries nothing of it.
import type { Machine, World } from '../machine.ts';
import { ExitShell, Input, PROGRAMS, programs, Shell, type Ctx, type Output } from '../shell.ts';
import { net, packages, services } from '../state.ts';
import { FsError, normalize, ROOT, type Inode, type Vfs } from '../vfs.ts';
import { ABSENT, build as makeBox, hashOf, hubImage, IMAGES, imageFor, MAKER, refOf, wordOf, type Image } from './container-image.ts';
import { unreachable } from './packages-source.ts';

// One file as a layer leaves it. `b`: the program it is (./index.ts); `s`: the size it says it has.
export interface Put { p: string; t: 'f' | 'd' | 'l'; m: number; u: number; g: number; d: string; b?: string; s?: number; at: number }
export interface Layer { id: string; mb: number; puts: Put[]; gone: string[]; parts?: Record<string, unknown> }
export interface Settings { cmd: string[]; entry: string[]; env: string[]; user: string; dir: string; ports: number[]; labels: Record<string, string> }
// `own`: its Dockerfile says what is started. `steps`: for `docker history`, the last first.
export interface Built extends Settings { id: string; digest: string; base: string; layers: Layer[]; mb: number; packed: number; made: number; own?: true; steps: { by: string; mb: number; at: number }[] }
interface Store { images: { name: string; tag: string; id: string }[]; built?: Record<string, Built>; cache?: Record<string, Layer> }
export const REGISTRY = 'registry.example.com';
interface Registry { images: Record<string, Built>; layers: string[] }
export const registryOf = (world: World): Registry | undefined => world.machines.find(m => m.parts.has('registry'))?.parts.get('registry') as Registry | undefined;
const NONE: Image = { name: 'scratch', tags: ['latest'], id: hashOf('scratch'), digest: hashOf('scratch digest'), layers: [], mb: 0, packed: 0, days: 0, cmd: [], make: m => m.put('/etc/passwd', 'root:x:0:0:root:/:/sbin/nologin\n') };
export const baseOf = (built: { base: string }): Image => IMAGES.find(one => one.id === built.base) ?? NONE;

// ---- Images that exist only here ----
// A small compiler: it reads of a Go program the port that it listens on and the first words that it answers, which is all that its program does then.
const GO = 'practice-go-program ';
const goOf = (text: string): { port?: number; says: string } | null => { if (!text.startsWith(GO)) return null; try { return JSON.parse(text.slice(GO.length)) as { port?: number; says: string }; } catch { return null; } };
if (!IMAGES.some(one => one.name === 'golang')) {
  const alpine = imageFor('alpine', 'latest')!, more = (name: string, tags: string[], layers: number, mb: number, packed: number, rest: Partial<Image>): Image => ({ ...alpine, name, tags, id: hashOf(`image ${name}:${tags[0]}`), digest: hashOf(`digest ${name}:${tags[0]}`), layers: Array.from({ length: layers }, (_, i) => hashOf(`layer ${name}:${tags[0]} ${i}`, 12)), mb, packed, ...rest });
  IMAGES.push(more('golang', ['1.26-alpine', 'alpine'], 5, 361, 83.4, { env: ['GOLANG_VERSION=1.26.0', 'GOPATH=/go'], make: m => { alpine.make!(m); const node = m.put('/usr/local/bin/go', '', { mode: 0o755 }); node.bin = 'go'; node.size = 13_400_000; m.fs.mkdirp('/go'); } }), more('busybox', ['latest', '1.37', 'stable'], 1, 6.76, 2.22, { cmd: ['sh'] }));
  ABSENT.delete('golang'); ABSENT.delete('busybox');
}
// What apk can fetch: names of packages and the programs in them.
const APK: Record<string, string> = { curl: 'curl', bash: 'bash', jq: 'jq', git: '', tree: 'tree', 'ca-certificates': '', tzdata: '', vim: 'vim', openssl: 'openssl', 'bind-tools': 'dig nslookup', rsync: 'rsync', make: '' };
// Alpine's and busybox's adduser and addgroup take other options than Debian's.
const THEIRS = { adduser: PROGRAMS.get('adduser')!, addgroup: PROGRAMS.get('addgroup')! };
function busy(name: 'adduser' | 'addgroup'): (ctx: Ctx, args: string[]) => void | number | Promise<void | number> {
  return (ctx, args) => {
    const { m } = ctx, set: Record<string, string> = {}, words: string[] = [], say = (text: string) => { ctx.err(`${name}: ${text}\n`); return 1; };
    if (!m.fs.has('/etc/alpine-release')) return THEIRS[name](ctx, args);
    for (let i = 0; i < args.length; i++) { const [, letters] = /^-([A-Za-z]+)$/.exec(args[i]) ?? []; if (!letters) { words.push(args[i]); continue; } for (const c of letters) { if ('DSH'.includes(c)) set[c] = 'on'; else if ('uGgsh'.includes(c)) set[c] = args[++i] ?? ''; else { ctx.err(`${name}: -${c}: このオプションは練習用の環境では使えません\n`); return 2; } } }
    const [who, into] = words;
    if (!who) { ctx.err(`Usage: ${name} [OPTIONS] ${name === 'adduser' ? 'USER [GROUP]' : '[USER] GROUP'}\n`); return 1; }
    if (ctx.sh.cred.uid !== 0) return say('permission denied (are you root?)');
    const free = (taken: number[]) => { let id = set.S ? 100 : 1000; while (taken.includes(id)) id++; return id; }, join = (user: string, group: string) => { m.put('/etc/group', m.text('/etc/group').replace(new RegExp(`^(${group}:[^:]*:\\d+:)(.*)$`, 'm'), (_, head: string, list: string) => `${head}${list ? `${list},` : ''}${user}`)); };
    if (name === 'addgroup' && !into) { if (m.group(who)) return say(`group '${who}' in use`); m.append('/etc/group', `${who}:x:${set.g ?? free(m.groups().map(one => one.gid))}:\n`); return 0; }
    if (into) { if (!m.user(who)) return say(`unknown user ${who}`); if (!m.group(into)) return say(`unknown group ${into}`); join(who, into); return 0; }
    if (m.user(who)) return say(`user '${who}' in use`);
    if (set.G && !m.group(set.G)) return say(`unknown group ${set.G}`);
    const uid = Number(set.u ?? free(m.users().map(one => one.uid))), home = set.h ?? `/home/${who}`;
    if (!set.G && !set.S) m.append('/etc/group', `${who}:x:${uid}:\n`);
    m.append('/etc/passwd', `${who}:x:${uid}:${set.G ? m.group(set.G)!.gid : set.S ? 65533 : uid}:${set.g ?? 'Linux User,,,'}:${home}:${set.s ?? (set.S ? '/sbin/nologin' : '/bin/sh')}\n`);
    if (!set.H) { const dir = m.fs.mkdirp(home); dir.uid = uid; dir.gid = m.user(who)!.gid; }
    return 0;
  };
}
programs({
  adduser: busy('adduser'), addgroup: busy('addgroup'),
  async apk(ctx, args) {
    const [verb, ...rest] = args.filter(arg => !/^(-q|--no-cache|--update|-U|--quiet)$/.test(arg)), names = rest.filter(arg => arg[0] !== '-');
    if (rest.some(arg => arg[0] === '-') || !['add', 'update'].includes(verb)) { ctx.err('apk: 練習用の環境で使えるのは apk update と apk add [--no-cache] 名前… だけです\n'); return 2; }
    if (ctx.sh.cred.uid !== 0) { ctx.err('ERROR: Unable to lock database: Permission denied\nERROR: Failed to open apk database: Permission denied\n'); return 99; }
    const why = unreachable(ctx.m, 'archive.ubuntu.com');
    for (const part of ['main', 'community']) ctx.out(`fetch https://dl-cdn.alpinelinux.org/alpine/v3.22/${part}/x86_64/APKINDEX.tar.gz\n`);
    if (why) { ctx.err('WARNING: fetching https://dl-cdn.alpinelinux.org/alpine/v3.22/main: temporary error (try again later)\n'); return 1; }
    await ctx.sh.wait(0.8);
    const odd = names.filter(name => !(name in APK));
    if (odd.length) { ctx.err(`ERROR: unable to select packages:\n${odd.map(name => `  ${name} (no such package):\n    required by: world[${name}]\n`).join('')}（練習用の環境にあるのは ${Object.keys(APK).join('、')} です）\n`); return odd.length; }
    ctx.m.fs.mkdirp('/usr/lib/apk/db');
    for (const [i, name] of names.entries()) { ctx.out(`(${i + 1}/${names.length}) Installing ${name}\n`); for (const program of APK[name].split(' ').filter(one => PROGRAMS.has(one))) { const node = ctx.m.put(`/usr/bin/${program}`, '', { mode: 0o755 }); node.bin = program; node.size = 1_200_000; } ctx.m.append('/usr/lib/apk/db/installed', `P:${name}\n`); }
    ctx.out(`OK: ${10 + 4 * names.length} MiB in ${16 + names.length} packages\n`);
    return 0;
  },
  async go(ctx, args) {
    const { m, sh } = ctx, [verb, ...rest] = args;
    if (verb === 'version') { ctx.out('go version go1.26.0 linux/amd64\n'); return 0; }
    if (verb === 'mod' && /^(download|tidy|verify)$/.test(rest[0])) { if (m.fs.has('go.mod', ROOT, sh.cwd)) return 0; ctx.err('go: no modules specified (see \'go help mod download\')\n'); return 1; }
    if (verb !== 'build') { ctx.err('go: 練習用の環境で使えるのは go build [-o 名前] [場所]、go mod download、go version だけです\n'); return 2; }
    let out = '', where = '.';
    for (let i = 0; i < rest.length; i++) { if (rest[i] === '-o') out = rest[++i] ?? ''; else if (/^-(ldflags|tags)$/.test(rest[i])) i++; else if (!/^-(ldflags=|tags=|trimpath|a|v)/.test(rest[i])) where = rest[i]; }
    if (!m.fs.has('go.mod', ROOT, sh.cwd)) { ctx.err("go: go.mod file not found in current directory or any parent directory; see 'go help modules'\n"); return 1; }
    const dir = normalize(where.replace(/\/[^/]*\.go$/, ''), sh.cwd), node = m.fs.has(dir), files = node?.type === 'd' ? m.fs.list(node).filter(name => name.endsWith('.go') && !name.endsWith('_test.go')) : [], text = files.map(name => m.text(`${dir}/${name}`)).join('\n');
    if (!files.length) { ctx.err(`no Go files in ${dir}\n`); return 1; }
    if (!/func\s+main\s*\(\s*\)/.test(text)) { ctx.err('# command-line-arguments\nruntime.main_main·f: function main is undeclared in the main package\n'); return 1; }
    await sh.wait(2.4);
    const port = /ListenAndServe\(\s*"[^"]*:(\d+)"/.exec(text)?.[1], hit = /\bF?[pP]rint(?:ln|f)?\((?:\s*w\s*,)?\s*"((?:[^"\\]|\\.)*)"/.exec(text.replace(/.*(ListenAndServe|log\.).*/g, '')), says = hit ? JSON.parse(`"${hit[1]}"`) as string + (/[pP]rintln\(/.test(hit[0]) ? '\n' : '') : '';
    const module = /^module\s+(\S+)/m.exec(m.text(normalize('go.mod', sh.cwd)))?.[1] ?? 'app', path = normalize(out || module.split('/').pop()!, sh.cwd), to = m.fs.has(path)?.type === 'd' ? `${path}/${module.split('/').pop()!}` : path;
    m.fs.mkdirp(to.slice(0, to.lastIndexOf('/')) || '/');
    try { const made = m.fs.write(to, `${GO}${JSON.stringify({ ...(port && { port: Number(port) }), says })}`, sh.cred, sh.cwd, { mode: 0o755 }); made.mode = 0o755; made.bin = 'go-program'; made.size = 7_600_000; } catch (error) { if (!(error instanceof FsError)) throw error; ctx.err(`go: ${to}: ${error.message}\n`); return 1; }
    return 0;
  },
  // Started by hand, a program that serves only stands there; one that does not says its words.
  async 'go-program'(ctx) { const found = ctx.sh.find(ctx.name), made = typeof found === 'string' ? null : goOf(found.node.data); if (!made) return 1; if (made.port) await ctx.sh.wait(Infinity); ctx.out(made.says); return 0; },
});

// ---- An image made here, as ./container.ts knows images ----
const known = new WeakMap<Built, Image>();
const same = (a: string[], b: string[]) => a.join('\n') === b.join('\n');
export function revive(built: Built): Image {
  const had = known.get(built);
  if (had) return had;
  const base = baseOf(built), program = [...built.entry, ...built.cmd][0], file = program && fileIn(built, program.includes('/') ? normalize(program, built.dir) : `/usr/local/bin/${program}`), go = file ? goOf(file.d) : null, usual = same(built.cmd, base.cmd) && same(built.entry, base.entry ?? []);
  const image: Image = {
    name: base.name, tags: [], id: built.id, digest: built.digest, layers: [...base.layers, ...built.layers.map(layer => layer.id)], mb: built.mb, packed: built.packed, days: base.days, cmd: built.cmd, entry: built.entry, env: built.env, built,
    port: usual ? base.port : go?.port, stop: base.stop,
    make: m => {
      base.make?.(m);
      for (const layer of built.layers) spread(m, layer);
      if (go?.port && !usual) { m.put('/usr/share/practice/index.html', go.says); services(m).units = [{ description: program, path: '', type: 'simple', active: 'inactive', sub: 'dead', enabled: 'static', preset: 'enabled', name: 'app.service', comm: program.split('/').pop()!, exec: [...built.entry, ...built.cmd].join(' '), ports: [{ proto: 'tcp', port: go.port }], root: '/usr/share/practice', user: 'root', server: 'go' }]; }
    },
  };
  known.set(built, image);
  return image;
}
const fileIn = (built: Built, path: string): Put | undefined => built.layers.flatMap(layer => layer.puts).findLast(put => put.p === path || put.p === path.replace(/^\/(s?bin|lib)\//, '/usr/$1/'));
function spread(m: Machine, layer: Layer) {
  const { fs } = m;
  for (const path of layer.gone) wipe(fs, path);
  for (const put of layer.puts) {
    if (put.t !== 'd' || fs.has(put.p, ROOT, '/', false)?.type !== 'd') wipe(fs, put.p);
    const dir = put.p.slice(0, put.p.lastIndexOf('/')) || '/';
    fs.mkdirp(dir);
    if (put.t === 'l') { fs.symlink(put.d, put.p, ROOT); continue; }
    const node = put.t === 'd' ? fs.mkdirp(put.p) : fs.write(put.p, put.d, ROOT);
    Object.assign(node, { mode: put.m, uid: put.u, gid: put.g, mtime: put.at, ctime: put.at, ...(put.b && { bin: put.b }), ...(put.s !== undefined && { size: put.s }) });
  }
  for (const [name, part] of Object.entries(layer.parts ?? {})) m.parts.set(name, structuredClone(part) as object);
}
function wipe(fs: Vfs, path: string) {
  const node = fs.has(path, ROOT, '/', false);
  if (!node) return;
  if (node.type !== 'd') { fs.unlink(path, ROOT); return; }
  for (const name of fs.list(node)) if (name !== '.' && name !== '..') wipe(fs, `${path}/${name}`);
  fs.rmdir(path, ROOT);
}
// The files of a container's computer, as a layer counts them.
const APART = /^\/(proc|dev|sys|run)(\/|$)|^\/etc\/(hosts|hostname|resolv\.conf)$|^\/\.dockerenv$/;
function files(fs: Vfs, from = '/', out = new Map<string, Put>()): Map<string, Put> {
  const node = fs.has(from, ROOT, '/', false);
  if (!node || APART.test(from) || node.gen || !['f', 'd', 'l'].includes(node.type)) return out;
  if (from !== '/') out.set(from, putOf(from, node));
  if (node.type === 'd') for (const name of fs.list(node)) if (name !== '.' && name !== '..') files(fs, `${from === '/' ? '' : from}/${name}`, out);
  return out;
}
const putOf = (p: string, node: Inode): Put => ({ p, t: node.type as Put['t'], m: node.mode, u: node.uid, g: node.gid, d: node.type === 'l' ? node.target! : node.type === 'd' ? '' : node.data, ...(node.bin && { b: node.bin }), ...(node.size !== undefined && { s: node.size }), at: node.mtime });
const alike = (a: Put | undefined, b: Put) => !!a && a.t === b.t && a.m === b.m && a.u === b.u && a.g === b.g && a.d === b.d && a.b === b.b;
const weight = (puts: Put[]) => puts.reduce((sum, put) => sum + (put.t === 'f' ? put.s ?? new TextEncoder().encode(put.d).length : 0), 0) / 1e6;

// ---- The Dockerfile ----
class Stop extends Error { status: number; constructor(message: string, status = 1) { super(message); this.status = status; } }
interface Line { word: string; rest: string; text: string; at: number; to: number }
const WORDS = 'FROM RUN CMD LABEL EXPOSE ENV ADD COPY ENTRYPOINT USER WORKDIR ARG'.split(' '), LACK = 'VOLUME STOPSIGNAL HEALTHCHECK SHELL ONBUILD MAINTAINER'.split(' ');
function readFile(text: string, name: string): Line[] {
  const rows = text.split('\n'), out: Line[] = [];
  for (let i = 0; i < rows.length; i++) {
    if (/^\s*(#|$)/.test(rows[i])) continue;
    const at = i, parts: string[] = [];
    for (;; i++) { const row = rows[i] ?? ''; if (parts.length && /^\s*#/.test(row)) continue; const goes = /\\\s*$/.test(row); parts.push(row.replace(/\\\s*$/, '').trim()); if (!goes || i >= rows.length - 1) break; }
    const whole = parts.join(' ').trim(), [, word, rest = ''] = /^(\S+)\s*([\s\S]*)$/.exec(whole)!, big = word.toUpperCase();
    if (LACK.includes(big)) throw new Stop(`docker build: ${name} の ${at + 1} 行目の ${big} は練習用の環境では使えません（使えるもの: ${WORDS.join('、')}）`, 2);
    if (!WORDS.includes(big)) throw new Stop(`${excerpt(text, name, at, i)}ERROR: failed to build: failed to solve: dockerfile parse error on line ${at + 1}: unknown instruction: ${word}`);
    if (/<<-?["']?\w+/.test(rest) && /^(RUN|COPY|ADD)$/.test(big)) throw new Stop(`docker build: ${name} の ${at + 1} 行目の <<（ヒアドキュメント）は練習用の環境では使えません`, 2);
    if (!rest) throw new Stop(`${excerpt(text, name, at, i)}ERROR: failed to build: failed to solve: dockerfile parse error on line ${at + 1}: ${big} requires ${/^(COPY|ADD)$/.test(big) ? 'at least two arguments, but only one was provided. Destination could not be determined' : big === 'FROM' ? 'either one or three arguments' : 'at least one argument'}`);
    out.push({ word: big, rest, text: `${big} ${rest}`.replace(/\s+/g, ' '), at, to: i });
  }
  if (!out.length) throw new Stop('ERROR: failed to build: failed to solve: file with no instructions');
  const first = out.find(line => line.word !== 'ARG');
  if (first?.word !== 'FROM') throw new Stop(`${first ? excerpt(text, name, first.at, first.to) : ''}ERROR: failed to build: failed to solve: dockerfile parse error on line ${(first?.at ?? 0) + 1}: no build stage in current context`);
  return out;
}
// The lines around a fault, as BuildKit shows them.
function excerpt(text: string, name: string, at: number, to = at): string {
  const rows = text.replace(/\n$/, '').split('\n'), from = Math.max(0, at - 2), end = Math.min(rows.length - 1, to + 2);
  return `${name}:${at + 1}\n--------------------\n${rows.slice(from, end + 1).map((row, i) => `${String(from + i + 1).padStart(4)} | ${from + i >= at && from + i <= to ? '>>>' : '   '} ${row}\n`).join('')}--------------------\n`;
}
const fill = (text: string, vars: Record<string, string>) => text.replace(/\\\$|\$\{(\w+)(?::([-+])([^}]*))?\}|\$(\w+)/g, (all, a: string | undefined, how: string | undefined, other: string | undefined, b: string | undefined) => { if (all === '\\$') return '$'; const value = vars[a ?? b!]; return how === '-' ? value || other! : how === '+' ? value ? other! : '' : value ?? ''; });
function listOf(text: string): string[] | null { if (!text.startsWith('[')) return null; try { const list = JSON.parse(text) as unknown; return Array.isArray(list) && list.every(one => typeof one === 'string') ? list as string[] : null; } catch { return null; } }
const wordsOf = (text: string): string[] => (text.match(/(?:"(?:[^"\\]|\\.)*"|'[^']*'|\\.|[^\s"'\\])+/g) ?? []).map(one => one.replace(/"((?:[^"\\]|\\.)*)"|'([^']*)'|\\(.)/g, (_, a?: string, b?: string, c?: string) => a?.replace(/\\(.)/g, '$1') ?? b ?? c ?? ''));
// "A=1 B='x y'", and the old "A some words".
const pairs = (text: string): [string, string][] => /^[\w.-]+=|^"/.test(text) ? wordsOf(text).map(one => { const at = one.indexOf('='); return at < 0 ? [one, ''] : [one.slice(0, at), one.slice(at + 1)]; }) : [[text.split(/\s+/)[0], text.replace(/^\S+\s*/, '')]];

// ---- The context: what COPY can see of the computer's files ----
const pattern = (text: string) => new RegExp(`^${text.replace(/^\.?\//, '').replace(/\/$/, '').replace(/[.+^${}()|]/g, '\\$&').replace(/\*\*\/?/g, '\u0001').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]').replace(/\u0001/g, '(?:.*/)?')}(/.*)?$`);
function contextOf(ctx: Ctx, dir: string): Map<string, Put> {
  const { m, sh } = ctx, rules = m.text(`${dir}/.dockerignore`).split('\n').map(row => row.trim()).filter(row => row && !row.startsWith('#')).map(row => ({ keep: row.startsWith('!'), test: pattern(row.replace(/^!/, '')) })), out = new Map<string, Put>();
  const walk = (at: string) => {
    const node = m.fs.has(`${dir}/${at}`, sh.cred, '/', false);
    if (!node || !['f', 'd', 'l'].includes(node.type)) return;
    const hidden = at !== '' && rules.reduce((no, rule) => rule.test.test(at) ? !rule.keep : no, false);
    if (at !== '' && !hidden) out.set(at, { ...putOf(at, node), u: 0, g: 0 });
    if (node.type === 'd' && (!hidden || rules.some(rule => rule.keep))) for (const name of m.fs.list(node)) if (name !== '.' && name !== '..') walk(at ? `${at}/${name}` : name);
  };
  walk('');
  return out;
}
// What COPY takes out of a tree of files, and where it goes; null: nothing is there.
function taken(from: Map<string, Put>, sources: string[], to: string, dir: string): Put[] | string {
  const many = sources.length > 1 || sources.some(one => /[*?[]/.test(one)), whole = to.endsWith('/') || /(^|\/)\.$/.test(to), goal = normalize(to, dir), out: Put[] = [];
  if (sources.length > 1 && !whole) return 'many';
  for (const source of sources) {
    const clean = normalize(source, '/').slice(1), hits = clean === '' ? [''] : /[*?[]/.test(clean) ? [...from.keys()].filter(path => new RegExp(`^${clean.replace(/[.+^${}()|]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]')}$`).test(path)) : from.has(clean) ? [clean] : [];
    if (!hits.length) return `/${clean}`;
    for (const hit of hits) {
      const one = from.get(hit);
      // A directory gives what is in it, not itself.
      if (!one || one.t === 'd') { for (const [path, put] of from) if (hit === '' || path.startsWith(`${hit}/`)) out.push({ ...put, p: `${goal === '/' ? '' : goal}/${hit === '' ? path : path.slice(hit.length + 1)}` }); continue; }
      out.push({ ...one, p: whole || many ? `${goal === '/' ? '' : goal}/${hit.split('/').pop()!}` : goal });
    }
  }
  return out;
}

// ---- Building ----
interface Stage extends Settings { name: string; base: Image; layers: Layer[]; key: string; own?: true; steps: Built['steps']; box?: Machine }
interface Step { stage: Stage; line: Line; n: number; of: number; label: string }
// What is written as it goes: lines that stay when it is not a terminal, else the whole at the end of each step.
class Screen {
  out: (text: string) => void; plain: boolean; n = 0; width: number; from: number; now: () => number; done = 0;
  constructor(ctx: Ctx, plain: boolean, quiet: boolean) { this.out = quiet ? () => {} : ctx.err; this.plain = plain; this.width = Math.min(120, Math.max(60, ctx.sh.host.columns)); this.now = () => ctx.m.now(); this.from = ctx.m.now(); if (plain) this.out('#0 building with "default" instance using docker driver\n\n'); }
  row(text: string, seconds: number) { const time = `${seconds.toFixed(1)}s`, room = this.width - time.length - 1; this.out(`${text.length > room ? `${text.slice(0, room - 2)} ` : text}`.padEnd(room) + ` ${time}\n`); }
  step(label: string, seconds: number, { cached = false, more = [] as string[], log = [] as string[] } = {}) {
    this.done++;
    if (!this.plain) { this.row(` => ${cached ? 'CACHED ' : ''}${label}`, cached ? 0 : seconds); for (const one of more) this.row(` => => ${one}`, 0); return; }
    this.n++;
    this.out(`#${this.n} ${label}\n${more.map(one => `#${this.n} ${one} done\n`).join('')}${log.map((one, i) => `#${this.n} ${Math.min(seconds, 0.1 + 0.02 * i).toFixed(3)} ${one}\n`).join('')}#${this.n} ${cached ? 'CACHED' : `DONE ${seconds.toFixed(1)}s`}\n\n`);
  }
}
const asSettings = (from: Image): Settings => { const built = from.built as Built | undefined; return { cmd: [...from.cmd], entry: [...from.entry ?? []], env: [...from.env ?? []], user: built?.user ?? '', dir: built?.dir ?? '/', ports: built ? [...built.ports] : from.port ? [from.port] : [], labels: { ...built?.labels } }; };
const SEARCH = 'PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin';

export async function buildImage(ctx: Ctx, store: Store, o: { dir: string; file?: string; tags: string[]; args: string[]; labels: string[]; target?: string; fresh: boolean; quiet: boolean; plain: boolean }, find: (word: string) => Image | undefined): Promise<number> {
  const { m, sh } = ctx, fail = (text: string) => { ctx.err(`${text}\n`); return 1; }, dir = normalize(o.dir, sh.cwd), path = o.file ? normalize(o.file, sh.cwd) : `${dir}/Dockerfile`, name = (o.file ?? 'Dockerfile').split('/').pop()!;
  if (m.fs.has(dir, sh.cred)?.type !== 'd') return fail(`ERROR: failed to build: unable to prepare context: path "${o.dir}" not found`);
  for (const tag of o.tags) if (!/^[a-z\d]+([._/:-]+[a-zA-Z\d_]+)*$/.test(tag) || /[A-Z]/.test(refOf(tag).name)) return fail(`ERROR: failed to build: invalid tag "${tag}": ${/[A-Z]/.test(refOf(tag).name) ? 'repository name must be lowercase' : 'invalid reference format'}`);
  const screen = new Screen(ctx, o.plain, o.quiet);
  let text: string;
  const at = m.now();
  try { text = m.fs.read(path, sh.cred, sh.cwd); } catch (error) { if (!(error instanceof FsError)) throw error; screen.step(`[internal] load build definition from ${name}`, 0, { more: ['transferring dockerfile: 2B'] }); return fail(`ERROR: failed to build: failed to solve: failed to read dockerfile: open ${name}: no such file or directory`); }
  // On a terminal the count of the steps stands above them, so they are gathered first.
  const lines: string[] = [], direct = screen.out;
  if (!o.plain) screen.out = row => { lines.push(row); };
  const flush = (ok: boolean) => { if (o.plain || o.quiet || !lines.length) return; direct(`[+] Building ${((m.now() - at) / 1000).toFixed(1)}s (${screen.done}/${screen.done}) ${ok ? 'FINISHED' : ''}`.trimEnd().padEnd(screen.width - 14) + 'docker:default\n' + lines.join('')); lines.length = 0; };
  try {
    const image = await solve(ctx, store, o, { dir, name, text, screen }, find);
    const id = hashOf(`image ${image.digest}`);
    store.built = { ...store.built, [id]: { ...image, id } };
    for (const tag of o.tags) { const ref = refOf(tag); store.images = [...store.images.filter(one => one.name !== ref.name || one.tag !== ref.tag), { ...ref, id }]; }
    if (!o.tags.length) store.images = [...store.images.filter(one => one.id !== id || one.name !== '<none>'), { name: '<none>', tag: '<none>', id }];
    const full = (tag: string) => { const ref = refOf(tag); return `${ref.name.includes('/') && /[.:]/.test(ref.name.split('/')[0]) ? '' : ref.name.includes('/') ? 'docker.io/' : 'docker.io/library/'}${ref.name}:${ref.tag}`; };
    screen.step('exporting to image', 0.2, { more: ['exporting layers', `exporting manifest sha256:${hashOf(`manifest ${id}`)}`, `exporting config sha256:${hashOf(`config ${id}`)}`, `exporting manifest list sha256:${image.digest}`, ...o.tags.flatMap(tag => [`naming to ${full(tag)}`, `unpacking to ${full(tag)}`])] });
    flush(true);
    if (o.quiet) ctx.out(`sha256:${image.digest}\n`);
    return 0;
  } catch (error) { if (!(error instanceof Stop)) throw error; flush(false); ctx.err(`${error.message}\n`); return error.status; }
}
async function solve(ctx: Ctx, store: Store, o: { args: string[]; labels: string[]; target?: string; fresh: boolean }, { dir, name, text, screen }: { dir: string; name: string; text: string; screen: Screen }, find: (word: string) => Image | undefined): Promise<Omit<Built, 'id'>> {
  const { m } = ctx, lines = readFile(text, name), given = Object.fromEntries(o.args.map(one => { const at = one.indexOf('='); return at < 0 ? [one, ctx.sh.env(one) ?? ''] : [one.slice(0, at), one.slice(at + 1)]; })), first: Record<string, string> = {};
  const wrong = (line: Line, why: string, head = '') => new Stop(`${head}${excerpt(text, name, line.at, line.to)}ERROR: failed to build: failed to solve: ${why}`);
  // The stages, and which of them the last one needs.
  const plans: { name: string; from: string; line: Line; body: Line[] }[] = [];
  for (const line of lines) {
    if (line.word === 'ARG' && !plans.length) { for (const [key, value] of pairs(line.rest)) first[key] = given[key] ?? fill(value, first); continue; }
    if (line.word !== 'FROM') { plans.at(-1)!.body.push(line); continue; }
    const words = fill(line.rest, first).split(/\s+/);
    if (words[0].startsWith('--')) throw new Stop(`docker build: FROM の ${words[0].replace(/=.*/, '')} は練習用の環境では使えません`, 2);
    if (words.length !== 1 && !(words.length === 3 && /^as$/i.test(words[1]))) throw wrong(line, `dockerfile parse error on line ${line.at + 1}: FROM requires either one or three arguments`);
    if (!words[0]) throw wrong(line, 'base name (${' + (/\$\{?(\w+)/.exec(line.rest)?.[1] ?? '') + '}) should not be blank');
    plans.push({ name: words[2]?.toLowerCase() ?? String(plans.length), from: words[0], line, body: [] });
  }
  const planOf = (word: string) => plans.find(one => one.name === word.toLowerCase()) ?? (/^\d+$/.test(word) ? plans[Number(word)] : undefined), end = o.target ? planOf(o.target) : plans.at(-1);
  if (!end) throw new Stop(`ERROR: failed to build: failed to solve: target stage "${o.target}" could not be found`);
  const wanted = new Set<typeof end>(), fromOf = (line: Line) => /^(?:COPY|ADD)$/.test(line.word) ? /--from=(\S+)/.exec(line.rest)?.[1] : undefined;
  const want = (plan: typeof end) => { if (wanted.has(plan)) return; const base = planOf(plan.from); if (base && base !== plan) want(base); for (const line of plan.body) { const from = fromOf(line), other = from ? planOf(from) : undefined; if (other) want(other); } wanted.add(plan); };
  want(end);
  const order = plans.filter(plan => wanted.has(plan)), files_ = contextOf(ctx, dir), size = [...files_.values()].filter(put => put.t === 'f').reduce((sum, put) => sum + put.d.length, 0);
  screen.step(`[internal] load build definition from ${name}`, 0, { more: [`transferring dockerfile: ${text.length}B`] });
  const outside = [...new Set(order.filter(plan => !planOf(plan.from) || planOf(plan.from) === plan).map(plan => plan.from).concat(order.flatMap(plan => plan.body.map(fromOf).filter((from): from is string => !!from && !planOf(from)))))].filter(from => from !== 'scratch'), images = new Map<string, Image>();
  for (const from of outside) {
    const ref = refOf(from), full = `${ref.name.startsWith(`${REGISTRY}/`) ? '' : ref.name.includes('/') ? 'docker.io/' : 'docker.io/library/'}${wordOf(ref)}`, got = find(from) ?? pushedImage(m.world, from) ?? hubImage(ref), line = order.find(plan => plan.from === from)?.line ?? order.flatMap(plan => plan.body).find(one => fromOf(one) === from)!;
    if (!find(from)) { const why = unreachable(m, 'registry-1.docker.io', 443); if (why) throw wrong(line, `${from}: failed to resolve source metadata for ${full}: failed to do request: Head "https://registry-1.docker.io/v2/": dial tcp: ${why}`); await ctx.sh.wait(0.8); }
    if (!got) { if (ABSENT.has(ref.name)) throw new Stop(`docker build: ${ref.name}: このイメージは練習用の環境にはありません（あるのは ${IMAGES.map(one => `${one.name}:${one.tags[0]}`).join('、')}、scratch）`, 2); throw wrong(line, `${from}: failed to resolve source metadata for ${full}: ${IMAGES.some(one => one.name === ref.name) || ref.name.startsWith(REGISTRY) ? `${full}: not found` : 'pull access denied, repository does not exist or may require authorization: server message: insufficient_scope: authorization failed'}`, `------\n > [internal] load metadata for ${full}:\n------\n`); }
    images.set(from, got);
    screen.step(`[internal] load metadata for ${full}`, find(from) ? 0 : 0.8);
  }
  screen.step('[internal] load .dockerignore', 0, { more: [`transferring context: ${m.text(`${dir}/.dockerignore`).length + 2}B`] });
  if (order.some(plan => plan.body.some(line => /^(COPY|ADD)$/.test(line.word) && !fromOf(line)))) screen.step('[internal] load build context', 0, { more: [`transferring context: ${size > 1e6 ? `${(size / 1e6).toFixed(2)}MB` : size > 1000 ? `${(size / 1000).toFixed(2)}kB` : `${size + 2}B`}`] });
  const stages = new Map<typeof end, Stage>(), single = plans.length === 1;
  for (const plan of order) {
    const parent = planOf(plan.from), before = parent && parent !== plan ? stages.get(parent) : undefined, base = before?.base ?? images.get(plan.from) ?? NONE, built = base.built as Built | undefined;
    const stage: Stage = before ? { ...structuredClone({ cmd: before.cmd, entry: before.entry, env: before.env, user: before.user, dir: before.dir, ports: before.ports, labels: before.labels }), name: plan.name, base: before.base, layers: [...before.layers], key: before.key, own: before.own, steps: [...before.steps] } : { ...asSettings(base), name: plan.name, base: built ? baseOf(built) : base, layers: [...built?.layers ?? []], key: base.id, own: built?.own, steps: [...built?.steps ?? []] };
    stages.set(plan, stage);
    const counted = plan.body.filter(line => /^(RUN|COPY|ADD|WORKDIR)$/.test(line.word)), of = counted.length + 1, tag = (n: number) => `[${single ? '' : `${/^\d+$/.test(plan.name) ? `stage-${plan.name}` : plan.name} `}${String(n).padStart(String(of).length)}/${of}]`;
    if (plan.from !== 'scratch') { const image = images.get(plan.from), ref = refOf(plan.from); screen.step(`${tag(1)} FROM ${image ? `${ref.name.startsWith(REGISTRY) ? '' : ref.name.includes('/') ? 'docker.io/' : 'docker.io/library/'}${ref.name}${ref.digest === undefined ? `:${ref.tag}` : ''}@sha256:${image.digest}` : plan.from}`, image && !store.cache?.[`base ${image.id}`] ? Math.min(6, image.packed / 25) : 0); if (image && !store.cache?.[`base ${image.id}`]) { await ctx.sh.wait(Math.min(6, image.packed / 25)); store.cache = { ...store.cache, [`base ${image.id}`]: { id: image.id, mb: 0, puts: [], gone: [] } }; } }
    const args: Record<string, string> = {};
    let n = 1;
    for (const line of plan.body) {
      const vars = { ...args, ...Object.fromEntries(stage.env.map(one => [one.slice(0, one.indexOf('=')), one.slice(one.indexOf('=') + 1)])) };
      if (counted.includes(line)) n++;
      await instruct(ctx, store, { stage, line, n, of, label: `${tag(n)} ${fill(line.text, line.word === 'RUN' ? {} : vars) && (line.word === 'RUN' ? line.text : fill(line.text, vars))}` }, { args, vars, given, first, screen, wrong, fresh: o.fresh, files: files_, sourceOf: from => { const other = planOf(from); return other ? boxOf(ctx, stages.get(other)!) : boxOf(ctx, stageOf(images.get(from)!)); } });
    }
  }
  const last = stages.get(end)!, layers = last.layers, mb = last.base.mb + layers.reduce((sum, layer) => sum + layer.mb, 0), packed = last.base.packed + layers.reduce((sum, layer) => sum + layer.mb * 0.38, 0);
  for (const label of o.labels) { const [key, ...value] = label.split('='); last.labels[key] = value.join('='); }
  const { cmd, entry, env, user, dir: place, ports, labels, own, steps } = last;
  return { cmd, entry, env, user, dir: place, ports, labels, ...(own && { own }), steps, base: last.base.id, layers, mb, packed, made: m.now(), digest: hashOf(JSON.stringify([last.key, cmd, entry, env, user, place, ports, labels])) };
}
const stageOf = (from: Image): Stage => { const built = from.built as Built | undefined; return { ...asSettings(from), name: from.name, base: built ? baseOf(built) : from, layers: [...built?.layers ?? []], key: from.id, steps: [] }; };
// The computer that a stage's files stand on so far; made when something needs it.
function boxOf(ctx: Ctx, stage: Stage): Machine {
  if (stage.box) return stage.box;
  const { m } = ctx, box = makeBox(m.world, m, hashOf(`build ${stage.key}`), stage.base, 'buildkitsandbox');
  for (const layer of stage.layers) spread(box, layer);
  return stage.box = box;
}
interface How { args: Record<string, string>; vars: Record<string, string>; given: Record<string, string>; first: Record<string, string>; screen: Screen; wrong: (line: Line, why: string, head?: string) => Stop; fresh: boolean; files: Map<string, Put>; sourceOf: (from: string) => Machine }
async function instruct(ctx: Ctx, store: Store, step: Step, how: How) {
  const { m } = ctx, { stage, line, label } = step, { args, vars, screen, wrong } = how, rest = fill(line.rest, vars), note = (by: string, mb = 0) => { stage.steps = [{ by, mb, at: m.now() }, ...stage.steps]; }, list = listOf(line.rest);
  const settle = (key: string) => { stage.key = hashOf(`${stage.key}\n${key}`); };
  switch (line.word) {
    case 'ARG': for (const [key, value] of pairs(line.rest)) { args[key] = how.given[key] ?? (line.rest.includes('=') ? fill(value, vars) : how.first[key] ?? ''); note(`ARG ${key}=${args[key]}`); } return;
    case 'ENV': for (const [key, value] of pairs(line.rest)) { stage.env = [...stage.env.filter(one => !one.startsWith(`${key}=`)), `${key}=${fill(value, vars)}`]; note(`ENV ${key}=${fill(value, vars)}`); } settle(rest); return;
    case 'LABEL': for (const [key, value] of pairs(rest)) stage.labels[key] = value; note(`LABEL ${rest}`); return;
    case 'EXPOSE': for (const one of rest.split(/\s+/)) { if (!/^\d+(\/(tcp|udp))?$/.test(one)) throw wrong(line, `invalid containerPort: ${one}`); const port = parseInt(one); if (!stage.ports.includes(port)) stage.ports.push(port); } note(`EXPOSE [${rest.split(/\s+/).map(one => one.includes('/') ? one : `${one}/tcp`).join(' ')}]`); return;
    case 'USER': stage.user = rest; note(`USER ${rest}`); return;
    case 'CMD': stage.cmd = list ?? ['/bin/sh', '-c', line.rest]; note(`CMD [${stage.cmd.map(one => JSON.stringify(one)).join(' ')}]`); stage.own ??= true; return;
    // An entry point of its own does away with the CMD of the image it stands on.
    case 'ENTRYPOINT': stage.entry = list ?? ['/bin/sh', '-c', line.rest]; if (!stage.steps.some(one => /^(CMD|ENTRYPOINT)/.test(one.by))) stage.cmd = []; note(`ENTRYPOINT [${stage.entry.map(one => JSON.stringify(one)).join(' ')}]`); stage.own = true; return;
    default:
  }
  // Those that make a layer.
  const key = keyOf(ctx, step, how, rest), had = how.fresh ? undefined : store.cache?.[key];
  const by = line.word === 'RUN' ? `RUN ${Object.keys(args).length ? `|${Object.keys(args).length} ${Object.entries(args).map(([name, value]) => `${name}=${value}`).join(' ')} ` : ''}${list ? list.join(' ') : `/bin/sh -c ${line.rest}`} # buildkit` : line.word === 'WORKDIR' ? `WORKDIR ${normalize(rest, stage.dir)}` : `${line.word} ${rest} # buildkit`;
  if (line.word === 'WORKDIR') stage.dir = normalize(rest, stage.dir);
  if (had) { stage.layers.push(had); stage.key = key; delete stage.box; note(by, had.mb); screen.step(label, 0, { cached: true }); return; }
  const from = m.now(), box = boxOf(ctx, stage), before = files(box.fs), parts = () => Object.fromEntries(['packages', 'packagework'].filter(name => box.parts.has(name)).map(name => [name, box.parts.get(name)])), was = JSON.stringify(parts()), log: string[] = [];
  packages(box);
  if (line.word === 'RUN') await runStep(ctx, step, how, list, log); else if (line.word === 'WORKDIR') box.fs.mkdirp(stage.dir); else await copyStep(ctx, step, how, rest);
  const now = files(box.fs), puts = [...now.values()].filter(put => !alike(before.get(put.p), put)), gone = [...before.keys()].filter(path => !now.has(path) && now.has(path.slice(0, path.lastIndexOf('/')) || '/')), kept = JSON.stringify(parts());
  const layer: Layer = { id: hashOf(`layer ${key}`, 12), mb: weight(puts), puts, gone: gone.filter(path => !gone.includes(path.slice(0, path.lastIndexOf('/')))), ...(kept !== was && { parts: JSON.parse(kept) as Record<string, unknown> }) };
  store.cache = { ...store.cache, [key]: layer };
  stage.layers.push(layer); stage.key = key; note(by, layer.mb);
  if (line.word !== 'RUN') await ctx.sh.wait(0.1);
  screen.step(label, (m.now() - from) / 1000, { log });
}
// What decides whether a step has been done before: all that came before it, its words, and for COPY what the files hold.
function keyOf(ctx: Ctx, { stage, line }: Step, how: How, rest: string): string {
  if (line.word === 'RUN') return hashOf(JSON.stringify([stage.key, line.text, how.args, stage.env, stage.user, stage.dir]));
  if (line.word === 'WORKDIR') return hashOf(JSON.stringify([stage.key, 'WORKDIR', normalize(rest, stage.dir)]));
  const got = copied({ stage, line }, how, rest);
  return hashOf(JSON.stringify([stage.key, line.word, stage.dir, rest, ...got.map(({ p, m, d, u, g }) => [p, m, d, u, g])]));
}
function copied({ stage, line }: Pick<Step, 'stage' | 'line'>, how: How, rest: string): Put[] {
  const { wrong } = how, list = listOf(rest), words = list ?? rest.split(/\s+/), flags = Object.fromEntries(words.filter(one => one.startsWith('--')).map(one => { const [key, value = 'true'] = one.slice(2).split('='); return [key, value]; })), [...paths] = words.filter(one => !one.startsWith('--')), to = paths.pop();
  for (const flag of Object.keys(flags)) if (!['from', 'chown', 'chmod', 'link'].includes(flag)) throw new Stop(`docker build: ${line.word} の --${flag} は練習用の環境では使えません`, 2);
  if (!to || !paths.length) throw wrong(line, `dockerfile parse error on line ${line.at + 1}: ${line.word} requires at least two arguments, but only one was provided. Destination could not be determined`);
  if (paths.some(path => /^(https?|git):/.test(path))) throw new Stop('docker build: ADD で URL から取ることは練習用の環境では使えません', 2);
  const source = flags.from ? new Map([...files(how.sourceOf(flags.from).fs)].map(([path, put]) => [path.slice(1), put])) : how.files, got = taken(source, paths.map(path => source !== how.files ? real(how.sourceOf(flags.from).fs, path) : path), to, stage.dir), step = `------\n > [${line.text}]:\n------\n`;
  if (got === 'many') throw wrong(line, `When using ${line.word} with more than one source file, the destination must be a directory and end with a /`);
  if (typeof got === 'string') throw wrong(line, `failed to compute cache key: failed to calculate checksum of ref ${hashOf(`ref ${got}`, 25)}::${hashOf(`ref2 ${got}`, 25)}: "${got}": not found`, step);
  const owner = flags.chown?.split(':');
  return got.map(put => ({ ...put, ...(owner && { u: Number(owner[0]) || 0, g: Number(owner[1] ?? owner[0]) || 0, ...(!/^\d+$/.test(owner[0]) && { o: flags.chown }) }), ...(flags.chmod && put.t !== 'l' && { m: parseInt(flags.chmod, 8) }) }));
}
// /bin/x is /usr/bin/x in the images.
const real = (fs: Vfs, path: string) => { const hit = /^\/?(s?bin|lib)\/(.*)$/.exec(path); return hit && fs.has(`/${hit[1]}`, ROOT, '/', false)?.type === 'l' ? `usr/${hit[1]}/${hit[2]}` : path; };
async function copyStep(ctx: Ctx, step: Step, how: How, rest: string) {
  const { stage, line } = step, box = boxOf(ctx, stage), puts = copied(step, how, rest), to = normalize((listOf(rest) ?? rest.split(/\s+/)).at(-1)!, stage.dir);
  for (const put of puts as (Put & { o?: string })[]) {
    if (put.o) { const [user, group = user] = put.o.split(':'), one = box.user(user), other = box.group(group); if (!one) throw how.wrong(line, `unable to convert uid/gid chown string to host mapping: can't find uid for user ${user}: no such user: ${user}`); put.u = one.uid; put.g = other?.gid ?? one.gid; delete put.o; }
    // ADD opens an archive of this computer; COPY leaves it as it is.
    if (line.word === 'ADD' && /\.(tar|tgz|tar\.(gz|bz2|xz))$/.test(put.p)) { const at = '/tmp/.add'; spread(box, { id: '', mb: 0, puts: [{ ...put, p: at }], gone: [] }); box.fs.mkdirp(to); const { status } = await inBox(ctx, box, 'root', '/', {}, ['tar', '-xf', at, '-C', to], () => {}); wipe(box.fs, at); if (status) throw how.wrong(line, `failed to unpack ${put.p}`); continue; }
    spread(box, { id: '', mb: 0, puts: [put], gone: [] });
  }
  if (!puts.length) box.fs.mkdirp(to);
}
async function inBox(ctx: Ctx, box: Machine, user: string, dir: string, env: Record<string, string>, words: string[], say: (text: string) => void): Promise<{ status: number }> {
  const { m } = ctx, who = box.user(user) ?? { name: user, uid: Number(user) || 0, gid: 0, gecos: '', home: '/', shell: '/bin/sh' };
  const sh = new Shell(box, ctx.sh.host, who), rest = { text: '' }, own = wordedBy(box), lines: Output = { tty: false, write: text => { const all = (rest.text + text).split('\n'); rest.text = all.pop()!; all.forEach(one => say(own(one))); } };
  sh.vars = new Map();
  for (const [name, value] of Object.entries({ ...env, HOME: who.home || '/' })) sh.set(name, value, true);
  sh.set('IFS', ' \t\n'); sh.set('PS4', '+ '); sh.cwd = dir; sh.set('PWD', dir, true);
  if (typeof sh.find(words[0]) === 'string') { say(`${words[0]}: not found`); return { status: 127 }; }
  // It goes out through the computer it is built on.
  m.world.machines.push(box);
  Object.assign(net(box), { links: [net(box).links[0], { name: 'eth0', mac: '02:42:ac:11:00:fe', type: 'ethernet', up: true, addresses: [{ ip: '172.17.0.254', prefix: 16 }], mtu: 1500 }], routes: [{ to: 'default', via: '172.17.0.1', dev: 'eth0' }], dns: ['192.168.1.1'] });
  box.put('/etc/resolv.conf', 'nameserver 192.168.1.1\n');
  const main = box.spawn({ args: words.join(' '), ppid: 0, uid: who.uid });
  sh.base = ctx.sh.root(); if (ctx.sh.job) sh.job = ctx.sh.job;
  sh.pid = main.pid; sh.adopt(main, ctx.sh.life); sh.only = main; sh.tty = '?';
  sh.io = new Map<number, Output | Input>([[0, new Input()], [1, lines], [2, lines]]);
  let status = 0;
  try { status = await sh.isolated(() => sh.invoke(words, { functions: false, builtin: false })); } catch (error) { if (!(error instanceof ExitShell)) throw error; status = error.status; } finally { box.procs.clear(); m.world.machines = m.world.machines.filter(one => one !== box); }
  if (rest.text) say(own(rest.text));
  return { status };
}
// How the shell of an image words an error.
const wordedBy = (box: Machine) => { const alpine = !!box.fs.has('/usr/sbin/apk'); return (text: string) => text.replace(/^(?:\/bin\/)?(?:ba|da)?sh: (?:line )?(\d+): (.*?): (?:command )?not found$/, (_, n: string, word: string) => alpine ? `/bin/sh: ${word}: not found` : `/bin/sh: ${n}: ${word}: not found`); };
async function runStep(ctx: Ctx, step: Step, how: How, list: string[] | null, log: string[]) {
  const { stage, line, label } = step, box = boxOf(ctx, stage), user = stage.user.split(':')[0] || 'root', words = list ?? ['/bin/sh', '-c', line.rest], env = Object.fromEntries([SEARCH, ...stage.env].map(one => [one.slice(0, one.indexOf('=')), one.slice(one.indexOf('=') + 1)]));
  if (/^--/.test(line.rest)) throw new Stop(`docker build: RUN の ${line.rest.split(/[\s=]/)[0]} は練習用の環境では使えません`, 2);
  if (!box.user(/^\d+$/.test(user) ? Number(user) : user) && !/^\d+$/.test(user)) throw how.wrong(line, `process "${words.join(' ')}" did not complete successfully: unable to find user ${user}: no matching entries in passwd file`);
  if (stage.dir !== '/') box.fs.mkdirp(stage.dir);
  const { status } = await inBox(ctx, box, /^\d+$/.test(user) ? box.user(Number(user))?.name ?? user : user, stage.dir, { ...how.args, ...env }, words, text => log.push(text));
  if (status) throw how.wrong(line, `process "${words.join(' ')}" did not complete successfully: exit code: ${status}`, `------\n > ${label}:\n${log.slice(-10).map((text, i) => `${(0.1 + 0.004 * (Math.max(0, log.length - 10) + i)).toFixed(3)} ${text}\n`).join('')}------\n`);
}

// ---- history, push ----
const sizeText = (mb: number) => mb >= 1000 ? `${Number((mb / 1000).toPrecision(3))}GB` : mb >= 1 ? `${Number(mb.toPrecision(3))}MB` : mb >= 0.001 ? `${Number((mb * 1000).toPrecision(3))}kB` : `${Math.round(mb * 1e6)}B`;
export function history(ctx: Ctx, image: Image, ago: (ms: number) => string, { whole = false, quiet = false, shape }: { whole?: boolean; quiet?: boolean; shape?: (rows: Record<string, string>[]) => string } = {}) {
  const { m } = ctx, built = image.built as Built | undefined, base = built ? baseOf(built) : image, old = m.now() - base.days * 86400_000, rows: { by: string; mb: number; at: number; note: string }[] = (built?.steps ?? []).map(step => ({ ...step, note: 'buildkit.dockerfile.v0' }));
  if (base !== NONE) rows.push(...[...base.port ? [`EXPOSE map[${base.port}/tcp:{}]`] : [], `CMD [${base.cmd.map(one => JSON.stringify(one)).join(' ')}]`, ...base.entry ? [`ENTRYPOINT [${base.entry.map(one => JSON.stringify(one)).join(' ')}]`] : [], ...(base.env ?? []).map(one => `ENV ${one}`)].map(by => ({ by, mb: 0, at: old, note: 'buildkit.dockerfile.v0' })), ...base.layers.slice(1).map((_, i) => ({ by: `RUN /bin/sh -c # ${base.name} のレイヤー ${base.layers.length - i}`, mb: base.mb * 0.35 / (base.layers.length - 1), at: old, note: 'buildkit.dockerfile.v0' })), { by: 'ADD rootfs.tar.xz / # buildkit', mb: base.layers.length > 1 ? base.mb * 0.65 : base.mb, at: old, note: '' });
  const id = (i: number) => i ? '<missing>' : whole ? `sha256:${image.digest}` : image.digest.slice(0, 12), cut = (text: string) => whole || text.length <= 45 ? text : `${text.slice(0, 44)}…`;
  if (quiet) { ctx.out(rows.map((_, i) => `${id(i)}\n`).join('')); return; }
  if (shape) { ctx.out(shape(rows.map((row, i) => ({ Comment: row.note, CreatedAt: `${new Date(row.at + 9 * 3_600_000).toISOString().slice(0, 19)}+09:00`, CreatedBy: cut(row.by), CreatedSince: `${ago(m.now() - row.at)} ago`, ID: id(i), Size: sizeText(row.mb) })))); return; }
  const cells = [['IMAGE', 'CREATED', 'CREATED BY', 'SIZE', 'COMMENT'], ...rows.map((row, i) => [id(i), `${ago(m.now() - row.at)} ago`, cut(row.by), sizeText(row.mb), row.note])], wide = cells[0].map((_, i) => Math.max(...cells.map(row => row[i].length)) + 3);
  ctx.out(cells.map(row => `${row.map((cell, i) => i === row.length - 1 ? cell : cell.padEnd(wide[i])).join('')}\n`).join(''));
}
export const pushedImage = (world: World, word: string): Image | undefined => { const built = registryOf(world)?.images[wordOf(refOf(word))]; return built && revive(built); };
export async function push(ctx: Ctx, image: Image, word: string, { quiet = false } = {}): Promise<string | null> {
  const { m } = ctx, { name, tag } = refOf(word), full = name.startsWith(`${REGISTRY}/`);
  if (!quiet) ctx.out(`The push refers to repository [${full ? name : `docker.io/${name.includes('/') ? '' : 'library/'}${name}`}]\n`);
  await ctx.sh.wait(0.6);
  if (!full) return 'push access denied, repository does not exist or may require authorization: server message: insufficient_scope: authorization failed';
  const home = m.world.machine('pc01') ?? m, registry = registryOf(m.world) ?? home.part<Registry>('registry', () => ({ images: {}, layers: [] })), built = (image.built as Built | undefined) ?? { ...asSettings(image), id: image.id, digest: image.digest, base: image.id, layers: [], mb: image.mb, packed: image.packed, made: m.now() - image.days * 86400_000, steps: [] };
  for (const layer of [...image.layers].reverse()) { const had = registry.layers.includes(layer); if (!had) { await ctx.sh.wait(0.2); registry.layers.push(layer); } if (!quiet) ctx.out(`${layer}: ${had ? 'Layer already exists' : 'Pushed'}\n`); }
  // By its digest too, under which it stays when the tag goes to another.
  registry.images[`${name}:${tag}`] = registry.images[`${name}@sha256:${image.digest}`] = structuredClone(built);
  ctx.out(quiet ? `${name}:${tag}\n` : `${tag}: digest: sha256:${image.digest} size: ${528 + 157 * image.layers.length}\n`);
  return null;
}
MAKER.revive = revive;
