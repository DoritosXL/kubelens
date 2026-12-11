# Kubelens

Learn Kubernetes and Istio by playing with a cluster. Run a pod, kill it, scale
up, unplug a computer, add a service mesh, ship a canary, and watch what happens.

Hover over anything for a second to see what it is. Desktop only.

## Getting started

```bash
yarn
yarn dev
```

```bash
yarn test    # unit tests
yarn e2e     # Playwright (run `npx playwright install chromium` once)
yarn build
```

## Controls

- `→` / `←` to move through the story
- The menu (top right) to jump to any part or change the speed
- The round icon on the cluster's top right pauses the traffic
- `Esc` three times unlocks everything

## The story

1. **The basics**: nodes, pods, Deployments, self-healing, scaling, node failure
2. **Talking to each other**: pod IPs, Services, Ingress, YAML, autoscaling
3. **More services**: a router in front, a second service, failing gracefully
4. **Sizing it right**: resource requests, memory limits and CrashLoopBackOff, readiness probes
5. **A helper in every pod**: Istio sidecars, mTLS
6. **One helper per computer**: ambient mode, ztunnel, waypoints
7. **Shipping changes**: rolling updates, Argo Rollouts canaries
8. **Rendering on the server**: a React Router frontend in the cluster, locking down who may call the router

Every step links to the official docs for what it covers.

## Project layout

```
src/sim         the simulation
src/story       the story beats and all the text
src/components  the scene
e2e             Playwright tests
```

Built with React, Vite and [dstark](https://dstark.vercel.app).
