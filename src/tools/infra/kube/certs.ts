// The certificates of the practice cluster: files that look like the real ones and hold only what is written on them (who it is for, who signed it, until
// when). There is no cryptography here: a "key" is a name that its certificate carries too, so that a certificate and the authority that signed it can be told apart.
import type { Machine } from '../shell/machine.ts';

export interface Cert { subject: string; issuer: string; serial: string; from: number; until: number; key: string; by: string; ca?: true; sans?: string[]; usage?: 'server' | 'client' | 'both' }
export const DAY = 86_400_000, YEAR = 365 * DAY;
// Bytes that follow from a word, as base64 wants them.
const noise = (seed: string, length: number) => { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; let out = ''; for (let i = 0; i < length; i++) { h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; h = (h + 0x9e3779b9) >>> 0; out += String.fromCharCode((h >>> 11) & 255); } return out; };
const armour = (label: string, bytes: string) => `-----BEGIN ${label}-----\n${btoa(bytes).replace(/.{64}(?=.)/g, '$&\n')}\n-----END ${label}-----\n`;
const MARK = '\x00\x00cert:', OWN = '\x00\x00key:';
export const pemOf = (cert: Cert) => armour('CERTIFICATE', `\x30\x82\x04${noise(cert.serial, 380)}${MARK}${JSON.stringify(cert)}`);
export const keyPem = (key: string) => armour('RSA PRIVATE KEY', `\x30\x82\x04${noise(key, 900)}${OWN}${key}`);
export const publicPem = (key: string) => armour('PUBLIC KEY', `\x30\x82\x01${noise(key, 230)}${OWN}${key}`);
const inside = (pem: string, label: RegExp, mark: string): string | null => {
  const m = new RegExp(`-----BEGIN (?:${label.source})-----\\n([\\s\\S]*?)\\n-----END (?:${label.source})-----`).exec(pem);
  if (!m) return null;
  try { const bytes = atob(m[1].replace(/\s+/g, '')), at = bytes.indexOf(mark); return at < 0 ? null : bytes.slice(at + mark.length); } catch { return null; }
};
export const readCert = (pem: string): Cert | null => { const text = inside(pem, /CERTIFICATE/, MARK); try { return text === null ? null : JSON.parse(text) as Cert; } catch { return null; } };
export const readKey = (pem: string): string | null => inside(pem, /(?:RSA |EC )?PRIVATE KEY|PUBLIC KEY/, OWN);
export const certAt = (m: Machine, path: string): Cert | null => readCert(m.text(path));

