// kubectl explain, api-resources and api-versions, and the few pages of `get --raw`. The descriptions are short ones of our own; which fields there are
// follows ./manifest.ts (SHAPES), and a kind made by a CustomResourceDefinition brings its own.
import { apiVersion, findKind, KINDS, VERSION, type Cluster, type Kind, type Thing } from './cluster.ts';
import { ALONE, allOf, COMMANDS, notFound, PAGES, RAW, VALUED } from './kubectl.ts';
import { plainThing, Refused, SHAPES, TYPES, type Shape } from './manifest.ts';
import { isMap } from './merge.ts';
import { canonical } from './quantity.ts';
import { table } from './print.ts';
import { meets, readSelector } from './selector.ts';
import type { Obj, Value } from './yaml.ts';

VALUED.add('raw'); VALUED.add('types'); VALUED.add('api-group'); VALUED.add('verbs'); VALUED.add('api-version'); VALUED.add('namespaced'); ALONE.add('api-resources namespaced'); ALONE.add('cached');

// Type: "field type description", a line each. `!` after the type: it must be there. {A,B}: the values it may have. A type with a capital letter is another entry.
const DOCS: Record<string, string> = {
  ObjectMeta: `annotations map[string]string Notes for tools and people. Not used to choose objects.
creationTimestamp string When the server made the object. Set by the system.
deletionTimestamp string When the object is to be gone. Set by the server when a graceful deletion is asked for.
finalizers []string Must be empty before the object is really removed; each entry is taken off by whoever is responsible for it.
generateName string A prefix from which the server makes a unique name when none is given.
generation integer Counts the changes of the desired state.
labels map[string]string Keys and values to organize and select objects.
managedFields []Object Which client manages which fields. For server-side apply.
name string Must be unique within a namespace. Cannot be changed.
namespace string The space within which the name must be unique. Empty means "default". Cannot be changed.
ownerReferences []OwnerReference Objects this one depends on. When all of them are gone, it is collected.
resourceVersion string An opaque value that tells when the object has changed.
uid string Unique in time and space. Set by the server.`,
  OwnerReference: `apiVersion string! API version of the owner.
blockOwnerDeletion boolean Whether the owner waits for this object when it is deleted in the foreground.
controller boolean Whether this owner is the managing controller.
kind string! Kind of the owner.
name string! Name of the owner.
uid string! UID of the owner.`,
  LabelSelector: `matchExpressions []LabelSelectorRequirement A list of requirements; all must be met.
matchLabels map[string]string Labels that must all be there with these values.`,
  LabelSelectorRequirement: `key string! The label key the selector applies to.
operator string! How the key relates to the values: In, NotIn, Exists or DoesNotExist.
values []string The values. Needed for In and NotIn, empty for the others.`,
  PodDNSConfig: `nameservers []string Name servers to ask, beside those that follow from dnsPolicy.
options []PodDNSConfigOption Options of the resolver. One given here takes the place of the usual one of the same name.
searches []string Domains to try for short names, beside the usual ones.`,
  PodDNSConfigOption: `name string Name of the option.
value string Its value, as a string.`,
  PodTemplateSpec: `metadata ObjectMeta Standard object's metadata.
spec PodSpec What the pods made from this template are to be.`,
  PodSpec: `activeDeadlineSeconds integer Seconds the pod may be active on its node before the system tries to end it.
affinity Affinity The pod's scheduling constraints.
automountServiceAccountToken boolean Whether a service account token is mounted by itself.
containers []Container! The containers of the pod. At least one. Cannot be added or removed later.
dnsConfig PodDNSConfig DNS settings of the pod, added to those that follow from dnsPolicy.
dnsPolicy string {ClusterFirst,ClusterFirstWithHostNet,Default,None} How names are resolved. Defaults to "ClusterFirst".
enableServiceLinks boolean Whether variables for the services of the namespace are put into the environment. Defaults to true.
ephemeralContainers []EphemeralContainer Containers added to a running pod for debugging. Only through the ephemeralcontainers subresource.
hostIPC boolean Use the host's ipc namespace. Defaults to false.
hostNetwork boolean Use the host's network. Defaults to false.
hostPID boolean Use the host's pid namespace. Defaults to false.
hostname string The hostname of the pod. Defaults to its name.
imagePullSecrets []LocalObjectReference Secrets in the same namespace to use when pulling the images.
initContainers []Container Containers run in order before the others start. Each must succeed.
nodeName string The node the pod is on. Set by the scheduler; when given, the scheduler is passed over.
nodeSelector map[string]string Labels a node must have for the pod to fit there.
preemptionPolicy string {Never,PreemptLowerPriority} Whether it may push out pods of lower priority. From its PriorityClass.
priority integer The priority value, found from priorityClassName.
priorityClassName string The name of the PriorityClass that says how important the pod is.
readinessGates []Object More conditions that must be true for the pod to be ready.
restartPolicy string {Always,Never,OnFailure} When containers are started again. Defaults to Always.
schedulerName string Which scheduler places the pod. Defaults to the default one.
schedulingGates []Object Names that must all be taken away before the pod is scheduled.
securityContext PodSecurityContext Security settings of the whole pod.
serviceAccount string Deprecated name of serviceAccountName.
serviceAccountName string The ServiceAccount the pod runs as.
setHostnameAsFQDN boolean Whether the pod's hostname is its full name.
shareProcessNamespace boolean Whether the containers see each other's processes. Defaults to false.
subdomain string Gives the pod a full name "<hostname>.<subdomain>.<namespace>.svc.<cluster domain>".
terminationGracePeriodSeconds integer Seconds between asking the processes to end and killing them. Defaults to 30.
tolerations []Toleration The taints the pod puts up with.
topologySpreadConstraints []TopologySpreadConstraint How the pods are to be spread across topology domains.
volumes []Volume Volumes that the containers may mount.`,
  LocalObjectReference: `name string Name of the referent.`,
  Container: `args []string Arguments to the entrypoint. The image's CMD is used when left out.
command []string The entrypoint, not run in a shell. The image's ENTRYPOINT is used when left out.
env []EnvVar Environment variables to set. Cannot be changed.
envFrom []EnvFromSource Sources whose keys all become environment variables.
image string Name of the container image.
imagePullPolicy string {Always,IfNotPresent,Never} When the image is pulled. Defaults to Always for the tag :latest, IfNotPresent otherwise.
lifecycle Lifecycle Actions to take when the container starts and before it ends.
livenessProbe Probe Asked again and again whether the container is alive. It is restarted when this fails.
name string! Name of the container, unique within the pod.
ports []ContainerPort Ports the container listens on. For information; leaving one out does not close it.
readinessProbe Probe Asked again and again whether the container can serve. It is taken out of service endpoints when this fails.
resizePolicy []Object What happens when the resources are resized.
resources ResourceRequirements The compute resources the container needs.
restartPolicy string Set to Always, it makes an init container a sidecar.
securityContext SecurityContext Security settings of the container. They win over those of the pod.
startupProbe Probe Says that the container has started. The other probes wait until it succeeds.
stdin boolean Whether a buffer for standard input is kept open. Defaults to false.
stdinOnce boolean Whether standard input is closed after the first client leaves.
terminationMessagePath string File whose text becomes the termination message. Defaults to /dev/termination-log.
terminationMessagePolicy string {FallbackToLogsOnError,File} Where the termination message comes from. Defaults to File.
tty boolean Whether a terminal is allocated. Needs stdin. Defaults to false.
volumeDevices []Object Block devices the container uses.
volumeMounts []VolumeMount Volumes to mount into the container's file system.
workingDir string The working directory. The image's own is used when left out.`,
  EnvVar: `name string! Name of the variable.
value string The value; $(NAME) stands for another variable. Defaults to "".
valueFrom EnvVarSource Where the value comes from, when not given itself.`,
  EnvVarSource: `configMapKeyRef KeySelector A key of a ConfigMap.
fieldRef ObjectFieldSelector A field of the pod, such as metadata.name or status.podIP.
fileKeyRef Object A key of an env file in a volume.
resourceFieldRef ResourceFieldSelector A resource of the container, such as limits.cpu.
secretKeyRef KeySelector A key of a Secret in the pod's namespace.`,
  KeySelector: `key string! The key to take.
name string Name of the referent.
optional boolean Whether it may be missing.`,
  ObjectFieldSelector: `apiVersion string Version of the schema the path is written for. Defaults to "v1".
fieldPath string! Path of the field to take.`,
  ResourceFieldSelector: `containerName string Needed for volumes, optional for variables.
divisor Quantity The format of the value. Defaults to "1".
resource string! The resource to take.`,
  EnvFromSource: `configMapRef SourceRef The ConfigMap to take from.
prefix string Text put before each name.
secretRef SourceRef The Secret to take from.`,
  SourceRef: `name string Name of the referent.
optional boolean Whether it may be missing.`,
  ContainerPort: `containerPort integer! Port number inside the pod, 1 to 65535.
hostIP string The host's address to bind the port to.
hostPort integer Port to expose on the host. Most containers do not need it.
name string A name that services can refer to. Unique within the pod.
protocol string {SCTP,TCP,UDP} Defaults to "TCP".`,
  ResourceRequirements: `claims []Object Claims for dynamic resources the container uses.
limits map[string]Quantity The most the container may use.
requests map[string]Quantity The least the container needs. The scheduler places the pod by it. Defaults to the limits.`,
  Probe: `exec ExecAction A command to run in the container. Exit status 0 is success.
failureThreshold integer Failures in a row until the probe counts as failed. Defaults to 3.
grpc GRPCAction A gRPC health check.
httpGet HTTPGetAction An HTTP GET request. A status from 200 to 399 is success.
initialDelaySeconds integer Seconds after the container has started before the probe begins.
periodSeconds integer How often the probe is run, in seconds. Defaults to 10.
successThreshold integer Successes in a row until the probe counts as succeeded. Defaults to 1.
tcpSocket TCPSocketAction A connection to a TCP port.
terminationGracePeriodSeconds integer Seconds the pod gets to end after a failed probe.
timeoutSeconds integer Seconds until the probe times out. Defaults to 1.`,
  ExecAction: `command []string The command line, not run in a shell.`,
  GRPCAction: `port integer! Port of the gRPC service.
service string Name of the service to put in the request.`,
  HTTPGetAction: `host string Host name to connect to. Defaults to the pod's IP.
httpHeaders []HTTPHeader Headers to set in the request.
path string Path to ask for.
port IntOrString! Number or name of the port.
scheme string {HTTP,HTTPS} Defaults to HTTP.`,
  HTTPHeader: `name string! The header's name.
value string! The header's value.`,
  TCPSocketAction: `host string Host name to connect to. Defaults to the pod's IP.
port IntOrString! Number or name of the port.`,
  Lifecycle: `postStart LifecycleHandler Called right after the container is made.
preStop LifecycleHandler Called before the container is ended.
stopSignal string The signal to end the container with.`,
  LifecycleHandler: `exec ExecAction A command to run in the container.
httpGet HTTPGetAction An HTTP GET request to make.
sleep SleepAction A time for the container to wait.
tcpSocket TCPSocketAction Deprecated. Not supported as a handler.`,
  SleepAction: `seconds integer! The seconds to wait.`,
  SecurityContext: `allowPrivilegeEscalation boolean Whether a process can gain more privileges than its parent.
appArmorProfile Object The AppArmor options.
capabilities Capabilities The capabilities to add and drop.
privileged boolean Run in privileged mode: in effect as root on the host. Defaults to false.
procMount string {Default,Unmasked} The kind of proc mount.
readOnlyRootFilesystem boolean Whether the root file system is read-only. Defaults to false.
runAsGroup integer The GID to run the entrypoint with.
runAsNonRoot boolean The container must run as a user other than root. The kubelet does not start it if it would run as UID 0.
runAsUser integer The UID to run the entrypoint with. Defaults to the user of the image.
seLinuxOptions Object The SELinux context.
seccompProfile SeccompProfile The seccomp options.
windowsOptions Object Settings for Windows containers.`,
  Capabilities: `add []string Capabilities to add.
drop []string Capabilities to drop.`,
  SeccompProfile: `localhostProfile string A profile in a file on the node. Only with type "Localhost".
type string! {Localhost,RuntimeDefault,Unconfined} Which kind of profile is used.`,
  PodSecurityContext: `appArmorProfile Object The AppArmor options.
fsGroup integer A group that owns the volumes and that all containers belong to.
fsGroupChangePolicy string {Always,OnRootMismatch} When the owner of the volumes is changed.
runAsGroup integer The GID to run the entrypoints with.
runAsNonRoot boolean The containers must run as a user other than root.
runAsUser integer The UID to run the entrypoints with.
seLinuxOptions Object The SELinux context.
seccompProfile SeccompProfile The seccomp options.
supplementalGroups []integer More groups of the first process.
sysctls []Object Namespaced sysctls of the pod.`,
  VolumeMount: `mountPath string! Path in the container to mount the volume at.
mountPropagation string {Bidirectional,HostToContainer,None} How mounts spread between host and container.
name string! Name of a volume of the pod.
readOnly boolean Mounted read-only. Defaults to false.
recursiveReadOnly string Whether mounts below are read-only too.
subPath string Path within the volume to mount. Defaults to its root.
subPathExpr string The same with $(VARIABLES).`,
  Volume: `configMap ConfigMapVolumeSource A ConfigMap, whose keys become files.
csi Object Storage handled by a CSI driver, made with the pod.
downwardAPI DownwardAPIVolumeSource Fields of the pod as files.
emptyDir EmptyDirVolumeSource A directory that is there as long as the pod.
ephemeral EphemeralVolumeSource A volume made with the pod by a claim template, and deleted with it.
hostPath HostPathVolumeSource A file or directory of the node. Most pods do not need it.
image Object An image mounted as a volume.
name string! Name of the volume, unique within the pod.
nfs NFSVolumeSource A directory of an NFS server.
persistentVolumeClaim PersistentVolumeClaimVolumeSource A claim in the same namespace.
projected ProjectedVolumeSource Several sources in one directory.
secret SecretVolumeSource A Secret, whose keys become files.`,
  ConfigMapVolumeSource: `defaultMode integer Mode bits of the files. Defaults to 0644.
items []KeyToPath Only these keys, with their paths.
name string Name of the referent.
optional boolean Whether it may be missing.`,
  SecretVolumeSource: `defaultMode integer Mode bits of the files. Defaults to 0644.
items []KeyToPath Only these keys, with their paths.
optional boolean Whether it may be missing.
secretName string Name of the Secret in the pod's namespace.`,
  KeyToPath: `key string! The key to project.
mode integer Mode bits of this file.
path string! Relative path of the file.`,
  DownwardAPIVolumeSource: `defaultMode integer Mode bits of the files. Defaults to 0644.
items []Object The files and the fields in them.`,
  EmptyDirVolumeSource: `medium string "" for the node's disk, Memory for a tmpfs.
sizeLimit Quantity The most it may hold.`,
  EphemeralVolumeSource: `volumeClaimTemplate PersistentVolumeClaimTemplate The claim to make for the pod.`,
  PersistentVolumeClaimTemplate: `metadata ObjectMeta Labels and annotations for the claim.
spec PersistentVolumeClaimSpec! What the claim asks for.`,
  HostPathVolumeSource: `path string! Path on the node.
type string {BlockDevice,CharDevice,Directory,DirectoryOrCreate,File,FileOrCreate,Socket} What must be there. Defaults to "".`,
  NFSVolumeSource: `path string! Path exported by the server.
readOnly boolean Mounted read-only. Defaults to false.
server string! Host name or address of the server.`,
  PersistentVolumeClaimVolumeSource: `claimName string! Name of a claim in the pod's namespace.
readOnly boolean Mounted read-only. Defaults to false.`,
  ProjectedVolumeSource: `defaultMode integer Mode bits of the files. Defaults to 0644.
sources []Object The sources: configMap, secret, downwardAPI, serviceAccountToken.`,
  EphemeralContainer: `args []string Arguments to the entrypoint.
command []string The entrypoint, not run in a shell.
env []EnvVar Environment variables to set.
image string Name of the container image.
name string! Name of the container, unique among all of the pod.
securityContext SecurityContext Security settings of the container.
stdin boolean Whether a buffer for standard input is kept open.
targetContainerName string The container whose processes it sees.
tty boolean Whether a terminal is allocated.`,
  Toleration: `effect string {NoExecute,NoSchedule,PreferNoSchedule} The effect of the taint. Empty means all.
key string The key of the taint. Empty, with operator Exists, means all.
operator string {Equal,Exists} How the key relates to the value. Defaults to Equal.
tolerationSeconds integer How long a NoExecute taint is put up with. Forever when left out.
value string The value of the taint.`,
  Affinity: `nodeAffinity NodeAffinity Rules about the nodes.
podAffinity PodAffinity Rules to be near certain pods.
podAntiAffinity PodAntiAffinity Rules to be away from certain pods.`,
  NodeAffinity: `preferredDuringSchedulingIgnoredDuringExecution []PreferredSchedulingTerm Nodes to be preferred, with weights.
requiredDuringSchedulingIgnoredDuringExecution NodeSelector What a node must meet.`,
  PreferredSchedulingTerm: `preference NodeSelectorTerm! A term that nodes are matched against.
weight integer! 1 to 100.`,
  NodeSelector: `nodeSelectorTerms []NodeSelectorTerm! The terms. One of them is enough.`,
  NodeSelectorTerm: `matchExpressions []NodeSelectorRequirement Requirements by labels.
matchFields []NodeSelectorRequirement Requirements by fields.`,
  NodeSelectorRequirement: `key string! The label key.
operator string! {DoesNotExist,Exists,Gt,In,Lt,NotIn} How the key relates to the values.
values []string The values.`,
  PodAffinity: `preferredDuringSchedulingIgnoredDuringExecution []WeightedPodAffinityTerm Places to be preferred, with weights.
requiredDuringSchedulingIgnoredDuringExecution []PodAffinityTerm What a place must meet.`,
  PodAntiAffinity: `preferredDuringSchedulingIgnoredDuringExecution []WeightedPodAffinityTerm Places to be avoided if possible, with weights.
requiredDuringSchedulingIgnoredDuringExecution []PodAffinityTerm What must not be there.`,
  WeightedPodAffinityTerm: `podAffinityTerm PodAffinityTerm! The term.
weight integer! 1 to 100.`,
  PodAffinityTerm: `labelSelector LabelSelector The pods it is about.
matchLabelKeys []string Pod label keys whose values are added to the selector.
mismatchLabelKeys []string Pod label keys whose values must differ.
namespaceSelector LabelSelector The namespaces it is about, by label.
namespaces []string The namespaces it is about, by name.
topologyKey string! The node label that says what counts as the same place.`,
  TopologySpreadConstraint: `labelSelector LabelSelector The pods that are counted.
matchLabelKeys []string Pod label keys whose values are added to the selector.
maxSkew integer! How uneven the spread may be.
minDomains integer The least number of domains.
nodeAffinityPolicy string {Honor,Ignore} Whether node affinity is regarded when counting.
nodeTaintsPolicy string {Honor,Ignore} Whether taints are regarded when counting.
topologyKey string! The node label that makes the domains.
whenUnsatisfiable string! {DoNotSchedule,ScheduleAnyway} What to do with a pod that does not meet the constraint.`,
  PodStatus: `conditions []Condition The conditions of the pod.
containerStatuses []Object The state of each container.
hostIP string Address of the node.
phase string {Failed,Pending,Running,Succeeded,Unknown} Where the pod is in its lifecycle.
podIP string Address of the pod.
qosClass string {BestEffort,Burstable,Guaranteed} The quality of service, from the resources.
startTime string When the kubelet took note of the pod.`,
  Condition: `lastTransitionTime string When the status last changed.
message string Words for people.
reason string One word for programs.
status string! True, False or Unknown.
type string! Type of the condition.`,
  Pod: `# Pod is a collection of containers that run together on one node.
spec PodSpec What the pod is to be.
status PodStatus The most recently seen state of the pod.`,
  Deployment: `# Deployment brings about updates of Pods and ReplicaSets as declared.
spec DeploymentSpec What the Deployment is to do.
status DeploymentStatus The most recently seen state of the Deployment.`,
  DeploymentSpec: `minReadySeconds integer Seconds a new pod must be ready, without a crash, to count as available. Defaults to 0.
paused boolean Whether the Deployment is paused.
progressDeadlineSeconds integer Seconds without progress until the Deployment counts as failed. Defaults to 600.
replicas integer Number of desired pods. Defaults to 1.
revisionHistoryLimit integer How many old ReplicaSets are kept to roll back to. Defaults to 10.
selector LabelSelector! Which pods belong to it. Must match the labels of the template. Cannot be changed.
strategy DeploymentStrategy How old pods are replaced by new ones.
template PodTemplateSpec! The pods that will be made.`,
  DeploymentStrategy: `rollingUpdate RollingUpdateDeployment Settings of a rolling update. Only with type RollingUpdate.
type string {Recreate,RollingUpdate} Defaults to RollingUpdate.`,
  RollingUpdateDeployment: `maxSurge IntOrString How many pods more than desired there may be, as a number or a percentage. Defaults to 25%.
maxUnavailable IntOrString How many pods may be unavailable during the update. Defaults to 25%.`,
  DeploymentStatus: `availableReplicas integer Pods ready for at least minReadySeconds.
conditions []Condition The latest observations of the state.
observedGeneration integer The generation the controller has seen.
readyReplicas integer Pods that are ready.
replicas integer All pods of the Deployment that have not ended.
unavailableReplicas integer Pods still missing.
updatedReplicas integer Pods made from the present template.`,
  ReplicaSet: `# ReplicaSet makes sure that a given number of pods runs at any time.
spec ReplicaSetSpec What the ReplicaSet is to do.
status Object The most recently seen state.`,
  ReplicaSetSpec: `minReadySeconds integer Seconds a new pod must be ready to count as available. Defaults to 0.
replicas integer Number of desired pods. Defaults to 1.
selector LabelSelector! Which pods are counted. Must match the labels of the template.
template PodTemplateSpec The pods that will be made when there are too few.`,
  StatefulSet: `# StatefulSet manages pods with identities that stay: a stable name on the network and stable storage.
spec StatefulSetSpec The identities the pods are to have.
status Object The most recently seen state.`,
  StatefulSetSpec: `minReadySeconds integer Seconds a new pod must be ready to count as available. Defaults to 0.
ordinals StatefulSetOrdinals How the pods are numbered.
persistentVolumeClaimRetentionPolicy Object What becomes of the claims when the set is deleted or scaled down.
podManagementPolicy string {OrderedReady,Parallel} Whether pods are made one after another. Defaults to OrderedReady.
replicas integer Number of desired pods. Defaults to 1.
revisionHistoryLimit integer How many revisions are kept. Defaults to 10.
selector LabelSelector! Which pods are counted. Must match the labels of the template.
serviceName string The headless service that gives the pods their names.
template PodTemplateSpec! The pods that will be made. Each is called <name>-<number>.
updateStrategy StatefulSetUpdateStrategy How pods are updated when the template changes.
volumeClaimTemplates []PersistentVolumeClaim Claims made for each pod. They stay when the pod goes.`,
  StatefulSetOrdinals: `start integer The number of the first pod. Defaults to 0.`,
  StatefulSetUpdateStrategy: `rollingUpdate RollingUpdateStatefulSet Settings of a rolling update.
type string {OnDelete,RollingUpdate} Defaults to RollingUpdate.`,
  RollingUpdateStatefulSet: `maxUnavailable IntOrString How many pods may be unavailable during the update. Defaults to 1.
partition integer Pods with a number from here on are updated. Defaults to 0.`,
  DaemonSet: `# DaemonSet keeps a copy of a pod on every node, or on chosen ones.
spec DaemonSetSpec What the daemon set is to do.
status Object The most recently seen state.`,
  DaemonSetSpec: `minReadySeconds integer Seconds a new pod must be ready to count as available. Defaults to 0.
revisionHistoryLimit integer How many revisions are kept. Defaults to 10.
selector LabelSelector! Which pods are counted. Must match the labels of the template.
template PodTemplateSpec! The pod that will be made on each node.
updateStrategy DaemonSetUpdateStrategy How pods are updated when the template changes.`,
  DaemonSetUpdateStrategy: `rollingUpdate RollingUpdateDaemonSet Settings of a rolling update.
type string {OnDelete,RollingUpdate} Defaults to RollingUpdate.`,
  RollingUpdateDaemonSet: `maxSurge IntOrString How many nodes may have an old and a new pod at once. Defaults to 0.
maxUnavailable IntOrString How many pods may be unavailable during the update. Defaults to 1.`,
  Job: `# Job runs pods until enough of them have succeeded.
spec JobSpec What the job is to do.
status Object The present state of the job.`,
  JobSpec: `activeDeadlineSeconds integer Seconds the job may be active before the system tries to end it.
backoffLimit integer How often it is tried again before the job counts as failed. Defaults to 6.
backoffLimitPerIndex integer The same for each index of an Indexed job.
completionMode string {Indexed,NonIndexed} How completions are counted. Defaults to NonIndexed.
completions integer How many pods must succeed.
managedBy string The controller that manages the job.
manualSelector boolean Whether the labels and the selector are given by hand.
maxFailedIndexes integer How many indexes may fail.
parallelism integer The most pods that run at the same time.
podFailurePolicy Object What is done about failed pods, by exit code or condition.
podReplacementPolicy string {Failed,TerminatingOrFailed} When a replacement pod is made.
selector LabelSelector Which pods are counted. Normally set by the system.
successPolicy Object When the job counts as succeeded.
suspend boolean Whether pods are not to be made for now. Defaults to false.
template PodTemplateSpec! The pod to run. Its restartPolicy must be Never or OnFailure.
ttlSecondsAfterFinished integer Seconds after its end until the job is deleted by itself.`,
  CronJob: `# CronJob makes jobs at the times of a schedule.
spec CronJobSpec What the cron job is to do, with the schedule.
status Object The present state of the cron job.`,
  CronJobSpec: `concurrencyPolicy string {Allow,Forbid,Replace} What to do when the last job still runs. Defaults to Allow.
failedJobsHistoryLimit integer How many failed jobs are kept. Defaults to 1.
jobTemplate JobTemplateSpec! The job that will be made.
schedule string! The schedule in cron format.
startingDeadlineSeconds integer Seconds a job may start late.
successfulJobsHistoryLimit integer How many finished jobs are kept. Defaults to 3.
suspend boolean Whether no more jobs are to be made. Defaults to false.
timeZone string Name of the time zone of the schedule. Defaults to that of the controller manager.`,
  JobTemplateSpec: `metadata ObjectMeta Metadata of the jobs.
spec JobSpec What the jobs are to do.`,
  HorizontalPodAutoscaler: `# HorizontalPodAutoscaler changes the number of replicas by what is measured.
spec HorizontalPodAutoscalerSpec How the autoscaler behaves.
status Object What the autoscaler sees now.`,
  HorizontalPodAutoscalerSpec: `behavior Object How fast it scales up and down.
maxReplicas integer! The most replicas.
metrics []MetricSpec What the number of replicas is worked out from. The largest result wins.
minReplicas integer The least replicas. Defaults to 1.
scaleTargetRef CrossVersionObjectReference! What is scaled.`,
  CrossVersionObjectReference: `apiVersion string API version of the referent.
kind string! Kind of the referent.
name string! Name of the referent.`,
  MetricSpec: `containerResource Object A resource of one container in each pod.
external Object A metric from outside the cluster.
object Object A metric that describes an object.
pods Object A metric of each pod.
resource ResourceMetricSource A resource of the pods, such as cpu, compared with the requests.
type string! ContainerResource, External, Object, Pods or Resource.`,
  ResourceMetricSource: `name string! Name of the resource.
target MetricTarget! The target value.`,
  MetricTarget: `averageUtilization integer The average, in percent of the requests.
averageValue Quantity The average over all pods.
type string! Utilization, Value or AverageValue.
value Quantity The value itself.`,
  PodDisruptionBudget: `# PodDisruptionBudget sets how many pods may be missing when they are evicted on purpose.
spec PodDisruptionBudgetSpec What the budget asks for.
status Object The most recently seen state.`,
  PodDisruptionBudgetSpec: `maxUnavailable IntOrString How many pods may be unavailable after an eviction.
minAvailable IntOrString How many pods must still be available after an eviction.
selector LabelSelector The pods it is about.
unhealthyPodEvictionPolicy string {AlwaysAllow,IfHealthyBudget} When pods that are not ready may be evicted.`,
  PriorityClass: `# PriorityClass gives a name to a priority.
description string When to use this class.
globalDefault boolean Whether it is used for pods that name no class. Only one may be.
preemptionPolicy string {Never,PreemptLowerPriority} Whether its pods may push others out. Defaults to PreemptLowerPriority.
value integer! The priority. Higher is more important.`,
  ResourceQuota: `# ResourceQuota limits what a namespace may use in all.
spec ResourceQuotaSpec The desired quota.
status Object What is enforced and used.`,
  ResourceQuotaSpec: `hard map[string]Quantity The limits, by resource.
scopeSelector Object More conditions on what is counted.
scopes []string Conditions on what is counted.`,
  LimitRange: `# LimitRange sets limits and defaults for each pod, container or claim of a namespace.
spec LimitRangeSpec The limits.`,
  LimitRangeSpec: `limits []LimitRangeItem! The limits that are enforced.`,
  LimitRangeItem: `default map[string]Quantity Limits for containers that name none.
defaultRequest map[string]Quantity Requests for containers that name none.
max map[string]Quantity The most of each resource.
maxLimitRequestRatio map[string]Quantity How many times the request the limit may be.
min map[string]Quantity The least of each resource.
type string! Container, Pod or PersistentVolumeClaim.`,
  Service: `# Service is a stable name and address in front of a set of pods.
spec ServiceSpec How the service behaves.
status Object The most recently seen state.`,
  ServiceSpec: `allocateLoadBalancerNodePorts boolean Whether node ports are given to a LoadBalancer service.
clusterIP string The address of the service. "None" makes it headless. Cannot be changed.
clusterIPs []string The addresses of the service.
externalIPs []string Addresses for which the nodes take traffic too.
externalName string The outside name that is returned as a CNAME. Only with type ExternalName.
externalTrafficPolicy string {Cluster,Local} Which nodes pass on traffic from outside.
healthCheckNodePort integer Port for the health check with externalTrafficPolicy Local.
internalTrafficPolicy string {Cluster,Local} Which endpoints traffic from inside goes to.
ipFamilies []string IPv4 and IPv6, in order.
ipFamilyPolicy string {PreferDualStack,RequireDualStack,SingleStack} Whether both families are asked for.
loadBalancerClass string The load balancer implementation.
loadBalancerIP string Deprecated.
loadBalancerSourceRanges []string Client addresses that are let through.
ports []ServicePort The ports the service opens.
publishNotReadyAddresses boolean Whether pods that are not ready are published too.
selector map[string]string Labels of the pods that traffic goes to. Without one, endpoints are managed by hand.
sessionAffinity string {ClientIP,None} Whether a client stays with its pod. Defaults to None.
sessionAffinityConfig Object Settings of the session affinity.
trafficDistribution string A preference for how traffic is spread.
type string {ClusterIP,ExternalName,LoadBalancer,NodePort} How the service is reached. Defaults to ClusterIP.`,
  ServicePort: `appProtocol string The application protocol.
name string Name of the port. Needed when there are several.
nodePort integer Port on every node, for NodePort and LoadBalancer. Given by the system when left out.
port integer! The port the service opens.
protocol string {SCTP,TCP,UDP} Defaults to TCP.
targetPort IntOrString Number or name of the port on the pods. Defaults to port.`,
  EndpointSlice: `# EndpointSlice holds a part of the endpoints behind a service.
addressType string! {FQDN,IPv4,IPv6} The kind of addresses in this slice.
endpoints []Endpoint! The endpoints.
ports []Object The ports of each endpoint.`,
  Endpoint: `addresses []string! The addresses of the endpoint.
conditions Object Whether it is ready, serving, terminating.
hints Object For which zones it is meant.
hostname string The hostname of the endpoint.
nodeName string The node it is on.
targetRef Object The object it stands for.
zone string The zone it is in.`,
  ConfigMap: `# ConfigMap holds settings for pods to read.
binaryData map[string]string Data that is not text, as base64.
data map[string]string The settings. Each key is made of letters, digits, '-', '_' and '.'.
immutable boolean Whether the data cannot be changed any more.`,
  Secret: `# Secret holds secret data of a certain type. Its values come to less than 1 MiB.
data map[string]string The secret data, each value encoded as base64.
immutable boolean Whether the data cannot be changed any more.
stringData map[string]string The same as plain text. Only for writing; never shown.
type string The kind of data, for programs. Defaults to Opaque.`,
  Namespace: `# Namespace is a scope for names.
spec NamespaceSpec How the namespace behaves.
status Object The present state.`,
  NamespaceSpec: `finalizers []string Must be empty before the namespace is really removed.`,
  Node: `# Node is a worker machine of the cluster.
spec NodeSpec How the node behaves.
status NodeStatus The most recently seen state of the node.`,
  NodeSpec: `podCIDR string The range of the pods' addresses on this node.
podCIDRs []string The ranges, one for each family.
providerID string The node's name at the cloud provider.
taints []Taint The taints of the node.
unschedulable boolean Whether new pods are kept away (kubectl cordon).`,
  Taint: `effect string! {NoExecute,NoSchedule,PreferNoSchedule} What happens to pods that do not tolerate the taint.
key string! The key of the taint.
timeAdded string When the taint was added.
value string The value of the taint.`,
  NodeStatus: `addresses []Object The addresses of the node.
allocatable map[string]Quantity What is left for pods.
capacity map[string]Quantity All that the node has.
conditions []Condition The conditions of the node, such as Ready.
images []Object The images on the node.
nodeInfo Object Versions and names of the node's system.`,
  Event: `# Event tells of something that happened in the cluster.
count integer How often it happened.
firstTimestamp string When it was first recorded.
involvedObject Object! What it is about.
lastTimestamp string When it was last recorded.
message string Words for people.
reason string One word for programs.
source Object Who reported it.
type string Normal or Warning.`,
  ServiceAccount: `# ServiceAccount is a name for the programs that run in pods.
automountServiceAccountToken boolean Whether pods with this account get its token mounted.
imagePullSecrets []LocalObjectReference Secrets for pulling images.
secrets []Object Secrets that pods with this account may use.`,
  Role: `# Role holds rules for one namespace, which a RoleBinding can point to.
rules []PolicyRule The rules of the role.`,
  ClusterRole: `# ClusterRole holds rules for the whole cluster, which a RoleBinding or a ClusterRoleBinding can point to.
aggregationRule AggregationRule How the rules are put together from other roles. They cannot be written by hand then.
rules []PolicyRule The rules of the role.`,
  AggregationRule: `clusterRoleSelectors []LabelSelector Which ClusterRoles the rules are taken from.`,
  PolicyRule: `apiGroups []string Groups of the resources. "" is the core group, "*" all.
nonResourceURLs []string Paths that are no resources. Only in a ClusterRole.
resourceNames []string Only objects with these names. Empty means all.
resources []string The resources. "*" is all, "pods/log" a subresource.
verbs []string! What may be done, such as get, list, watch, create. "*" is all.`,
  RoleBinding: `# RoleBinding gives the rules of a role to subjects within its namespace.
roleRef RoleRef! The Role in the same namespace, or the ClusterRole. Cannot be changed.
subjects []Subject Who gets the rules.`,
  ClusterRoleBinding: `# ClusterRoleBinding gives the rules of a ClusterRole to subjects in the whole cluster.
roleRef RoleRef! The ClusterRole. Cannot be changed.
subjects []Subject Who gets the rules.`,
  RoleRef: `apiGroup string! The group of the referent.
kind string! The kind of the referent.
name string! The name of the referent.`,
  Subject: `apiGroup string The group of the subject. "" for service accounts.
kind string! User, Group or ServiceAccount.
name string! Name of the subject.
namespace string Its namespace, for service accounts.`,
  CertificateSigningRequest: `# CertificateSigningRequest asks for a certificate, to be approved and then signed.
spec CertificateSigningRequestSpec! The request. Cannot be changed.
status Object Whether it was approved or denied, and the certificate.`,
  CertificateSigningRequestSpec: `expirationSeconds integer How long the certificate is to be valid. At least 600.
extra map[string][]string More about the user who made the request. Set by the server.
groups []string The groups of the user who made the request. Set by the server.
request string! The x509 request as PEM, encoded as base64.
signerName string! Who is to sign, such as kubernetes.io/kube-apiserver-client.
uid string The uid of the user who made the request. Set by the server.
usages []string What the key is for, such as "client auth".
username string The user who made the request. Set by the server.`,
  PersistentVolume: `# PersistentVolume is a piece of storage of the cluster, made by an administrator or by a storage class.
spec PersistentVolumeSpec What the volume is.
status Object The present state.`,
  PersistentVolumeSpec: `accessModes []string The ways it can be mounted: ReadWriteOnce, ReadOnlyMany, ReadWriteMany, ReadWriteOncePod.
capacity map[string]Quantity How large it is.
claimRef Object The claim it is bound to.
csi Object Storage handled by a CSI driver.
hostPath HostPathVolumeSource A directory of the node. For tests only.
local LocalVolumeSource A disk or directory of one node.
mountOptions []string Options for mounting.
nfs NFSVolumeSource A directory of an NFS server.
nodeAffinity VolumeNodeAffinity From which nodes it can be reached.
persistentVolumeReclaimPolicy string {Delete,Recycle,Retain} What happens to it when its claim is gone.
storageClassName string The class it belongs to.
volumeAttributesClassName string The class of its attributes.
volumeMode string {Block,Filesystem} Defaults to Filesystem.`,
  LocalVolumeSource: `fsType string The file system to use.
path string! Path on the node.`,
  VolumeNodeAffinity: `required NodeSelector What a node must meet.`,
  PersistentVolumeClaim: `# PersistentVolumeClaim is a user's request for a volume.
metadata ObjectMeta Standard object's metadata.
spec PersistentVolumeClaimSpec What is asked for.
status Object The present state.`,
  PersistentVolumeClaimSpec: `accessModes []string The ways the volume must be mountable.
dataSource Object A snapshot or a claim to fill the volume from.
dataSourceRef Object The same, for any kind of source.
resources VolumeResourceRequirements The least the volume must have.
selector LabelSelector Which volumes come into question.
storageClassName string The class asked for. "" means none; the default one is used when left out.
volumeAttributesClassName string The class of attributes asked for.
volumeMode string {Block,Filesystem} Defaults to Filesystem.
volumeName string The volume it is bound to.`,
  VolumeResourceRequirements: `limits map[string]Quantity The most that is wanted.
requests map[string]Quantity The least that is needed, as storage: 1Gi.`,
  StorageClass: `# StorageClass describes a kind of storage and who makes its volumes.
allowVolumeExpansion boolean Whether claims may ask for more later.
allowedTopologies []Object Where volumes may be made.
mountOptions []string Options for mounting its volumes.
parameters map[string]string Settings for the provisioner.
provisioner string! Who makes the volumes.
reclaimPolicy string {Delete,Recycle,Retain} What happens to its volumes when their claims are gone. Defaults to Delete.
volumeBindingMode string {Immediate,WaitForFirstConsumer} When volumes are made and bound. Defaults to Immediate.`,
  Ingress: `# Ingress is a set of rules that lead HTTP requests from outside to services.
spec IngressSpec What the Ingress is to do.
status Object The present state.`,
  IngressSpec: `defaultBackend IngressBackend Where requests go that no rule fits.
ingressClassName string The IngressClass whose controller is to handle it.
rules []IngressRule The rules by host.
tls []IngressTLS Certificates for hosts.`,
  IngressRule: `host string The host name, or one with a wildcard. All hosts when left out.
http HTTPIngressRuleValue The paths and where they lead.`,
  HTTPIngressRuleValue: `paths []HTTPIngressPath! The paths and where they lead.`,
  HTTPIngressPath: `backend IngressBackend! Where the requests go.
path string The path that is compared. Begins with '/'.
pathType string! {Exact,ImplementationSpecific,Prefix} How the path is compared.`,
  IngressBackend: `resource Object Another object of the namespace instead of a service.
service IngressServiceBackend A service of the namespace.`,
  IngressServiceBackend: `name string! Name of the service.
port ServiceBackendPort The port of the service.`,
  ServiceBackendPort: `name string Name of the port.
number integer Number of the port.`,
  IngressTLS: `hosts []string The hosts in the certificate.
secretName string The Secret with the certificate and its key.`,
  IngressClass: `# IngressClass names a controller for Ingresses.
spec IngressClassSpec The controller and its settings.`,
  IngressClassSpec: `controller string The name of the controller.
parameters Object More settings.`,
  NetworkPolicy: `# NetworkPolicy says what traffic is let through for a set of pods.
spec NetworkPolicySpec What the policy is to do.`,
  NetworkPolicySpec: `egress []NetworkPolicyEgressRule What the pods may reach. Nothing when the list is empty and Egress is in policyTypes.
ingress []NetworkPolicyIngressRule What may reach the pods. Nothing when the list is empty.
podSelector LabelSelector The pods it applies to. {} is all of the namespace.
policyTypes []string Ingress, Egress or both.`,
  NetworkPolicyIngressRule: `from []NetworkPolicyPeer Who may connect. Anyone when left out.
ports []NetworkPolicyPort The ports that are open. All when left out.`,
  NetworkPolicyEgressRule: `ports []NetworkPolicyPort The ports that may be reached. All when left out.
to []NetworkPolicyPeer Who may be reached. Anyone when left out.`,
  NetworkPolicyPeer: `ipBlock IPBlock A range of addresses.
namespaceSelector LabelSelector Namespaces by label. Together with podSelector: pods in them.
podSelector LabelSelector Pods by label.`,
  IPBlock: `cidr string! The range, such as 192.168.1.0/24.
except []string Ranges within it that are left out.`,
  NetworkPolicyPort: `endPort integer The last port of a range that begins with port.
port IntOrString Number or name of the port.
protocol string {SCTP,TCP,UDP} Defaults to TCP.`,
  GatewayClass: `# GatewayClass names a controller for Gateways.
spec GatewayClassSpec! The controller and its settings.
status Object The present state.`,
  GatewayClassSpec: `controllerName string! The name of the controller, such as example.com/controller.
description string Words for people.
parametersRef Object More settings.`,
  Gateway: `# Gateway is a place where traffic comes in, with its listeners.
spec GatewaySpec! What the Gateway is to be.
status Object The present state.`,
  GatewaySpec: `addresses []Object Addresses asked for.
gatewayClassName string! The GatewayClass to use.
infrastructure Object Labels and annotations for what is made for it.
listeners []Listener! The ports and protocols it listens on.`,
  Listener: `allowedRoutes Object Which routes may attach to it.
hostname string The host name it is for. All when left out.
name string! Name of the listener, unique within the Gateway.
port integer! The port.
protocol string! HTTP, HTTPS, TLS, TCP or UDP.
tls Object Certificates and how TLS is ended.`,
  HTTPRoute: `# HTTPRoute leads HTTP requests from a Gateway to services.
spec HTTPRouteSpec! What the route is to do.
status Object The present state, by parent.`,
  HTTPRouteSpec: `hostnames []string Host names that are compared with the Host header.
parentRefs []ParentReference The Gateways it wants to be attached to.
rules []HTTPRouteRule The rules.`,
  ParentReference: `group string Defaults to gateway.networking.k8s.io.
kind string Defaults to Gateway.
name string! Name of the referent.
namespace string Its namespace. The route's own when left out.
port integer The port of the parent.
sectionName string Name of a listener.`,
  HTTPRouteRule: `backendRefs []HTTPBackendRef Where the requests go, with weights.
filters []Object Changes to the requests: headers, redirects, rewrites.
matches []HTTPRouteMatch What requests it is for: path, headers, method.
name string Name of the rule.
timeouts Object Time limits.`,
  HTTPBackendRef: `filters []Object Changes for this backend only.
group string Defaults to "".
kind string Defaults to Service.
name string! Name of the referent.
namespace string Its namespace. The route's own when left out.
port integer The port of the service.
weight integer Its share of the requests. Defaults to 1.`,
  HTTPRouteMatch: `headers []Object Headers that must fit.
method string The HTTP method.
path Object The path: type Exact, PathPrefix or RegularExpression, and value.
queryParams []Object Query parameters that must fit.`,
  CustomResourceDefinition: `# CustomResourceDefinition brings a new kind of object into the API server.
spec CustomResourceDefinitionSpec! How the new kind looks.
status Object The present state.`,
  CustomResourceDefinitionSpec: `conversion Object How objects are changed from one version to another.
group string! The API group of the new kind. The name must be <plural>.<group>.
names CustomResourceDefinitionNames! The names of the new kind.
preserveUnknownFields boolean Deprecated. Must be false.
scope string! Namespaced or Cluster.
versions []CustomResourceDefinitionVersion! The versions, with a schema for each.`,
  CustomResourceDefinitionNames: `categories []string Groups it is listed with, such as all.
kind string! The kind, in CamelCase and singular.
listKind string The kind of a list. Defaults to <kind>List.
plural string! The plural, in lower case, as in the URL.
shortNames []string Short names for kubectl.
singular string The singular, in lower case. Defaults to the kind.`,
  CustomResourceDefinitionVersion: `additionalPrinterColumns []CustomResourceColumnDefinition More columns for kubectl get.
deprecated boolean Whether this version is on its way out.
deprecationWarning string The words of the warning then.
name string! Name of the version, such as v1 or v1beta1.
schema CustomResourceValidation The schema that objects are checked against.
selectableFields []Object Fields that can be used in field selectors.
served boolean! Whether this version is offered.
storage boolean! Whether objects are kept in this version. Exactly one must be.
subresources Object The status and scale subresources.`,
  CustomResourceValidation: `openAPIV3Schema Object The schema in OpenAPI v3.`,
  CustomResourceColumnDefinition: `description string Words for people.
format string The format of the type.
jsonPath string! Where the value is, such as .spec.replicas.
name string! The title of the column.
priority integer Above 0: only shown with -o wide.
type string! The type: string, integer, date and so on.`,
  ControllerRevision: `# ControllerRevision keeps a past state of a StatefulSet or a DaemonSet, to go back to.
data Object The state.
revision integer! The number of the revision.`,
  CSIDriver: `# CSIDriver tells what a storage driver on this cluster can do.
spec CSIDriverSpec! What the driver can do.`,
  CSIDriverSpec: `attachRequired boolean Whether volumes must be attached before they are mounted.
fsGroupPolicy string Whether the owner of a volume may be changed.
podInfoOnMount boolean Whether the driver is told about the pod.
requiresRepublish boolean Whether the driver is called again and again for mounted volumes.
seLinuxMount boolean Whether volumes may be mounted with a SELinux context.
storageCapacity boolean Whether the driver tells how much room there is.
tokenRequests []Object Tokens of the pod's service account that the driver needs.
volumeLifecycleModes []string Persistent, Ephemeral or both.`,
  VolumeAttachment: `# VolumeAttachment says that a volume is to be attached to a node.
spec VolumeAttachmentSpec! The volume and the node.
status Object Whether it is attached.`,
  VolumeAttachmentSpec: `attacher string! The driver that is to do it.
nodeName string! The node.
source Object! The volume.`,
  APIService: `# APIService tells the API server who answers for one version of an API group: itself (Local), or a service in the cluster.
spec APIServiceSpec Which group and version, and who answers.`,
  APIServiceSpec: `caBundle string The certificate authority that the service's certificate is checked with.
group string The API group.
groupPriorityMinimum integer! The place of the group among the others.
insecureSkipTLSVerify boolean Whether the service's certificate is not checked.
service Object The service that answers. None: the API server itself.
version string The version, as v1.
versionPriority integer! The place of the version within its group.`,
  Lease: `# Lease is used by programs to agree on who leads, and by kubelets to say that they are alive.
spec LeaseSpec Who holds it and until when.`,
  LeaseSpec: `acquireTime string When it was taken.
holderIdentity string Who holds it.
leaseDurationSeconds integer How long others must wait before they take it.
leaseTransitions integer How often it changed hands.
renewTime string When it was last renewed.`,
};
interface Field { name: string; type: string; must: boolean; choice?: string; text: string }
interface Type { text: string; fields: Field[] }
const COMMON = 'apiVersion string The version of the schema this object is written in.\nkind string The kind of object. Cannot be changed. In CamelCase.\nmetadata ObjectMeta Standard object\'s metadata.\n';
const fold = (type: string) => type.replace(/^(\[\]|map\[string\])+/, '');
const typeOf = (name: string): Type | undefined => {
  const doc = DOCS[name];
  if (!doc) return undefined;
  const top = /^# (.*)\n/.exec(doc), body = (top ? COMMON + doc.slice(top[0].length) : doc).split('\n'), fields = body.map(line => { const m = /^(\S+) ([^\s!]+)(!?)(?: \{([^}]*)\})? (.*)$/.exec(line)!; return { name: m[1], type: m[2], must: !!m[3], choice: m[4], text: m[5] }; });
  return { text: top?.[1] ?? '', fields: [...new Map(fields.map(f => [f.name, f])).values()].sort((a, b) => a.name < b.name ? -1 : 1) };
};
// The types of a type's fields, read once.
const kept = new Map<string, Map<string, string>>();
const typesIn = (name: string) => { let got = kept.get(name); if (!got) kept.set(name, got = new Map(typeOf(name)?.fields.map(f => [f.name, f.type]))); return got; };
// What stands in a manifest where the server's reader wants another type. In the order of the names, as kubectl sends them.
const LONG = new Set('terminationGracePeriodSeconds activeDeadlineSeconds tolerationSeconds runAsUser runAsGroup fsGroup supplementalGroups generation startingDeadlineSeconds seconds'.split(' ')), BYTES = new Set(['Secret.data', 'ConfigMap.binaryData', 'CertificateSigningRequestSpec.spec.request']);
const jsonType = (value: Value) => Array.isArray(value) ? 'array' : typeof value === 'object' ? 'object' : typeof value === 'boolean' ? 'bool' : typeof value;
function goType(type: string, name: string, version: string): string {
  const [, before, own] = /^((?:\[\]|map\[string\])*)(.+)$/.exec(type)!;
  return before + ({ string: 'string', boolean: 'bool', integer: LONG.has(name) ? 'int64' : 'int32', Quantity: 'resource.Quantity', IntOrString: 'intstr.IntOrString' }[own] ?? `${version}.${own}`);
}
TYPES.wrong = (kind, value) => {
  if (!DOCS[kind.kind]) return null;
  const look = (one: Value, type: string, holder: string, name: string, path: string): string | null => {
    if (one === null || one === undefined || type.endsWith('Object')) return null;
    const as = BYTES.has(`${holder}.${path}`) ? type.replace('string', '[]uint8').replace('map[[]uint8]', 'map[string]') : goType(type, name, kind.version), not = () => `json: cannot unmarshal ${typeof one === 'number' && !Number.isInteger(one) && type === 'integer' ? `number ${one}` : jsonType(one)} into Go struct field ${holder}.${path} of type ${as}`;
    if (type.startsWith('[]')) { if (!Array.isArray(one)) return not(); for (const each of one) { const got = look(each, type.slice(2), holder, name, path); if (got) return got; } return null; }
    if (type.startsWith('map[string]')) { if (!isMap(one)) return not(); for (const key of Object.keys(one).sort()) { const got = look(one[key], type.slice(11), holder, name, path); if (got) return got; } return null; }
    if (type === 'string') return typeof one === 'string' ? null : not();
    if (type === 'boolean') return typeof one === 'boolean' ? null : not();
    if (type === 'integer') return typeof one === 'number' && Number.isInteger(one) ? null : not();
    if (type === 'Quantity' || type === 'IntOrString') return null;
    return isMap(one) ? into(one, type, path) : not();
  };
  const into = (map: Obj, type: string, path: string): string | null => {
    const types = typesIn(type);
    for (const key of Object.keys(map).sort()) { const its = types.get(key), got = its && !(type === kind.kind && key === 'status') ? look(map[key], its, type, key, path ? `${path}.${key}` : key) : null; if (got) return got; }
    return null;
  };
  return into(value, kind.kind, '');
};
TYPES.tidy = (kind, thing) => {
  const walk = (map: Obj, type: string) => {
    for (const [name, its] of typesIn(type)) {
      const one = map[name], own = fold(its);
      if (one === undefined || one === null || typeof one !== 'object' && own !== 'Quantity') continue;
      if (its === 'Quantity') map[name] = canonical(one) ?? one;
      else if (its === 'map[string]Quantity') { if (isMap(one)) for (const key of Object.keys(one)) one[key] = canonical(one[key]) ?? one[key]; }
      else if (DOCS[own]) for (const inner of Array.isArray(one) ? one : its.startsWith('map') ? Object.values(one) : [one]) if (isMap(inner)) walk(inner, own);
    }
  };
  if (DOCS[kind.kind]) walk(thing as unknown as Obj, kind.kind);
};
export const documented = (kind: string) => !!DOCS[kind];
export const fieldsOfType = (name: string) => typeOf(name)?.fields;
export const innerType = fold;

