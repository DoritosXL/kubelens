export type ActKind =
  | 'run'
  | 'delete'
  | 'scale'
  | 'power'
  | 'traffic'
  | 'apply'
  | 'hpa'
  | 'install'
  | 'inject'
  | 'mtls'
  | 'ambient'
  | 'waypoint'
  | 'compare';

export interface Beat {
  /** Stable id, used to refer to beats in the simulation instead of raw indices. */
  id: string;
  /** Title (kicker in the panel, label in the menu). */
  t: string;
  /** Narration. */
  n: string;
  /** Starts a new chapter. */
  ch?: string;
  /** The action the user performs to complete this beat. */
  act?: ActKind;
  /** Line shown once the action is done. */
  after?: string;
  /** Last beat of the story so far. */
  end?: boolean;
}

export const FIRST_CHAPTER = 'The basics';

export const BEATS: Beat[] = [
  { id: 'node', t: 'A computer', n: 'This is a computer. In Kubernetes, a computer that runs your apps is called a node.' },
  { id: 'cluster', t: 'More computers', n: 'One computer can crash or fill up, so you use several. Together they form a cluster.' },
  { id: 'control-plane', t: 'Someone in charge', n: 'The computers only follow orders. The control plane decides what runs where.' },
  { id: 'app', t: 'Your app', n: 'Your app is packaged as a container: code plus everything it needs, built into an image.' },
  { id: 'pod', t: 'Into a pod', n: 'Kubernetes wraps each container in a pod. The scheduler finds a computer with room for it.', act: 'run', after: 'The scheduler picked a computer with room, and it started the container.' },
  { id: 'fragile', t: 'Pods are fragile', n: 'Delete the pod, as if it crashed.', act: 'delete', after: 'Gone, and nothing replaced it. A lone pod has nobody looking after it.' },
  { id: 'deployment', t: 'A Deployment', n: 'A Deployment says: always keep 3 copies running. A controller makes sure of it, all the time.' },
  { id: 'break', t: 'Break something', n: 'Delete one of the pods.', act: 'delete', after: 'A replacement appeared. The controller saw 2 instead of 3 and fixed it.' },
  { id: 'scale', t: 'More copies', n: 'Press + on the Deployment. Each copy is another pod, placed wherever there is room.', act: 'scale' },
  { id: 'node-fails', t: 'A computer fails', n: 'Switch a computer off with its power button.', act: 'power', after: 'Its pods died with it. The Deployment recreated them on the computers still running.' },
  { id: 'foundation', t: 'That’s the foundation', n: 'Nodes, cluster, control plane, pods, Deployments. But pods keep changing. How does anything find them?' },
  { id: 'moving', ch: 'Talking to each other', t: 'Moving targets', n: 'Each pod has its own IP address. Delete one and look at the replacement.', act: 'delete', after: 'New pod, new address. Anything using the old one is now talking to nobody.' },
  { id: 'service', t: 'A Service', n: 'A Service is a stable address in front of your pods. It finds them by label, not by IP.' },
  { id: 'visitors', t: 'The front door', n: 'A Service only works inside the cluster. Visitors on the internet need a way in: an Ingress, the cluster’s front door.', act: 'traffic', after: 'Visitors come in through the Ingress, and the Service spreads their requests across all pods.' },
  { id: 'unnoticed', t: 'Failure, unnoticed', n: 'Delete a pod while visitors keep coming.', act: 'delete', after: 'The Service skipped the dying pod and picked up its replacement. Nobody noticed.' },
  { id: 'yaml', t: 'Write it down', n: 'In practice you don’t press buttons. You write what you want in a file and apply it. Change the replicas.', act: 'apply', after: 'You said what you want, not how. Kubernetes worked out the rest.' },
  { id: 'hpa', t: 'Let it run itself', n: 'An autoscaler adjusts the copies for you. Change how busy it is.', act: 'hpa', after: 'The autoscaler changed the replica count. You didn’t touch it.' },
  { id: 'mesh-ready', t: 'Ready for a mesh', n: 'That’s how most apps run on Kubernetes. Next: Istio, and the helper it puts next to every pod.' },
  { id: 'router', ch: 'A helper in every pod', t: 'A router in front', n: 'Soon there will be more services than products, and the browser shouldn’t have to know them all. A router, like a GraphQL gateway, becomes the one API visitors talk to. For each query, it asks products.' },
  { id: 'by-name', t: 'Found by name', n: 'The router doesn’t know where the products pods are. It just asks for “products”, and that Service picks a copy, the same way visitors reach the router.' },
  { id: 'plain', t: 'Invisible traffic', n: 'These calls travel as plain text. Nobody checks who is calling, and anyone on the network could read them.' },
  { id: 'istio', t: 'Install Istio', n: 'Istio is a service mesh: a layer that manages traffic between services. Start by installing its brain.', act: 'install', after: 'istiod joined the control plane. Your pods haven’t changed yet.' },
  { id: 'sidecar', t: 'The sidecar', n: 'Istio puts a small proxy, Envoy, inside every pod next to your app. Turn it on; pods restart to get one.', act: 'inject', after: 'Every pod now has two containers: your app and its sidecar. Your code didn’t change.' },
  { id: 'proxies', t: 'Talking through proxies', n: 'Calls now leave through one sidecar and arrive at another. In between, the traffic is encrypted automatically. That’s mTLS.' },
  { id: 'strict', t: 'No sidecar, no entry', n: 'A test pod without a sidecar still sends plain calls to products, and they get through. Shut them out.', act: 'mtls', after: 'Plain calls are refused. Only pods with a sidecar and a certificate from istiod get in.' },
  { id: 'price', t: 'The price', n: 'A proxy in every pod costs memory and CPU, and upgrading Istio means restarting every pod. That’s why Istio has a second mode: ambient.' },
  { id: 'ambient', ch: 'One helper per computer', t: 'Ambient mode', n: 'Ambient mode moves the proxy out of your pods. Switch it on; pods restart once to drop their sidecars.', act: 'ambient', after: 'Your pods are back to one container. Each computer now runs a single ztunnel for all its pods.' },
  { id: 'ztunnel', t: 'Still encrypted', n: 'Calls now leave through the ztunnel on one computer and arrive through the ztunnel on another. Still mTLS, with nothing added to your pods.' },
  { id: 'waypoint', t: 'Rules per request', n: 'ztunnel handles connections, not requests. For per-request rules on products, like retries or routing, give it a waypoint.', act: 'waypoint', after: 'Calls to products now pass through the waypoint. Only products pays for it; the router doesn’t need one.' },
  { id: 'compare', t: 'Side by side', n: 'Same app, meshed two ways. Press + on the Deployment and watch what each one costs.', act: 'compare', after: 'Sidecars grow with every pod. Ambient grows with computers.' },
  { id: 'choose', t: 'Which one?', n: 'Both give you mTLS and traffic rules. Sidecars put a full proxy next to every app; ambient shares one per computer and adds waypoints only where you need them.', end: true },
];

const index: Record<string, number> = Object.fromEntries(BEATS.map((b, i) => [b.id, i]));

/** Index of a beat by id. Throws on typos so scene rules can't silently break. */
export function at(id: string): number {
  const i = index[id];
  if (i === undefined) throw new Error(`Unknown beat: ${id}`);
  return i;
}

export const LAST_BEAT = BEATS.length - 1;

/** Text for the "after" line, which on the scaling beat depends on whether pods are waiting. */
export function afterText(beat: number, did: boolean, pendingCount: number): string | null {
  if (!did) return null;
  if (beat === at('scale')) {
    return pendingCount > 0
      ? 'The computers are full. Add one and the waiting pods move in.'
      : 'More pods, same computers.';
  }
  if (beat === at('node-fails') && pendingCount > 0) {
    return 'Its pods died with it. The Deployment recreated them, but the other computers are full. Add one.';
  }
  return BEATS[beat].after ?? null;
}
