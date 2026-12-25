// Where pods may stand, beside room and taints (./cluster.ts, `obstacles`): affinity to nodes and to other pods, spreading, host ports; priority classes; and
// what clears a node: cordon, taint, drain, and the budgets (PodDisruptionBudget) that hold a drain back.
import { add, addKind, alive, all, BOOT, cluster, CONTROLLERS, drop, FILTERS, find, iso, isReady, livesOn, REFUSALS, SCORES, setConditions, share, step, tolerates, type Cluster, type Spec, type Taint, type Thing } from './cluster.ts';
import { ADMISSION, COMPLETE, names, POD, PODS, Refused, SHAPES, TOP, type Shape } from './manifest.ts';
import { ALONE, COMMANDS, CREATE, make, named, seconds, selectorOf, VALUED, type Call } from './kubectl.ts';
import { age, AGE, eventsOf, field, NAME, notes, refOf, REPORTS, TABLES } from './print.ts';
import { asSelector, readSelector } from './selector.ts';
import { chooses, selectorText, WANTS, without, type LabelSelector } from './workloads.ts';
import type { Obj } from './yaml.ts';

interface Rule { key: string; operator: string; values?: string[] }
interface NodeTerm { matchExpressions?: Rule[]; matchFields?: Rule[] }
interface PodTerm { labelSelector?: LabelSelector; topologyKey: string; namespaces?: string[] }
interface PodRules { requiredDuringSchedulingIgnoredDuringExecution?: PodTerm[]; preferredDuringSchedulingIgnoredDuringExecution?: { weight: number; podAffinityTerm: PodTerm }[] }
interface Spread { maxSkew: number; topologyKey: string; whenUnsatisfiable: string; labelSelector?: LabelSelector; nodeAffinityPolicy?: string; nodeTaintsPolicy?: string }
type Placed = Spec & {
  affinity?: { nodeAffinity?: { requiredDuringSchedulingIgnoredDuringExecution?: { nodeSelectorTerms: NodeTerm[] }; preferredDuringSchedulingIgnoredDuringExecution?: { weight: number; preference: NodeTerm }[] }; podAffinity?: PodRules; podAntiAffinity?: PodRules };
  topologySpreadConstraints?: Spread[]; priorityClassName?: string; preemptionPolicy?: string; volumes?: { name: string; emptyDir?: Obj }[];
};
const as = <T>(value: unknown) => value as T, HARD = 'requiredDuringSchedulingIgnoredDuringExecution', SOFT = 'preferredDuringSchedulingIgnoredDuringExecution';