// The schema of a custom kind, as types (./custom.ts puts it here).
export const CUSTOM: { schema: (k: Cluster, kind: Kind) => Obj | null } = { schema: () => null };
const fromSchema = (schema: Obj): Type => {
  const props = (schema.properties ?? {}) as Record<string, Obj>, must = (schema.required ?? []) as string[];
  const nameOf = (s: Obj): string => s.type === 'array' ? `[]${nameOf((s.items ?? {}) as Obj)}` : s.type === 'object' && s.additionalProperties ? `map[string]${nameOf(s.additionalProperties as Obj)}` : s['x-kubernetes-int-or-string'] ? 'IntOrString' : !s.type || s.type === 'object' ? 'Object' : String(s.type);
  return { text: String(schema.description ?? ''), fields: Object.keys(props).sort().map(name => ({ name, type: nameOf(props[name]), must: must.includes(name), choice: (props[name].enum as Value[] | undefined)?.map(String).join(','), text: String(props[name].description ?? '<no description>') })) };
};
const wrap = (text: string, pad: string) => { const out: string[] = []; let line = ''; for (const word of text.split(' ')) { if (line && line.length + word.length + 1 > 78 - pad.length) { out.push(line); line = word; } else line = line ? `${line} ${word}` : word; } return [...out, line].map(one => `${pad}${one}\n`).join(''); };
COMMANDS.explain = async c => {
  const [word] = c.words;
  if (!word) throw new Refused("error: You must specify the type of resource to explain. Use \"kubectl api-resources\" for a complete list of supported resources.");
  if (c.words.length > 1) throw new Refused('error: We accept only this format: explain RESOURCE');
  if (c.flag('output') && c.flag('output') !== 'plaintext') throw new Refused(`explain -o ${c.flag('output')}: 練習用の環境では使えません`);
  // "deployment.spec.replicas", and "deployments.apps.spec" too.
  const parts = word.split('.').filter(Boolean), kind = findKind(parts[0]);
  if (!kind) throw new Refused(`error: the server doesn't have a resource type "${parts[0]}"`);
  const groups = kind.group ? kind.group.split('.') : [];
  let path = parts.slice(1);
  if (groups.length && groups.every((part, i) => path[i] === part)) path = path.slice(groups.length);
  const own = CUSTOM.schema(c.k, kind);
  if (!own && !DOCS[kind.kind]) throw new Refused(`explain ${kind.plural}: この種類の説明は、練習用の環境にはありません`);
  let schema = own, at = own ? fromSchema(own) : typeOf(kind.kind)!, last: Field | undefined;
  if (own) at.fields = [...at.fields.filter(f => !['apiVersion', 'kind', 'metadata'].includes(f.name)), ...typeOf('Namespace')!.fields.filter(f => ['apiVersion', 'kind', 'metadata'].includes(f.name))].sort((a, b) => a.name < b.name ? -1 : 1);
  const step = (from: Type, s: Obj | null, name: string): { field: Field; next: Type | undefined; schema: Obj | null } | null => {
    const field = from.fields.find(f => f.name === name);
    if (!field) return null;
    let deep = s && name !== 'metadata' ? ((s.properties ?? {}) as Record<string, Obj>)[name] ?? null : null;
    while (deep && (deep.items || deep.additionalProperties)) deep = (deep.items ?? deep.additionalProperties) as Obj;
    return { field, schema: deep, next: deep ? deep.properties ? fromSchema(deep) : undefined : typeOf(fold(field.type)) };
  };
  let here: Type | undefined = at;
  for (const [i, name] of path.entries()) {
    const found: ReturnType<typeof step> | undefined = here && step(here, schema, name);
    if (!found) throw new Refused(`error: field "${name}" does not exist`);
    last = found.field; schema = found.schema; here = found.next;
    if (!here && i < path.length - 1) { if (found.field.type.endsWith('Object')) throw new Refused(`${path.slice(0, i + 2).join('.')}: この先の説明は、練習用の環境にはありません`); throw new Refused(`error: field "${path[i + 1]}" does not exist`); }
  }
  at = here ?? { text: '', fields: [] };
  const head = (kind.group ? `GROUP:      ${kind.group}\n` : '') + `KIND:       ${kind.kind}\nVERSION:    ${kind.version}\n\n` + (last ? `FIELD: ${last.name} <${last.type}>\n${last.choice ? `ENUM:\n${last.choice.split(',').map(one => `    ${one || '""'}\n`).join('')}` : ''}\n` : ''), choice = (f: Field, pad: string) => f.choice ? `${pad}enum: ${f.choice.split(',').slice(0, 4).map(one => one || '""').join(', ')}${f.choice.split(',').length > 4 ? ', ....' : ''}\n` : '';
  const seen = (type: Type, s: Obj | null, pad: string, trail: string[]): string => type.fields.map(f => {
    const found = step(type, s, f.name)!, name = fold(f.type);
    return `${pad}${f.name}\t<${f.type}>${f.must ? ' -required-' : ''}\n${choice(f, pad)}${found.next && !trail.includes(name) ? seen(found.next, found.schema, `${pad}  `, found.schema ? trail : [...trail, name]) : ''}`;
  }).join('');
  const list = !at.fields.length ? '' : `FIELDS:\n${c.on('recursive') ? seen(at, schema, '  ', []) : at.fields.map(f => `  ${f.name}\t<${f.type}>${f.must ? ' -required-' : ''}\n${choice(f, '  ')}${wrap(f.text, '    ')}\n`).join('')}\n`;
  c.ctx.out(`${head}DESCRIPTION:\n${wrap(last ? last.text : at.text || '<empty>', '    ')}    \n${list}`);
};

