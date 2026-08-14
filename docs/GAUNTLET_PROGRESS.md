# RobozNauts Gauntlet Progress

## Goal status

- Goal: original premium-quality 10–15 minute Three.js platformer vertical slice.
- Working branch: `codex/roboznauts-gauntlet`.
- Verified baseline: `41985fd4ebc4ea6712157aaa3ee64126fa0d2524`.
- Remote at branch creation: identical to local baseline.
- Current checkpoint: WP0 — temporal fixed-step evidence and legitimate route validation.

## Checkpoint 0A — repository and quality baseline

### Intended outcome

Preserve a truthful snapshot of the inherited game, establish the dependency-aware plan, and expose the largest functional, architectural, and visual gaps before implementation begins.

### Canonical validation

Executed by the lead on Windows on 2026-08-14:

| Command | Result |
| --- | --- |
| `npm.cmd ci` | Pass; 61 packages, 0 reported vulnerabilities |
| `npm.cmd run typecheck` | Pass |
| `npm.cmd test` | Pass; 2 files, 6 tests |
| `npm.cmd run build` | Pass; JS 538.09 kB raw / 139.91 kB gzip; Vite chunk-size warning |
| `docker build -t roboznauts-gauntlet-baseline:41985fd .` | Not executed: Docker Desktop Linux engine unavailable |

An initial dependency install raced with a parallel critic and temporarily left missing command shims. The lead stopped concurrent installation and reran the canonical checks successfully. This was a coordination defect, not a source-code failure.

### Independent architecture findings

P0:

- Visible geometry and gameplay collision disagree; the heightfield cannot represent walls, ceilings, overhangs, rotated boards, or moving platforms.
- Simulation lacks a complete fixed-timestep contract.
- Global flags and a monolithic composition root cannot safely scale to loading, cinematics, settings, encounters, and restart lifecycle.
- No browser E2E or real route-completion proof exists.

P1:

- The objective is currently a linear seven-collectible hunt with no deliberate final interaction.
- Camera obstruction raycasts against the full world, including nonblocking content.
- Character animation is procedural oscillation rather than an animation graph.
- Hazards, audio, VFX, quality selection, asset pipeline, save/settings, and accessibility are prototype-level.

### Independent functional findings

P1:

- Jump and dash actions can be queued while title or pause UI is active.
- Gamepad support does not cover title, pause, victory, or menu selection.
- The moving stepping stone has static collision.
- Camera obstruction can react to foliage, water, collectibles, or effects.
- Assistive technology may receive updates from a live region containing frame-by-frame HUD changes.
- WebGL and audio initialization have no graceful fallback.
- Existing tests do not prove the promised playthrough.

P2:

- Blur/visibility transitions can preserve queued one-shot input.
- Returning to title preserves session state.
- Reduced motion affects CSS but not the 3D simulation.
- There are no volume, sensitivity, inversion, remapping, or capability-based quality settings.
- Google Fonts creates an avoidable runtime request.

### Independent visual findings

The visual critic inspected fresh title, gameplay, and pause captures at 1280×720 and 1920×1080 plus a five-second real-input sample. The captured session produced no console warning/error or required-asset failure, but no FPS claim was possible.

P1:

- Title and runtime appear to promise different fidelity levels.
- The playable world lacks a unified authored art direction, environmental storytelling, and landmark hierarchy.
- Lighting, materials, character expression, secondary motion, and interaction VFX remain prototype-level.
- Route composition is weakened by oversized blockers, repeated shapes, and empty areas.

The honest independent agent-proxy visual score is 3.4/10 against a 9.0/10 abstract reference benchmark. This is not a human blind-review result. Evidence and full scoring are stored in `docs/quality/baseline/visual-review.md`.

### Accepted decisions

- Preserve the existing controller, follow camera, progression model, deterministic world generation, and deployment foundation where they remain useful.
- Do not add more final art or islands before WP0–WP4 establish validation, state/lifecycle, input/settings, collision, and camera/controller feel.
- Treat the current Docker result as unavailable, not passing.
- Keep production deployment unchanged.

### Remaining before checkpoint acceptance

- Add the reproducible browser quality harness.
- Record performance on declared hardware rather than estimating it.
- Fix the first P1 functional defects under test.

### Highest-priority gap

The game has no reproducible browser/playthrough harness. Without it, every later claim about feel, reachability, visuals, accessibility, or performance is fragile.

## Checkpoint 0B — bounded browser harness foundation

### Accepted scope

