// Helm 4 for the practice cluster: a made-up chart repository (https://charts.example.com), charts of one's own in directories, and releases, which are kept
// in Secrets of their namespace as the real one keeps them. The templates are worked out by ./gotemplate.ts.
import type { Ctx } from '../shell/shell.ts';
import { bin, FsError, normalize, unbin } from '../shell/vfs.ts';
import { openSession, type Settings } from './access.ts';
import { add, all, apiVersion, cluster, find, IMAGES, isReady, KINDS, remove, SYNC, type Cluster, type Kind, type Thing } from './cluster.ts';
import { OPERATOR, WEBSITE_CRD } from './custom.ts';
import { parse, render, TemplateError, type Templates } from './gotemplate.ts';
import type { May } from './kubectl.ts';
import { put, readThing, Refused, WARNED } from './manifest.ts';
import { getTable } from './print.ts';
import { readYaml, writeYaml, YamlError, type Obj, type Value } from './yaml.ts';

const VERSION = 'v4.3.3', URL = 'https://charts.example.com';
class Halt extends Error { prefix: string; constructor(message: string, prefix = '') { super(message); this.prefix = prefix; } }
const isMap = (value: unknown): value is Obj => !!value && typeof value === 'object' && !Array.isArray(value);
type Files = Record<string, string>;
interface Chart { name: string; version: string; appVersion: string; description: string; meta: Obj; values: Obj; files: Files }

// ---- Charts of the repository ----
const HELPERS = (name: string) => `{{/* The name of what this release makes: the release's own, with the chart's unless it holds it already. */}}
{{- define "${name}.fullname" -}}
{{- if .Values.fullnameOverride }}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" }}
{{- else if contains .Chart.Name .Release.Name }}
{{- .Release.Name | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- printf "%s-%s" .Release.Name .Chart.Name | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}

{{/* Labels that the services choose pods by. They must stay the same from one version to the next. */}}
{{- define "${name}.selectorLabels" -}}
app.kubernetes.io/name: {{ .Chart.Name }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end }}

{{/* Labels of every object. */}}
{{- define "${name}.labels" -}}
helm.sh/chart: {{ printf "%s-%s" .Chart.Name .Chart.Version }}
{{ include "${name}.selectorLabels" . }}
{{- if .Chart.AppVersion }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
{{- end }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end }}
`;
const DEPLOYMENT = (name: string, port: string) => `apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ include "${name}.fullname" . }}
  labels:
    {{- include "${name}.labels" . | nindent 4 }}
spec:
  replicas: {{ .Values.replicaCount }}
  selector:
    matchLabels:
      {{- include "${name}.selectorLabels" . | nindent 6 }}
  template:
    metadata:
      {{- with .Values.podAnnotations }}
      annotations:
        {{- toYaml . | nindent 8 }}
      {{- end }}
      labels:
        {{- include "${name}.selectorLabels" . | nindent 8 }}
    spec:
      containers:
        - name: {{ .Chart.Name }}
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag | default .Chart.AppVersion }}"
          imagePullPolicy: {{ .Values.image.pullPolicy }}
          ports:
            - name: http
              containerPort: ${port}
              protocol: TCP
          {{- with .Values.env }}
          env:
            {{- range $key, $value := . }}
            - name: {{ $key }}
              value: {{ $value | quote }}
            {{- end }}
          {{- end }}
          {{- with .Values.resources }}
          resources:
            {{- toYaml . | nindent 12 }}
          {{- end }}
`;
const SERVICE = (name: string) => `apiVersion: v1
kind: Service
metadata:
  name: {{ include "${name}.fullname" . }}
  labels:
    {{- include "${name}.labels" . | nindent 4 }}
spec:
  type: {{ .Values.service.type }}
  ports:
    - port: {{ .Values.service.port }}
      targetPort: http
      protocol: TCP
      name: http
  selector:
    {{- include "${name}.selectorLabels" . | nindent 4 }}
`;
const INGRESS = (name: string) => `{{- if .Values.ingress.enabled -}}
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: {{ include "${name}.fullname" . }}
  labels:
    {{- include "${name}.labels" . | nindent 4 }}
spec:
  {{- with .Values.ingress.className }}
  ingressClassName: {{ . }}
  {{- end }}
  rules:
    - host: {{ .Values.ingress.host | quote }}
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: {{ include "${name}.fullname" . }}
                port:
                  number: {{ .Values.service.port }}
{{- end }}
`;
const NOTES = (name: string) => `The site is served by {{ .Values.replicaCount }} pod(s) of version {{ .Values.image.tag | default .Chart.AppVersion }}.

{{- if .Values.ingress.enabled }}
Open http://{{ .Values.ingress.host }}/
{{- else }}
Try it from your computer:
  kubectl --namespace {{ .Release.Namespace }} port-forward service/{{ include "${name}.fullname" . }} 8080:{{ .Values.service.port }}
{{- end }}
`;
const VALUES = (repository: string, tag: string) => `# Number of pods.
replicaCount: 1

image:
  repository: ${repository}
  # The version of the app in Chart.yaml is used when this is empty.
  tag: "${tag}"
  pullPolicy: IfNotPresent

# Environment variables of the container.
env: {}

service:
  # ClusterIP, NodePort or LoadBalancer.
  type: ClusterIP
  port: 80

ingress:
  enabled: false
  className: ""
  host: web.example.com

resources: {}

podAnnotations: {}

fullnameOverride: ""
`;
const chartYaml = (name: string, version: string, app: string, description: string) => `apiVersion: v2\nname: ${name}\ndescription: ${description}\ntype: application\nversion: ${version}\nappVersion: "${app}"\n`;
const web = (version: string, app: string): Files => ({ 'Chart.yaml': chartYaml('web', version, app, 'A small web site that tells which pod has answered'), 'values.yaml': VALUES('registry.example.com/hello', ''), 'templates/_helpers.tpl': HELPERS('web'), 'templates/deployment.yaml': DEPLOYMENT('web', '8080'), 'templates/service.yaml': SERVICE('web'), 'templates/ingress.yaml': INGRESS('web'), 'templates/NOTES.txt': NOTES('web') });
const METRICS = 'registry.k8s.io/metrics-server/metrics-server';
IMAGES[METRICS] ??= { user: 1000, tags: /^v0\.[78]\.\d+$/, log: () => ['"Generated self-signed cert" certificate="apiserver.crt"', '"Serving securely" address="[::]:10250"'] };
const metrics = (version: string, app: string): Files => ({
  'Chart.yaml': chartYaml('metrics-server', version, app, 'Container resource metrics for kubectl top and the autoscaler'), 'values.yaml': `image:\n  repository: ${METRICS}\n  # The version of the app in Chart.yaml is used when this is empty.\n  tag: ""\n\nreplicas: 1\n\n# Arguments for the container.\nargs: []\n\nresources:\n  requests:\n    cpu: 100m\n    memory: 200Mi\n`,
  'templates/serviceaccount.yaml': 'apiVersion: v1\nkind: ServiceAccount\nmetadata:\n  name: {{ .Release.Name }}\n  labels:\n    app.kubernetes.io/name: {{ .Chart.Name }}\n',
  'templates/clusterrole.yaml': 'apiVersion: rbac.authorization.k8s.io/v1\nkind: ClusterRole\nmetadata:\n  name: system:{{ .Release.Name }}\nrules:\n  - apiGroups: [""]\n    resources: ["nodes/metrics"]\n    verbs: ["get"]\n  - apiGroups: [""]\n    resources: ["pods", "nodes", "namespaces", "configmaps"]\n    verbs: ["get", "list", "watch"]\n---\napiVersion: rbac.authorization.k8s.io/v1\nkind: ClusterRole\nmetadata:\n  name: system:{{ .Release.Name }}-aggregated-reader\n  labels:\n    rbac.authorization.k8s.io/aggregate-to-view: "true"\n    rbac.authorization.k8s.io/aggregate-to-edit: "true"\n    rbac.authorization.k8s.io/aggregate-to-admin: "true"\nrules:\n  - apiGroups: ["metrics.k8s.io"]\n    resources: ["pods", "nodes"]\n    verbs: ["get", "list", "watch"]\n',
  'templates/clusterrolebinding.yaml': 'apiVersion: rbac.authorization.k8s.io/v1\nkind: ClusterRoleBinding\nmetadata:\n  name: system:{{ .Release.Name }}\nroleRef:\n  apiGroup: rbac.authorization.k8s.io\n  kind: ClusterRole\n  name: system:{{ .Release.Name }}\nsubjects:\n  - kind: ServiceAccount\n    name: {{ .Release.Name }}\n    namespace: {{ .Release.Namespace }}\n',
  'templates/service.yaml': 'apiVersion: v1\nkind: Service\nmetadata:\n  name: {{ .Release.Name }}\n  labels:\n    k8s-app: metrics-server\nspec:\n  type: ClusterIP\n  ports:\n    - name: https\n      port: 443\n      protocol: TCP\n      targetPort: https\n  selector:\n    k8s-app: metrics-server\n',
  'templates/deployment.yaml': 'apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: {{ .Release.Name }}\n  labels:\n    k8s-app: metrics-server\nspec:\n  replicas: {{ .Values.replicas }}\n  selector:\n    matchLabels:\n      k8s-app: metrics-server\n  template:\n    metadata:\n      labels:\n        k8s-app: metrics-server\n    spec:\n      serviceAccountName: {{ .Release.Name }}\n      containers:\n        - name: metrics-server\n          image: "{{ .Values.image.repository }}:{{ .Values.image.tag | default (printf "v%s" .Chart.AppVersion) }}"\n          args:\n            - --secure-port=10250\n            - --kubelet-preferred-address-types=InternalIP,ExternalIP,Hostname\n            {{- range .Values.args }}\n            - {{ . }}\n            {{- end }}\n          ports:\n            - name: https\n              containerPort: 10250\n              protocol: TCP\n          resources:\n            {{- toYaml .Values.resources | nindent 12 }}\n',
  'templates/NOTES.txt': 'Metrics Server {{ .Chart.AppVersion }} is installed. After a moment, try:\n  kubectl top nodes\n',
});
// The same as `practice-cluster ingress` puts in (./gateway.ts), whose program serves the pods called ingress-controller in ingress-system.
const ingress = (version: string): Files => ({
  'Chart.yaml': chartYaml('ingress-controller', version, '1.0', 'Leads HTTP requests from outside to services by the rules of Ingresses'), 'values.yaml': `replicaCount: 1\n\nimage:\n  repository: registry.example.com/ingress-controller\n  tag: "1.0"\n\ningressClass:\n  name: practice\n  # Whether Ingresses that name no class belong to this one.\n  default: false\n\nservice:\n  # NodePort or LoadBalancer.\n  type: NodePort\n  nodePorts:\n    http: 30080\n    https: 30443\n`,
  'templates/deployment.yaml': 'apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: ingress-controller\n  labels:\n    app: ingress-controller\nspec:\n  replicas: {{ .Values.replicaCount }}\n  selector:\n    matchLabels:\n      app: ingress-controller\n  template:\n    metadata:\n      labels:\n        app: ingress-controller\n    spec:\n      containers:\n        - name: ingress-controller\n          image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"\n          ports:\n            - name: http\n              containerPort: 80\n            - name: https\n              containerPort: 443\n',
  'templates/service.yaml': 'apiVersion: v1\nkind: Service\nmetadata:\n  name: ingress-controller\n  labels:\n    app: ingress-controller\nspec:\n  type: {{ .Values.service.type }}\n  ports:\n    - name: http\n      port: 80\n      targetPort: http\n      {{- if eq .Values.service.type "NodePort" }}\n      nodePort: {{ .Values.service.nodePorts.http }}\n      {{- end }}\n    - name: https\n      port: 443\n      targetPort: https\n      {{- if eq .Values.service.type "NodePort" }}\n      nodePort: {{ .Values.service.nodePorts.https }}\n      {{- end }}\n  selector:\n    app: ingress-controller\n',
  'templates/ingressclass.yaml': 'apiVersion: networking.k8s.io/v1\nkind: IngressClass\nmetadata:\n  name: {{ .Values.ingressClass.name }}\n  {{- if .Values.ingressClass.default }}\n  annotations:\n    ingressclass.kubernetes.io/is-default-class: "true"\n  {{- end }}\nspec:\n  controller: example.com/ingress-controller\n',
  'templates/NOTES.txt': '{{- if ne .Release.Namespace "ingress-system" }}\nWARNING: the controller of this practice cluster only works in the namespace ingress-system.\n{{ end -}}\nIngresses with ingressClassName: {{ .Values.ingressClass.name }} are served now.\n',
});
const operator = (version: string, app: string): Files => {
  const [account, role, binding, deployment] = OPERATOR({ namespace: '{{ .Release.Namespace }}', image: '{{ .Values.image.repository }}:{{ .Values.image.tag | default .Chart.AppVersion }}' }).map(doc => { const copy = structuredClone(doc); if ((copy.metadata as Obj).namespace) delete (copy.metadata as Obj).namespace; return writeYaml(copy); });
  return { 'Chart.yaml': chartYaml('website-operator', version, app, 'Makes a Deployment and a Service out of every Website'), 'values.yaml': 'replicas: 1\n\nimage:\n  repository: registry.example.com/website-operator\n  # The version of the app in Chart.yaml is used when this is empty.\n  tag: ""\n', 'crds/websites.yaml': writeYaml(WEBSITE_CRD),
    'templates/serviceaccount.yaml': account, 'templates/clusterrole.yaml': role, 'templates/clusterrolebinding.yaml': binding, 'templates/deployment.yaml': deployment.replace(/replicas: 1/, 'replicas: {{ .Values.replicas }}'), 'templates/NOTES.txt': 'The operator is watching for objects of the kind Website. Try:\n  kubectl explain website.spec\n' };
};
// Newest first.
const REPOSITORY: Record<string, Files[]> = { 'ingress-controller': [ingress('1.0.0')], 'metrics-server': [metrics('3.13.0', '0.8.0'), metrics('3.12.2', '0.7.2')], web: [web('2.0.0', '3.0'), web('1.1.0', '2.0'), web('1.0.0', '1.0')], 'website-operator': [operator('0.2.0', '1.1'), operator('0.1.0', '1.0')] };

