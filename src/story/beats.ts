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
  | 'compare'
  | 'release'
  | 'canary'
  | 'decide'
  | 'reviews'
  | 'break'
  | 'optional'
  | 'ssr'
  | 'res-requests'
  | 'res-size'
  | 'res-limit'
  | 'res-restart'
  | 'res-probe'
  | 'authz';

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
  { id: 'fragile', t: 'Pods are fragile', n: 'Delete the pod, as if someone removed it by mistake.', act: 'delete', after: 'Gone, and nothing replaced it. Had only its container crashed, Kubernetes would have restarted it inside the pod. But a deleted pod has nobody looking after it.' },
  { id: 'deployment', t: 'A Deployment', n: 'A Deployment says: always keep 3 copies running. A controller makes sure of it, all the time.' },
  { id: 'break', t: 'Break something', n: 'Delete one of the pods.', act: 'delete', after: 'A replacement appeared. The controller saw 2 instead of 3 and fixed it.' },
  { id: 'scale', t: 'More copies', n: 'Press + on the Deployment. Each copy is another pod, placed wherever there is room.', act: 'scale' },
  { id: 'node-fails', t: 'A computer fails', n: 'Switch a computer off with its power button.', act: 'power', after: 'Its pods died with it. The Deployment recreated them on the computers still running.' },
  { id: 'foundation', t: 'That’s the foundation', n: 'Nodes, cluster, control plane, pods, Deployments. But pods keep changing. How does anything find them?' },
  { id: 'moving', ch: 'Talking to each other', t: 'Moving targets', n: 'Each pod has its own IP address. Delete one and look at the replacement.', act: 'delete', after: 'New pod, new address. Anything using the old one is now talking to nobody.' },
  { id: 'service', t: 'A Service', n: 'A Service is a stable address in front of your pods. It finds them by label, not by IP.' },
  { id: 'visitors', t: 'The front door', n: 'This Service is the default kind, a ClusterIP: it only works inside the cluster. Visitors on the internet need a way in: an Ingress, the cluster’s front door.', act: 'traffic', after: 'Visitors come in through the Ingress, and the Service spreads their requests across all pods.' },
  { id: 'unnoticed', t: 'Failure, unnoticed', n: 'Delete a pod while visitors keep coming.', act: 'delete', after: 'The Service skipped the dying pod and picked up its replacement. Nobody noticed.' },
  { id: 'yaml', t: 'Write it down', n: 'In practice you don’t press buttons. You write what you want in a file and apply it. Change the replicas.', act: 'apply', after: 'You said what you want, not how. Kubernetes worked out the rest.' },
  { id: 'hpa', t: 'Let it run itself', n: 'An autoscaler adjusts the copies for you. Change how busy it is.', act: 'hpa', after: 'The autoscaler changed the replica count. You didn’t touch it.' },
  { id: 'router', ch: 'More services', t: 'A router in front', n: 'Soon there will be more services than products, and the browser shouldn’t have to know them all. A router, like a GraphQL gateway, becomes the one API visitors talk to. For each query, it asks products.' },
  { id: 'by-name', t: 'Found by name', n: 'The router doesn’t know where the products pods are. It just asks for “products”, and that Service picks a copy, the same way visitors reach the router.' },
  { id: 'reviews', t: 'A second service', n: 'Product pages also show reviews. That’s a new service with its own Deployment and Service. Deploy it.', act: 'reviews', after: 'Every query now fans out: the router asks products and reviews, then puts the answers together.' },
  { id: 'cascade', t: 'One failure spreads', n: 'Break reviews: scale it to zero, as if a bad release took it down.', act: 'break', after: 'Calls to reviews have nowhere to go. The page needs reviews, so every product page fails, even though products is fine.' },
  { id: 'degrade', t: 'Fail gracefully', n: 'Products are still worth showing without reviews. Make reviews optional, so the router answers with what it has.', act: 'optional', after: 'Pages load again, just without reviews. One broken service no longer takes the others down.' },
  { id: 'mesh-ready', t: 'Many moving parts', n: 'More services, more calls between them, more ways to fail. Before adding anything new, give each service the room it needs.' },
  { id: 'requests', ch: 'Sizing it right', t: 'Asking for room', n: 'Each pod tells the scheduler how much CPU and memory to set aside: its requests. Someone copied a YAML file and gave reviews 2.5 CPUs per pod. Apply it.', act: 'res-requests', after: 'Each computer has 2 CPUs, so the new pods fit nowhere and wait. The old reviews pods keep serving: the update just stalls.' },
  { id: 'right-size', t: 'Ask for what you use', n: 'reviews barely uses CPU, but keeps its reviews in memory: about 400Mi. Ask for 500m CPU or less, and at least 512Mi of memory.', act: 'res-size', after: 'The new pods fit. The scheduler counts requests, not real use, so keep them close to what the app needs.' },
  { id: 'limits', t: 'A ceiling', n: 'A memory limit is the most a container may use. Give reviews one below what its cache needs, and apply.', act: 'res-limit', after: 'Over its limit, the container is killed (OOMKilled) and restarted, waiting longer each time: CrashLoopBackOff. Nothing stopped the update, so no reviews pod works now.' },
  { id: 'warmup', t: 'Warming up', n: 'With a limit that fits, reviews runs fine. But after starting, it needs a few seconds to fill its cache. Restart it and watch the new pods.', act: 'res-restart', after: 'The new pods got calls before their cache was full, and failed them. Without a probe, a running container counts as ready.' },
  { id: 'readiness', t: 'Ready when it’s ready', n: 'A readiness probe asks the pod whether it can serve yet. Until it says yes, the Service sends it nothing and the update waits. Add one.', act: 'res-probe', after: 'New pods stay out of the Service until their cache is warm, and the old ones serve until then. It guards updates too: a pod that never gets ready never replaces one that works.' },
  { id: 'sized', t: 'Sized right', n: 'Requests for the scheduler, limits for safety, probes for traffic. A cache needs memory, a busy API needs CPU. Next: the calls between services.' },
  { id: 'plain', ch: 'A helper in every pod', t: 'Invisible traffic', n: 'These calls travel as plain text. Nobody checks who is calling, and anyone on the network could read them.' },
  { id: 'istio', t: 'Install Istio', n: 'Istio is a service mesh: a layer that manages traffic between services. Start by installing its brain.', act: 'install', after: 'istiod joined the control plane. Your pods haven’t changed yet.' },
  { id: 'sidecar', t: 'The sidecar', n: 'Istio puts a small proxy, Envoy, inside every pod next to your app. Turn it on; pods restart to get one.', act: 'inject', after: 'Every pod now has two containers: your app and its sidecar. Your code didn’t change.' },
  { id: 'proxies', t: 'Talking through proxies', n: 'Calls now leave through one sidecar and arrive at another. In between, the traffic is encrypted automatically. That’s mTLS.' },
  { id: 'strict', t: 'No sidecar, no entry', n: 'A test pod without a sidecar still sends plain calls to products, and they get through. Shut them out.', act: 'mtls', after: 'Plain calls are refused. Only pods with a sidecar and a certificate from istiod get in.' },
  { id: 'price', t: 'The price', n: 'A proxy in every pod costs memory and CPU, and upgrading Istio means restarting every pod. That’s why Istio has a second mode: ambient.' },
  { id: 'ambient', ch: 'One helper per computer', t: 'Ambient mode', n: 'Ambient mode moves the proxy out of your pods. Switch it on; pods restart once to drop their sidecars.', act: 'ambient', after: 'Your pods are back to one container. Each computer now runs a single ztunnel for all its pods.' },
  { id: 'ztunnel', t: 'Still encrypted', n: 'Calls now leave through the ztunnel on one computer and arrive through the ztunnel on another. Still mTLS, with nothing added to your pods.' },
  { id: 'waypoint', t: 'Rules per request', n: 'ztunnel handles connections, not requests. For per-request rules on products, like retries or routing, give it a waypoint.', act: 'waypoint', after: 'Calls to products now pass through the waypoint. Only products pays for it; the router doesn’t need one.' },
  { id: 'compare', t: 'Side by side', n: 'Same app, meshed two ways. Press + on the Deployment and watch what each one costs.', act: 'compare', after: 'Sidecars grow with every pod. Ambient grows with computers.' },
  { id: 'choose', t: 'Which one?', n: 'Both give you mTLS and traffic rules. Sidecars put a full proxy next to every app; ambient shares one per computer and adds waypoints only where you need them.' },
  { id: 'release', ch: 'Shipping changes', t: 'A new version', n: 'products 1.5 is ready. Change the image tag and the Deployment swaps the pods a few at a time, so there are always copies serving.', act: 'release', after: 'Every pod runs 1.5 and visitors never hit a gap. But if 1.5 had a bug, every visitor would have it by now.' },
  { id: 'rollout', t: 'A Rollout', n: 'Argo Rollouts swaps the Deployment for a Rollout: the same job, plus a plan for shipping. Ship 1.6 as a canary: one copy first, then wait.', act: 'canary', after: 'One of the four products pods runs 1.6, so it gets about a quarter of the calls. The Rollout is paused, waiting for you.' },
  { id: 'decide', t: 'Promote or abort', n: 'This is where you check errors and latency, or let Argo check them for you. Happy with 1.6? Promote it. If not, abort.', act: 'decide' },
  { id: 'empty', ch: 'Rendering on the server', t: 'An empty page', n: 'So far the browser builds every page itself: it downloads the app, then asks the router for data. Search engines and slow phones see an empty page until that’s done.' },
  { id: 'ssr', t: 'Render on the server', n: 'Move the rendering into the cluster. A frontend built with React Router on Vite renders each page on the server, after asking the router for the data. Deploy it.', act: 'ssr', after: 'The Ingress now sends visitors to the frontend, and pages arrive ready to read. Only the frontend calls the router.' },
  { id: 'authz', t: 'Only the frontend may call', n: 'Visitors can’t reach the router anymore, but anything in the cluster still can. This test pod calls it directly. Allow only the frontend.', act: 'authz', after: 'ztunnel checks who is calling and refuses everyone but the frontend. No waypoint needed: ztunnel already knows each caller’s identity.' },
  { id: 'start-simple', t: 'Worth it?', n: 'Rendering on the server costs pods, a Deployment and one more thing that can break. It pays off here because pages need to be found and fast. Without that need, an app the browser renders is simpler.' },
  { id: 'the-end', ch: 'The end', t: 'That’s the course', n: 'You started with one computer. Now you have a cluster that heals itself, finds its services by name, encrypts every call, ships safely and renders on the server.' },
  { id: 'playground', t: 'Playground', n: 'Everything from the course, in one place. Change anything and watch what happens.', end: true },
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
export function afterText(beat: number, did: boolean, pendingCount: number, decision: 'promote' | 'abort' | null = null): string | null {
  if (!did) return null;
  if (beat === at('decide')) {
    return decision === 'abort'
      ? 'Back to 1.5 everywhere. Only a quarter of the calls ever reached 1.6.'
      : 'The Rollout finished the job, one pod at a time. Every pod runs 1.6.';
  }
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
