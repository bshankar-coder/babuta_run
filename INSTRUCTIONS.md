# BABUTA - Racing Game: project context

This document describes the implemented game so future contributors can continue
without the original conversation. Agent working rules live in [AGENTS.md](AGENTS.md).
The quick start lives in [README.md](README.md).

## User requirements and current state

The original request was a playable 3D bike racing game controlled with arrow keys.
The next feature added an opening bike selection screen with exactly three options.
The user then requested stopping the development server; it was stopped.

The project is implemented locally. No hosted deployment has been configured.
The latest gameplay smoke test and production build passed after bike selection
was added. Browser visual verification was unavailable in that session.

## Player flow

1. Open the welcome screen with **Start Game**, **Options**, and **About**.
   Options provides engine sound and fullscreen controls plus driving instructions;
   About explains the circuit, bikes, countdown, and best lap. Back buttons or Escape
   return to the welcome screen. Sound defaults to on and lasts for the session.
   **Start Game** (or Enter on the welcome screen) opens the garage, where BABUTA
   R600 is selected by default. Click a card, use left/right arrows, or press 1, 2,
   or 3 to select. The garage has a **Main menu** button.
2. Click **Ride this bike** or press Enter for a five-second red-light countdown.
   Two lamps at the start gate and an on-screen signal turn from red to green to
   launch all five bikes (the player and four rivals) and start the lap timer.
   All five wait in separate lanes inside the road, five meters behind the stripe.
   On green each gets an initial 6 m/s rolling launch; the player then uses the
   accelerator to build speed, while rivals accelerate to their cruising speeds.
   Replay restores all five grid positions. Holding the accelerator
   during red is allowed but cannot move the bike. Pause or focus loss freezes the
   countdown; replay repeats it. Pressing the accelerator while still choosing a
   bike does not start the game.
3. Drive around Red Rock Circuit and complete three laps. Leaving the asphalt slows
   the bike; straying far from the road automatically returns it to the circuit.
4. Pause and resume as needed. The result screen shows the best lap and offers
   **Ride again**. Replay retains the chosen bike; the current game does not offer
   bike switching during a ride.

## Bikes

| Bike | Appearance | Top speed | Acceleration parameter | Handling multiplier |
| --- | --- | --- | --- | --- |
| BABUTA R600 | Red body, light suit | 219.6 km/h (card: 220) | 12 | 1.00 |
| SWIFT S400 | Teal body, pale green suit | 194.4 km/h (card: 194) | 14 | 1.24 |
| NOVA X900 | Gold body, dark suit | 237.6 km/h (card: 238) | 10.8 | 0.90 |

These are arcade physics parameters, not specifications of real motorcycles.
Internal speed is in meters per second; the HUD multiplies it by 3.6. Acceleration
parameters are applied before drag and off-road penalties. Fairing width and
windscreen height also vary between the three player bike options.

## Controls

| Input | Action |
| --- | --- |
| Left/right arrows in the garage | Select a bike, wrapping through the three options |
| 1 / 2 / 3 in the garage | Select the corresponding bike |
| Enter on the welcome screen | Open the garage |
| Enter in the garage | Confirm selection and start the countdown |
| Escape before a ride | Return to the welcome screen |
| Up arrow during a ride | Accelerate |
| Down arrow during a ride | Brake forward motion to a stop, then keep holding to reverse |
| Left/right arrows during a ride | Steer |
| R | Return to the nearest road position and stop |
| Space / Escape / P | Pause or resume during a ride |
| On-screen arrows | Touch driving controls on devices with coarse pointers |
| Sound button | Enable or mute engine, countdown, and green-light sounds |
| Fullscreen button | Toggle browser fullscreen when supported |

Losing browser focus clears held keys and pauses an active ride. Sound is on by
default; confirming a bike initializes browser audio through that user interaction.
The engine idles during the countdown. Five short beeps mark 5, 4, 3, 2, 1;
a higher, longer tone marks green. The sound toggle mutes engine and signal sounds.
Pause stops signal sounds and freezes their countdown; replay repeats the cues.

Reverse is limited to 8 m/s (28.8 km/h), or 4 m/s (14.4 km/h) off-road. The HUD
shows **R** and the absolute speed. Releasing down coasts to a stop; up brakes
reverse motion to zero before accelerating forward. Holding both up and down
brakes to a stop. Steering changes heading according to the direction of travel,
and collisions work in both directions. The touch down arrow also brakes/reverses.