// ---- Reading a chart ----
const yamlIn = (text: string, words: string): Value | undefined => { try { return readYaml(text)[0]; } catch (error) { throw error instanceof YamlError ? new Halt(`${words}: error converting YAML to JSON: ${error.message}`) : error; } };
function chartOf(files: Files, from = ''): Chart {
  if (files['Chart.yaml'] === undefined) throw new Halt('Chart.yaml file is missing');
  const meta = yamlIn(files['Chart.yaml'], 'cannot load Chart.yaml'), values = files['values.yaml'] ? yamlIn(files['values.yaml'], 'cannot load values.yaml') : {};
  if (!isMap(meta) || !meta.name) throw new Halt('validation: chart.metadata.name is required');
  if (!meta.version) throw new Halt('validation: chart.metadata.version is required');
  if (meta.dependencies || Object.keys(files).some(name => /^charts\/[^/]+\/Chart\.yaml$/.test(name))) throw new Halt(`${from || String(meta.name)}: ほかのチャートを中に持つチャート（dependencies）は、練習用の環境では使えません`);
  return { name: String(meta.name), version: String(meta.version), appVersion: String(meta.appVersion ?? ''), description: String(meta.description ?? ''), meta, values: isMap(values) ? values : {}, files };
}
function fromDirectory(ctx: Ctx, path: string): Files {
  const { fs } = ctx.m, { cred, cwd } = ctx.sh, top = normalize(path.startsWith('/') ? path : `${cwd}/${path}`), out: Files = {};
  const walk = (dir: string, name: string) => { const node = fs.has(dir, cred); if (!node) return; if (node.type === 'd') for (const one of fs.list(node)) walk(`${dir}/${one}`, name ? `${name}/${one}` : one); else if (node.type === 'f') out[name] = fs.read(dir, cred); };
  walk(top, '');
  return out;
}
const homeOf = (ctx: Ctx) => ctx.sh.get('HOME') ?? '/';
interface Repo { name: string; url: string }
const repoFile = (ctx: Ctx) => `${homeOf(ctx)}/.config/helm/repositories.yaml`;
const reposOf = (ctx: Ctx): Repo[] => { const doc = readYaml(ctx.m.text(repoFile(ctx)))[0]; return isMap(doc) && Array.isArray(doc.repositories) ? doc.repositories as unknown as Repo[] : []; };
const saveRepos = (ctx: Ctx, list: Repo[]) => { const path = repoFile(ctx), { fs } = ctx.m; fs.mkdirp(path.slice(0, path.lastIndexOf('/')), 0o755, ctx.sh.cred); fs.write(path, `apiVersion: ""\ngenerated: "0001-01-01T00:00:00Z"\n${writeYaml({ repositories: list.map(({ name, url }) => ({ caFile: '', certFile: '', insecure_skip_tls_verify: false, keyFile: '', name, pass_credentials_all: false, password: '', url, username: '' })) })}`, ctx.sh.cred, '/', { mode: 0o644 }); };
const fits = (version: string, rule: string | undefined) => { if (!rule) return true; if (/^v?\d+\.\d+\.\d+$/.test(rule)) return version === rule.replace(/^v/, ''); const [a, b] = [version, rule.replace(/^[~^>=<v ]+/, '')].map(one => one.split('.').map(Number)), c = b.map((n, i) => (a[i] ?? 0) - (Number.isNaN(n) ? 0 : n)).find(Boolean) ?? 0; return /^>=/.test(rule) ? c >= 0 : /^<=/.test(rule) ? c <= 0 : /^>/.test(rule) ? c > 0 : /^</.test(rule) ? c < 0 : /^\^/.test(rule) ? c >= 0 && a[0] === b[0] : b.slice(0, /^~/.test(rule) ? 2 : b.length).every((n, i) => Number.isNaN(n) || n === a[i]) && (c >= 0 || !/^~/.test(rule)); };
function findChart(ctx: Ctx, ref: string, version?: string, repo?: string): Chart {
  if (/^(oci|https?):\/\//.test(ref)) throw new Halt(`${ref}: 練習用の環境では、\`helm repo add\` で足した置き場所とディレクトリのチャートが使えます`);
  const { fs } = ctx.m, { cred, cwd } = ctx.sh, there = repo ? null : fs.has(ref, cred, cwd);
  if (there?.type === 'd') return chartOf(fromDirectory(ctx, ref), ref);
  if (there) throw new Halt(`${ref}: 練習用の環境では、まとめたファイル（.tgz）のチャートは使えません`);
  if (/^[./]/.test(ref)) throw new Halt(`path "${ref}" not found`);
  const [first, ...rest] = ref.split('/');
  if (!repo && !rest.length) throw new Halt(`non-absolute URLs should be in form of repo_name/path_to_chart, got: ${ref}`);
  const name = repo ? ref : rest.join('/'), known = repo ? { name: repo, url: repo } : reposOf(ctx).find(one => one.name === first);
  if (!known) throw new Halt(`repo ${first} not found`);
  if (known.url.replace(/\/$/, '') !== URL) throw new Halt(`looks like "${known.url}" is not a valid chart repository or cannot be reached: Get "${known.url}/index.yaml": dial tcp: lookup ${known.url.replace(/^https?:\/\/|[/:].*$/g, '')} on 127.0.0.53:53: no such host`);
  const list = REPOSITORY[name], found = list?.map(files => chartOf(files)).find(one => fits(one.version, version));
  if (!found) throw new Halt(repo ? `chart "${name}" ${version ? `version "${version}" ` : ''}not found in ${repo} repository` : `chart "${name}" matching ${version ?? ''} not found in ${first} index. (try 'helm repo update'): ${list ? `no chart version found for ${name}-${version}` : 'no chart name found'}`);
  return found;
}

// ---- Values ----
const lay = (under: Obj, over: Obj): Obj => { const out: Obj = structuredClone(under); for (const [key, value] of Object.entries(over)) if (value === null) delete out[key]; else out[key] = isMap(value) && isMap(out[key]) ? lay(out[key] as Obj, value) : structuredClone(value); return out; };
// The same, keeping the nulls: they take a default of the chart away later.
const add_ = (under: Obj, over: Obj): Obj => { const out: Obj = structuredClone(under); for (const [key, value] of Object.entries(over)) out[key] = isMap(value) && isMap(out[key]) ? add_(out[key] as Obj, value) : structuredClone(value); return out; };
const typed = (text: string): Value => text === 'true' ? true : text === 'false' ? false : text === 'null' ? null : /^-?(0|[1-9]\d*)$/.test(text) ? Number(text) : text;
// --set a.b=1,c[0]=x,d={p,q}: what is put in as a map over `into`.
export function setValues(into: Obj, text: string, plain = false) {
  const read = plain ? (one: string) => one : typed, parts = text.match(/(?:\\.|\{(?:\\.|[^}])*\}|[^,\\])+/g) ?? [];
  for (const part of parts) {
    const m = /^((?:\\.|[^=\\])+)=([\s\S]*)$/.exec(part);
    if (!m) throw new Halt(`failed parsing --set data: key ${JSON.stringify(part)} has no value`);
    const raw = m[2], free = (one: string) => one.replace(/\\(.)/g, '$1'), value: Value = /^\{[\s\S]*\}$/.test(raw) ? (raw.slice(1, -1).match(/(?:\\.|[^,\\])+/g) ?? []).map(one => read(free(one))) : read(free(raw));
    const path = (m[1].match(/(?:\\.|[^.\\])+/g) ?? []).flatMap(key => { const list = /^(.*?)((?:\[\d+\])+)$/.exec(key); return list ? [free(list[1]), ...[...list[2].matchAll(/\d+/g)].map(one => Number(one[0]))] : [free(key)]; });
    let at: Obj | Value[] = into;
    path.forEach((key, i) => { const here = at as Obj; if (i === path.length - 1) { here[key] = value; return; } const next = here[key]; if (!next || typeof next !== 'object') here[key] = typeof path[i + 1] === 'number' ? [] : {}; at = here[key] as Obj | Value[]; });
  }
}
async function given(ctx: Ctx, flags: Flags): Promise<Obj> {
  let out: Obj = {};
  for (const path of flags.values ?? []) {
    let text: string;
    if (path === '-') text = await ctx.in.all(); else try { text = ctx.m.fs.read(path, ctx.sh.cred, ctx.sh.cwd); } catch (error) { throw error instanceof FsError ? new Halt(`open ${path}: ${error.message.toLowerCase()}`) : error; }
    const doc = yamlIn(text, `failed to parse ${path}`);
    if (isMap(doc)) out = add_(out, doc);
  }
  for (const text of flags['set-json'] ?? []) { const at = text.indexOf('='); try { if (text.startsWith('{')) out = add_(out, JSON.parse(text) as Obj); else { const one: Obj = {}; setValues(one, `${text.slice(0, at)}=x`); const put_ = (o: Obj): Obj => Object.fromEntries(Object.entries(o).map(([key, v]) => [key, isMap(v) ? put_(v) : v === 'x' ? JSON.parse(text.slice(at + 1)) as Value : v])); out = add_(out, put_(one)); } } catch (error) { throw error instanceof SyntaxError ? new Halt(`failed parsing --set-json data ${text}`) : error; } }
  for (const text of flags.set ?? []) setValues(out, text);
  for (const text of flags['set-string'] ?? []) setValues(out, text, true);
  for (const text of flags['set-file'] ?? []) { const [key, path] = text.split('='); setValues(out, `${key}=x`); const file = ctx.m.fs.read(path, ctx.sh.cred, ctx.sh.cwd).replace(/([\\,{}])/g, '\\$1'); setValues(out, `${key}=${file}`, true); }
  return out;
}