// The fields the server knows, down to the last, so that a slip in a long name is found.
const RULE = names('key operator values'), LABELS: Shape = { matchLabels: null, matchExpressions: RULE }, NODE_TERM: Shape = { matchExpressions: RULE, matchFields: RULE }, POD_TERM: Shape = { ...names('topologyKey namespaces matchLabelKeys mismatchLabelKeys'), namespaceSelector: LABELS, labelSelector: LABELS }, NEAR: Shape = { [HARD]: POD_TERM, [SOFT]: { weight: null, podAffinityTerm: POD_TERM } };
POD.affinity = { nodeAffinity: { [HARD]: { nodeSelectorTerms: NODE_TERM }, [SOFT]: { weight: null, preference: NODE_TERM } }, podAffinity: NEAR, podAntiAffinity: NEAR };
POD.topologySpreadConstraints = { ...names('maxSkew topologyKey whenUnsatisfiable minDomains matchLabelKeys nodeAffinityPolicy nodeTaintsPolicy'), labelSelector: LABELS };
POD.tolerations = names('key operator value effect tolerationSeconds');
Object.assign(POD, names('priority preemptionPolicy schedulingGates subdomain'));
const EFFECTS = ['NoExecute', 'NoSchedule', 'PreferNoSchedule'], few = (list: string[]) => list.map(one => `"${one}"`).join(', ');
PODS.push((p, path, faults) => {
  const spec = p as Placed;
  without(spec, 'schedulingGates', path);
  const rules = (list: Rule[] | undefined, at: string, node = true) => list?.forEach((r, i) => {
    const known = node ? ['DoesNotExist', 'Exists', 'Gt', 'In', 'Lt', 'NotIn'] : ['DoesNotExist', 'Exists', 'In', 'NotIn'];
    if (!r.key) faults.push(`${at}[${i}].key: Required value`);
    if (!known.includes(r.operator)) faults.push(node ? `${at}[${i}].operator: Invalid value: "${r.operator ?? ''}": not a valid selector operator` : `${at}[${i}].operator: Invalid value: "${r.operator ?? ''}": not a valid label selector operator`);
    else if (/^(In|NotIn)$/.test(r.operator) && !r.values?.length) faults.push(`${at}[${i}].values: Required value: must be specified when \`operator\` is 'In' or 'NotIn'`);
    else if (/Exist/.test(r.operator) && r.values?.length) faults.push(`${at}[${i}].values: Forbidden: may not be specified when \`operator\` is 'Exists' or 'DoesNotExist'`);
  });
  spec.tolerations?.forEach((t, i) => {
    const at = `${path}.tolerations[${i}]`;
    if (t.operator && !['Exists', 'Equal'].includes(t.operator)) faults.push(`${at}.operator: Unsupported value: "${t.operator}": supported values: "Equal", "Exists"`);
    if (t.effect && !EFFECTS.includes(t.effect)) faults.push(`${at}.effect: Unsupported value: "${t.effect}": supported values: ${few(EFFECTS)}`);
    if (t.operator === 'Exists' && t.value) faults.push(`${at}.operator: Invalid value: ${JSON.stringify(t)}: value must be empty when \`operator\` is 'Exists'`);
    if (!t.key && t.operator !== 'Exists') faults.push(`${at}.operator: Invalid value: "${t.operator ?? ''}": operator must be Exists when \`key\` is empty, which means "match all values and all keys"`);
    if (as<{ tolerationSeconds?: number }>(t).tolerationSeconds !== undefined && t.effect !== 'NoExecute') faults.push(`${at}.effect: Invalid value: "${t.effect ?? ''}": effect must be 'NoExecute' when \`tolerationSeconds\` is set`);
  });
  const near = spec.affinity?.nodeAffinity, at = `${path}.affinity.nodeAffinity`;
  if (near?.[HARD]) { const terms = near[HARD].nodeSelectorTerms; if (!terms?.length) faults.push(`${at}.${HARD}.nodeSelectorTerms: Required value: must have at least one node selector term`); terms?.forEach((term, i) => { rules(term.matchExpressions, `${at}.${HARD}.nodeSelectorTerms[${i}].matchExpressions`); }); }
  near?.[SOFT]?.forEach((one, i) => { if (!(one.weight >= 1 && one.weight <= 100)) faults.push(`${at}.${SOFT}[${i}].weight: Invalid value: ${one.weight ?? 0}: must be in the range 1-100`); rules(one.preference?.matchExpressions, `${at}.${SOFT}[${i}].preference.matchExpressions`); });
  for (const which of ['podAffinity', 'podAntiAffinity'] as const) {
    const term = (one: PodTerm | undefined, where: string) => {
      if (!one?.topologyKey) faults.push(`${where}.topologyKey: Required value: can not be empty`);
      for (const key of ['matchLabelKeys', 'mismatchLabelKeys', 'namespaceSelector']) if (one && key in one) throw new Refused(`${where}.${key}: このフィールドは、練習用の環境では使えません`);
      rules(one?.labelSelector?.matchExpressions, `${where}.labelSelector.matchExpressions`, false);
    };
    spec.affinity?.[which]?.[HARD]?.forEach((one, i) => term(one, `${path}.affinity.${which}.${HARD}[${i}]`));
    spec.affinity?.[which]?.[SOFT]?.forEach((one, i) => { if (!(one.weight >= 1 && one.weight <= 100)) faults.push(`${path}.affinity.${which}.${SOFT}[${i}].weight: Invalid value: ${one.weight ?? 0}: must be in the range 1-100`); term(one.podAffinityTerm, `${path}.affinity.${which}.${SOFT}[${i}].podAffinityTerm`); });
  }
  spec.topologySpreadConstraints?.forEach((one, i) => {
    const where = `${path}.topologySpreadConstraints[${i}]`;
    without(one, 'minDomains matchLabelKeys', where);
    for (const which of ['nodeAffinityPolicy', 'nodeTaintsPolicy'] as const) if (one[which] !== undefined && !/^(Honor|Ignore)$/.test(one[which])) faults.push(`${where}.${which}: Unsupported value: "${one[which]}": supported values: "Honor", "Ignore"`);
    if (!(one.maxSkew > 0)) faults.push(`${where}.maxSkew: Invalid value: ${one.maxSkew ?? 0}: must be greater than zero`);
    if (!one.topologyKey) faults.push(`${where}.topologyKey: Required value: can not be empty`);
    if (!['DoNotSchedule', 'ScheduleAnyway'].includes(one.whenUnsatisfiable)) faults.push(`${where}.whenUnsatisfiable: Unsupported value: "${one.whenUnsatisfiable ?? ''}": supported values: "DoNotSchedule", "ScheduleAnyway"`);
    rules(one.labelSelector?.matchExpressions, `${where}.labelSelector.matchExpressions`, false);
  });
});

