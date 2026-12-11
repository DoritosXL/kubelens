/** Official documentation for each beat, shown as "Read more" under the story text. */
export type DocLink = [label: string, url: string];

const K8S = 'https://kubernetes.io/docs/concepts/';
const ISTIO = 'https://istio.io/latest/docs/';
const ARGO = 'https://argoproj.github.io/argo-rollouts/';

const deployment = `${K8S}workloads/controllers/deployment/`;
const dataplaneModes: DocLink = ['Sidecar or ambient?', `${ISTIO}overview/dataplane-modes/`];

export const DOCS: Record<string, DocLink[]> = {
  node: [['Nodes', `${K8S}architecture/nodes/`]],
  cluster: [['Cluster components', `${K8S}overview/components/`]],
  'control-plane': [['Control plane components', `${K8S}overview/components/`]],
  app: [
    ['Containers', `${K8S}containers/`],
    ['Images', `${K8S}containers/images/`],
  ],
  pod: [
    ['Pods', `${K8S}workloads/pods/`],
    ['The scheduler', `${K8S}scheduling-eviction/kube-scheduler/`],
  ],
  fragile: [['Pod lifecycle', `${K8S}workloads/pods/pod-lifecycle/`]],
  deployment: [
    ['Deployments', deployment],
    ['Controllers', `${K8S}architecture/controller/`],
  ],
  break: [['Controllers', `${K8S}architecture/controller/`]],
  scale: [['Scaling a Deployment', `${deployment}#scaling-a-deployment`]],
  'node-fails': [['Nodes', `${K8S}architecture/nodes/`]],
  foundation: [['Kubernetes overview', `${K8S}overview/`]],
  moving: [['Cluster networking', `${K8S}cluster-administration/networking/`]],
  service: [['Services', `${K8S}services-networking/service/`]],
  visitors: [
    ['Ingress', `${K8S}services-networking/ingress/`],
    ['Gateway API', `${K8S}services-networking/gateway/`],
  ],
  unnoticed: [['EndpointSlices', `${K8S}services-networking/endpoint-slices/`]],
  yaml: [
    ['Kubernetes objects', `${K8S}overview/working-with-objects/`],
    ['Declarative config', 'https://kubernetes.io/docs/tasks/manage-kubernetes-objects/declarative-config/'],
  ],
  hpa: [['Horizontal Pod Autoscaling', `${K8S}workloads/autoscaling/horizontal-pod-autoscale/`]],
  router: [['Apollo Federation', 'https://www.apollographql.com/docs/graphos/schema-design/federated-schemas/federation']],
  'by-name': [['DNS for Services', `${K8S}services-networking/dns-pod-service/`]],
  reviews: [['Services', `${K8S}services-networking/service/`]],
  cascade: [['Scaling a Deployment', `${deployment}#scaling-a-deployment`]],
  degrade: [['GraphQL: errors and partial data', 'https://graphql.org/learn/response/#errors']],
  'mesh-ready': [['Disruptions', `${K8S}workloads/pods/disruptions/`]],
  requests: [['Resources for containers', `${K8S}configuration/manage-resources-containers/`]],
  'right-size': [['Resources for containers', `${K8S}configuration/manage-resources-containers/`]],
  limits: [
    ['Resources for containers', `${K8S}configuration/manage-resources-containers/`],
    ['Pod quality of service', `${K8S}workloads/pods/pod-qos/`],
  ],
  warmup: [['kubectl rollout restart', 'https://kubernetes.io/docs/reference/kubectl/generated/kubectl_rollout/kubectl_rollout_restart/']],
  readiness: [
    ['Probes', `${K8S}workloads/pods/probes/`],
    ['Configure probes', 'https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/'],
  ],
  sized: [
    ['Vertical Pod Autoscaling', `${K8S}workloads/autoscaling/vertical-pod-autoscale/`],
    ['What is Istio?', `${ISTIO}overview/what-is-istio/`],
  ],
  plain: [['Istio security', `${ISTIO}concepts/security/`]],
  istio: [['Install with istioctl', `${ISTIO}setup/install/istioctl/`]],
  sidecar: [['Sidecar injection', `${ISTIO}setup/additional-setup/sidecar-injection/`]],
  proxies: [['Mutual TLS in Istio', `${ISTIO}concepts/security/`]],
  strict: [['PeerAuthentication', `${ISTIO}reference/config/security/peer_authentication/`]],
  price: [dataplaneModes],
  ambient: [['Ambient mode', `${ISTIO}ambient/overview/`]],
  ztunnel: [['The ambient data plane', `${ISTIO}ambient/architecture/data-plane/`]],
  waypoint: [['Waypoints', `${ISTIO}ambient/usage/waypoint/`]],
  compare: [dataplaneModes],
  choose: [dataplaneModes],
  release: [['Rolling updates', `${deployment}#rolling-update-deployment`]],
  rollout: [
    ['Argo Rollouts', ARGO],
    ['Canary', `${ARGO}features/canary/`],
  ],
  decide: [
    ['Promote and abort', `${ARGO}features/kubectl-plugin/`],
    ['Automated analysis', `${ARGO}features/analysis/`],
  ],
  empty: [['React Router: rendering strategies', 'https://reactrouter.com/start/framework/rendering']],
  ssr: [
    ['React Router framework mode', 'https://reactrouter.com/start/framework/installation'],
    ['Vite: server-side rendering', 'https://vite.dev/guide/ssr'],
  ],
  authz: [
    ['AuthorizationPolicy', `${ISTIO}reference/config/security/authorization-policy/`],
    ['Ambient: identity-based policy', `${ISTIO}ambient/usage/l4-policy/`],
  ],
  'the-end': [
    ['Kubernetes tutorials', 'https://kubernetes.io/docs/tutorials/'],
    ['Istio docs', `${ISTIO}`],
    ['Argo Rollouts', ARGO],
  ],
  playground: [
    ['Kubernetes docs', 'https://kubernetes.io/docs/home/'],
    ['Istio docs', `${ISTIO}`],
  ],
  'start-simple': [['React Router: SPA mode', 'https://reactrouter.com/how-to/spa']],
};
