# Sunset Ridge Rush

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/hanafixampret/makefun-racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/hanafixampret/makefun-racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A top-down circuit racing game built for the make.fun **best-racing-game-20261202-2000** bounty. Race three laps of the Sunset Ridge circuit against three rival drivers: brake early for the hairpin, ride the boost pads, dodge the oil slicks, and hold the racing line to take the chequered flag first.

## How to play

- **Steer:** ← → or A / D
- **Accelerate:** ↑ or W — **brake / reverse:** ↓ or S
- **Handbrake drift:** Space
- **Pause:** P or Esc — **restart race:** R — **mute:** M
- Mouse / touch: click to start, on-screen pedal buttons work too.

The whole circuit is on screen at once: watch the corners ahead, keep two wheels on the asphalt (grass is slow), and mind the lap counter, speed readout and race position in the HUD. First across the line after lap 3 wins.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Static files only — `game/` plays from any static server with no network requests. `main.ts` (Node 22, standard library only) hands the game in: `MAKEFUN_OUTPUT_DIR=out node main.ts`.

## Screenshots

`screenshots/` holds real renders of the game: the starting grid, a mid-race battle, and the finish.