// Nodes by their labels and their name
const holds = (rule: Rule, map: Record<string, string>) => { const { key, operator, values = [] } = rule, has = key in map; return operator === 'Exists' ? has : operator === 'DoesNotExist' ? !has : operator === 'In' ? has && values.map(String).includes(map[key]) : operator === 'NotIn' ? !has || !values.map(String).includes(map[key]) : has && (operator === 'Gt' ? Number(map[key]) > Number(values[0]) : Number(map[key]) < Number(values[0])); };
const suits = (term: NodeTerm, node: Thing) => !!(term.matchExpressions?.length || term.matchFields?.length) && (term.matchExpressions ?? []).every(r => holds(r, node.metadata.labels ?? {})) && (term.matchFields ?? []).every(r => holds(r, { 'metadata.name': node.metadata.name }));
const near = (spec: Spec, node: Thing) => { const terms = (spec as Placed).affinity?.nodeAffinity?.[HARD]?.nodeSelectorTerms; return !terms || terms.some(term => suits(term, node)); };
WANTS.node = (spec, node) => Object.entries(spec.nodeSelector ?? {}).every(([key, value]) => node.metadata.labels?.[key] === String(value)) && near(spec, node);

// Pods by the place they stand in: all nodes with the same value of a label
const nodesOf = (k: Cluster) => new Map(all(k, 'Node').map(n => [n.metadata.name, n]));
const standing = (k: Cluster) => all(k, 'Pod').filter(p => p.spec.nodeName && alive(p));
const meant = (term: PodTerm, home: string | undefined, p: Thing) => (term.namespaces ?? [home]).includes(p.metadata.namespace) && chooses(term.labelSelector, p.metadata.labels);
const together = (k: Cluster, term: PodTerm, home: string | undefined, node: Thing, pods: Thing[]) => { const place = node.metadata.labels?.[term.topologyKey], by = nodesOf(k); return place === undefined ? [] : pods.filter(p => by.get(p.spec.nodeName)?.metadata.labels?.[term.topologyKey] === place && meant(term, home, p)); };
const countOf = (k: Cluster, pod: Thing, s: Spread) => {
  const by = nodesOf(k), counts = new Map<string, number>(), taints = (node: Thing): Taint[] => [...node.spec.taints ?? [], ...(node.spec.unschedulable ? [{ key: 'node.kubernetes.io/unschedulable', effect: 'NoSchedule' }] : [])];
  // Only the nodes that the pod could go to by its affinity, and with nodeTaintsPolicy: Honor by its tolerations too, and the pods on them.
  for (const [name, node] of by) { const place = node.metadata.labels?.[s.topologyKey]; if (place !== undefined && (s.nodeAffinityPolicy === 'Ignore' || WANTS.node(pod.spec, node)) && !(s.nodeTaintsPolicy === 'Honor' && taints(node).some(t => t.effect !== 'PreferNoSchedule' && !tolerates(pod.spec.tolerations, t)))) counts.set(place, 0); else by.delete(name); }
  for (const p of standing(k)) { const place = by.get(p.spec.nodeName)?.metadata.labels?.[s.topologyKey]; if (place !== undefined && counts.has(place) && p.metadata.namespace === pod.metadata.namespace && chooses(s.labelSelector, p.metadata.labels)) counts.set(place, counts.get(place)! + 1); }
  return counts;
};
const hostPorts = (spec: Spec) => spec.containers.flatMap(c => c.ports ?? []).flatMap(p => { const { hostPort, protocol = 'TCP' } = p as { hostPort?: number; protocol?: string }; return hostPort ? [`${hostPort}/${protocol}`] : []; });
FILTERS.push((_, pod, node) => near(pod.spec, node) ? null : "node(s) didn't match Pod's node affinity/selector",
  (k, pod, node) => { const want = hostPorts(pod.spec); return want.length && livesOn(k, node.metadata.name).some(p => p !== pod && hostPorts(p.spec).some(port => want.includes(port))) ? "node(s) didn't have free ports for the requested pod ports" : null; },
  (k, pod, node) => {
    for (const s of (pod.spec as Placed).topologySpreadConstraints ?? []) {
      if (s.whenUnsatisfiable !== 'DoNotSchedule') continue;
      const place = node.metadata.labels?.[s.topologyKey], counts = countOf(k, pod, s);
      if (place === undefined) return "node(s) didn't match pod topology spread constraints (missing required label)";
      if ((counts.get(place) ?? 0) + (chooses(s.labelSelector, pod.metadata.labels) ? 1 : 0) - Math.min(...counts.values()) > s.maxSkew) return "node(s) didn't match pod topology spread constraints";
    }
    return null;
  },
  (k, pod, node) => {
    const { podAffinity, podAntiAffinity } = (pod.spec as Placed).affinity ?? {}, home = pod.metadata.namespace, pods = standing(k).filter(p => p !== pod);
    // The first of a group that wants to be with its own kind has nobody to go to yet, and may go anywhere.
    for (const term of podAffinity?.[HARD] ?? []) if (node.metadata.labels?.[term.topologyKey] === undefined || (!together(k, term, home, node, pods).length && !(meant(term, home, pod) && !pods.some(p => meant(term, home, p))))) return "node(s) didn't match pod affinity rules";
    for (const term of podAntiAffinity?.[HARD] ?? []) if (together(k, term, home, node, pods).length) return "node(s) didn't match pod anti-affinity rules";
    const by = nodesOf(k);
    for (const p of pods) for (const term of (p.spec as Placed).affinity?.podAntiAffinity?.[HARD] ?? []) { const place = by.get(p.spec.nodeName)?.metadata.labels?.[term.topologyKey]; if (place !== undefined && place === node.metadata.labels?.[term.topologyKey] && meant(term, p.metadata.namespace, pod)) return "node(s) didn't satisfy existing pods anti-affinity rules"; }
    return null;
  });
