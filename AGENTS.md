# Agent guidance

This file applies to the entire BABUTA - Racing Game project. Read
[INSTRUCTIONS.md](INSTRUCTIONS.md) for product behavior and implementation context,
and [README.md](README.md) for the quick start.

## Project

- A browser-based 3D motorcycle racing game with Three.js, plain JavaScript ES
  modules, CSS, and Vite. There is no application framework or backend.
- Keep arrow-key driving and the opening screen with three selectable bikes.
- Preserve the desert setting, chase camera, warm colors, and BABUTA branding
  unless the user requests a design change.
- The user requested that the local server be stopped. Leave it stopped for
  documentation or other work that does not need a preview. Start a preview only
  when requested or needed for the active task; report its URL and running state.

## Source map

| Path | Purpose |
| --- | --- |
| `index.html` | Game HUD, selection cards, inline bike illustration, and overlays |
| `src/main.js` | Scene generation, bike models, selection, input, physics, timing, audio, and rendering |
| `src/style.css` | Main game styles; currently compressed CSS |
| `src/selection.css` | Responsive bike selection screen styles |
| `src/menu.css` | Welcome, map selection, Options, and About screen styles |
| `tests/smoke.mjs` | Node-based simulation of the real game loop with a mocked DOM and renderer |
| `package.json` | Scripts and dependencies |
| `package-lock.json` | Locked dependency versions |
| `dist/` | Generated production build; do not edit directly |

## Working practices

- Make focused changes in source files. Avoid unrelated rewrites, new frameworks,
  dependencies, or deployment setup for routine game changes.
- Keep bike card text and stats in `index.html` consistent with `bikeOptions` in
  `src/main.js`. Keep each card ID aligned with its option index.
- A bike choice must update the actual player model and driving parameters.
  Selection controls must not accidentally accelerate or start the race.
- Preserve pause, reset, replay, touch controls, and optional engine sound when
  changing input or game state. Clear held keys when changing modes or losing focus.
- Use frame delta time for movement and damping; keep the existing large-delta cap.
- Reuse Three.js resources where practical. Dispose of GPU resources if replacing
  models or materials at runtime.
- Preserve accessible button labels, visible keyboard focus, selected states, and
  layouts that work on narrow screens.
- Keep the game usable when local storage is unavailable. Do not add server-side
  persistence or accounts unless requested.
- Update the relevant documentation when controls, bike stats, commands, or game
  flow change. Distinguish existing functionality from proposed features.

## Commands and verification

Use `npm.cmd` in Windows PowerShell if execution policy blocks `npm.ps1`.

```powershell
npm.cmd ci             # Install locked dependencies when needed
npm.cmd test           # Simulated gameplay checks
npm.cmd run build      # Production build
npm.cmd run dev        # Local development server; use only when needed
npm.cmd run preview    # Serve the production build after building
```

- For gameplay or input changes, run `npm.cmd test` and `npm.cmd run build`.
  Add focused checks to the smoke test when introducing meaningful new behavior.
- For UI changes, also inspect the selection screen and game at desktop and mobile
  sizes in a WebGL-capable browser when browser tools are available.
- The smoke test mocks rendering and cannot verify WebGL output, visual layout,
  browser focus, real audio, fullscreen, or physical touch input. Report visual
  verification limits honestly.
- Documentation-only changes need link and factual checks, not a server restart
  or gameplay test run.
- No lint script is configured. Do not claim lint passed.
- Keep generated output and dependencies out of source edits. Do not commit
  `dist/`, `node_modules/`, or logs; they are ignored.

## Completion notes

State what changed, which checks actually ran, and any remaining verification
limits. Do not claim that a local game was published or visually verified based
only on a successful build or HTTP response.
