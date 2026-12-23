# Driftlight

A browser merge game. The rules are written in [Blood](https://blood-lang.org) and compiled to
WebAssembly. TypeScript and Three.js draw the island.

**Play it:** https://jackmcpickle.github.io/mcpickle-merge/ (each merge to `main` publishes once its checks
pass; saves stay in your browser)

## Set up

```sh
mise install
pnpm install
brew install llvm lld   # the WebAssembly compiler and linker
curl -fsSLO https://github.com/anomalyco/blood/raw/v0.0.19/tools/install/install.sh && sh install.sh --version 0.0.19
pnpm engine             # builds public/engine.wasm
pnpm dev
```

## Commands

| Command                      | Does                                                  |
| ---------------------------- | ----------------------------------------------------- |
| `pnpm engine`                | Builds the Blood engine                               |
| `pnpm test:engine`           | Runs the engine's own tests                           |
| `pnpm balance [games]`       | Plays simulated games and checks the balance targets  |
| `pnpm test`, `pnpm test:e2e` | Wrapper tests, browser tests (run `pnpm build` first) |
| `pnpm check`                 | Format, lint, types and dead code                     |

## Where things live

- `engine/balance.blood`: every tunable number. Start here to change how the game feels.
- `engine/game.blood`: the rules. `save.blood` is the save format and the view the UI reads.
- `src/engine.ts`: the typed wrapper. Its offsets mirror `engine/save.blood`.
- `src/models.ts`: the 3D models. `src/scene.ts` draws them. `src/main.ts` is input and HUD.
- [`docs/game-design.md`](docs/game-design.md): the design, its sources and its targets.