// Wishes count more than how full a node is.
SCORES.push((k, pod, node) => {
  const { affinity, topologySpreadConstraints } = pod.spec as Placed, home = pod.metadata.namespace, pods = affinity?.podAffinity || affinity?.podAntiAffinity ? standing(k).filter(p => p !== pod) : [];
  let score = 0;
  for (const one of affinity?.nodeAffinity?.[SOFT] ?? []) if (suits(one.preference, node)) score -= one.weight / 25;
  for (const one of affinity?.podAffinity?.[SOFT] ?? []) score -= Math.min(3, together(k, one.podAffinityTerm, home, node, pods).length) * one.weight / 25;
  for (const one of affinity?.podAntiAffinity?.[SOFT] ?? []) score += Math.min(3, together(k, one.podAffinityTerm, home, node, pods).length) * one.weight / 25;
  for (const s of topologySpreadConstraints ?? []) { const counts = countOf(k, pod, s), place = node.metadata.labels?.[s.topologyKey]; score += place === undefined ? 5 : (counts.get(place) ?? 0) * 2; }
  return score + (node.spec.taints ?? []).filter(t => t.effect === 'PreferNoSchedule' && !tolerates(pod.spec.tolerations, t)).length * 4;
});

// Priority
interface PriorityClass extends Thing { value: number; globalDefault?: boolean; description?: string; preemptionPolicy?: string }
addKind('PriorityClass', 'priorityclasses', 'pc', 'scheduling.k8s.io', { namespaced: false });
SHAPES.PriorityClass = { ...TOP, ...names('value globalDefault description preemptionPolicy') };
COMPLETE.PriorityClass = (k, thing, faults, had) => {
  const one = thing as PriorityClass;
  delete as<Partial<Thing>>(thing).spec;
  if (one.value === undefined) one.value = 0;
  if (one.value > 1e9 && !one.metadata.name.startsWith('system-')) faults.push(`value: Forbidden: maximum allowed value of a user defined priority is 1000000000`);
  if (one.metadata.name.startsWith('system-') && !had && !/^system-(cluster|node)-critical$/.test(one.metadata.name)) faults.push(`metadata.name: Forbidden: priority class names with 'system-' prefix are reserved for system use only`);
  one.preemptionPolicy ??= 'PreemptLowerPriority';
  if (!['Never', 'PreemptLowerPriority'].includes(one.preemptionPolicy)) faults.push(`preemptionPolicy: Unsupported value: "${one.preemptionPolicy}": supported values: "Never", "PreemptLowerPriority"`);
  if (had && (had as PriorityClass).value !== one.value) faults.push(`value: Forbidden: may not be changed in an update.`);
  const other = one.globalDefault && (all(k, 'PriorityClass') as PriorityClass[]).find(c => c.globalDefault && c.metadata.name !== one.metadata.name);
  if (other) throw new Refused(`Error from server (Forbidden): priorityclasses.scheduling.k8s.io "${one.metadata.name}" is forbidden: PriorityClass ${other.metadata.name} is already marked as default. Only one default can exist`);
};
BOOT.push((k, born) => { for (const [name, value, about] of [['system-cluster-critical', 2_000_000_000, 'cluster'], ['system-node-critical', 2_000_001_000, 'node']] as const) if (!find(k, 'PriorityClass', name)) Object.assign(add(k, { apiVersion: 'scheduling.k8s.io/v1', kind: 'PriorityClass', metadata: { name } }, born), { value, globalDefault: false, preemptionPolicy: 'PreemptLowerPriority', description: `Used for system critical pods that must not be moved from their current ${about}.` }); });
TABLES.PriorityClass = { columns: [NAME, ['VALUE', t => String((t as PriorityClass).value)], ['GLOBAL-DEFAULT', t => String(!!(t as PriorityClass).globalDefault)], AGE, ['PREEMPTIONPOLICY', t => (t as PriorityClass).preemptionPolicy ?? 'PreemptLowerPriority']] };
REPORTS.PriorityClass = (k, t) => { const one = t as PriorityClass; return field('Name', t.metadata.name, 19) + field('Value', String(one.value), 19) + field('GlobalDefault', String(!!one.globalDefault), 19) + field('PreemptionPolicy', one.preemptionPolicy ?? '', 19) + field('Description', one.description ?? '', 19) + field('Annotations', notes(t, 19), 19) + eventsOf(k, t); };

