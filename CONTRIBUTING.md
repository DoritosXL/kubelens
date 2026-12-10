# Contributing

## Adding a step to the story

The story is a list of beats in `src/story/beats.ts`. To add one:

1. Add it to `BEATS`.
2. If it needs its own state, set it up in `goTo` in `src/sim/sim.ts`.
3. Add a step for it in `e2e/story.spec.ts`.
