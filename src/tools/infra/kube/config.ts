// ConfigMaps and Secrets made on the command line, and files carried into a container and out of it (kubectl cp).
import { FsError } from '../shell/vfs.ts';
import { find, type Box, type Cluster, type Container, type Thing } from './cluster.ts';
import { tokenOf } from './access.ts';
import { ACCOUNT, clean, enc64, familyOf, filesOf, lastOf, Trouble } from './files.ts';
import { ALONE, boxIn, COMMANDS, CREATE, kindFor, make, podOf, VALUED, type Call } from './kubectl.ts';
import { Refused } from './manifest.ts';
import type { Obj } from './yaml.ts';

for (const name of ['from-env-file', 'docker-server', 'docker-username', 'docker-password', 'docker-email', 'cert', 'key']) VALUED.add(name);
ALONE.add('no-preserve');
// The token that the containers of a pod find is their service account's.
ACCOUNT.token = (k: Cluster, pod: Thing) => { const sa = find(k, 'ServiceAccount', (pod.spec as unknown as { serviceAccountName?: string }).serviceAccountName ?? 'default', pod.metadata.namespace); return sa ? tokenOf(k, sa) : undefined; };

const RULE = "a valid config key must consist of alphanumeric characters, '-', '_' or '.' (e.g. 'key.name',  or 'KEY_NAME',  or 'key-name', regex used for validation is '[-._a-zA-Z0-9]+')";
// A local file, or why it cannot be read, in the words of the real one.
function local(c: Call, path: string): string { const { m, sh } = c.ctx; try { return m.fs.read(path, sh.cred, sh.cwd); } catch (error) { if (error instanceof FsError) throw new Refused(`error: error reading ${path}: ${error.message.toLowerCase()}`); throw error; } }
function content(c: Call, kind: 'ConfigMap' | 'Secret', name: string): Record<string, string> {
  const data: Record<string, string> = {}, { m, sh } = c.ctx, { 'from-file': files = [], 'from-literal': literals = [], 'from-env-file': envs = [] } = c.flags;
  const put = (key: string, value: string) => {
    if (!/^[-._a-zA-Z0-9]+$/.test(key)) throw new Refused(`error: "${key}" is not a valid key name for a ${kind}: ${RULE}`);
    if (key in data) throw new Refused(`error: cannot add key "${key}", another key by that name already exists in Data for ${kind} "${name}"`);
    data[key] = value;
  };
  if (envs.length && (files.length || literals.length)) throw new Refused('error: from-env-file cannot be combined with from-file or from-literal');
  for (const one of files) {
    const at = one.indexOf('='), key = at < 0 ? '' : one.slice(0, at), path = one.slice(at + 1);
    if (!path || at === 0) throw new Refused(`error: ${at === 0 ? `key name for file path ${path} missing` : `file path for key name ${key} missing`}`);
    const node = m.fs.has(path, sh.cred, sh.cwd);
    if (!node) throw new Refused(`error: error reading ${path}: no such file or directory`);
    if (node.type !== 'd') { put(key || lastOf(path), local(c, path)); continue; }
    if (key) throw new Refused('error: cannot give a key name for a directory path');
    for (const inner of m.fs.list(node)) if (m.fs.has(`${path}/${inner}`, sh.cred, sh.cwd)?.type === 'f' && /^[-._a-zA-Z0-9]+$/.test(inner)) put(inner, local(c, `${path.replace(/\/$/, '')}/${inner}`));
  }
  for (const one of literals) { const at = one.indexOf('='); if (at < 1) throw new Refused(`error: invalid literal source ${one}, expected key=value`); put(one.slice(0, at), one.slice(at + 1).replace(/^(["'])(.*)\1$/, '$2')); }
  for (const path of envs) for (const [i, line] of local(c, path).split('\n').entries()) {
    const text = line.trimStart();
    if (!text || text[0] === '#') continue;
    const at = text.indexOf('='), key = at < 0 ? text : text.slice(0, at);
    if (!/^[-._a-zA-Z][-._a-zA-Z0-9]*$/.test(key)) throw new Refused(`error: "${key}" is not a valid key name: a valid environment variable name must consist of alphabetic characters, digits, '_', '-', or '.', and must not start with a digit (e.g. 'my.env-name',  or 'MY_ENV.NAME',  or 'MyEnvName1', regex used for validation is '[-._a-zA-Z][-._a-zA-Z0-9]*') (line ${i + 1})`);
    if (at >= 0) put(key, text.slice(at + 1)); else if (sh.get(key) !== undefined) put(key, sh.get(key)!);
  }
  return data;
}
const secret = (c: Call, name: string, type: string, data: Record<string, string>) => make(c, { apiVersion: 'v1', data: Object.fromEntries(Object.entries(data).map(([key, value]) => [key, enc64(value)])), kind: 'Secret', metadata: { name }, type });
CREATE.configmap = CREATE.cm = (c, [name]) => { const data = content(c, 'ConfigMap', name); make(c, { apiVersion: 'v1', ...(Object.keys(data).length && { data }), kind: 'ConfigMap', metadata: { name } } as Obj); };
CREATE.secret = async (c, [type, name]) => {
  if (!/^(generic|tls|docker-registry)$/.test(type)) throw new Refused('Create a secret with specified type.\n\n A docker-registry type secret is for accessing a container registry.\n\n A generic type secret indicate an Opaque secret type.\n\n A tls type secret holds TLS certificate and its associated key.\n\nUsage:\n  kubectl create secret (docker-registry | generic | tls) [options]');
  if (!name) throw new Refused('error: exactly one NAME is required, got 0');
  if (type === 'tls') { await CREATE.tls(c, [name]); return; }
  if (type === 'generic') { secret(c, name, c.flag('type') ?? 'Opaque', content(c, 'Secret', name)); return; }
  const file = c.flag('from-file'), [server, username, password, email] = ['server', 'username', 'password', 'email'].map(one => c.flag(`docker-${one}`));
  if (file) { secret(c, name, 'kubernetes.io/dockerconfigjson', { '.dockerconfigjson': local(c, file.replace(/^\.dockerconfigjson=/, '')) }); return; }
  if (!username || !password) throw new Refused('error: either --from-file or the combination of --docker-username, --docker-password and --docker-server is required');
  secret(c, name, 'kubernetes.io/dockerconfigjson', { '.dockerconfigjson': JSON.stringify({ auths: { [server ?? 'https://index.docker.io/v1/']: { username, password, ...(email && { email }), auth: enc64(`${username}:${password}`) } } }) });
};

// kubectl cp: as `tar` at both ends does it.
interface End { path: string; pod?: Thing }
function endOf(c: Call, word: string): End {
  const at = word.indexOf(':');
  if (at < 0 || word.startsWith('/') || word.startsWith('.')) return { path: word };
  const [name, ns] = word.slice(0, at).split('/').reverse(), path = word.slice(at + 1);
  if (!path) throw new Refused('error: filepath can not be empty');
  return { path, pod: podOf({ ...c, ns: ns ?? c.ns }, name) };
}
COMMANDS.cp = async c => {
  const { ctx, k } = c, { m, sh } = ctx;
  if (c.words.length !== 2) throw new Refused('error: source and destination are required\nSee \'kubectl cp -h\' for help and examples');
  const [from, to] = c.words.map(word => endOf(c, word)), pod = from.pod ?? to.pod;
  if (!pod || (from.pod && to.pod)) throw new Refused('error: one of src or dest must be a local file specification');
  // It works through a command in the container.
  c.may('create', kindFor('pod'), { name: pod.metadata.name, ns: pod.metadata.namespace, sub: 'exec' });
  const [own, box] = boxIn(c, pod) as [Container, Box], files = filesOf(k, pod, own, box), busy = familyOf(own.image) !== 'debian', stop = (text: string, code = 1) => { ctx.err(`${text}\ncommand terminated with exit code ${code}\n`); return code; };
  const cwd = (own as unknown as { workingDir?: string }).workingDir ?? '/';
  if (to.pod) {
    const node = m.fs.has(from.path, sh.cred, sh.cwd);
    if (!node) throw new Refused(`error: ${from.path} doesn't exist in local filesystem`);
    const name = lastOf(from.path.replace(/\/+$/, '')), target = clean(files.has(clean(to.path, cwd))?.t === 'd' || to.path.endsWith('/') ? `${to.path}/${name}` : to.path, cwd), above = clean(`${target}/..`);
    if (!files.has(above)) return stop(busy ? `tar: can't change directory to '${above}': No such file or directory` : `tar: ${above}: Cannot open: No such file or directory\ntar: Error is not recoverable: exiting now`, busy ? 1 : 2);
    const walk = (path: string, into: string) => {
      const one = m.fs.has(path, sh.cred, sh.cwd)!;
      if (one.type === 'd') { if (!files.has(into)) files.mkdir(into); for (const inner of m.fs.list(one)) if (inner !== '.' && inner !== '..') walk(`${path}/${inner}`, `${into}/${inner}`); return; }
      if (one.type === 'f') files.write(into, m.fs.read(path, sh.cred, sh.cwd), { mode: one.mode & 0o777 });
    };
    try { walk(from.path.replace(/(.)\/+$/, '$1'), target); } catch (error) { if (!(error instanceof Trouble)) throw error; return stop(busy ? `tar: can't open '${lastOf(target)}': ${error.message}` : `tar: ${lastOf(target)}: Cannot open: ${error.message}\ntar: Exiting with failure status due to previous errors`, busy ? 1 : 2); }
    return 0;
  }
  const path = clean(from.path, cwd), file = files.has(path);
  if (from.path.startsWith('/')) ctx.err(busy ? "tar: removing leading '/' from member names\n" : "tar: Removing leading `/' from member names\n");
  if (!file) return stop(busy ? `tar: ${from.path.replace(/^\//, '')}: No such file or directory\ntar: error exit delayed from previous errors` : `tar: ${from.path}: Cannot stat: No such file or directory\ntar: Exiting with failure status due to previous errors`, busy ? 1 : 2);
  const target = m.fs.has(to.path, sh.cred, sh.cwd)?.type === 'd' && file.t !== 'd' ? `${to.path.replace(/\/+$/, '')}/${lastOf(path)}` : to.path, umask = sh.umask;
  const walk = (at: string, into: string) => {
    const one = files.get(at);
    if (one.t === 'd') { if (!m.fs.has(into, sh.cred, sh.cwd)) m.fs.mkdir(into, 0o777 & ~umask, sh.cred, sh.cwd); for (const inner of files.list(at)) if (!inner.startsWith('..')) walk(`${at === '/' ? '' : at}/${inner}`, `${into}/${inner}`); return; }
    m.fs.write(into, files.read(at), sh.cred, sh.cwd, { mode: one.m & 0o777 & ~umask });
  };
  try { walk(path, target); } catch (error) { if (error instanceof Trouble) return stop(`tar: ${path}: ${error.message}`); throw error; }
  return 0;
};
