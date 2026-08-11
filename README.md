# Roboz Kazooie

An original Three.js 3D platformer vertical slice set across the floating islands of Skygear Atoll.

## Play

```powershell
npm.cmd install
npm.cmd run dev
```

- `WASD` / left stick — move
- `Space` / gamepad A — jump (buffered with coyote time)
- `F` / gamepad B — pulse dash
- Mouse drag / right stick — orbit camera
- `Esc` / gamepad Start — pause

Recover all seven Gearbits, avoid the sentry drones, activate the Clockwork Workshop checkpoint, and reach the summit signal.

## Quality checks

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

The world is procedurally assembled from a deterministic seed and uses local geometry, generated material breakup, synthesized interaction audio, collision-aligned surfaces, responsive UI, keyboard and gamepad input, camera obstruction handling, fall recovery, pause/restart/victory flows, and low/high decoration quality modes.

This repository is an original homage to the expressive 3D platformer genre. It contains no copied characters, level layouts, music, textures, or assets from Banjo-Kazooie.
