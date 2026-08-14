# RobozNauts Gauntlet Plan

## Operating model

Every work package follows the same loop:

1. Define the intended player experience, measurable gates, and evidence.
2. Assign a builder for the smallest coherent change.
3. Run an independent functional review against the actual build.
4. Run an independent visual review against fresh captures when the change is visible or temporal.
5. Classify findings as P0, P1, P2, or polish and identify the largest gap.
6. Correct P0/P1 findings and the highest-value P2 findings.
7. Rebuild, recapture, and review again.
8. Integrate for consistency across systems.
9. Record evidence, commit the green checkpoint, push, and verify the remote SHA.

The lead agent owns Git integration. Builders and critics must not grade their own work. Agent A/B comparisons are recorded as internal proxies, never as human preference.

## Work packages

### WP0 — Quality harness

- Add browser E2E, deterministic input/replay support, console and network assertions, reproducible screenshots/video, frame-time measurements, and `renderer.info` capture.
- Cover title, start, movement, pause/resume, checkpoint, damage/respawn, completion, and restart.
- Establish clean-install, bundle, resource, and browser baselines.

Gate: typecheck, unit tests, build, E2E, and available container validation pass; no unexpected console error or failed required request; evidence can be reproduced from documented commands.

### WP1 — Runtime state and lifecycle

- Extract an explicit state machine, fixed-step clock, screen coordinator, and resource lifecycle from `main.ts`.
- Support `title → loading → playing ↔ paused → victory` without stale actions.
- Make restart and teardown deterministic.

Gate: five automated restart cycles with valid state transitions and no growing renderer resource counts.

### WP2 — Input, settings, save, and accessibility foundation

- Unify keyboard, pointer, and gamepad actions.
- Support controller-only menu operation and disconnection.
- Add persisted sensitivity, inversion, volume/mute, reduced motion, and quality controls.
- Connect versioned progression persistence with corrupt-data fallback.

Gate: keyboard and gamepad each complete all menus; settings survive reload; focus/announcements are deliberate; hidden/focus transitions cannot replay stale actions.

### WP3 — Physics and collision

- Replace the single-height sample model with authored 3D collision supporting walls, ceilings, overhangs, rotated platforms, and moving platforms.
- Run gameplay on a fixed timestep with collision layers and stable recovery.

Gate: traversal corpus passes at simulated 30/60/120 Hz, no common tunnelling or stuck state, moving-platform separation stays within 2 cm, and deterministic replay divergence is at most 0.15 m.

### WP4 — Controller and camera feel

- Preserve coyote time, jump buffering, and variable jump while refining acceleration, air control, dash, turn, landing, and recovery.
- Add camera collision proxies or volume casting, recentering, obstruction filtering, and authored camera zones.

Gate: target visibility is at least 95% across the obstruction corpus, the near plane does not cross solid collision, and traversal metrics stay within the declared tolerance.

### WP5 — Robot character and animation

- Build an original, recognizable silhouette and animation state graph.
- Add blended locomotion, anticipation, landing recovery, dash, hit, turn, idle, look, and secondary motion.

Gate: no visible state pops, severe foot sliding, or title/gameplay identity mismatch; every state has fresh runtime video evidence.

### WP6 — Content schema and complete greybox

- Separate objectives, zones, encounters, checkpoints, spawns, and level data from rendering code.
- Author a complete 10–15 minute route with an opening, escalating traversal, climax, and ending.

Gate: a clean replay completes every required objective without debug commands or unreachable content.

### WP7 — Gameplay encounters

- Add a central multi-step puzzle, readable hazards, an enemy state machine, damage/recovery, and a final set piece.
- Make optional collectibles reinforce exploration rather than serve as the only objective.

Gate: anticipation/contact/result feedback is present; twenty deterministic route runs contain no softlock.

### WP8 — Environment art, lighting, materials, and VFX

- Establish an original surreal-mechanical shape language and authored landmarks.
- Add an asset/loading pipeline, coherent material response, lighting hierarchy, atmospheric depth, and pooled/instanced VFX.
- Preserve critical-path readability across Low and High presets.

Gate: title and runtime describe the same product; no P0/P1 visual findings in an independent pass; resource and frame budgets remain green.

### WP9 — Audio, UI, and accessibility completion

- Add original music, ambience, spatial and interaction SFX with a proper mixer.
- Complete contextual onboarding, settings, focus management, and reduced-motion behavior.

Gate: no serious/critical automated accessibility findings, no live-region spam, complete keyboard/gamepad navigation, and reduced motion affects nonessential runtime motion.

### WP10 — Integration and release evidence

- Optimize, run a complete uninterrupted playthrough, capture all required resolutions and temporal flows, and perform two independent final review passes.
- Prepare a randomized A/B package for an optional genuine human review.

Gate on declared 1080p desktop configuration: median at least 58 FPS, 1% low at least 50 FPS, p95 frame time at most 20 ms, zero P0/P1 findings in two consecutive reviews, current documentation, all checkpoints pushed, and remote SHA equal to local HEAD.

## Permanent validation rules

- Never reuse an older capture as evidence for a newer revision.
- Never infer performance from build success.
- Never describe an unperformed playthrough, Docker build, browser test, or human review as passing.
- Record environmental blockers distinctly from product failures.
- A work package is accepted only as a coherent green checkpoint; incomplete experiments remain uncommitted or are explicitly documented as such.
