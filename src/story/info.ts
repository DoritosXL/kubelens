import { pageState } from '../sim/sim';
import { NODE_CPU, NODE_MEM, PODS_PER_NODE } from '../config';
import { at } from './beats';
import { APPS } from './palette';
import type { AppName, SimState } from '../sim/types';

/** [kicker, term, description] for everything that can be inspected. */
const INFO: Record<string, [string, string, string]> = {
  node: ['a computer', 'Node', 'A machine that runs your pods. Here it fits {cap} pods. Real nodes have no screen; it’s here so you can look inside.'],
  cluster: ['all of it together', 'Cluster', 'Your computers plus the control plane, run as one system.'],
  cp: ['the brain', 'Control plane', 'Decides what runs where. Never runs your app itself.'],
  'cp:api': ['the front door', 'API server', 'Every request to the cluster goes through here.'],
  'cp:etcd': ['the memory', 'etcd', 'The database holding the state of the whole cluster.'],
  'cp:sched': ['the matchmaker', 'Scheduler', 'Picks a computer with room for each new pod.'],
  'cp:ctrl': ['the watcher', 'Controller', 'Compares what you asked for with what exists, and fixes the difference.'],
  'cp:istiod': ['the mesh brain', 'istiod', 'Istio’s control plane. Gives every proxy its configuration and a certificate.'],
  container: ['your app', 'Container', 'Your code and its dependencies, started from an image.'],
  pod: ['the wrapper', 'Pod', 'Wraps one or more containers. Has its own IP and lives on one computer.'],
  pending: ['waiting', 'Pending pod', 'No computer has room for it yet.'],
  tray: ['the waiting line', 'Pending pods', 'Pods not placed on a computer yet.'],
  deployment: ['the promise', 'Deployment', 'Keeps a set number of pod copies running.'],
  authz: ['the rule', 'AuthorizationPolicy', 'Only the frontend may call the router. ztunnel checks each caller’s mTLS identity and refuses the rest.'],
  rollout: ['the plan', 'Rollout', 'From Argo Rollouts. Keeps copies running like a Deployment, and ships a new version in steps: a few copies first, a pause, then the rest.'],
  power: ['the power button', 'Power', 'Switching off simulates a crash.'],
  service: ['the stable address', 'Service', 'A fixed address in front of a group of pods, found by label.'],
  visitor: ['the outside world', 'Visitors', 'People using your app.'],
  ingress: ['the front door', 'Ingress', 'Lets traffic from outside into the cluster and sends it to the right Service, by host name and path. Newer clusters use the Gateway API for the same job.'],
  live: ['the simulation', 'Live traffic', 'Green: requests move through the cluster. Red: paused, nothing moves, which is also easier on your computer. Click to switch.'],
  hpa: ['the thermostat', 'Autoscaler', 'Changes the replica count based on how busy the pods are.'],
  sidecar: ['the bodyguard', 'Sidecar proxy', 'An Envoy proxy next to your app. Everything in and out of the pod passes through it.'],
  slot: ['free room', 'Empty slot', 'Space where a pod can go.'],
  'add-node': ['more room', 'Add a computer', 'A new node joins the cluster, and the scheduler starts using it right away.'],
  ztunnel: ['the shared tunnel', 'ztunnel', 'One per computer. Encrypts and forwards traffic for every pod on it. It sees connections, not requests.'],
  waypoint: ['the checkpoint', 'Waypoint proxy', 'An Envoy proxy for one service. Handles per-request rules like retries, routing and who may call what.'],
};

const PHASE_WORD = {
  Pending: 'waiting',
  ContainerCreating: 'starting',
  Running: 'running',
  CrashLoopBackOff: 'crash-looping',
  Terminating: 'shutting down',
  Unknown: 'unreachable',
} as const;

export interface InfoView {
  kicker: string;
  term: string;
  text: string;
  status?: string;
  hint?: string;
}