// What the server puts into every new pod: its priority, and patience with a node that is out of touch for a while.
const PATIENT = ['not-ready', 'unreachable'].map(key => ({ effect: 'NoExecute', key: `node.kubernetes.io/${key}`, operator: 'Exists', tolerationSeconds: 300 }));
function dress(k: Cluster, pod: Thing): string | null {
  const spec = pod.spec as Placed, classes = all(k, 'PriorityClass') as PriorityClass[];
  // What a container is limited to and asks nothing of, it asks for in full.
  for (const c of [...spec.initContainers ?? [], ...spec.containers]) for (const [what, value] of Object.entries(c.resources?.limits ?? {})) if (c.resources!.requests?.[what] === undefined) (c.resources!.requests ??= {})[what] = value;
  for (const t of PATIENT) if (!spec.tolerations?.some(o => (!o.key || o.key === t.key) && (!o.effect || o.effect === 'NoExecute'))) spec.tolerations = [...spec.tolerations ?? [], { ...t }];
  const one = spec.priorityClassName ? classes.find(c => c.metadata.name === spec.priorityClassName) : classes.find(c => c.globalDefault);
  if (spec.priorityClassName && !one) return `pods "${pod.metadata.name}" is forbidden: no PriorityClass with name ${spec.priorityClassName} was found`;
  if (spec.priority !== undefined && spec.priority !== (one?.value ?? 0)) return `pods "${pod.metadata.name}" is forbidden: the integer value of priority (${spec.priority}) must not be provided in pod spec; priority admission controller computed ${one?.value ?? 0} from the given PriorityClass name`;
  if (one && !spec.priorityClassName) spec.priorityClassName = one.metadata.name;
  spec.priority = one?.value ?? 0; spec.preemptionPolicy ??= one?.preemptionPolicy ?? 'PreemptLowerPriority';
  return null;
}
REFUSALS.unshift(dress);
ADMISSION.unshift((k, thing, had) => { if (thing.kind !== 'Pod') return; if (had && thing.spec.priority === undefined) { thing.spec.priority = had.spec.priority; (thing.spec as Placed).preemptionPolicy = (had.spec as Placed).preemptionPolicy; } else if (had) return; const why = had ? null : dress(k, thing); if (why) throw new Refused(`Error from server (Forbidden): ${why}`); });

