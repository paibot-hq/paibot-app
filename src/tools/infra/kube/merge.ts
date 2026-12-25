// Laying one object over another as the API server and kubectl do it: a strategic merge patch, and the three-way merge of `kubectl apply` (what the file says
// now, what it said the last time, and what stands in the cluster). Plain values only.
import type { Obj, Value } from './yaml.ts';

export const isMap = (value: unknown): value is Obj => !!value && typeof value === 'object' && !Array.isArray(value);
const same = (a: Value | undefined, b: Value | undefined) => JSON.stringify(a) === JSON.stringify(b);
export const copy = <T>(value: T): T => structuredClone(value);
// The same text for the same content, in whatever order it was written.
export const stable = (value: unknown): string => JSON.stringify(value, (_, one: unknown) => isMap(one) ? Object.fromEntries(Object.keys(one).sort().map(key => [key, one[key]])) : one) ?? '';

// Lists of the built-in kinds that are merged entry by entry, and the field that tells the entries apart.
const KEYS: Record<string, string[]> = { containers: ['name'], initContainers: ['name'], ephemeralContainers: ['name'], env: ['name'], volumes: ['name'], volumeMounts: ['mountPath'], imagePullSecrets: ['name'], ports: ['containerPort', 'port'], topologySpreadConstraints: ['topologyKey'], hostAliases: ['ip'], ownerReferences: ['uid'], conditions: ['type'], secrets: ['name'], sources: [] };
export function strategic(to: Value | undefined, patch: Value, { first = false, lists = true } = {}): Value | undefined {
  if (!isMap(patch)) return copy(patch);
  if (patch.$patch === 'delete') return undefined;
  if (patch.$patch === 'replace') { const { $patch: _, ...rest } = patch; return copy(rest); }
  const out: Obj = isMap(to) ? copy(to) : {};
  for (const [key, value] of Object.entries(patch)) {
    if (/^\$(retainKeys|setElementOrder|patch)/.test(key)) continue;
    const drop = /^\$deleteFromPrimitiveList\/(.+)$/.exec(key);
    if (drop) { if (Array.isArray(out[drop[1]])) out[drop[1]] = (out[drop[1]] as Value[]).filter(one => !(value as Value[]).includes(one)); continue; }
    if (value === null) { delete out[key]; continue; }
    const by = lists && Array.isArray(value) && value.every(isMap) ? KEYS[key]?.find(name => (value as Obj[]).some(one => name in one)) : undefined;
    if (by && Array.isArray(out[key])) {
      if ((value as Obj[]).some(one => one.$patch === 'replace')) { out[key] = copy((value as Obj[]).filter(one => one.$patch !== 'replace')); continue; }
      let list = out[key] as Obj[];
      const added: Obj[] = [];
      for (const one of value as Obj[]) {
        const at = list.findIndex(had => same(had[by], one[by]) && (by !== 'containerPort' || (had.protocol ?? 'TCP') === (one.protocol ?? 'TCP')));
        if (one.$patch === 'delete') list = list.filter((_, i) => i !== at);
        else if (at < 0) added.push(strategic({}, one, { first, lists }) as Obj); else list = list.map((had, i) => i === at ? strategic(had, one, { first, lists }) as Obj : had);
      }
      out[key] = first ? [...added, ...list] : [...list, ...added];
    } else if (isMap(value)) { const inner = strategic(out[key], value, { first, lists }); if (inner === undefined) delete out[key]; else out[key] = inner; } else out[key] = copy(value);
  }
  return out;
}
// `live` as it is to be when a file that said `last` says `now`: what the file no longer says goes, what it says is put, all else stays as it is.
// `lists`: whether lists are merged entry by entry (the built-in kinds) or stand as a whole (custom ones).
export function applied(live: Value | undefined, last: Value | undefined, now: Value, lists = true): Value {
  if (!isMap(now)) return copy(now);
  const out: Obj = isMap(live) ? copy(live) : {}, was = isMap(last) ? last : {};
  for (const key of Object.keys(was)) if (!(key in now)) delete out[key];
  for (const [key, value] of Object.entries(now)) {
    const had = out[key], by = lists && Array.isArray(value) && value.every(isMap) ? KEYS[key]?.find(name => (value as Obj[]).some(one => name in one)) : undefined;
    if (value === null) delete out[key];
    else if (by && Array.isArray(had)) out[key] = entries(had as Obj[], Array.isArray(was[key]) ? was[key] as Obj[] : [], value as Obj[], by, key === 'volumes');
    else out[key] = isMap(value) ? whole(had, applied(had, was[key], value, lists), value, lists && key === 'strategy') : copy(value);
  }
  return out;
}
// Some maps hold only what the file says as soon as one thing in them changes: a Deployment's strategy, a volume.
const whole = (had: Value | undefined, next: Value, now: Obj, only: boolean): Value => only && isMap(next) && stable(had) !== stable(next) ? Object.fromEntries(Object.entries(next).filter(([key]) => key in now)) : next;
function entries(live: Obj[], last: Obj[], now: Obj[], by: string, only: boolean): Obj[] {
  const like = (a: Obj, b: Obj) => same(a[by], b[by]) && (!/^(containerP|p)ort$/.test(by) || (a.protocol ?? 'TCP') === (b.protocol ?? 'TCP'));
  const kept = live.filter(one => now.some(said => like(said, one)) || !last.some(said => like(said, one)));
  const next = now.map(said => { const had = kept.find(one => like(said, one)); return whole(had, applied(had, last.find(one => like(said, one)), said), said, only) as Obj; });
  // In the order of the file, when that is another than the present one.
  const there = kept.filter(one => now.some(said => like(said, one)));
  if (there.length === now.length && there.every((one, i) => like(now[i], one))) return kept.map(one => next.find(said => like(said, one)) ?? one);
  return [...next, ...kept.filter(one => !there.includes(one))];
}
