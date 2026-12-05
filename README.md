# BABUTA - Racing Game

A browser-based 3D motorcycle game built with Three.js and Vite. Procedural scenery and bike models require no downloaded image assets.

The desert scene includes a gradient sky, warm sunlight, distance haze, sharper
shadows, textured asphalt and sand, and red-and-white curbs. Bikes have reflective
paint, detailed wheels that spin as they move, headlights, and brighter brake
lights. Rocks and cacti use instanced rendering to reduce draw calls.

## Project documentation

- [AGENTS.md](AGENTS.md): guidance for coding agents, source layout, and verification rules.
- [INSTRUCTIONS.md](INSTRUCTIONS.md): game behavior, bike stats, controls, architecture, and current project context.

## Play locally

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. On Windows PowerShell, use `npm.cmd` if script execution policy blocks `npm`.

The welcome screen has **Start Game**, **Options**, and **About**. Start Game opens map selection first. Choose **Red Rock Circuit** (balanced), **Copper Canyon** (technical corners), or **Sun Dune Speedway** (long straights). Click a map or use left/right arrows or 1/2/3, then click **Choose your bike** or press Enter to open the garage. Route previews and distances describe the actual circuits. **Change Map** or Escape in the garage returns to map selection; Escape there returns to the main menu.

Options lets you toggle game sound or fullscreen and review the controls. About explains the race. Sound defaults to on and starts with the race countdown after you confirm your bike. Your setting applies to the current session. Each map has its own best lap; existing Red Rock records are preserved.

Choose one of three bikes in the garage: the balanced red BABUTA R600, agile teal SWIFT S400, or fast gold NOVA X900. Click a card or use left/right arrows (or 1/2/3), then click **Ride this bike** or press Enter. Each bike has its own appearance, acceleration, handling, and top speed.

Five bikes race: your selected bike and four rivals. All five line up inside the road behind the start stripe. The start gate and on-screen signal show red for five seconds, then all five launch together on green and the lap timer starts. Your bike gets a short rolling launch; use the accelerator to keep building speed. You can hold the accelerator while waiting. Pausing or losing focus pauses the countdown; **Ride again** restores the grid and repeats it.

- **Up arrow:** accelerate
- **Down arrow:** brake, then keep holding to reverse (up to 29 km/h; 14 km/h off-road)
- **Left / right arrows:** steer
- **R:** return to the nearest part of the road
- **Space / Escape / P:** pause or resume
- **Enter:** open map selection from welcome; confirm a map to open the garage; confirm the bike in the garage

The gear indicator shows **R** when reversing. Release down to coast to a stop,
or press up to brake and drive forward. Left/right steering works in reverse;
the bike turns in the opposite direction as it backs up. Both direction keys
together brake to a stop. The on-screen down arrow uses the same controls.

Complete three laps of the circuit. Best lap time is saved locally in your browser. Leaving the asphalt slows the bike. Rocks, cacti, roadside posts, gate supports, and rival bikes block your bike: head-on scenery impacts stop it, glancing impacts slow it, and bike contact slows both riders. A collision message appears briefly. Steer toward a clear path or press **R** to return to the road. Touch controls are included for mobile devices. Hear five countdown beeps, a higher, longer tone on green, and engine sound from the countdown onward. The sound button in the upper right mutes or enables all game audio.

`npm run build` creates a production build in `dist/`. `npm run preview` serves that build.

`npm test` checks map selection and the actual game loop on all three circuits with a simulated renderer: acceleration, steering, braking, pause, reset, crossing the finish line, separate lap records, and replay. This does not replace visual testing in a WebGL browser.

## GitHub Pages

The Pages workflow in `.github/workflows/deploy.yml` installs locked dependencies,
runs the smoke tests, builds the game, and deploys `dist/` on pushes to `main`.
It can also be started manually from the repository's Actions tab.

In the repository's **Settings → Pages**, set **Source** to **GitHub Actions**.
After a successful deployment, the expected game URL is
https://bshankar-coder.github.io/babuta_run/.
The Vite base path is `/babuta_run/`; update `vite.config.js` if the repository
name or hosting path changes. Deployment status is available in the Actions tab.