// Budgets
interface Budget { minAvailable?: number | string; maxUnavailable?: number | string; selector?: LabelSelector; unhealthyPodEvictionPolicy?: string }
interface Room { currentHealthy: number; desiredHealthy: number; disruptionsAllowed: number; expectedPods: number }
addKind('PodDisruptionBudget', 'poddisruptionbudgets', 'pdb', 'policy');
SHAPES.PodDisruptionBudget = { ...TOP, spec: { ...names('minAvailable maxUnavailable unhealthyPodEvictionPolicy'), selector: LABELS } };
COMPLETE.PodDisruptionBudget = (_, thing, faults) => {
  const spec = as<Budget>(thing.spec);
  if (spec.minAvailable !== undefined && spec.maxUnavailable !== undefined) faults.push(`spec: Invalid value: ${JSON.stringify(spec)}: minAvailable and maxUnavailable cannot be both set`);
  if (spec.minAvailable === undefined && spec.maxUnavailable === undefined) spec.minAvailable = 1;
  for (const key of ['minAvailable', 'maxUnavailable'] as const) { const value = spec[key]; if (typeof value === 'string' && !/^\d+%$/.test(value)) faults.push(`spec.${key}: Invalid value: "${value}": a valid percent string must be a numeric string followed by an ending '%' (e.g. '1%',  or '93%', regex used for validation is '[0-9]+%')`); }
};
// How many pods there should be: what their controllers ask for, or as many as there are.
const askedFor = (k: Cluster, pods: Thing[]) => { const owners = new Map<string, number>(); for (const p of pods) { const o = p.metadata.ownerReferences?.[0], t = o && k.things.find(one => one.metadata.uid === o.uid), top = t?.metadata.ownerReferences?.[0] && k.things.find(one => one.metadata.uid === t.metadata.ownerReferences![0].uid && one.kind === 'Deployment'), from = top ?? t; owners.set(from?.metadata.uid ?? p.metadata.uid, from?.spec?.replicas ?? pods.filter(q => q.metadata.ownerReferences?.[0]?.uid === o?.uid).length); } return [...owners.values()].reduce((a, b) => a + b, 0); };
export function roomOf(k: Cluster, pdb: Thing): Room {
  const spec = as<Budget>(pdb.spec), pods = all(k, 'Pod', pdb.metadata.namespace).filter(p => p.status?.phase !== 'Succeeded' && p.status?.phase !== 'Failed' && chooses(spec.selector, p.metadata.labels)), healthy = pods.filter(isReady).length;
  const loose = spec.maxUnavailable !== undefined || typeof spec.minAvailable === 'string', expected = loose ? askedFor(k, pods) : pods.filter(p => !p.metadata.deletionTimestamp).length;
  const desired = spec.maxUnavailable !== undefined ? Math.max(0, expected - share(spec.maxUnavailable, expected, true)) : share(spec.minAvailable ?? 1, expected, true);
  return { currentHealthy: healthy, desiredHealthy: desired, disruptionsAllowed: expected ? Math.max(0, healthy - desired) : 0, expectedPods: expected };
}
CONTROLLERS.push(k => {
  for (const pdb of all(k, 'PodDisruptionBudget')) {
    const room = roomOf(k, pdb);
    pdb.status = { ...pdb.status, ...room } as Thing['status'];
    setConditions(k, pdb, [{ type: 'DisruptionAllowed', status: room.disruptionsAllowed ? 'True' : 'False', reason: room.disruptionsAllowed ? 'SufficientPods' : 'InsufficientPods', message: '' }]);
  }
  // The taint that says of a cordoned node what its field says.
  for (const node of all(k, 'Node')) {
    const has = node.spec.taints?.some(t => t.key === UNSCHEDULABLE);
    if (node.spec.unschedulable && !has) node.spec.taints = [...node.spec.taints ?? [], { effect: 'NoSchedule', key: UNSCHEDULABLE, timeAdded: iso(k.at) }];
    if (!node.spec.unschedulable && has) { node.spec.taints = node.spec.taints!.filter(t => t.key !== UNSCHEDULABLE); if (!node.spec.taints.length) delete node.spec.taints; }
  }
});
const UNSCHEDULABLE = 'node.kubernetes.io/unschedulable', na = (value: unknown) => value === undefined ? 'N/A' : String(value);
TABLES.PodDisruptionBudget = { columns: [NAME, ['MIN AVAILABLE', t => na(as<Budget>(t.spec).minAvailable)], ['MAX UNAVAILABLE', t => na(as<Budget>(t.spec).maxUnavailable)], ['ALLOWED DISRUPTIONS', t => String(as<Room>(t.status).disruptionsAllowed ?? 0)], AGE] };
REPORTS.PodDisruptionBudget = (k, t) => { const spec = as<Budget>(t.spec), s = as<Room>(t.status), w = 16; return field('Name', t.metadata.name, w) + field('Namespace', t.metadata.namespace!, w) + (spec.minAvailable !== undefined ? field('Min available', String(spec.minAvailable), w) : field('Max unavailable', String(spec.maxUnavailable), w)) + field('Selector', selectorText(spec.selector), w) + `Status:\n    Allowed disruptions:  ${s.disruptionsAllowed ?? 0}\n    Current:              ${s.currentHealthy ?? 0}\n    Desired:              ${s.desiredHealthy ?? 0}\n    Total:                ${s.expectedPods ?? 0}\n` + eventsOf(k, t); };
// Why a pod may not be evicted now, or null.
export function tooMany(k: Cluster, pod: Thing): string | null {
  const budgets = all(k, 'PodDisruptionBudget', pod.metadata.namespace).filter(b => chooses(as<Budget>(b.spec).selector, pod.metadata.labels));
  if (budgets.length > 1) return "This pod has more than one PodDisruptionBudget, which the eviction subresource does not support.";
  if (!budgets.length || pod.status.phase === 'Pending' || !alive(pod)) return null;
  const room = roomOf(k, budgets[0]);
  if (!isReady(pod) && (as<Budget>(budgets[0].spec).unhealthyPodEvictionPolicy === 'AlwaysAllow' || (room.desiredHealthy > 0 && room.currentHealthy >= room.desiredHealthy))) return null;
  return room.disruptionsAllowed ? null : "Cannot evict pod as it would violate the pod's disruption budget.";
}

