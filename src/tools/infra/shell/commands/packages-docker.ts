// Docker's own packages for Ubuntu, which a third party's repository offers (./packages-source.ts, files.example.net).
import { OUTSIDE } from '../state.ts';
import type { Spec } from './packages-model.ts';

const docs = 'changelog.Debian.gz copyright';
export const DOCKER: Spec[] = [
  { n: 'containerd.io', v: '2.2.0-2~ubuntu.24.04~noble', p: 'docker/stable', s: 'devel', k: 95000, b: 23400000, h: 'https://containerd.io', d: 'libc6 (>= 2.34), libseccomp2 (>= 2.5.0)', t: 'An open and reliable container runtime', x: 'containerd containerd-shim-runc-v2 ctr runc', doc: docs, i: false },
  { n: 'docker-ce-cli', v: '5:29.1.3-1~ubuntu.24.04~noble', p: 'docker/stable', s: 'admin', k: 34200, b: 16300000, h: 'https://docs.docker.com', d: 'libc6 (>= 2.34)', r: 'docker-buildx-plugin, docker-compose-plugin', t: 'Docker CLI: the open-source application container engine', x: 'docker', doc: docs, i: false },
  { n: 'docker-ce', v: '5:29.1.3-1~ubuntu.24.04~noble', p: 'docker/stable', s: 'admin', k: 89100, b: 21000000, h: 'https://docs.docker.com', d: 'containerd.io (>= 1.7.27), docker-ce-cli, iptables, libc6 (>= 2.34), libsystemd0', r: 'ca-certificates, pigz, xz-utils', t: 'Docker: the open-source application container engine', x: 'docker-proxy dockerd', c: '/etc/default/docker', doc: docs, i: false },
  { n: 'docker-buildx-plugin', v: '0.30.1-1~ubuntu.24.04~noble', p: 'docker/stable', s: 'admin', k: 79600, b: 16400000, h: 'https://github.com/docker/buildx', d: 'libc6 (>= 2.34)', t: 'Docker Buildx plugin extends build capabilities with BuildKit.', doc: docs, i: false },
  { n: 'docker-compose-plugin', v: '5.0.0-1~ubuntu.24.04~noble', p: 'docker/stable', s: 'admin', k: 30600, b: 7711000, h: 'https://github.com/docker/compose', d: 'libc6 (>= 2.34)', t: 'Docker Compose (V2) plugin for the Docker CLI.', doc: docs, i: false },
];

// What is fetched by hand to use the repositories: the key, and AlmaLinux's settings.
const KEY = '-----BEGIN PGP PUBLIC KEY BLOCK-----\n\n(practice version of the docker key)\n-----END PGP PUBLIC KEY BLOCK-----\n';
export const DOCKER_REPO = '[docker-ce-stable]\nname=Docker CE Stable - $basearch\nbaseurl=https://files.example.net/docker/linux/centos/$releasever/$basearch/stable\nenabled=1\ngpgcheck=1\ngpgkey=https://files.example.net/docker/linux/centos/gpg\n\n[docker-ce-test]\nname=Docker CE Test - $basearch\nbaseurl=https://files.example.net/docker/linux/centos/$releasever/$basearch/test\nenabled=0\ngpgcheck=1\ngpgkey=https://files.example.net/docker/linux/centos/gpg\n';
export function offerDocker() { const site = OUTSIDE.find(host => host.names.includes('files.example.net')); if (site) Object.assign(site.pages ??= {}, { '/docker/ubuntu/gpg': KEY, '/docker/linux/centos/gpg': KEY, '/docker-ce.repo': DOCKER_REPO }); }