/** Explanation for a `data-explain` key, with live status where relevant. */
export function describe(key: string, s: SimState): InfoView | null {
  const [kind, ...rest] = key.split(':');
  const id = rest.join(':');
  const pod = kind === 'pod' ? s.pods.find(x => x.id === id) : undefined;
  // A waypoint is a pod, but explaining it as a waypoint is what matters here.
  const base = kind === 'cp' && id ? INFO[key] : pod?.app === 'waypoint' ? INFO.waypoint : INFO[kind];
  if (!base) return null;
  const out: InfoView = { kicker: base[0], term: base[1], text: base[2].replace('{cap}', String(PODS_PER_NODE)) };

  if (kind === 'node') {
    const n = s.nodes.find(x => x.id === id);
    if (!n) return null;
    const used = s.pods.filter(p => p.node === id).length;
    out.status = `${id} · ${n.on ? 'on' : 'off'} · ${used} of ${PODS_PER_NODE} slots used`;
    if (s.beat >= at('requests')) {
      const mine = s.pods.filter(p => p.node === id && p.phase !== 'Terminating');
      const cpu = mine.reduce((t, p) => t + p.cpu, 0);
      const mem = mine.reduce((t, p) => t + p.mem, 0);
      out.status += ` · ${cpu}m of ${NODE_CPU}m CPU and ${mem}Mi of ${NODE_MEM}Mi memory requested`;
    }
  }
  if (kind === 'ztunnel') {
    const n = s.nodes.find(x => x.id === id);
    if (!n) return null;
    const used = s.pods.filter(p => p.node === id && p.phase !== 'Terminating').length;
    out.status = `${id} · ${n.on ? `serving ${used} pods` : 'off'}`;
  }
  if (kind === 'pod') {
    const p = pod;
    if (!p) return null;
    out.status = `${p.id} · ${PHASE_WORD[p.phase]}${p.node ? ' on ' + p.node : ''}`;
    if (s.beat >= at('moving') && p.ip) out.status += ' · IP ' + p.ip;
    if (s.beat >= at('requests')) out.status += ` · asks for ${p.cpu}m CPU, ${p.mem}Mi`;
    if (p.restarts) out.status += ` · OOMKilled, restarted ${p.restarts}×`;
    out.hint =
      p.app === 'curl'
        ? s.ambient
          ? 'A test pod. ztunnel covers it too, so it has a mesh identity.'
          : 'A test pod with no sidecar.'
        : p.app === 'waypoint'
          ? 'Run by istiod for products. Every request to products passes through it.'
        : p.owner
          ? 'Owned by the Deployment: replaced if it dies.'
          : 'No owner: if it dies, it stays dead.';
  }
  if (kind === 'service') {
    const app = (id || 'products') as AppName;
    const ready = s.pods.filter(p => p.app === app && p.phase === 'Running').length;
    out.status = `${app} · ${APPS[app].ip} · ${ready} ready pods`;
  }
  if (kind === 'visitor' && s.reviewsDeps != null) {
    const page = pageState(s);
    out.status = page === 'ok' ? 'pages load' : page === 'partial' ? 'pages load without reviews' : 'every page fails';
    if (s.frontendDeps != null && page === 'ok') out.status = 'pages arrive rendered by the frontend';
  }
  if (kind === 'pending') {
    const p = s.pods.find(x => x.id === id);
    if (p?.failed) out.status = p.why === 'room' ? 'no free slot on any computer' : `no computer has enough ${p.why === 'cpu' ? 'CPU' : 'memory'} left (asks for ${p.cpu}m CPU, ${p.mem}Mi)`;
  }
  if (kind === 'hpa') out.status = `now keeping ${s.deps} copies`;
  if (kind === 'rollout') {
    const on = (v: number) => s.pods.filter(p => p.owner && p.app === 'products' && p.phase === 'Running' && p.v === v).length;
    out.status = s.canary != null ? `stable 1.${s.ver}: ${on(s.ver)} · canary 1.${s.canary}: ${on(s.canary)}` : `wants ${s.deps} of 1.${s.ver}`;
  }
  if (kind === 'deployment') {
    const running = s.pods.filter(p => p.owner && p.app === 'products' && p.phase === 'Running').length;
    out.status = `wants ${s.deps} · has ${running} running`;
  }
  return out;
}