for (const one of ['value', 'description', 'preemption-policy', 'min-available', 'max-unavailable', 'pod-selector']) VALUED.add(one);
for (const one of ['global-default', 'ignore-daemonsets', 'delete-emptydir-data', 'disable-eviction']) ALONE.add(one);
CREATE.priorityclass = CREATE.pc = (c, [name]) => { make(c, { apiVersion: 'scheduling.k8s.io/v1', ...(c.flag('description') && { description: c.flag('description')! }), ...(c.on('global-default') && { globalDefault: true }), kind: 'PriorityClass', metadata: { name }, preemptionPolicy: c.flag('preemption-policy') ?? 'PreemptLowerPriority', value: Number(c.flag('value') ?? 0) }); };
CREATE.poddisruptionbudget = CREATE.pdb = (c, [name]) => {
  const min = c.flag('min-available'), max = c.flag('max-unavailable'), selector = c.flag('selector'), number = (text: string) => /^\d+$/.test(text) ? Number(text) : text;
  if (!selector) throw new Refused('error: a selector must be specified');
  if (min === undefined && max === undefined) throw new Refused('error: one of min-available or max-unavailable must be specified');
  if (min !== undefined && max !== undefined) throw new Refused('error: min-available and max-unavailable cannot be both specified');
  make(c, { apiVersion: 'policy/v1', kind: 'PodDisruptionBudget', metadata: { name }, spec: { ...(min !== undefined ? { minAvailable: number(min) } : { maxUnavailable: number(max!) }), selector: asSelector(readSelector(selector, 'error: ')) as Obj } });
};

// kubectl taint
COMMANDS.taint = async c => {
  const at = c.words.findIndex((word, i) => i > 0 && (/[=:]/.test(word) || word.endsWith('-'))), changes = c.words.slice(at);
  if (at < 1) throw new Refused('error: at least one taint update is required');
  const put: Taint[] = [], off: { key: string; effect?: string }[] = [];
  for (const change of changes) {
    const m = /^([^=:]+?)(?:=([^:]*?))?(?::(\w+))?(-)?$/.exec(change);
    if (!m) throw new Refused(`error: invalid taint spec: ${change}`);
    if (m[3] && !EFFECTS.includes(m[3])) throw new Refused(`error: invalid taint effect: ${m[3]}, unsupported taint effect`);
    if (m[4]) off.push({ key: m[1], effect: m[3] }); else if (!m[3]) throw new Refused(`error: invalid taint spec: ${change}`); else put.push({ effect: m[3], key: m[1], ...(m[2] && { value: m[2] }) });
  }
  const words = c.words.slice(0, at);
  if (!/^(no|nodes?)(\/|$)/.test(words[0])) throw new Refused(`error: invalid resource type ${words[0]}, only node(s) is supported`);
  for (const { things } of await named(c, words, { every: true })) for (const node of things) {
    let taints = [...node.spec.taints ?? []];
    for (const { key, effect } of off) { const left = taints.filter(t => t.key !== key || (effect && t.effect !== effect)); if (left.length === taints.length) throw new Refused(`error: taint "${key}${effect ? `:${effect}` : ''}" not found`); taints = left; }
    const clash = put.filter(t => taints.some(o => o.key === t.key && o.effect === t.effect));
    if (clash.length && !c.on('overwrite')) throw new Refused(`error: node ${node.metadata.name} already has ${clash.map(t => t.key).join(',')} taint(s) with same effect(s) and --overwrite is false`);
    taints = [...taints.filter(o => !put.some(t => t.key === o.key && t.effect === o.effect)), ...put.map(t => ({ ...t, ...(t.effect === 'NoExecute' && { timeAdded: iso(c.k.at) }) }))];
    if (taints.length) node.spec.taints = taints; else delete node.spec.taints;
    step(c.k);
    c.ctx.out(`${refOf(node)} ${put.length && off.length ? 'modified' : put.length ? 'tainted' : 'untainted'}\n`);
  }
};

