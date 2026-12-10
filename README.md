# Kubelens

Learn Kubernetes and Istio by playing with a cluster. Run a pod, kill it, scale
up, unplug a computer, add a service mesh, and watch what happens.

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
2. **Talking to each other**: pod IPs, Services, YAML, autoscaling
3. **A helper in every pod**: Istio sidecars, mTLS
4. **One helper per computer**: ambient mode, ztunnel, waypoints

## Project layout

```
src/sim         the simulation
src/story       the story beats and all the text
src/components  the scene
e2e             Playwright tests
```

Built with React, Vite and [dstark](https://dstark.vercel.app).
