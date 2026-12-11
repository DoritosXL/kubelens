/** Hover time before an element is explained in the panel. */
export const HOVER_DELAY_MS = 1000;
/** How long a passive beat stays before the Next marker appears. */
export const PATH_DELAY_MS = 4000;
/** Pod slots per node. */
export const PODS_PER_NODE = 4;
/** Delay after an action before the Next marker appears. */
export const ACTION_SETTLE_MS = 1400;
/** How often the simulation ticks. */
export const TICK_MS = 300;
/** How often the traffic layer considers sending a request. */
/** Sideways slide when live traffic is switched (matches .kl-track in CSS). */
export const SLIDE_MS = 850;
/** Moving to the next beat: the scene leaves, then the new one arrives. */
export const TRAVEL_OUT_MS = 260;
export const TRAVEL_IN_MS = 480;
export const SPAWN_MS = 60;
/** Max number of nodes the user can have. */
export const MAX_NODES = 5;
/** What each computer can give its pods: 2 CPUs (in millicores) and 4 GiB (in MiB). */
export const NODE_CPU = 2000;
export const NODE_MEM = 4096;
/** Memory the reviews cache really uses once it's full. */
export const REVIEWS_USES_MEM = 400;
/** How long reviews takes to fill its cache after starting. */
export const WARM_MS = 3000;
