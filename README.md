# Sky Ring Flight

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/TonyTCFu/sky-ring-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/TonyTCFu/sky-ring-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A golden-gate slalom over a mountain valley, built for the make.fun
"best flight game" bounty. Take off from the valley strip, thread twelve
golden gates in order before the clock runs out, and land to refuel and
repair when the gauges say so. Every course after the first is tighter,
windier, and flown at a different hour.

## Fly it

Open `game/index.html` in a desktop browser — no build step, no network —
or serve it locally:

```sh
node serve.ts        # then open http://localhost:8080
```

| Control | Action |
| --- | --- |
| Arrows / WASD | pitch and bank |
| Hold mouse | steer |
| Shift / Ctrl (or R / F) | throttle up / down |
| Space | wheel brake |
| C | chase / cockpit camera |
| P · M · R | pause · mute · restart |

## The sortie

- **Gates** pay 500 points and +14 s; a dead-centre pass pays 800 and +18 s.
  Clipping a rim costs hull. The next gate wears a light pillar and a HUD arrow.
- **Fuel and hull** turn the run into decisions: full throttle drinks fuel,
  rough landings bend the airframe, and only the runway strip refuels and repairs.
- **Flight model**: throttle/drag/gravity energy trade, banked-lift turns,
  stall with nose-drop and warner, ground effect-free honest landings —
  aligned, gentle and slow, or it hurts.
- **World**: procedural ridged mountains, a river valley with water, cumulus
  clouds, day and sunset skies, a marked runway with edge lights and windsock.
- **Cockpit**: six lit round gauges (airspeed, attitude, altimeter, turn,
  heading, fuel), throttle quadrant and yoke; chase view shows the full
  cream-and-crimson tourer with nav lights and prop blur.
- **Sound**: procedural WebAudio piston engine, slipstream, gate chimes —
  no audio files.

Source is split one job per file under `game/src/` (`terrain.js`,
`physics.js`, `rings.js`, `aircraft.js`, `hud.js`, `camera.js`, `input.js`,
`audio.js`, `shots.js`, `main.js`). Screenshots are real frames of the game,
staged by `shots.js` behind `?shot=cover|cockpit|runway|sunset`.

## Handing in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the kit's `vendor/makefun-game.ts`.

Built with an AI agent for [make.fun](https://make.fun) — referral code `88s07mmv`.
