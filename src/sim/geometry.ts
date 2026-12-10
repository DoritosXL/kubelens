export interface Point {
  x: number;
  y: number;
}

/** Service pill: centre x, top, middle and bottom y, right edge x. */
export interface ServiceAnchor {
  x: number;
  t: number;
  m: number;
  b: number;
  r: number;
}

/** Screen positions (relative to the app root) the traffic layer draws between. */
export interface Geometry {
  visitor?: Point;
  svc: Partial<Record<string, ServiceAnchor>>;
  pods: Record<string, Point>;
  /** Node id → centre of its ztunnel strip (ambient mode only). */
  zt: Record<string, Point>;
}

/** Read anchor positions from the DOM. Returns null until a frontend Service exists. */
export function measureGeometry(root: HTMLElement): Geometry | null {
  const cr = root.getBoundingClientRect();
  const g: Geometry = { svc: {}, pods: {}, zt: {} };

  root.querySelectorAll('[data-explain^="service"]').forEach(el => {
    const key = el.getAttribute('data-explain')!;
    const r = el.getBoundingClientRect();
    g.svc[key === 'service' ? 'frontend' : key.split(':')[1]] = {
      x: (r.left + r.right) / 2 - cr.left,
      t: r.top - cr.top,
      m: (r.top + r.bottom) / 2 - cr.top,
      b: r.bottom - cr.top,
      r: r.right - cr.left,
    };
  });

  // Requests leave from the left edge of the visitors' screen.
  const vis = root.querySelector('[data-explain="visitor"] .kl-visitors__screen');
  if (vis) {
    const r = vis.getBoundingClientRect();
    g.visitor = { x: r.left - cr.left, y: (r.top + r.bottom) / 2 - cr.top };
  }

  root.querySelectorAll('[data-explain^="pod:"]').forEach(el => {
    const id = el.getAttribute('data-explain')!.slice(4);
    const r = el.getBoundingClientRect();
    g.pods[id] = { x: (r.left + r.right) / 2 - cr.left, y: r.top + 4 - cr.top };
  });

  root.querySelectorAll('[data-explain^="ztunnel:"]').forEach(el => {
    const id = el.getAttribute('data-explain')!.slice(8);
    const r = el.getBoundingClientRect();
    g.zt[id] = { x: (r.left + r.right) / 2 - cr.left, y: (r.top + r.bottom) / 2 - cr.top };
  });

  return g.svc.frontend ? g : null;
}

/** Service → pod curve. */
export const svcToPod = (sv: ServiceAnchor, p: Point) =>
  `M${sv.x} ${sv.b} C${sv.x} ${sv.b + 50}, ${p.x} ${p.y - 50}, ${p.x} ${p.y}`;

/** Visitors (to the right of the cluster) → into the side of the Service. */
export const visitorToSvc = (v: Point, sv: ServiceAnchor) => {
  const pull = Math.max(40, (v.x - sv.r) / 2);
  return `M${v.x} ${v.y} C${v.x - pull} ${v.y}, ${sv.r + pull} ${sv.m}, ${sv.r} ${sv.m}`;
};

/** Visitor → through the Service → pod. */
export const visitPath = (v: Point, sv: ServiceAnchor, p: Point) =>
  `${visitorToSvc(v, sv)} L${sv.x} ${sv.m} L${sv.x} ${sv.b} C${sv.x} ${sv.b + 50}, ${p.x} ${p.y - 50}, ${p.x} ${p.y}`;

/** Pod → up to the bottom of a Service → down to another pod. */
export const hopPath = (a: Point, sv: ServiceAnchor, p: Point) =>
  `M${a.x} ${a.y} C${a.x} ${a.y - 60}, ${sv.x} ${sv.b + 60}, ${sv.x} ${sv.b} C${sv.x} ${sv.b + 50}, ${p.x} ${p.y - 50}, ${p.x} ${p.y}`;

/**
 * Smooth path through a list of stops. Each leg leaves and arrives vertically,
 * so dots rise out of a pod, dip into a Service, and drop into the next stop.
 */
export function chainPath(stops: Point[]): string {
  if (!stops.length) return '';
  let d = `M${stops[0].x} ${stops[0].y}`;
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1];
    const b = stops[i];
    const down = b.y >= a.y;
    const reach = Math.min(60, Math.max(18, Math.abs(b.y - a.y) * 0.6));
    d += ` C${a.x} ${a.y + (down ? reach : -reach)}, ${b.x} ${b.y + (down ? -reach : reach)}, ${b.x} ${b.y}`;
  }
  return d;
}

