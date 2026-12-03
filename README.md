# Hex Gambit

A roguelike tactics game on Gliński's hexagonal chess board. Take the enemy king before your
moves run out and keep your own king alive. Captures score Spark x Flame, and the score buys
relics between rounds.

```bash
bun install
bun run dev        # http://localhost:4350
bun run test
bun run typecheck
bun run lint
bun run format:check
bun run build
```

## Duel

Two players share a link and play over a Cloudflare Worker. Each match is one Durable Object
that runs the shared rules in `src/rules/duel.ts` and checks every move.

```bash
bun run duel:dev      # ws://localhost:8787, used by `bun run dev`
bun run duel:deploy   # needs `bunx wrangler login` once
```

The Pages build reads the Worker address from the `DUEL_URL` repository variable
(`wss://hex-gambit-duel.<account>.workers.dev`). Without it, the duel button is hidden.

- `src/rules` holds the game logic (moves, score, relics, run state). It has no DOM or Three.js imports, and tests cover it.
- `src/render` draws the low-res 3D scene with Three.js.
- `src/ui` holds the HTML HUD, hand, shop and overlays.
- `src/game.ts` connects input, rules and animation.
- In dev builds, `window.game` exposes the running game for debugging.
