# Alpine Dawn Rescue

[![make.fun](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/c/best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/ayangg88/best-flight-game-20261126-0057-v5-alpine/rank.svg)](https://make.fun/c/best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/ayangg88/best-flight-game-20261126-0057-v5-alpine/reward.svg)](https://make.fun/c/best-flight-game-20261126-0057)

A dawn mountain STOL rescue flight game. Fly a bush plane on rescue sorties through a high
alpine valley at sunrise — alpenglow snow peaks, valley fog, pine forests, frozen lakes and
tiny mountain airstrips. Land soft, mind the fuel, thread the rings before the sun clears
the ridge.

## How to play

Open `game/index.html` in desktop Chrome (or run `node serve.ts` and visit
http://localhost:8080). No network, no build step — static files only.

| Key | Action |
| --- | --- |
| W / S or ↑ / ↓ | Throttle up / down |
| A / D or ← / → | Bank and turn |
| Mouse drag | Steer (bank toward the drag) |
| Mouse wheel | Throttle |
| X | Drop a supply crate |
| C | Toggle chase / cockpit camera |
| P or Esc | Pause |
| M | Mute sound |
| 1 / 2 / 3 | Pick a mission on the title screen |
| Space / click | Start, restart |
| R | Restart the mission |

## Missions

1. **Climber Pickup** — land on the high strip at 6.2 km, wait for the climber, and bring
   them home to the base strip.
2. **Supply Drop** — drop all 3 crates on the orange target beside the refuge hut at
   3.4 km, then land home.
3. **Sunrise Ring Tour** — thread all 8 dawn rings down the valley before time runs out,
   then land home.

Fuel burns with the throttle and the tank is small on purpose: land on a strip to refuel.
Mountain wind gusts push you sideways and downdrafts hug the ridge walls. Below stall
speed the wing quits and the nose drops. A soft landing scores; a hard one costs damage;
the rock costs everything.

Best times are saved in your browser per mission.

## Files

- `game/src/config.js` — tuning, palette, missions, scoring
- `game/src/random.js` — seeded random numbers and smooth noise
- `game/src/terrain.js` — the valley: heightfield, strips, hut, lakes, pines, rings, wind
- `game/src/plane.js` — the flight model: throttle, lift, stall, bank, fuel, landings, crashes
- `game/src/flight.js` — the sortie: missions, rings, crates, pickup, clock, score
- `game/src/input.js` — keyboard and pointer input
- `game/src/audio.js` — procedural WebAudio: engine, wind, and event sounds
- `game/src/render.js` — all drawing: dawn sky, ridges, valley, plane, cockpit, HUD, dials
- `game/src/shots.js` — the screenshot scenes, flown by an autopilot on the real rules
- `game/src/main.js` — boot and the game loop

---

Built for the [make.fun best flight game bounty](https://make.fun/c/best-flight-game-20261126-0057).
Referral code: `ye9vf8mj`
