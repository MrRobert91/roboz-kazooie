# WP0 Browser Harness Evidence

Source HEAD during capture: `4d6085ee8652c26d5b197e2b742a6fa8ffc69cc5`

Working tree during capture: dirty with the uncommitted WP0 implementation under review. This is truthful checkpoint evidence, not release-grade clean-tree evidence.

## Reproduction

```powershell
npm.cmd ci
npm.cmd exec playwright -- install chromium
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run test:e2e
npm.cmd run capture:e2e
```

`test:e2e` and `capture:e2e` build with Vite mode `qa`, then exercise the generated `dist` through `vite preview`. The normal production build does not enable the QA API. Even in a QA build, the API is installed only when `?qa=1` is present.

## Evidence

- [1280×720 manifest](capture-manifest-1280x720.json)
- [1920×1080 manifest](capture-manifest-1920x1080.json)
- [Headless performance snapshot](performance-headless-1280x720.json)
- [Title 1280×720](captures/title-1280x720.png)
- [Gameplay 1280×720](captures/gameplay-1280x720.png)
- [Pause 1280×720](captures/pause-1280x720.png)
- [Resumed 1280×720](captures/resumed-1280x720.png)
- [Title 1920×1080](captures/title-1920x1080.png)
- [Gameplay 1920×1080](captures/gameplay-1920x1080.png)
- [Pause 1920×1080](captures/pause-1920x1080.png)
- [Resumed 1920×1080](captures/resumed-1920x1080.png)
- [Independent visual review](visual-review.md)

## What the harness proves

- The built application loads its title, local key art, hashed JavaScript, hashed CSS, and local fonts without an unexpected console error, page error, or failed browser request in the tested runs.
- Title, start, pause, keyboard resume, blur input clearing, title/pause action isolation, a synthetic checkpoint/damage/victory/restart route, and default QA-API absence are browser-tested.
- Frame-time and `renderer.info` output come from a reset measurement window rather than title/pause history.
- Captures assert the title resource loaded, wait for a grounded/settled player, freeze simulation, assert pause focus, and record a stable resumed frame.

The synthetic lifecycle route invokes QA-only checkpoint, damage, and victory hooks. It proves state wiring, not collectible reachability or a legitimate full playthrough.

## Performance interpretation

The retained headless Chromium run at 1280×720 Low produced approximately 1.77 estimated FPS, 1.67 one-percent-low FPS, 308 draw calls, 31,348 triangles, 191 geometries, and 6 textures. This environment is software/headless constrained and is not evidence that the game meets or misses the declared 1080p desktop target. It is retained as an honest reproducible resource/frame baseline. Hardware-backed measurement remains required.

## Remaining WP0 work

- Fixed-step deterministic replay and 30/60/120 Hz comparison.
- Legitimate checkpoint, damage, collectible, and victory reachability without QA commands.
- Video capture of temporal flows.
- Hardware-backed High-preset performance measurements.
- Clean-tree regeneration for release evidence.
- Bundle splitting and explicit resource budgets.
