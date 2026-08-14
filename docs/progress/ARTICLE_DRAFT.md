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
