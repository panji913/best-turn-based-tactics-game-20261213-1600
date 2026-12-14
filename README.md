# best-turn-based-tactics-game-20261213-1600

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/panji913/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/panji913/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Emberfall Tactics** — a complete turn-based tactics game in the browser: five heroes cross a river to rout Warlord Vess and the Ember Keep garrison. Units act in speed order on an 11×8 grid where pinewood cover, high rock, ruins, a bridge, and the healing keep all change the plan. Every class has a cooldown ability (shield-bash stun, ember charge, piercing shot, area cinderburst, mend), every blow is previewed with damage, hit chance, crit, and counterattack before you commit, and the enemy AI hunts wounded heroes and healers, takes cover, and guards the keep. Keyboard and mouse, no build step, no network.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Hand in / verify the entry bundle locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## How it plays

- **Turn order ribbon** — heroes and foes interleave by speed; plan who acts next, not just whose phase it is.
- **Movement** — click a blue tile; terrain costs shape the route (pinewood and high rock cost 2, the river is impassable except at the bridge).
- **Combat forecast** — damage, hit %, crit %, terrain cover, lethality, and the counterattack, computed by the same function that resolves the blow.
- **Abilities** — one per class with cooldowns; the pyromancer's cinderburst hits allies too, so positioning matters.
- **Enemy AI** — scores every reachable tile by expected damage, kills, wounded/healer priority, cover, and counterattack risk; Vess guards the keep instead of chasing.
- **Win / lose** — rout the garrison before round 18 ends; lose if the company falls or time runs out.
- **Keys** — arrows/WASD cursor, Enter confirm, Esc back, 1 attack, 2 ability, Space wait, T enemy threat range, R restart.

## Layout

- `game/index.html` — page, styling, sidebar panels
- `game/src/config.js` — terrain, classes, map, roster
- `game/src/state.js` — game state, initiative queue, seeded RNG
- `game/src/rules.js` — movement, forecast, combat resolution
- `game/src/ai.js` — enemy planning and threat tiles
- `game/src/render.js` — canvas board, unit silhouettes, overlays
- `game/src/main.js` — input, turn flow, sidebar UI, animation
- `main.ts` — copies `game/` + `screenshots/` to the output dir and writes `dossier.json`
- `screenshots/` — four real renders of the game (move, forecast, mid-battle, victory)

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