// ---- Rendering ----
const ORDER = 'PriorityClass Namespace NetworkPolicy ResourceQuota LimitRange PodSecurityPolicy PodDisruptionBudget ServiceAccount Secret ConfigMap StorageClass PersistentVolume PersistentVolumeClaim CustomResourceDefinition ClusterRole ClusterRoleBinding Role RoleBinding Service DaemonSet Pod ReplicationController ReplicaSet Deployment HorizontalPodAutoscaler StatefulSet Job CronJob IngressClass Ingress APIService'.split(' ');
interface Stage { name: string; namespace: string; revision: number; upgrade: boolean }
function rendered(chart: Chart, values: Obj, stage: Stage): { manifest: string; notes: string } {
  const templates: Templates = {}, kept = Object.keys(chart.files).filter(name => name.startsWith('templates/') && !name.startsWith('templates/tests/')).sort(), of = (name: string) => `${chart.name}/${name}`;
  for (const name of kept) parse(of(name), chart.files[name], templates);
  const { meta } = chart, Chart: Obj = Object.fromEntries(Object.entries(meta).map(([key, value]) => [key === 'apiVersion' ? 'APIVersion' : key.replace(/^./, c => c.toUpperCase()), value])), have = new Set(KINDS.flatMap(kind => [apiVersion(kind), `${apiVersion(kind)}/${kind.kind}`]));
  const root: Obj = { Capabilities: { APIVersions: Object.fromEntries([...have].map(one => [one, true])), HelmVersion: { Version: VERSION }, KubeVersion: { Major: '1', Minor: '37', Version: 'v1.37.0' } }, Chart, Release: { IsInstall: !stage.upgrade, IsUpgrade: stage.upgrade, Name: stage.name, Namespace: stage.namespace, Revision: stage.revision, Service: 'Helm' }, Values: values };
  const docs: { from: string; text: string; rank: number; i: number }[] = [];
  let notes = '';
  for (const name of kept) {
    if (name.split('/').pop()!.startsWith('_')) continue;
    const text = render(templates, of(name), { ...root, Template: { BasePath: of('templates'), Name: of(name) } });
    if (/(^|\/)NOTES\.txt$/.test(name)) { if (name === 'templates/NOTES.txt') notes = text; continue; }
    for (const part of text.split(/^---\s*$/m)) {
      if (!part.replace(/^\s*#.*$/gm, '').trim()) continue;
      const doc = yamlIn(part, `YAML parse error on ${of(name)}`);
      if (!isMap(doc)) throw new Halt(`YAML parse error on ${of(name)}: error unmarshaling JSON: while decoding JSON: json: cannot unmarshal string into Go value of type releaseutil.SimpleHead`);
      if (isMap(doc.metadata) && isMap(doc.metadata.annotations) && doc.metadata.annotations['helm.sh/hook']) throw new Halt(`${of(name)}: フック（helm.sh/hook）は、練習用の環境では使えません`);
      const at = ORDER.indexOf(String(doc.kind));
      docs.push({ from: of(name), text: part.replace(/^\s*\n/, '').trimEnd(), rank: at < 0 ? ORDER.length : at, i: docs.length });
    }
  }
  return { manifest: docs.sort((a, b) => a.rank - b.rank || a.i - b.i).map(d => `---\n# Source: ${d.from}\n${d.text}\n`).join(''), notes: notes.trimEnd() };
}

// ---- Releases ----
interface Release { name: string; namespace: string; version: number; status: string; first: number; last: number; description: string; chart: string; chartVersion: string; appVersion: string; defaults: Obj; config: Obj; manifest: string; notes: string }
const LABEL = 'sh.helm.release.v1', secretName = (name: string, version: number) => `${LABEL}.${name}.v${version}`;
const open = (t: Thing): Release => JSON.parse(unbin(atob(t.data!.release))) as Release;
const stored = (k: Cluster, namespace?: string) => all(k, 'Secret', namespace).filter(t => t.type === 'helm.sh/release.v1' && t.metadata.labels?.owner === 'helm');
export const releases = (k: Cluster, namespace: string | undefined, name?: string): Release[] => stored(k, namespace).filter(t => !name || t.metadata.labels!.name === name).map(open).sort((a, b) => a.version - b.version);
function keep(k: Cluster, r: Release) {
  const name = secretName(r.name, r.version), had = find(k, 'Secret', name, r.namespace), labels = { modifiedAt: String(Math.floor(k.at / 1000)), name: r.name, owner: 'helm', status: r.status, version: String(r.version) }, data = { release: btoa(bin(JSON.stringify(r))) };
  if (had) { had.data = data; had.metadata.labels = labels; } else add(k, { apiVersion: 'v1', kind: 'Secret', metadata: { labels, name, namespace: r.namespace }, data, type: 'helm.sh/release.v1' } as unknown as Thing).status ??= {};
  // The ten latest are kept.
  for (const old of releases(k, r.namespace, r.name).filter(one => one.status !== 'deployed').slice(0, -10)) { const t = find(k, 'Secret', secretName(old.name, old.version), old.namespace); if (t) k.things = k.things.filter(one => one !== t); }
}

interface Call { ctx: Ctx; k: Cluster; ns: string; may: May; stamp: (thing: Thing) => void; flags: Flags; words: string[] }
type Flags = Record<string, string[]>;
const bareWords = (error: Error) => error.message.replace(/^(error|Error from server \(\w+\)): /, '').replace(/^error (when creating|validating) "[^"]*": (error validating data: )?/, '');
const kindOf = (name: string): Kind => KINDS.find(one => one.kind === name)!;
interface Built { kind: Kind; thing: Thing }
function objects(c: Call, manifest: string, ns: string): Built[] {
  return readYaml(manifest).map(doc => { try { return readThing(doc, '', ns); } catch (error) { if (error instanceof Refused) throw new Halt(`unable to build kubernetes objects from release manifest: ${bareWords(error).replace('from "": ', 'from "": ')}`); throw error; } });
}
const MANAGED = 'app.kubernetes.io/managed-by', NOTE = 'meta.helm.sh/release-';
const said = (error: unknown): Error => error instanceof Refused ? new Halt(bareWords(error)) : error as Error;
// Brings the objects of a manifest into the cluster: makes and changes those in it, and takes away those that only the last one had.
function bring(c: Call, r: Release, last?: Release) {
  const { k } = c, now = objects(c, r.manifest, r.namespace), before = last ? readYaml(last.manifest) as Obj[] : [], id = (kind: string, name: string, ns?: string) => `${kind}/${ns ?? ''}/${name}`, mine = new Set(before.map(doc => { const meta = doc.metadata as Obj; return id(String(doc.kind), String(meta.name), KINDS.find(one => one.kind === doc.kind)?.namespaced ? String(meta.namespace ?? r.namespace) : undefined); }));
  for (const { kind, thing } of now) {
    const { name, namespace } = thing.metadata, had = find(k, kind.kind, name, namespace);
    if (!had || mine.has(id(kind.kind, name, namespace))) continue;
    const own = had.metadata, lacks = [own.labels?.[MANAGED] !== 'Helm' && `label validation error: ${own.labels?.[MANAGED] ? `key "${MANAGED}" must equal "Helm": current value is "${own.labels[MANAGED]}"` : `missing key "${MANAGED}": must be set to "Helm"`}`, ...(['name', 'namespace'] as const).map(key => { const is = own.annotations?.[NOTE + key], want = r[key]; return is !== want && `annotation validation error: ${is ? `key "${NOTE + key}" must equal "${want}": current value is "${is}"` : `missing key "${NOTE + key}": must be set to "${want}"`}`; })].filter(Boolean);
    if (lacks.length && !c.flags['take-ownership']) throw new Halt(`unable to continue with ${last ? 'update' : 'install'}: ${kind.kind} "${name}" in namespace "${namespace ?? ''}" exists and cannot be imported into the current release: invalid ownership metadata; ${lacks.join('; ')}`);
  }
  for (const { kind, thing } of now) {
    const { name, namespace } = thing.metadata, had = find(k, kind.kind, name, namespace);
    thing.metadata.labels = { ...thing.metadata.labels, [MANAGED]: 'Helm' }; thing.metadata.annotations = { ...thing.metadata.annotations, [`${NOTE}name`]: r.name, [`${NOTE}namespace`]: r.namespace };
    WARNED.length = 0;
    try { c.may(had ? 'patch' : 'create', kind, had ? { name, ns: namespace } : { ns: namespace }); c.stamp(thing); put(k, { kind, thing }, had ? 'upgrade' : 'create'); } catch (error) { throw had ? new Halt(`cannot patch "${name}" with kind ${kind.kind}: ${said(error).message}`) : new Halt(`${error instanceof Refused && /namespaces ".*" not found/.test(error.message) ? 'create: failed to create: ' : `failed to create resource: `}${said(error).message}`); }
    for (const word of WARNED.splice(0)) c.ctx.err(`level=WARN msg=${JSON.stringify(word)}\n`);
  }
  if (last) away(c, before.filter(doc => { const meta = doc.metadata as Obj; return !now.some(({ kind, thing }) => kind.kind === doc.kind && thing.metadata.name === meta.name); }), r.namespace);
}
function away(c: Call, docs: Obj[], ns: string): string[] {
  const stay: string[] = [];
  for (const doc of docs) {
    const meta = doc.metadata as Obj, kind = KINDS.find(one => one.kind === doc.kind), t = kind && find(c.k, kind.kind, String(meta.name), kind.namespaced ? String(meta.namespace ?? ns) : undefined);
    if (!t || !kind) continue;
    if (t.metadata.annotations?.['helm.sh/resource-policy'] === 'keep') { stay.push(`[${kind.kind}] ${t.metadata.name}`); continue; }
    try { c.may('delete', kind, { name: t.metadata.name, ns: t.metadata.namespace }); } catch (error) { throw said(error); }
    remove(c.k, t);
  }
  return stay;
}
// What of a release is not up yet, in kstatus' words.
function waiting(k: Cluster, r: Release): string[] {
  return (readYaml(r.manifest) as Obj[]).flatMap(doc => {
    const meta = doc.metadata as Obj, ns = String(meta.namespace ?? r.namespace), t = find(k, String(doc.kind), String(meta.name), kindOf(String(doc.kind))?.namespaced ? ns : undefined);
    if (!t) return [];
    const s = t.status as { availableReplicas?: number; readyReplicas?: number; updatedReplicas?: number; numberReady?: number; desiredNumberScheduled?: number }, want = t.spec?.replicas ?? 1, have = t.kind === 'Deployment' ? Math.min(s.availableReplicas ?? 0, s.updatedReplicas ?? 0) : t.kind === 'StatefulSet' ? s.readyReplicas ?? 0 : t.kind === 'DaemonSet' ? (s.numberReady ?? 0) - (s.desiredNumberScheduled ?? 1) + want : t.kind === 'Pod' ? isReady(t) ? want : 0 : want;
    const old = t.kind === 'Deployment' ? (t.status.replicas ?? 0) - (s.updatedReplicas ?? 0) : 0;
    if (have >= want && old > 0) return [`resource Deployment/${ns}/${t.metadata.name} not ready. status: InProgress, message: Pending termination: ${old}`];
    return have < want ? [`resource ${t.kind}/${ns}/${t.metadata.name} not ready. status: InProgress, message: Available: ${have}/${want}`] : [];
  });
}
const span = (text = '5m0s') => { const parts = [...text.matchAll(/(\d+\.?\d*|\.\d+)(h|m|s)/g)]; if (!parts.length) throw new Halt(`invalid argument "${text}" for "--timeout" flag: time: invalid duration "${text}"`); return parts.reduce((n, [, count, unit]) => n + Number(count) * { h: 3600, m: 60, s: 1 }[unit as 'h' | 'm' | 's'], 0); };
async function settle(c: Call, r: Release) {
  for (let left = span(c.flags.timeout?.at(-1)); ; left -= 0.5) { cluster(c.ctx.m); const not = waiting(c.k, r); if (!not.length) return; if (left <= 0) throw new Halt(`${not.join('\n')}\ncontext deadline exceeded`); await c.ctx.sh.wait(0.5); }
}
const local = (at: number) => new Date(at + 9 * 3_600_000), stampOf = (at: number) => { const d = local(at).toUTCString(); return `${d.slice(0, 3)} ${d.slice(8, 11)} ${String(Number(d.slice(5, 7))).padStart(2)} ${d.slice(17, 25)} ${d.slice(12, 16)}`; };
const heading = (r: Release) => `NAME: ${r.name}\nLAST DEPLOYED: ${stampOf(r.last)}\nNAMESPACE: ${r.namespace}\nSTATUS: ${r.status}\nREVISION: ${r.version}\nDESCRIPTION: ${r.description}\n`;
const block = (r: Release, { hide = false, dry = false } = {}) => `${heading(r)}TEST SUITE: None\n${dry ? `HOOKS:\nMANIFEST:\n${r.manifest}\n` : ''}${r.notes && !hide ? `NOTES:\n${r.notes}\n` : ''}`;
// As the real one lines up its tables: with a tab between the padded cells.
const grid = (rows: string[][]) => { const wide = rows[0].map((_, i) => Math.max(...rows.map(row => row[i].length))); return `${rows.map(row => row.map((cell, i) => cell.padEnd(wide[i])).join('\t')).join('\n')}\n`; };
const on = (c: { flags: Flags }, name: string) => c.flags[name] !== undefined && c.flags[name].at(-1) !== 'false';
const listed = (c: Call, name?: string) => { try { c.may('list', kindOf('Secret'), { ns: c.ns }); } catch (error) { throw new Halt(`query: failed to query with labels: ${said(error).message}`); } return releases(c.k, c.ns, name); };
const dryOf = (c: Call): string => { const how = c.flags['dry-run']?.at(-1); if (how === undefined || how === 'none' || how === 'false') return ''; if (how === '' || how === 'true') { c.ctx.err("level=WARN msg=\"--dry-run is deprecated and should be replaced with '--dry-run=client'\"\n"); return 'client'; } if (how !== 'client' && how !== 'server') throw new Halt(`invalid argument "${how}" for "--dry-run" flag: invalid dry-run value ("${how}"). Must be "none", "server", or "client"`); return how; };
const NAME = /^[a-z0-9]([-a-z0-9]*[a-z0-9])?(\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$/;
function definitions(c: Call, chart: Chart) {
  if (on(c, 'skip-crds')) return;
  for (const name of Object.keys(chart.files).filter(one => one.startsWith('crds/')).sort()) for (const doc of readYaml(chart.files[name])) {
    const { kind, thing } = readThing(doc, name, c.ns);
    if (find(c.k, kind.kind, thing.metadata.name)) continue;
    try { c.may('create', kind); put(c.k, { kind, thing }, 'create'); } catch (error) { throw new Halt(`failed to install CRD ${name}: ${said(error).message}`); }
  }
  for (const sync of SYNC) sync(c.k);
}
async function install(c: Call, name: string, ref: string): Promise<Release> {
  const { k, ns } = c, chart = findChart(c.ctx, ref, c.flags.version?.at(-1), c.flags.repo?.at(-1)), config = await given(c.ctx, c.flags), dry = dryOf(c), past = dry === 'client' ? [] : listed(c, name);
  if (!NAME.test(name) || name.length > 53) throw new Halt(`release name ${JSON.stringify(name)}: invalid release name, must match regex ^[a-z0-9]([-a-z0-9]*[a-z0-9])?(\\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$ and the length must not be longer than 53`);
  if (past.length && past.at(-1)!.status !== 'uninstalled') throw new Halt('cannot reuse a name that is still in use');
  if (!dry) definitions(c, chart);
  const { manifest, notes } = rendered(chart, lay(chart.values, config), { name, namespace: ns, revision: 1, upgrade: false }), r: Release = { name, namespace: ns, version: (past.at(-1)?.version ?? 0) + 1, status: dry ? 'pending-install' : 'deployed', first: k.at, last: k.at, description: dry ? 'Dry run complete' : 'Install complete', chart: chart.name, chartVersion: chart.version, appVersion: chart.appVersion, defaults: chart.values, config, manifest, notes };
  if (dry) { if (dry === 'server') objects(c, manifest, ns); return r; }
  if (on(c, 'create-namespace') && !find(k, 'Namespace', ns)) { try { c.may('create', kindOf('Namespace')); put(k, readThing({ apiVersion: 'v1', kind: 'Namespace', metadata: { labels: { name: ns }, name: ns } }, '', ns), 'create'); } catch (error) { throw said(error); } }
  objects(c, manifest, ns);
  if (!find(k, 'Namespace', ns)) throw new Halt(`create: failed to create: namespaces "${ns}" not found`);
  try { c.may('create', kindOf('Secret'), { ns }); } catch (error) { throw new Halt(`create: failed to create: ${said(error).message}`); }
  try { bring(c, r); if (c.flags.wait || on(c, 'rollback-on-failure')) await settle(c, r); } catch (error) {
    if (!(error instanceof Halt)) throw error;
    if (/unable to continue with install/.test(error.message)) throw error;
    if (on(c, 'rollback-on-failure')) { away(c, readYaml(manifest) as Obj[], ns); throw new Halt(`release ${name} failed, and has been uninstalled due to rollback-on-failure being set: ${error.message}`); }
    keep(k, { ...r, status: 'failed', description: `Release "${name}" failed: ${error.message.replace(/\n/g, ' ')}` });
    throw error;
  }
  r.last = r.first; keep(k, r);
  return r;
}
async function upgrade(c: Call, name: string, ref: string): Promise<Release> {
  const { k, ns } = c, past = listed(c, name), last = past.findLast(r => r.status === 'deployed') ?? past.findLast(r => r.status === 'failed');
  if (!past.length || !last || past.at(-1)!.status === 'uninstalled') throw new Halt(`"${name}" has no deployed releases`);
  const chart = findChart(c.ctx, ref, c.flags.version?.at(-1), c.flags.repo?.at(-1)), asked = await given(c.ctx, c.flags), dry = dryOf(c);
  // Without new values the old ones stay; with some, the old ones count only when they are asked for.
  const config = on(c, 'reset-values') ? asked : on(c, 'reuse-values') || on(c, 'reset-then-reuse-values') ? add_(last.config, asked) : Object.keys(asked).length ? asked : last.config, defaults = on(c, 'reuse-values') ? last.defaults : chart.values;
  const version = past.at(-1)!.version + 1, { manifest, notes } = rendered(chart, lay(defaults, config), { name, namespace: ns, revision: version, upgrade: true });
  const r: Release = { name, namespace: ns, version, status: dry ? 'pending-upgrade' : 'deployed', first: last.first, last: k.at, description: dry ? 'Dry run complete' : 'Upgrade complete', chart: chart.name, chartVersion: chart.version, appVersion: chart.appVersion, defaults, config, manifest, notes };
  if (dry) { if (dry === 'server') objects(c, manifest, ns); return r; }
  objects(c, manifest, ns);
  try { c.may('create', kindOf('Secret'), { ns }); bring(c, r, last); if (c.flags.wait || on(c, 'rollback-on-failure')) await settle(c, r); } catch (error) {
    if (!(error instanceof Halt || error instanceof Refused)) throw error;
    const { message } = said(error);
    keep(k, { ...r, status: 'failed', description: `Upgrade "${name}" failed: ${message.replace(/\n/g, ' ')}` });
    if (on(c, 'rollback-on-failure')) { back(c, last); throw new Halt(`release ${name} failed, and has been rolled back due to rollback-on-failure being set: ${message}`); }
    throw new Halt(message);
  }
  for (const old of past.filter(one => one.status === 'deployed')) keep(k, { ...old, status: 'superseded' });
  keep(k, r);
  return r;
}
function back(c: Call, to: Release): Release {
  const past = releases(c.k, c.ns, to.name), last = past.at(-1)!, r: Release = { ...to, version: last.version + 1, status: 'deployed', last: c.k.at, description: `Rollback to ${to.version}` };
  bring(c, r, last);
  for (const old of past.filter(one => one.status === 'deployed')) keep(c.k, { ...old, status: 'superseded' });
  keep(c.k, r);
  return r;
}
const releaseOf = (c: Call, name: string): Release => { const past = listed(c, name), want = c.flags.revision?.at(-1); if (!past.length) throw new Halt('release: not found'); const r = want ? past.find(one => one.version === Number(want)) : past.at(-1); if (!r) throw new Halt('release: not found'); return r; };
const need = (c: { words: string[] }, usage: string, n: number, what = 'argument') => { if (c.words.length !== n) throw new Halt(`"helm ${usage}" requires ${n} ${what}${n > 1 ? 's' : ''}\n\nUsage:  helm ${usage} ${({ install: '[NAME] [CHART] [flags]', upgrade: '[RELEASE] [CHART] [flags]', rollback: '<RELEASE> [REVISION] [flags]', 'repo add': '[NAME] [URL] [flags]' } as Record<string, string>)[usage] ?? '[flags]'}`); };

type Run = (c: Call) => Promise<number | void> | number | void;
// Those that need no cluster.
const OFF: Record<string, (ctx: Ctx, words: string[], flags: Flags) => Promise<number | void> | number | void> = {
  version(ctx, _, flags) { ctx.out(flags.short ? `${VERSION}+g7a1c5e2\n` : `version.BuildInfo{Version:"${VERSION}", GitCommit:"7a1c5e2d90b3f4688a1e0c7d5b9f2e6a4c8d1b30", GitTreeState:"clean", GoVersion:"go1.26.0", KubeClientVersion:"v1.37"}\n`); },
  repo(ctx, [what, ...words], flags) {
    const list = reposOf(ctx);
    if (what === 'add') {
      need({ words }, 'repo add', 2); const [name, url] = words, had = list.find(one => one.name === name);
      if (had && !flags['force-update']) { if (had.url === url) { ctx.out(`"${name}" already exists with the same configuration, skipping\n`); return; } throw new Halt(`repository name (${name}) already exists, please specify a different name`); }
      if (name.includes('/')) throw new Halt(`repository name (${name}) contains '/', please specify a different name without '/'`);
      if (!/^https?:\/\//.test(url)) throw new Halt(`could not find protocol handler for: ${/^(\w+):/.exec(url)?.[1] ?? ''}`);
      if (url.replace(/\/$/, '') !== URL) { const host = url.replace(/^https?:\/\/|[/:].*$/g, ''); throw new Halt(`looks like "${url}" is not a valid chart repository or cannot be reached: Get "${url.replace(/\/$/, '')}/index.yaml": dial tcp: lookup ${host} on 127.0.0.53:53: no such host`); }
      saveRepos(ctx, [...list.filter(one => one.name !== name), { name, url }]); ctx.out(`"${name}" has been added to your repositories\n`);
    } else if (what === 'list' || what === 'ls') { if (!list.length) throw new Halt('no repositories to show'); ctx.out(grid([['NAME', 'URL'], ...list.map(one => [one.name, one.url])])); } else if (what === 'update' || what === 'up') {
      if (!list.length) throw new Halt('no repositories found. You must add one before updating');
      const chosen = words.length ? words.map(name => list.find(one => one.name === name) ?? (() => { throw new Halt(`no repositories found matching '${name}'.  Nothing will be updated`); })()) : list;
      ctx.out(`Hang tight while we grab the latest from your chart repositories...\n${chosen.map(one => `...Successfully got an update from the "${one.name}" chart repository\n`).join('')}Update Complete. ⎈Happy Helming!⎈\n`);
    } else if (what === 'remove' || what === 'rm') { for (const name of words) { if (!reposOf(ctx).some(one => one.name === name)) throw new Halt(list.length ? `no repo named "${name}" found` : 'no repositories configured'); saveRepos(ctx, reposOf(ctx).filter(one => one.name !== name)); ctx.out(`"${name}" has been removed from your repositories\n`); } } else throw new Halt(`repo ${what ?? ''}: 練習用の環境では add、list、update、remove が使えます`);
  },
  search(ctx, [where, ...words], flags) {
    if (where !== 'repo') throw new Halt(`search ${where ?? ''}: 練習用の環境では search repo だけが使えます`);
    const repos = reposOf(ctx), word = words.join(' ').toLowerCase();
    if (!repos.length) throw new Halt('no repositories configured');
    const rows = repos.flatMap(repo => Object.values(REPOSITORY).flatMap(list => (flags.versions || flags.version ? list : list.slice(0, 1)).map(files => chartOf(files)).filter(chart => fits(chart.version, flags.version?.at(-1)) && (!word || `${repo.name}/${chart.name} ${chart.description}`.toLowerCase().includes(word))).slice(0, flags.versions ? undefined : 1).map(chart => [`${repo.name}/${chart.name}`, chart.version, chart.appVersion, chart.description.length > 50 ? `${chart.description.slice(0, 47)}...` : chart.description])));
    ctx.out(rows.length ? grid([['NAME', 'CHART VERSION', 'APP VERSION', 'DESCRIPTION'], ...rows]) : 'No results found\n');
  },
  show(ctx, [what, ...words], flags) {
    if (!['chart', 'values', 'all', 'readme', 'crds'].includes(what)) throw new Halt(`unknown command "${what ?? ''}" for "helm show"`);
    need({ words }, `show ${what}`, 1);
    const { files } = findChart(ctx, words[0], flags.version?.at(-1), flags.repo?.at(-1)), crds = Object.keys(files).filter(name => name.startsWith('crds/')).map(name => `---\n${files[name]}`).join('');
    ctx.out(what === 'chart' ? files['Chart.yaml'] : what === 'values' ? files['values.yaml'] ?? '' : what === 'crds' ? crds : what === 'readme' ? files['README.md'] ?? '' : `${files['Chart.yaml']}\n---\n${files['values.yaml'] ?? ''}`);
  },
  pull(ctx, words, flags) {
    need({ words }, 'pull', 1);
    if (!flags.untar) throw new Halt('pull: 練習用の環境では --untar を付けて使ってください（まとめたファイル .tgz は作れません）');
    const chart = findChart(ctx, words[0], flags.version?.at(-1), flags.repo?.at(-1));
    if (ctx.m.fs.has(chart.name, ctx.sh.cred, ctx.sh.cwd)) throw new Halt(`failed to untar: a file or directory with the name ${ctx.sh.cwd}/${chart.name} already exists`);
    write(ctx, chart.name, chart.files);
  },
  create(ctx, words) {
    need({ words }, 'create', 1);
    const path = words[0].replace(/\/$/, ''), name = path.split('/').pop()!;
    if (!/^[a-zA-Z0-9._-]+$/.test(name)) throw new Halt(`chart name must match the regular expression "^[a-zA-Z0-9._-]+$"`);
    ctx.out(`Creating ${words[0]}\n`);
    write(ctx, path, { 'Chart.yaml': `apiVersion: v2\nname: ${name}\ndescription: A Helm chart for Kubernetes\n\n# A chart can be either an 'application' or a 'library' chart.\ntype: application\n\n# The version of the chart. Raise it each time you change the chart or its templates.\nversion: 0.1.0\n\n# The version of the application that is deployed. It is used as the tag of the image.\nappVersion: "1.29"\n`, 'values.yaml': VALUES('nginx', ''), '.helmignore': '# Patterns to ignore when building packages.\n.DS_Store\n.git/\n*.swp\n*.bak\n*.tmp\n', 'templates/_helpers.tpl': HELPERS(name), 'templates/deployment.yaml': DEPLOYMENT(name, '80'), 'templates/service.yaml': SERVICE(name), 'templates/ingress.yaml': INGRESS(name), 'templates/NOTES.txt': NOTES(name) });
    ctx.m.fs.mkdirp(`${normalize(path.startsWith('/') ? path : `${ctx.sh.cwd}/${path}`)}/charts`, 0o755, ctx.sh.cred);
  },
  async lint(ctx, words, flags) {
    if (!words.length) throw new Halt('"helm lint" requires at least 1 argument\n\nUsage:  helm lint PATH [flags]');
    let bad = 0;
    for (const path of words) {
      const lines: string[] = [], faults = lines.length;
      ctx.out(`==> Linting ${path}\n`);
      try {
        const node = ctx.m.fs.has(path, ctx.sh.cred, ctx.sh.cwd);
        if (node?.type !== 'd') { ctx.out(`Error unable to check Chart.yaml file in chart: stat ${path}/Chart.yaml: no such file or directory\n\n`); bad++; continue; }
        const files = fromDirectory(ctx, path);
        if (files['Chart.yaml'] === undefined) { ctx.out(`Error unable to check Chart.yaml file in chart: stat ${path}/Chart.yaml: no such file or directory\n\n`); bad++; continue; }
        const chart = chartOf(files);
        if (!chart.meta.icon) lines.push('[INFO] Chart.yaml: icon is recommended');
        if (files['values.yaml'] === undefined) lines.push('[INFO] values.yaml: file does not exist');
        if (!/^\d+\.\d+\.\d+(-[\w.-]+)?(\+[\w.-]+)?$/.test(chart.version)) lines.push(`[ERROR] Chart.yaml: version '${chart.version}' is not a valid SemVer`);
        const made = rendered(chart, lay(chart.values, await given(ctx, flags)), { name: 'test-release', namespace: 'default', revision: 1, upgrade: false });
        for (const doc of readYaml(made.manifest) as Obj[]) if (!doc.kind || !doc.apiVersion) lines.push(`[ERROR] templates/: object without apiVersion or kind`); else if (!NAME.test(String((doc.metadata as Obj | undefined)?.name ?? ''))) lines.push(`[ERROR] templates/: object name does not conform to Kubernetes naming requirements: "${String((doc.metadata as Obj | undefined)?.name ?? '')}"`);
      } catch (error) { if (!(error instanceof Halt || error instanceof TemplateError)) throw error; lines.push(`[ERROR] ${/Chart\.yaml|metadata/.test(error.message) ? 'Chart.yaml' : 'templates/'}: ${error.message}`); }
      ctx.out(`${lines.slice(faults).join('\n')}\n\n`);
      if (lines.some(line => line.startsWith('[ERROR]')) || (flags.strict && lines.some(line => line.startsWith('[WARNING]')))) bad++;
    }
    const sum = `${words.length} chart(s) linted, ${bad} chart(s) failed`;
    if (bad) throw new Halt(sum);
    ctx.out(`${sum}\n`);
  },
  async template(ctx, words, flags) {
    if (!words.length || words.length > 2) throw new Halt('"helm template" requires at least 1 argument\n\nUsage:  helm template [NAME] [CHART] [flags]');
    const [name, ref] = words.length > 1 ? words : ['release-name', words[0]], chart = findChart(ctx, ref, flags.version?.at(-1), flags.repo?.at(-1)), ns = flags.namespace?.at(-1) ?? 'default';
    const { manifest } = rendered(chart, lay(chart.values, await given(ctx, flags)), { name, namespace: ns, revision: 1, upgrade: !!flags['is-upgrade'] }), only = flags['show-only'];
    const crds = flags['include-crds'] ? Object.keys(chart.files).filter(one => one.startsWith('crds/')).map(one => `---\n# Source: ${chart.name}/${one}\n${chart.files[one]}`).join('') : '';
    if (only) { const parts = manifest.split(/^(?=---\n# Source: )/m).filter(part => only.some(one => part.startsWith(`---\n# Source: ${chart.name}/${one}\n`))); if (!parts.length) throw new Halt(`could not find template ${only[0]} in chart`); ctx.out(parts.join('')); return; }
    ctx.out(crds + manifest);
  },
};
function write(ctx: Ctx, path: string, files: Files) {
  const top = normalize(path.startsWith('/') ? path : `${ctx.sh.cwd}/${path}`), { fs } = ctx.m;
  for (const [name, text] of Object.entries(files)) { const at = `${top}/${name}`; fs.mkdirp(at.slice(0, at.lastIndexOf('/')), 0o755, ctx.sh.cred); fs.write(at, text, ctx.sh.cred); }
}
const shape = (c: Call, value: Value, words: string) => { const how = c.flags.output?.at(-1); if (how === 'json') c.ctx.out(`${JSON.stringify(value)}\n`); else if (how === 'yaml') c.ctx.out(writeYaml(value)); else if (!how || how === 'table') c.ctx.out(words); else throw new Halt(`invalid argument "${how}" for "-o, --output" flag: invalid format type`); };
const RUNS: Record<string, Run> = {
  async install(c) {
    const own = on(c, 'generate-name');
    if (own && c.words.length > 1) throw new Halt('cannot set --generate-name and also specify a name');
    if (!own && c.words.length === 1) throw new Halt('must either provide a name or specify --generate-name');
    if (!own) need(c, 'install', 2); else need(c, 'install', 1);
    const ref = c.words.at(-1)!, name = own ? `${ref.replace(/\/$/, '').split('/').pop()}-${Math.floor(c.k.at / 1000)}` : c.words[0], r = await install(c, name, ref);
    shape(c, r as unknown as Obj, block(r, { hide: on(c, 'hide-notes'), dry: r.status.startsWith('pending') }));
  },
  async upgrade(c) {
    need(c, 'upgrade', 2);
    const [name, ref] = c.words, past = listed(c, name);
    if (on(c, 'install') && (!past.length || past.at(-1)!.status === 'uninstalled')) { c.ctx.out(`Release "${name}" does not exist. Installing it now.\n`); const r = await install(c, name, ref); c.ctx.out(block(r, { dry: r.status.startsWith('pending') })); return; }
    const r = await upgrade(c, name, ref);
    if (r.status.startsWith('pending')) { c.ctx.out(`Release "${name}" has been upgraded. Happy Helming!\n${block(r, { dry: true })}`); return; }
    shape(c, r as unknown as Obj, `Release "${name}" has been upgraded. Happy Helming!\n${block(r, { hide: on(c, 'hide-notes') })}`);
  },
  async rollback(c) {
    if (!c.words.length || c.words.length > 2) need(c, 'rollback', 1);
    const [name, want] = c.words, past = listed(c, name);
    if (!past.length) throw new Halt('release: not found');
    if (want !== undefined && !/^\d+$/.test(want)) throw new Halt(`could not convert revision to a number: strconv.Atoi: parsing "${want}": invalid syntax`);
    const number = Number(want ?? 0) || past.at(-1)!.version - 1, to = past.find(one => one.version === number);
    if (!to) throw new Halt(`release has no ${number} version`);
    if (!dryOf(c)) { const r = back(c, to); if (c.flags.wait) await settle(c, r); }
    c.ctx.out('Rollback was a success! Happy Helming!\n');
  },
  async uninstall(c) {
    if (!c.words.length) throw new Halt('"helm uninstall" requires at least 1 argument\n\nUsage:  helm uninstall RELEASE_NAME [...] [flags]');
    for (const name of c.words) {
      const past = listed(c, name), last = past.at(-1);
      if (!last) { if (on(c, 'ignore-not-found')) continue; throw new Halt(`uninstall: Release not loaded: ${name}: release: not found`); }
      if (last.status === 'uninstalled') throw new Halt(`the release named "${name}" is already deleted`);
      if (dryOf(c)) { c.ctx.out(`release "${name}" uninstalled\n`); continue; }
      const stay = away(c, readYaml(last.manifest) as Obj[], c.ns);
      if (on(c, 'keep-history')) keep(c.k, { ...last, status: 'uninstalled', description: 'Uninstallation complete' }); else for (const r of past) { const t = find(c.k, 'Secret', secretName(name, r.version), c.ns); if (t) remove(c.k, t); }
      if (stay.length) c.ctx.out(`These resources were kept due to the resource policy:\n${stay.join('\n')}\n\n`);
      c.ctx.out(`release "${name}" uninstalled\n`);
    }
  },
  list(c) {
    const everywhere = on(c, 'all-namespaces');
    try { c.may('list', kindOf('Secret'), { ns: everywhere ? undefined : c.ns }); } catch (error) { throw new Halt(`list: failed to list: ${said(error).message}`); }
    const latest = new Map<string, Release>();
    for (const r of releases(c.k, everywhere ? undefined : c.ns)) latest.set(`${r.namespace}/${r.name}`, r);
    const states = ['deployed', 'failed', 'pending', 'superseded', 'uninstalled'].filter(one => on(c, one)), filter = c.flags.filter?.at(-1), rows = [...latest.values()].filter(r => (!states.length || states.some(one => r.status.startsWith(one))) && (!filter || new RegExp(filter).test(r.name))).sort((a, b) => a.name.localeCompare(b.name) || a.namespace.localeCompare(b.namespace));
    if (on(c, 'quiet')) { c.ctx.out(rows.map(r => `${r.name}\n`).join('')); return; }
    const when = (at: number) => `${local(at).toISOString().replace('T', ' ').replace(/(\.\d+)Z$/, '$1000000')} +0900 JST`;
    shape(c, rows.map(r => ({ app_version: r.appVersion, chart: `${r.chart}-${r.chartVersion}`, name: r.name, namespace: r.namespace, revision: String(r.version), status: r.status, updated: when(r.last) })), grid([['NAME', 'NAMESPACE', 'REVISION', 'UPDATED', 'STATUS', 'CHART', 'APP VERSION'], ...rows.map(r => [r.name, r.namespace, String(r.version), when(r.last), r.status, `${r.chart}-${r.chartVersion}`, r.appVersion])]));
  },
  status(c) {
    need(c, 'status', 1, 'argument');
    const r = releaseOf(c, c.words[0]), groups = new Map<string, Thing[]>();
    for (const doc of readYaml(r.manifest) as Obj[]) { const kind = KINDS.find(one => one.kind === doc.kind), meta = doc.metadata as Obj, t = kind && find(c.k, kind.kind, String(meta.name), kind.namespaced ? String(meta.namespace ?? r.namespace) : undefined); if (t) { const key = `${kind.version}/${kind.kind}`; groups.set(key, [...(groups.get(key) ?? []), t]); const { matchLabels } = t.spec?.selector ?? {}; if (matchLabels && t.spec.template) { const pods = all(c.k, 'Pod', t.metadata.namespace).filter(p => Object.entries(matchLabels).every(([label, value]) => p.metadata.labels?.[label] === value)); if (pods.length) groups.set('v1/Pod(related)', [...(groups.get('v1/Pod(related)') ?? []), ...pods]); } } }
    const shown = r.status === 'uninstalled' ? '' : [...groups].map(([key, things]) => `==> ${key}\n${getTable(c.k, kindOf(things[0].kind), things)}\n`).join('');
    shape(c, r as unknown as Obj, `${heading(r)}${shown ? `RESOURCES:\n${shown}\n` : ''}TEST SUITE: None\n${r.notes ? `NOTES:\n${r.notes}\n` : ''}`);
  },
  history(c) {
    need(c, 'history', 1);
    const past = listed(c, c.words[0]);
    if (!past.length) throw new Halt('release: not found');
    const rows = past.slice(-Number(c.flags.max?.at(-1) ?? 256));
    shape(c, rows.map(r => ({ app_version: r.appVersion, chart: `${r.chart}-${r.chartVersion}`, description: r.description, revision: r.version, status: r.status, updated: new Date(r.last).toISOString() })), grid([['REVISION', 'UPDATED', 'STATUS', 'CHART', 'APP VERSION', 'DESCRIPTION'], ...rows.map(r => [String(r.version), stampOf(r.last), r.status, `${r.chart}-${r.chartVersion}`, r.appVersion, r.description])]));
  },
  get(c) {
    const [what, ...words] = c.words;
    if (!['values', 'manifest', 'notes', 'all', 'metadata', 'hooks'].includes(what)) throw new Halt(`unknown command "${what ?? ''}" for "helm get"`);
    need({ words }, `get ${what}`, 1);
    const r = releaseOf(c, words[0]), full = on(c, 'all'), values = full ? lay(r.defaults, r.config) : r.config, how = c.flags.output?.at(-1);
    const own = `${full ? 'COMPUTED' : 'USER-SUPPLIED'} VALUES:\n${Object.keys(values).length ? writeYaml(values) : 'null\n'}`;
    if (what === 'values') { if (how === 'json') c.ctx.out(`${JSON.stringify(Object.keys(values).length ? values : null)}\n`); else c.ctx.out(how === 'yaml' ? own.slice(own.indexOf('\n') + 1) : own); }
    else if (what === 'manifest') c.ctx.out(`${r.manifest}\n`); else if (what === 'notes') c.ctx.out(`NOTES:\n${r.notes}\n`); else if (what === 'metadata') c.ctx.out(`NAME: ${r.name}\nCHART: ${r.chart}\nVERSION: ${r.chartVersion}\nAPP_VERSION: ${r.appVersion}\nNAMESPACE: ${r.namespace}\nREVISION: ${r.version}\nSTATUS: ${r.status}\nDEPLOYED_AT: ${new Date(r.last + 9 * 3_600_000).toISOString().slice(0, 19)}+09:00\n`);
    else if (what === 'all') c.ctx.out(`${heading(r)}CHART: ${r.chart}\nVERSION: ${r.chartVersion}\nAPP_VERSION: ${r.appVersion}\nTEST SUITE: None\nUSER-SUPPLIED VALUES:\n${Object.keys(r.config).length ? writeYaml(r.config) : 'null\n'}\nCOMPUTED VALUES:\n${writeYaml(lay(r.defaults, r.config))}\nHOOKS:\nMANIFEST:\n${r.manifest}\n${r.notes ? `NOTES:\n${r.notes}\n` : ''}`);
  },
};
const OTHER: Record<string, string> = { ls: 'list', delete: 'uninstall', un: 'uninstall', del: 'uninstall', hist: 'history', inspect: 'show', fetch: 'pull' };
const VALUED = new Set('namespace kube-context kubeconfig kube-token kube-apiserver kube-as-user kube-as-group values set set-string set-json set-file version repo timeout output revision max filter show-only description history-max'.split(' '));
const ALONE = new Set('all-namespaces generate-name create-namespace install reuse-values reset-values reset-then-reuse-values rollback-on-failure wait-for-jobs take-ownership skip-crds include-crds hide-notes keep-history ignore-not-found force-update versions untar short quiet all deployed failed pending superseded uninstalled strict is-upgrade debug no-hooks help devel cleanup-on-fail'.split(' '));
const SHORT: Record<string, string> = { n: 'namespace', f: 'values', g: 'generate-name', A: 'all-namespaces', i: 'install', q: 'quiet', a: 'all', l: 'versions', o: 'output', s: 'show-only', h: 'help' };
const FAILS: Record<string, string> = { install: 'INSTALLATION FAILED: ', upgrade: 'UPGRADE FAILED: ' };

export async function helm(ctx: Ctx, args: string[]): Promise<number> {
  const k = cluster(ctx.m), words: string[] = [], flags: Flags = {}, set = (name: string, value: string) => { (flags[name] ??= []).push(value); };
  if (!k) return ctx.fail('練習用のクラスタが用意されていません', 1);
  const absent = (word: string) => { ctx.err(`${word}: このオプションは練習用の環境では使えません\n`); return 2; };
  for (let i = 0; i < args.length; i++) {
    const word = args[i];
    let name = '', value: string | undefined;
    if (word.startsWith('--')) { const at = word.indexOf('='); name = at < 0 ? word.slice(2) : word.slice(2, at); value = at < 0 ? undefined : word.slice(at + 1); } else if (/^-\w/.test(word)) { name = SHORT[word[1]] ?? ''; value = word.length > 2 ? word.slice(2).replace(/^=/, '') : undefined; } else { words.push(word); continue; }
    if (name === 'atomic') { ctx.err('Flag --atomic has been deprecated, use --rollback-on-failure instead\n'); name = 'rollback-on-failure'; }
    if (name === 'dry-run' || name === 'wait' || name === 'server-side') set(name, value ?? '');
    else if (VALUED.has(name)) { if (value === undefined && ++i >= args.length) { ctx.err(`Error: flag needs an argument: ${word.startsWith('--') ? word : `'${word[1]}' in ${word}`}\n`); return 1; } const got = value ?? args[i]; if (name === 'values' || name === 'show-only') got.split(',').forEach(one => set(name, one)); else set(name, got); } else if (ALONE.has(name)) set(name, value ?? 'true'); else return absent(word);
  }
  const [first, ...rest] = words, name = OTHER[first] ?? first;
  if (!first || flags.help) { ctx.out(`練習用の helm で使えるもの: ${[...Object.keys(OFF), ...Object.keys(RUNS)].join('、')}\n`); return 0; }
  if (!OFF[name] && !RUNS[name]) { if (/^(dependency|package|push|registry|plugin|test|verify|env|completion)$/.test(name)) { ctx.err(`${first}: このサブコマンドは、練習用の環境では使えません\n`); return 2; } ctx.err(`Error: unknown command "${first}" for "helm"\nRun 'helm --help' for usage.\n`); return 1; }
  try {
    if (OFF[name]) return await OFF[name](ctx, rest, flags) ?? 0;
    const one = (key: string) => flags[key]?.at(-1), settings: Settings = { context: one('kube-context'), kubeconfig: one('kubeconfig'), token: one('kube-token'), server: one('kube-apiserver'), namespace: one('namespace') };
    let session;
    try { session = openSession(ctx, k, settings, one('kube-as-user'), flags['kube-as-group']); } catch (error) { throw error instanceof Refused ? new Halt(/^(error: )?(context|cluster|auth info|stat|error loading)/i.test(error.message) ? error.message.replace(/^error: /, '') : `kubernetes cluster unreachable: ${error.message.replace(/^error: /, '')}`) : error; }
    return await RUNS[name]({ ctx, k, ns: session.ns, may: session.may, stamp: session.stamp, flags, words: rest }) ?? 0;
  } catch (error) {
    if (!(error instanceof Halt || error instanceof Refused || error instanceof TemplateError || error instanceof FsError || error instanceof YamlError)) throw error;
    ctx.err(`Error: ${FAILS[name] ?? ''}${error instanceof Refused ? bareWords(error) : error.message}\n`);
    return /練習用の環境/.test(error.message) ? 2 : 1;
  }
}
