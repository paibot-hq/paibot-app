// Images that a learner builds with docker and pushes (../shell/commands/container-build.ts), as the cluster runs them: what they stand on, the files their
// Dockerfile put there, and what they start. Looked up by the name in the pod, in the registry of the world the cluster is in.
import type { World } from '../shell/machine.ts';
import { IMAGES as DOCKER } from '../shell/commands/container-image.ts';
import type { Built, Put } from '../shell/commands/container-build.ts';

export interface Pushed { base: string; puts: Put[]; gone: string[]; words: { entry: string[]; cmd: string[] }; env: [string, string][]; user: string; dir: string;
  // A program made by the lessons' small compiler: the port it answers on, and with what.
  app?: { port?: number; says: string }; at: number }
const GO = 'practice-go-program ', known = new WeakMap<Built, Pushed>();
// Its user as a number: from the /etc/passwd that the image brings, or one that the images all have.
export const numberOf = (p: Pushed): number => /^\d+$/.test(p.user) ? Number(p.user) : Number(new RegExp(`^${p.user}:[^:]*:(\\d+):`, 'm').exec(p.puts.findLast(put => put.p === '/etc/passwd')?.d ?? '')?.[1] ?? ({ nginx: 101, 'www-data': 33, nobody: 65534 } as Record<string, number>)[p.user] ?? 0);
const imagesIn = (world: World | undefined) => (world?.machines.find(m => m.parts.has('registry'))?.parts.get('registry') as { images: Record<string, Built> } | undefined)?.images ?? {};
// An image that is asked for by its digest (nginx@sha256:…), under the tag it has: one that docker can fetch here, or one that was pushed. As it is when there is none.
export function tagged(world: World | undefined, image: string): string {
  const m = /^(.+?)(?::[^/:@]+)?@sha256:([\da-f]{64})$/.exec(image);
  if (!m) return image;
  const name = m[1].replace(/^(docker\.io\/)?(library\/)?/, ''), known = DOCKER.find(one => one.name === name && one.digest === m[2]);
  if (known) return `${name}:${known.tags.find(tag => tag !== 'latest') ?? 'latest'}`;
  // What was pushed is kept by its digest too.
  return `${name}@sha256:${m[2]}` in imagesIn(world) ? `${name}@sha256:${m[2]}` : image;
}
export function pushedIn(world: World | undefined, image: string): Pushed | undefined {
  if (!image.startsWith('registry.example.com/')) return undefined;
  const built = imagesIn(world)[/:[^/]+$/.test(image) ? image : `${image}:latest`];
  if (!built) return undefined;
  const had = known.get(built);
  if (had) return had;
  const base = DOCKER.find(one => one.id === built.base), program = [...built.entry, ...built.cmd][0], puts = built.layers.flatMap(layer => layer.puts), file = program && puts.findLast(put => put.p === program || (!program.includes('/') && put.p.endsWith(`bin/${program}`)));
  const made: Pushed = {
    base: base ? `${base.name}:${base.tags.find(tag => tag !== 'latest') ?? 'latest'}` : 'scratch', gone: built.layers.flatMap(layer => layer.gone), words: { entry: built.entry, cmd: built.cmd }, user: built.user.split(':')[0], dir: built.dir, at: built.made,
    env: built.env.map(one => [one.slice(0, one.indexOf('=')), one.slice(one.indexOf('=') + 1)]), ...(file && file.d.startsWith(GO) && { app: JSON.parse(file.d.slice(GO.length)) as Pushed['app'] }),
    // Such a program is what the usual entry point of an image stands for.
    puts: puts.map(put => put.d.startsWith(GO) ? { ...put, d: '#!/bin/sh\nexec entrypoint "$@"\n' } : put),
  };
  known.set(built, made);
  return made;
}
