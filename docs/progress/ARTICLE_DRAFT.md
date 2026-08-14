# Building RobozNauts Through an Evidence-Driven Gauntlet

## Draft status

This article is a living, truthful development record. It must not describe unperformed tests, unpublished deployment changes, or human preferences that have not been collected.

## From prototype to vertical slice

RobozNauts began from a compact Three.js prototype called Roboz Kazooie: five floating islands, a procedural robot, seven collectibles, hazards, checkpoint recovery, a follow camera, generated materials, synthesized interaction sounds, and a deterministic world seed. The prototype already built cleanly and contained useful controller and progression foundations.

The first Gauntlet checkpoint deliberately added no spectacle. Three independent reviewers examined architecture, behavior, and the rendered presentation while the lead reproduced the canonical build. This exposed the difference between a feature list and a dependable player experience.

The inherited character controller already supported acceleration, coyote time, jump buffering, variable jump, and substepping. The world also used deterministic dressing and local generated textures. Those systems were selected for preservation rather than wholesale replacement.

The most important weakness was structural: a heightfield can answer “what is the floor height here?” but cannot accurately represent walls, ceilings, overhangs, rotated boards, or moving platforms. At the same time, the application coordinated input, UI, audio, progression, simulation, and screens through loose flags in one composition file, while only six unit tests existed. Those constraints make additional content difficult to validate and expensive to revise.

The baseline therefore established a dependency-aware order: first the browser evidence harness; then runtime state and lifecycle; unified input/settings/save; real collision and fixed simulation; and only then the larger character, content, art, audio, and finale passes. Each package will be built, reviewed by someone other than its builder, corrected, recaptured, committed, and pushed.

The first visual review was deliberately unforgiving. At 1280×720 and 1920×1080, the title art scored strongly while the live game exposed repeated primitives, flat staging, weak material hierarchy, limited character expression, and sparse feedback. The reviewer scored the runtime visual bar at 3.4/10 as an internal agent proxy. That score is not a human preference result; its value is that it names a reproducible starting point and the largest gap: a unified authored art direction for the playable frame.

## Baseline evidence

On 2026-08-14, the lead reproduced a clean TypeScript check, six passing Vitest tests, and a production Vite build. The main JavaScript bundle measured 538.09 kB raw and 139.91 kB gzip and triggered Vite’s chunk-size warning. Docker Desktop’s Linux engine was unavailable, so no local container pass is claimed.

The next update will document the reproducible browser harness and the first fixed defects with fresh runtime captures.

## A browser gate that failed before it helped

The first Playwright harness was not accepted on its initial implementation. It tested Vite’s development server, depended on a remote Google Fonts request, missed Space/F input leakage, and produced screenshots without proving the post-resume state. Independent critics rejected it.

The corrected harness now builds a QA-specific production bundle and serves `dist` through the preview server. The ordinary production build does not enable QA controls; the QA build additionally requires an explicit query opt-in. Baloo 2 and Nunito are packaged locally with their OFL licenses, and browser health reports failed requests with URLs and resource types.

Six browser tests cover the foundation: title/start, a reset performance window, pause/resume focus, blur cleanup, isolation of title/pause actions, a clearly labelled synthetic lifecycle route, and absence of the QA API without opt-in. Two additional tests generate title, gameplay, pause, and stable post-resume captures at 1280×720 and 1920×1080 with hashes and environment metadata.

The harness exposed a real accessibility bug. The pause screen’s `visibility` transition prevented Resume from receiving focus when the overlay opened. The CSS now makes a screen visible immediately while delaying visibility only during fade-out, and the browser tests require a visible focus ring before capture.

Headless Chromium rendered the Low preset at only about 1.77 measured FPS in its constrained software environment. That number is preserved rather than hidden, but it is not treated as a hardware performance verdict. A hardware-backed 1080p High run remains a separate gate.

## Two rejections that made the clock honest

The first fixed-step implementation looked convincing: 30, 60, and 120 Hz schedules ended at the same controller position. The independent critic rejected it because the replay fed precomputed inputs directly to the controller while production dash, camera look, and browser event timing lived elsewhere. A green synthetic model was not enough.

The correction introduced a canonical tick input and one production `stepSimulation` path for movement, jump, dash, look, camera, world motion, and gameplay callbacks. Timestamped input events are assigned to their next legal simulation tick, so a current key press cannot leak backward into multiple catch-up ticks.

That version was rejected again. Camera raycasts read `matrixWorld`, and those transforms had previously been refreshed by rendering rather than by simulation. At 30 Hz, two simulation ticks could share stale transforms; at 120 Hz, a render could refresh transforms without a tick. Explicit camera collision proxies and an in-tick transform synchronization seam removed that hidden render dependency and stopped decorative foliage, particles, pickups, and water from obstructing the camera.

The bounded functional foundation now passes twenty unit tests and an independent production-preview browser run. Its visual-temporal gate remains deliberately red: numeric equivalence and still images cannot prove smooth motion. The next evidence package must preserve real videos and aligned frame traces before the checkpoint is described as visually accepted.