export const PKI = '/etc/kubernetes/pki';
// What kubeadm keeps: the file (without its ending), who signs it, and what stands on it. In the order of `kubeadm certs check-expiration`.
export const CERTS: Record<string, { file: string; by: string; subject: string; usage: Cert['usage'] }> = {
  apiserver: { file: 'apiserver', by: 'ca', subject: 'CN = kube-apiserver', usage: 'server' },
  'apiserver-etcd-client': { file: 'apiserver-etcd-client', by: 'etcd-ca', subject: 'CN = kube-apiserver-etcd-client', usage: 'client' },
  'apiserver-kubelet-client': { file: 'apiserver-kubelet-client', by: 'ca', subject: 'O = kubeadm:cluster-admins, CN = kube-apiserver-kubelet-client', usage: 'client' },
  'etcd-healthcheck-client': { file: 'etcd/healthcheck-client', by: 'etcd-ca', subject: 'CN = kube-etcd-healthcheck-client', usage: 'client' },
  'etcd-peer': { file: 'etcd/peer', by: 'etcd-ca', subject: 'CN = {node}', usage: 'both' },
  'etcd-server': { file: 'etcd/server', by: 'etcd-ca', subject: 'CN = {node}', usage: 'both' },
  'front-proxy-client': { file: 'front-proxy-client', by: 'front-proxy-ca', subject: 'CN = front-proxy-client', usage: 'client' },
};
export const AUTHORITIES: Record<string, { file: string; subject: string }> = { ca: { file: 'ca', subject: 'CN = kubernetes' }, 'etcd-ca': { file: 'etcd/ca', subject: 'CN = etcd-ca' }, 'front-proxy-ca': { file: 'front-proxy-ca', subject: 'CN = front-proxy-ca' } };
export const CONFIGS: Record<string, { user: string; subject: string }> = {
  'admin.conf': { user: 'kubernetes-admin', subject: 'O = kubeadm:cluster-admins, CN = kubernetes-admin' },
  'controller-manager.conf': { user: 'system:kube-controller-manager', subject: 'CN = system:kube-controller-manager' },
  'scheduler.conf': { user: 'system:kube-scheduler', subject: 'CN = system:kube-scheduler' },
  'super-admin.conf': { user: 'kubernetes-super-admin', subject: 'O = system:masters, CN = kubernetes-super-admin' },
};
const serialOf = (seed: string) => [...noise(seed, 8)].map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('').replace(/^[89a-f]/, '4');
// A new key and its certificate, signed by an authority (its own when there is none).
export function sign(subject: string, at: number, { by, years = 1, usage, sans, seed = `${subject}/${at}` }: { by?: Cert; years?: number; usage?: Cert['usage']; sans?: string[]; seed?: string }): Cert {
  const key = `k-${serialOf(`key ${seed}`)}`;
  return { subject, issuer: by?.subject ?? subject, serial: serialOf(seed), from: at - at % 1000, until: at - at % 1000 + years * YEAR, key, by: by?.key ?? key, ...(!by && { ca: true as const }), ...(usage && { usage }), ...(sans && { sans }) };
}
export function writePair(m: Machine, path: string, cert: Cert) { m.put(`${path}.crt`, pemOf(cert)); m.put(`${path}.key`, keyPem(cert.key), { mode: 0o600 }); }
// The names and addresses the API server and etcd answer to.
const sansOf = (name: string, node: string, ip: string, extra: string[] = []) => name === 'apiserver' ? [`DNS:${node}`, 'DNS:kubernetes', 'DNS:kubernetes.default', 'DNS:kubernetes.default.svc', 'DNS:kubernetes.default.svc.cluster.local', ...extra, 'IP Address:10.96.0.1', `IP Address:${ip}`] : /^etcd-(server|peer)$/.test(name) ? [`DNS:${node}`, 'DNS:localhost', `IP Address:${ip}`, 'IP Address:127.0.0.1', 'IP Address:0:0:0:0:0:0:0:1'] : undefined;
export function makeCert(m: Machine, name: string, node: string, ip: string, at: number, extra?: string[]) {
  const { file, by, subject, usage } = CERTS[name], authority = certAt(m, `${PKI}/${AUTHORITIES[by].file}.crt`)!;
  writePair(m, `${PKI}/${file}`, sign(subject.replace('{node}', node), at, { by: authority, usage, sans: sansOf(name, node, ip, extra), seed: `${name} ${node} ${at}` }));
}
export const embed = (pem: string) => btoa(pem);
export function kubeconfig({ server, ca, user, cluster = 'kubernetes', cert, key, files }: { server: string; ca: string; user: string; cluster?: string; cert?: string; key?: string; files?: string }) {
  return `apiVersion: v1\nclusters:\n- cluster:\n    certificate-authority-data: ${embed(ca)}\n    server: ${server}\n  name: ${cluster}\ncontexts:\n- context:\n    cluster: ${cluster}\n    user: ${user}\n  name: ${user}@${cluster}\ncurrent-context: ${user}@${cluster}\nkind: Config\nusers:\n- name: ${user}\n  user:\n${files ? `    client-certificate: ${files}\n    client-key: ${files}\n` : `    client-certificate-data: ${embed(cert!)}\n    client-key-data: ${embed(key!)}\n`}`;
}
// The scheduler and the controllers ask the API server of their own computer (`ip`), whatever name the others use.
export function makeConfig(m: Machine, name: string, common: string, ip: string, at: number) {
  const server = /^(controller-manager|scheduler)\.conf$/.test(name) ? `https://${ip}:6443` : common;
  const { user, subject } = CONFIGS[name], ca = m.text(`${PKI}/ca.crt`), cert = sign(subject, at, { by: readCert(ca)!, usage: 'client', seed: `${name} ${at}` });
  m.put(`/etc/kubernetes/${name}`, kubeconfig({ server, ca, user, cert: pemOf(cert), key: keyPem(cert.key) }), { mode: 0o600 });
}
// What a kubeconfig says, as far as a client that lives on the node needs it: where the server is, whom it trusts, and its own certificate.
export function readConfig(m: Machine, path: string): { server: string; ca: Cert | null; cert: Cert | null } | null {
  const text = m.text(path), server = /^\s*server:\s*"?([^\s"]+)/m.exec(text)?.[1];
  if (!server) return null;
  const data = (key: string) => { const got = new RegExp(`^\\s*${key}-data:\\s*(\\S+)`, 'm').exec(text)?.[1]; if (got) { try { return readCert(atob(got)); } catch { return null; } } const file = new RegExp(`^\\s*${key}:\\s*(\\S+)`, 'm').exec(text)?.[1]; return file ? certAt(m, file) : null; };
  return { server, ca: data('certificate-authority'), cert: data('client-certificate') };
}
// Everything kubeadm makes for a control plane, `at` being when.
export function makePki(m: Machine, node: string, ip: string, server: string, at: number, extra?: string[]) {
  for (const [name, { file, subject }] of Object.entries(AUTHORITIES)) if (!m.fs.has(`${PKI}/${file}.crt`)) writePair(m, `${PKI}/${file}`, sign(subject, at, { years: 10, seed: `${name} ${at}` }));
  for (const name of Object.keys(CERTS)) makeCert(m, name, node, ip, at, extra);
  m.put(`${PKI}/sa.key`, keyPem(`sa-${at}`), { mode: 0o600 }); m.put(`${PKI}/sa.pub`, publicPem(`sa-${at}`));
  for (const name of Object.keys(CONFIGS)) makeConfig(m, name, server, ip, at);
}
