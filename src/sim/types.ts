export type Phase = 'Pending' | 'ContainerCreating' | 'Running' | 'CrashLoopBackOff' | 'Terminating' | 'Unknown';
export type AppName = 'products' | 'reviews' | 'router' | 'frontend' | 'curl' | 'waypoint';
/** Apps a Deployment runs, which the goals card can scale. */
export type ScalableApp = 'products' | 'reviews' | 'router' | 'frontend';
export type Level = 'Quiet' | 'Busy' | 'Rush';
export type Speed = 'Slow' | 'Normal' | 'Fast';

export interface Pod {
  id: string;
  app: AppName;
  /** Has an Envoy sidecar. */
  mesh: boolean;
  /** Owned by a Deployment (replaced when it dies). */
  owner: boolean;
  node: string | null;
  phase: Phase;
  /** When the pod entered its current phase. */
  t: number;
  ip: string | null;
  /** Image version, as the minor of 1.x: 4 means shop/products:1.4. */
  v: number;
  /** Scheduler tried and found no room. */
  failed: boolean;
  /** What was missing when it found no room. */
  why: 'room' | 'cpu' | 'memory' | null;
  /** Requests: millicores of CPU and MiB of memory set aside for it. */
  cpu: number;
  mem: number;
  /** Memory limit in MiB (null: none). */
  limit: number | null;
  /** Has a readiness probe. */
  probe: boolean;
  /** Times its container was killed and restarted. */
  restarts: number;
}

export interface Node {
  id: string;
  on: boolean;
}

/** A control-plane component that just acted (drives the chip flash). */
export interface Activity {
  t: number;
  warn?: boolean;
}

export type ComponentKey = 'api' | 'etcd' | 'sched' | 'ctrl' | 'istiod' | 'hpa';

export interface SimState {
  beat: number;
  /** Furthest beat reached; the menu lets you jump to seen + 1. */
  seen: number;
  /** The user performed this beat's action (stops the pulse). */
  acted: boolean;
  /** The beat is complete: the user acted and the cluster has settled. */
  did: boolean;
  didAt: number;
  beatAt: number;

  nodes: Node[];
  nodeSeq: number;
  pods: Pod[];
  /** Desired products replicas (null: no Deployment yet). */
  deps: number | null;
  /** Desired router replicas (null: no router yet). */
  routerDeps: number | null;
  acts: Partial<Record<ComponentKey, Activity>>;

  istio: boolean;
  inject: boolean;
  mtls: boolean;
  /** Ambient mode: a ztunnel on every node instead of sidecars. */
  ambient: boolean;
  /** A waypoint proxy in front of products. */
  waypoint: boolean;
  curl: boolean;
  traffic: boolean;
  level: Level;
  hpa: boolean;
  hpaAt: number;
  /** The user changed the load on this beat (the autoscaler beat waits for it). */
  levelChanged: boolean;
  /** Replicas in the YAML editor. */
  draft: number;
  speed: Speed;
  /** Display preference: animate requests as moving dots (off: still arrows). */
  animations: boolean;
  /** reviews Deployment replicas (null: not deployed yet). */
  reviewsDeps: number | null;
  /** The router answers without reviews when reviews is down. */
  optional: boolean;
  /** Server-side rendering frontend replicas (null: the browser renders). */
  frontendDeps: number | null;
  /** AuthorizationPolicy: only the frontend may call the router. */
  authz: boolean;
  /** reviews' container settings as applied, and as being edited. */
  rspec: ReviewsSpec;
  rdraft: ReviewsSpec;
  /** reviews pod template generation: applying or restarting bumps it. */
  rgen: number;
  /** reviews needs time to fill its cache after starting. */
  warmup: boolean;
  /** Extra goals completed (ids from story/goals). */
  goals: string[];
  /** Version products runs (minor of 1.x). */
  ver: number;
  /** Argo Rollouts manages products instead of a Deployment. */
  rollout: boolean;
  /** Version on a paused canary step: one copy runs it, the rest run `ver`. */
  canary: number | null;
  /** What the user did with the canary. */
  decision: 'promote' | 'abort' | null;
}

/** The reviews container's resources and probe, as in reviews.yaml. */
export interface ReviewsSpec {
  /** CPU request, millicores. */
  cpu: number;
  /** Memory request, MiB. */
  mem: number;
  /** Memory limit, MiB (null: none). */
  limit: number | null;
  /** Readiness probe. */
  probe: boolean;
}