WP0 harness foundation accepted: production-preview browser health, opt-in QA telemetry, and synthetic lifecycle regression coverage are operational. This does not close WP0 and does not prove a complete playthrough, deterministic simulation, or target-hardware performance.

### Implemented

- Added a Playwright gate against a QA-specific production build served from `dist`.
- Kept QA controls absent from the ordinary production bundle and unavailable without explicit query opt-in.
- Added browser health diagnostics for console, page, HTTP, request, script, and stylesheet failures.
- Added bounded telemetry, stable freeze/reset controls, and clearly named synthetic checkpoint, damage, and victory hooks.
- Fixed queued gameplay actions from title/pause, blur and visibility cleanup, pause focus, and screen-transition visibility.
- Replaced runtime Google Fonts requests with packaged Baloo 2 and Nunito files and retained their OFL licenses.
- Generated hashed captures at 1280×720 and 1920×1080 for title, gameplay, pause, and resumed gameplay.

### Canonical validation

| Check | Result |
| --- | --- |
| `npm.cmd run typecheck` | Pass |
| `npm.cmd test` | Pass; 3 files, 8 tests |
| `npm.cmd run build` | Pass; QA API absent; JS 539.41 kB raw / 140.43 kB gzip |
| Lead Playwright functional suite | Pass; 6/6 |
| Independent Playwright rerun | Pass; 6/6, zero retries, 159.3 seconds |
| Capture suite | Pass; 2/2 viewport cases and 8 verified PNG hashes |
| Independent functional review | Accepted; zero P0/P1 in bounded scope |
| Independent visual review | Accepted; zero P0/P1 in bounded evidence scope |
| Docker build | Unavailable; Docker Desktop Linux engine was not running |

The production build still emits Vite's large-chunk warning.

### Performance evidence boundary

The stored constrained headless Chromium sample measured approximately 1.77 average FPS and 1.67 1%-low FPS; the independent rerun measured approximately 1.85 and 1.71 FPS. These software-rendered Low-preset measurements are diagnostic evidence, not a target-hardware pass or a gameplay quality claim.

### Remaining before WP0 closes

- Implement a fixed-step simulation contract and deterministic input replay at 30, 60, and 120 Hz render schedules.
- Validate a legitimate authored route from title to victory without synthetic lifecycle shortcuts.
- Capture video for temporal interaction and transition review.
- Run 1920×1080 High on declared hardware and record frame-time/resource budgets.
- Split or budget the production bundle.
- Produce clean-tree evidence with richer environment metadata.

### Highest-priority gap

The runtime still advances core simulation with variable render delta. The next Gauntlet package must make simulation reproducible before collision and content work can be trusted.

## Checkpoint 0C — fixed-step and deterministic input foundation

### Functional verdict

Accepted after three independent review passes. The first implementation was rejected because replay bypassed production dash, camera, and live input timing. The second was rejected because camera obstruction still depended on renderer-updated transforms. The corrected runtime now uses one authoritative `stepSimulation` path with a 1/60-second clock, five-step catch-up bound, timestamped tick input, strict replay schema, and camera collision proxies synchronized inside the tick.

### Verified corpus

- Equivalent intermediate state at 30, 60, and 120 Hz schedules, deterministic jitter, and a two-second stall.
- Movement, jump, dash, look, controller state, camera position/direction, event counts, and dash trajectory compared at 1e-6 unit-test tolerance.
- Short jump pulse, non-retroactive catch-up edge, pause/blur/hidden reset, invalid replay rejection, and malformed-axis normalization.
- Real world sampler plus an animated obstruction fixture that fails if transform synchronization becomes a no-op.
- Final local gate: TypeScript pass, 5 files/20 tests pass, production build pass, QA markers absent.

### Temporal verdict

Rejected pending video and aligned frame traces. No claim is made yet about visible 30/60/120 smoothness, interpolation quality, post-resume pops, or catch-up presentation.

### Remaining before this checkpoint is fully accepted

- Preserve real QA-build video for 30/60/120 choreography with natural transitions.
- Emit aligned per-frame traces and a comparison report.
- Verify codec, dimensions, duration, hashes, source SHA, and clean-tree provenance.
- Add interpolation or present evidence that last-state rendering meets the declared visual bar.

### Highest-priority gap

The simulation is deterministic in the tested corpus, but rendering still displays the latest 60 Hz authoritative pose without interpolation. Temporal evidence must expose whether that is acceptable at high-refresh presentation rates.