## Implementation details

- `src/main.js` creates the renderer, scene, terrain, rock formations, cacti, road,
  start gate, motorcycles, rivals, and chase camera procedurally.
  A shader sky dome supplies the blue-to-warm horizon and sun disc, with matching
  directional light and distance fog. A local reflection texture lights glossy
  paint and metal. Sand and asphalt have generated grain and bump maps; road UVs
  use distance along the shared curve. Vertex colors draw alternating curb blocks
  without separate draw calls for each block. Rocks and cacti are batched by
  geometry/material into instanced meshes; their collision areas remain separate.
  Bike wheels rotate with signed speed; headlights and tail lights are emissive,
  and the player's tail light brightens when braking in either direction.
  Pixel ratio remains capped at 2 and the single shadow map remains 2048 square,
  covering a tighter area around the rider for sharper nearby shadows.
- A closed `CatmullRomCurve3` supplies the track. Road geometry, AI rider positions,
  nearest-road lookup, lap checkpoints, and minimap use this shared curve.
- The player steers freely in world coordinates. Rivals follow the curve.
  Circular ground-plane hit areas block the player against rocks, cacti, roadside
  posts, gate supports, and rival bikes. Head-on scenery impacts stop the player;
  glancing impacts reduce speed, and rival contact slows both bikes. Contacts
  separate the player from objects and briefly show a collision message. These
  are arcade approximations, with no crash animation or damage simulation.
  Rivals stay in their lanes; they do not independently collide with scenery.
  Movement is divided into steps of at most 25 cm to prevent tunneling at speed.
  Rock sizes are limited to keep their hit areas clear of the racing surface.
- Three sequential checkpoints and a subsequent forward crossing of the painted
  start/finish stripe within the road count a lap. Crossing the spline's internal
  wrap, reversing across the stripe, or resetting does not complete a lap.
  The race ends after three laps.
- `bikeOptions` defines appearance and physics; `selectBike()` applies appearance,
  updates selected UI state, and refuses changes once the ride starts.
- `state.screen` separates welcome, options, about, garage, and race input modes.
  `showMenu()` changes visible menu panels, clears held keys, and moves focus.
  The pre-race menu hides the gameplay HUD; driving controls cannot start a race.
  `src/menu.css` styles the welcome, Options, and About screens.
- `state` tracks the ride, speed, heading, steering, laps, timing, and checkpoints.
  `reset(true)` resets the race; `reset()` returns the player to nearby asphalt.
- `frame()` handles the start countdown, movement, rivals, camera, audio, HUD, and
  rendering. Movement stops during the red-light countdown, pause, or finish.
  The countdown uses capped frame delta time, so background stalls cannot skip it.
- Best lap time is stored under `babuta-best` in browser local storage. Existing
  `apex-best` records are read as a fallback and copied to the new key, preserving
  records from before the rename. Best lap is shared across bike choices. Storage
  access is wrapped to tolerate unavailable storage.
- Inline SVG supplies the selection card illustrations. The 3D scene needs no
  external image downloads. Google Fonts is requested by CSS, with local fallbacks.
- The game has no backend, authentication, multiplayer, or remote score service.

## Running and validating

Install dependencies with `npm.cmd ci`, then use `npm.cmd run dev` when a local
preview is needed. Vite normally serves `http://127.0.0.1:5173/`; use the URL it
actually prints if that port is occupied. Stop the owned server with Ctrl+C.

`npm.cmd test` runs `tests/smoke.mjs`. It executes the game module in a Node VM with
real Three.js geometry and mocked browser/rendering interfaces. It checks welcome
navigation, menu focus, Options sound/fullscreen wiring, input gating, bike
selection, keyboard navigation, model colors and selected stats, the start gate,
movement, steering, braking, pause, reset, lap completion, best-lap recording,
replay, and blocking bike changes during a ride. The harness strips imports from
`main.js`; update it if the application is split into additional JavaScript modules.

`npm.cmd run build` produces `dist/`. Vite currently reports a bundle-size advisory
because Three.js is included; this does not fail the build. `npm.cmd run preview`
serves the production build.

For browser QA, check all three selections, keyboard and pointer confirmation,
driving after selection, pause/resume, reset, replay, and narrow-screen scrolling.
Confirm that no keys remain held across the selection-to-driving transition.
Build and smoke-test success do not establish visual or audio correctness.