// ---- kubectl api-resources, api-versions ----
const LISTED = 'create,delete,deletecollection,get,list,patch,update,watch';
// Kinds that can only be asked with, not kept.
const ASKED: [string, string, string][] = [['selfsubjectreviews', 'authentication.k8s.io/v1', 'SelfSubjectReview'], ['tokenreviews', 'authentication.k8s.io/v1', 'TokenReview'], ['localsubjectaccessreviews', 'authorization.k8s.io/v1', 'LocalSubjectAccessReview'], ['selfsubjectaccessreviews', 'authorization.k8s.io/v1', 'SelfSubjectAccessReview'], ['selfsubjectrulesreviews', 'authorization.k8s.io/v1', 'SelfSubjectRulesReview'], ['subjectaccessreviews', 'authorization.k8s.io/v1', 'SubjectAccessReview']];
COMMANDS['api-resources'] = async c => {
  const verbs = c.flag('verbs')?.split(',') ?? [], group = c.flag('api-group'), spaced = c.flag('namespaced'), how = c.flag('output');
  if (how && how !== 'name' && how !== 'wide') throw new Refused(`-o ${how}: この出力の形は練習用の環境では使えません（name、wide が使えます）`);
  const rows = [...KINDS.map(k => ({ name: k.plural, short: k.short.join(','), api: apiVersion(k), group: k.group, spaced: k.namespaced, kind: k.kind, verbs: LISTED.split(',') })), ...ASKED.map(([name, api, kind]) => ({ name, short: '', api, group: api.split('/')[0], spaced: kind.startsWith('Local'), kind, verbs: ['create'] }))]
    .filter(r => (group === undefined || r.group === group) && (spaced === undefined || String(r.spaced) === spaced) && verbs.every(verb => r.verbs.includes(verb))).sort((a, b) => Number(!!a.group) - Number(!!b.group) || a.group.localeCompare(b.group) || (a.name < b.name ? -1 : 1));
  if (how === 'name') { c.ctx.out(rows.map(r => `${r.name}${r.group ? `.${r.group}` : ''}\n`).join('')); return; }
  c.ctx.out(table([...(c.on('no-headers') ? [] : [['NAME', 'SHORTNAMES', 'APIVERSION', 'NAMESPACED', 'KIND', ...(how === 'wide' ? ['VERBS'] : [])]]), ...rows.map(r => [r.name, r.short, r.api, String(r.spaced), r.kind, ...(how === 'wide' ? [r.verbs.join(',')] : [])])]));
};
COMMANDS['api-versions'] = async c => { c.ctx.out([...new Set([...KINDS.map(apiVersion), ...ASKED.map(([, api]) => api)])].sort().map(one => `${one}\n`).join('')); };

