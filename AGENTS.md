# Driftlight

Merge game: Blood engine (WebAssembly) plus a TypeScript and Three.js UI. See README.md for setup.

## Verify

- After engine changes: `pnpm test:engine && pnpm engine && pnpm test && pnpm balance`
- After UI changes: `pnpm check && pnpm build && pnpm test:e2e`

## Rules

- Game rules live in `engine/`, never in the UI. The UI calls actions and plays back events.
- Tunable numbers go in `engine/balance.blood`.
- The engine has no clock and no system randomness in the browser. Pass in elapsed time and a seed.
- Changing `engine/save.blood` means updating `src/engine.ts` and raising `SAVE_VERSION`.
- Diamonds only buy convenience. Nothing may be reachable only by spending them.
- Blood is pre-release and pinned to 0.0.19. Upgrade it on its own, in the README, the CI install
  script and its checksum together.
- Commit messages follow Conventional Commits.
