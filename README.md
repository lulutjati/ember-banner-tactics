# ember-banner-tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/lulutjati/ember-banner-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/lulutjati/ember-banner-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Ember Banner Tactics** — an original turn-based tactics campaign in the browser.
Lead five banner-companions (knight, archer, ember mage, cleric, banner rider)
across three maps — a river ford, a thornwood ambush and the ashen keep — against
an enemy force that plans its moves with the same damage forecasts you see.

- Grid tactics with movement ranges (terrain costs), weapon-range rings, a visible
  turn-order bar, and a toggleable enemy danger zone
- Combat forecasts before you commit: damage, hit %, crit, counterattack, lethal
- Terrain that changes the plan: forest cover, hill range for archers, healing forts,
  rivers and bridges, gates and walls
- Class combos: Bulwark shielding, ember splash, rider Charge, cleric Mend, speed doubles
- Enemy AI that scores every reachable tile and target, hunts your healer and finishes
  wounded units
- Procedural canvas art, synthesized WebAudio sound and music, zero dependencies,
  no network — static files only

## Run it

```sh
node serve.ts        # then open http://localhost:8080
# or serve game/ with any static HTTP server
```

Hand-in program (copies `game/` + `screenshots/` to the output and writes the dossier):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Controls: click a unit (blue = move range, red = weapon range), click a tile to move,
click a foe for the forecast and again to strike. Arrows/WAS cursor, Enter confirm,
Tab next unit, D danger zone, E end turn, M mute, H help.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
