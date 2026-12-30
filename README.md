# Cheeseville: The Long Night (Gate slice)

A two-night vertical slice: plan by evening, fight by moonlight. three.js r188, plain ES modules, no build step.

## Run

Serve the folder over HTTP (modules do not load from `file://`):

    python3 -m http.server 8000

Then open http://localhost:8000/. All paths are relative, so it also works from a subfolder.

## Controls

| Action | Desktop | Phone |
|---|---|---|
| Move | WASD or arrows | Drag on the left |
| Crown Combo | J or left click | Crown |
| Mayor's Bark | K | Bark |
| Wheel Roll | Space | Roll |
| Squad: with me / hold here | L | Squad button |
| "Now, Bella!" | E twice | Tap Indy twice |
| Town map (half speed) | Tab | Minimap |
| Pause | Esc or P | Pause button |
| Sound on or off | Speaker button | Speaker button |
| Skip the camera drop | Any key or click | Tap |

## Rules worth knowing

- Unspent wheels sit in the stores, where cats can steal them. The night is lost only if the Great Wheel leaves by the gate.
- The court opens either Main Street or the dead-end cellar. "Now, Bella!" turns it, tips its riders down the open street and springs every primed trap with a cat near it.
- One Great Move per night. A squad left holding on the court rewinds it once.
- There is one Gouda Gun. Placing it again moves it. A sprung net re-arms after 16 to 24 seconds.
- A squad next to the Gouda Gun doubles its fire rate. Next to a damaged wall, it repairs it.
- Cheese that survives a night ripens. Moving it makes it Fresh again. Ripe and Vintage cheese draws an extra cat.
- On Night Two, Daisy sends more cats down the route you guarded least, and every third cat hops the floor trap you used most.
- Closing the game mid-night returns you to that evening's plan.

## Files

| File | Role |
|---|---|
| `src/config.js` | Layout, costs, cat stats, waves. Start here for tuning. |
| `src/plan.js` | Evening rules, chalk plan, Daisy's memory and reply, dawn income |
| `src/sim.js` | The night, fixed 60 Hz step, no rendering |
| `src/characters.js` | One factory per character, and the GLB manifest |
| `src/geom.js`, `src/actors.js`, `src/world.js` | Geometry helpers, instanced drawing and poses, the district |
| `src/view.js` | Camera, animation, effects |
| `src/ui.js`, `src/input.js`, `src/audio.js`, `src/perf.js`, `src/main.js` | Screens, controls, synthesized sound, frame timing, game flow |
| `tests/` | Rule tests and scripted players |

## URL parameters

- `?stats=1` shows a small overlay under the status block: FPS, average FPS, 1% low, frames over 33 ms, draw calls, triangles and JS heap (where the browser reports it). It is hidden otherwise.
- `?skipintro=1` skips the title and starts a new game at the first evening. This replaces any saved evening.
- `?debug` shows the same overlay, adds detailed timing to the pause menu and exposes the internal `window.__cv` object.
- `?debug&stress` adds 20 cats at the start of the night. `&keep` stops the game turning shadows off when frames run slow.

## Test hooks

`window.__slice` is always available and calls the same functions as the buttons. Actions return `false` (`toggleSquad()`: `null`) when they do not apply in the current phase.

| Hook | What it does |
|---|---|
| `state()` | `{phase, paused, night, wheels, greatWheelSafe, catsAlive, catsCaptured, bellaWinded, courtPosition, placed, result}` |
| `start()` | New game, first evening |
| `place(type, spotId)`, `setCourt(pos)` | Evening only. Valid ids are in `__slice.types` and `__slice.spots`; `pos` is `'A'` (Main Street) or `'B'` (cellar) |
| `ready()` | Build the chalk plan and let Daisy answer |
| `skipDaisy()` | Go straight to "Change one thing?" |
| `go()` | Start the camera drop from any evening phase |
| `triggerTwoTaps()`, `toggleSquad()` | "Now, Bella!" and the squad button |
| `winNight()`, `loseNight()` | End tonight at once, starting it first if needed |
| `continueDawn()` | Press Continue at dawn, or Retry night after a loss |
| `setTimeScale(x)` | Simulation speed, 0 to 50 |
| `errors` | Uncaught errors, failed loads and `console.error` calls since page load |

- `phase` is `title`, `plan`, `reply`, `fix`, `drop`, `night`, `dawn`, `lost` or `end`.
- `bellaWinded` runs from 0 to 1; at 1 she is curled up.
- `placed` holds `{spot, type, age, spent}`; `age` is 0 Fresh, 1 Ripe, 2 Vintage.
- `result` is `null`, `'won'` or `'lost'`.
- Waves use a fixed seed, so each night is the same every time.

## Swapping in Game Art's models

`src/characters.js` has one factory per character and an `ASSET_MANIFEST` of GLB names, all `null` for now. The TODO in `createCharacter()` marks where loaded parts go; the notes at the top of the file list the part names and attributes a model needs. Nothing is fetched.

## Test

    node --test tests/sim.test.mjs