// kubectl cordon, uncordon, drain
const nodesFor = async (c: Call) => { if (!c.words.length && !c.flag('selector')) throw new Refused(`error: USAGE: ${c.what} NODE [flags]`); return (await named(c, c.words[0]?.includes('/') ? c.words : ['nodes', ...c.words])).flatMap(g => g.things); };
const mark = (c: Call, node: Thing, on: boolean) => { const word = on ? 'cordoned' : 'uncordoned'; if (!!node.spec.unschedulable === on) { c.ctx.out(`${refOf(node)} already ${word}\n`); return; } if (on) node.spec.unschedulable = true; else delete node.spec.unschedulable; step(c.k); c.ctx.out(`${refOf(node)} ${word}\n`); };
COMMANDS.cordon = async c => { for (const node of await nodesFor(c)) mark(c, node, true); };
COMMANDS.uncordon = async c => { for (const node of await nodesFor(c)) mark(c, node, false); };
const FATAL = { daemon: 'DaemonSet-managed Pods (use --ignore-daemonsets to ignore)', local: 'Pods with local storage (use --delete-emptydir-data to override)', alone: 'Pods that declare no controller (use --force to override)' }, WARN = { daemon: 'ignoring DaemonSet-managed Pods', local: 'deleting Pods with local storage', alone: 'deleting Pods that declare no controller' };
COMMANDS.drain = async c => {
  const { k, ctx } = c, nodes = await nodesFor(c), limit = seconds(c.flag('timeout'), 0), only = c.flag('pod-selector'), left = new Set(nodes.map(n => n.metadata.name)), fatal: string[] = [], id = (p: Thing) => `${p.metadata.namespace}/${p.metadata.name}`;
  for (const node of nodes) mark(c, node, true);
  for (const node of nodes) {
    const faults = new Map<string, string[]>(), warns = new Map<string, string[]>(), go: Thing[] = [], note = (map: Map<string, string[]>, key: string, p: Thing) => map.set(key, [...map.get(key) ?? [], id(p)]);
    for (const p of all(k, 'Pod').filter(one => one.spec.nodeName === node.metadata.name && (!only || selectorOf(only)(one)))) {
      const owner = p.metadata.ownerReferences?.[0], over = p.status.phase === 'Succeeded' || p.status.phase === 'Failed', local = !over && !!(p.spec as Placed).volumes?.some(v => v.emptyDir);
      if (p.metadata.annotations?.['kubernetes.io/config.mirror'] || owner?.kind === 'Node') continue;
      if (owner?.kind === 'DaemonSet' && !over) { note(c.on('ignore-daemonsets') ? warns : faults, c.on('ignore-daemonsets') ? WARN.daemon : FATAL.daemon, p); continue; }
      if (local) note(c.on('delete-emptydir-data') ? warns : faults, c.on('delete-emptydir-data') ? WARN.local : FATAL.local, p);
      if (!owner && !over) note(c.on('force') ? warns : faults, c.on('force') ? WARN.alone : FATAL.alone, p);
      go.push(p);
    }
    let errors = [...faults].map(([why, pods]) => `cannot delete ${why}: ${pods.join(', ')}`);
    if (!errors.length) {
      if (warns.size) ctx.err(`Warning: ${[...warns].map(([why, pods]) => `${why}: ${pods.join(', ')}`).join('; ')}\n`);
      errors = await evictAll(c, go, limit);
    }
    if (errors.length) {
      ctx.err(`error: unable to drain node "${node.metadata.name}" due to error: ${errors.length > 1 ? `[${errors.join(', ')}]` : errors[0]}, continuing command...\nThere are pending nodes to be drained:\n${[...left].map(name => ` ${name}\n`).join('')}`);
      fatal.push(...errors);
      continue;
    }
    left.delete(node.metadata.name);
    ctx.out(`${refOf(node)} drained\n`);
  }
  if (fatal.length) throw new Refused(fatal.join('\n'));
};
async function evictAll(c: Call, pods: Thing[], limit: number): Promise<string[]> {
  const { k, ctx } = c, from = k.at, asked = new Map<Thing, number>(), waiting = new Set(pods), grace = c.flag('grace-period');
  for (const p of pods) ctx.err(`evicting pod ${p.metadata.namespace}/${p.metadata.name}\n`);
  for (;;) {
    for (const p of [...waiting]) {
      if (!k.things.includes(p)) { waiting.delete(p); ctx.out(`pod/${p.metadata.name} ${c.on('disable-eviction') ? 'deleted' : 'evicted'}\n`); continue; }
      if (p.metadata.deletionTimestamp || k.at < (asked.get(p) ?? 0)) continue;
      const why = c.on('disable-eviction') ? null : tooMany(k, p);
      if (why) { if (asked.has(p)) ctx.err(`evicting pod ${p.metadata.namespace}/${p.metadata.name}\n`); ctx.err(`error when evicting pods/"${p.metadata.name}" -n "${p.metadata.namespace}" (will retry after 5s): ${why}\n`); asked.set(p, k.at + 5000); continue; }
      drop(k, p);
      if (grace !== undefined && Number(grace) >= 0 && p.run?.gone !== undefined) p.run.gone = Math.min(p.run.gone, k.at + Number(grace) * 1000);
    }
    if (!waiting.size) return [];
    if (limit && k.at - from >= limit * 1000) return [...waiting].map(p => `error when ${p.metadata.deletionTimestamp ? 'waiting for pod' : 'evicting pods/'}${p.metadata.deletionTimestamp ? ` "${p.metadata.name}" in namespace "${p.metadata.namespace}" to terminate` : `"${p.metadata.name}" -n "${p.metadata.namespace}"`}: global timeout reached: ${age(limit * 1000)}`);
    await ctx.sh.wait(0.5);
    cluster(ctx.m);
  }
}

