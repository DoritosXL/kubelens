export type Phase = 'Pending' | 'ContainerCreating' | 'Running' | 'Terminating' | 'Unknown';
export type AppName = 'products' | 'router' | 'curl' | 'waypoint';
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
  /** Scheduler tried and found no room. */
  failed: boolean;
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
}