// ---- kubectl get --raw ----
const json = (value: Value) => JSON.stringify(value);
RAW['/healthz'] = () => 'ok'; RAW['/livez'] = () => 'ok'; RAW['/readyz'] = () => 'ok';
RAW['/version'] = k => { const version = k.version ?? VERSION, [major, minor] = version.slice(1).split('.'); return JSON.stringify({ major, minor, emulationMajor: major, emulationMinor: minor, minCompatibilityMajor: major, minCompatibilityMinor: String(Number(minor) - 1), gitVersion: version, gitTreeState: 'clean', goVersion: 'go1.26.0', compiler: 'gc', platform: 'linux/amd64' }, null, 2); };
RAW['/api'] = () => json({ kind: 'APIVersions', versions: ['v1'], serverAddressByClientCIDRs: [{ clientCIDR: '0.0.0.0/0', serverAddress: '192.168.1.30:6443' }] });
RAW['/apis'] = () => json({ kind: 'APIGroupList', apiVersion: 'v1', groups: [...new Set(KINDS.map(k => k.group).filter(Boolean))].map(name => { const versions = [...new Set(KINDS.filter(k => k.group === name).map(k => k.version))].map(version => ({ groupVersion: `${name}/${version}`, version })); return { name, versions, preferredVersion: versions[0] }; }) });
const VERBS = LISTED.split(','), SCALED = ['Deployment', 'ReplicaSet', 'StatefulSet'];
// The lists and the single objects of the API, and what each version of a group holds; null: there is nothing at the path.
PAGES.at = (c, path, asked) => {
  const m = /^\/(?:api|apis\/([^/]+))\/(v\w+)(?:\/(.+?))?\/?$/.exec(path), group = /^\/apis\/([^/]+)\/?$/.exec(path)?.[1], later = () => new Refused(`${path}: この場所は、練習用の環境では見られません`);
  if (/^\/($|(metrics|openapi|logs|debug|healthz|livez|readyz|apis\/metrics\.k8s\.io|\.well-known)(\/|$))/.test(path)) throw later();
  if (group) { const versions = [...new Set(KINDS.filter(k => k.group === group).map(k => k.version))].map(version => ({ groupVersion: `${group}/${version}`, version })); return versions.length ? `${json({ kind: 'APIGroup', apiVersion: 'v1', name: group, versions, preferredVersion: versions[0] })}\n` : null; }
  const kinds = m ? KINDS.filter(k => k.group === (m[1] ?? '') && k.version === m[2]) : [];
  if (!m || !kinds.length) return null;
  if (!m[3]) {
    const resources = kinds.flatMap(k => [{ name: k.plural, singularName: k.kind.toLowerCase(), namespaced: k.namespaced, kind: k.kind, verbs: VERBS, ...(k.short.length && { shortNames: k.short }) }, ...(SCALED.includes(k.kind) ? [{ name: `${k.plural}/scale`, singularName: '', namespaced: true, group: 'autoscaling', version: 'v1', kind: 'Scale', verbs: ['get', 'patch', 'update'] }] : [])]).sort((a, b) => a.name < b.name ? -1 : 1);
    return `${json({ kind: 'APIResourceList', ...(m[1] && { apiVersion: 'v1' }), groupVersion: m[1] ? `${m[1]}/${m[2]}` : m[2], resources: resources as unknown as Value })}\n`;
  }
  const parts = m[3].split('/'), ns = parts[0] === 'namespaces' && parts.length > 2 ? parts[1] : undefined, [plural, name, sub] = ns ? parts.slice(2) : parts, kind = kinds.find(k => k.plural === plural);
  if (!kind || (ns && !kind.namespaced) || (name && kind.namespaced && !ns)) return null;
  if (sub) throw later();
  const bare = (t: Thing): Obj => { const { apiVersion: _, kind: _k, ...rest } = plainThing(t); return rest; }, whole = (what: string, rest: Obj) => `${json({ kind: what, apiVersion: apiVersion(kind), ...rest })}\n`;
  if (name) { c.may('get', kind, { name, ns }); const one = allOf(c.k, kind, ns).find(t => t.metadata.name === name); if (!one) throw notFound(kind, name); return whole(kind.kind, bare(one)); }
  c.may('list', kind, { ns });
  const query = new URLSearchParams(asked), want = readSelector(query.get('labelSelector') ?? '');
  for (const key of query.keys()) if (key !== 'labelSelector') throw new Refused(`${key}: 練習用の環境の get --raw では、labelSelector だけが使えます`);
  return whole(`${kind.kind}List`, { metadata: {}, items: allOf(c.k, kind, ns).filter(t => meets(t.metadata.labels, want)).map(bare) });
};

// Fields that a kind of this cluster takes and that have no description yet, for the tests.
export function undocumented(): string[] {
  const out: string[] = [];
  const walk = (shape: Shape, type: string, path: string) => { const fields = typeOf(type)?.fields; if (!fields) { out.push(`${path}: ${type}`); return; } for (const [name, inner] of Object.entries(shape)) { const f = fields.find(one => one.name === name); if (!f) out.push(`${path}.${name}`); else if (inner && !f.type.endsWith('Object')) walk(inner, fold(f.type), `${path}.${name}`); } };
  for (const kind of KINDS) if (DOCS[kind.kind] && SHAPES[kind.kind]) walk(SHAPES[kind.kind], kind.kind, kind.kind); else if (!DOCS[kind.kind]) out.push(kind.kind);
  return out;
}
