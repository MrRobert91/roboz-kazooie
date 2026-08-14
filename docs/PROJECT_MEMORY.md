# RobozNauts Project Memory

## Current product

RobozNauts evolves the existing Roboz Kazooie Three.js prototype into an original surreal mechanical platformer. The current goal is a polished 10–15 minute vertical slice, not a full campaign.

## Repository state

- Source remote: `origin` at `https://github.com/MrRobert91/roboz-kazooie.git`.
- Baseline source branch: `origin/codex/roboz-kazooie-vertical-slice`.
- Baseline SHA: `41985fd4ebc4ea6712157aaa3ee64126fa0d2524`.
- Goal branch: `codex/roboznauts-gauntlet`.
- The goal branch was created and pushed from the baseline SHA on 2026-08-14.
- Do not modify the existing Sliplane production service without explicit authorization.

## Architecture worth preserving

- `src/gameplay/characterController.ts`: responsive acceleration, substepped motion, coyote time, jump buffering, and variable jump.
- `src/gameplay/followCamera.ts`: follow/orbit foundation with basic obstruction handling.
- `src/gameplay/progression.ts`: stable IDs, events, and versioned snapshots.
- `src/world/`: deterministic procedural dressing and generated local materials.
- Docker/Nginx static deployment foundation.

## Known limitations at baseline

- `src/main.ts` owns UI, renderer, game state, input, loop, progression, audio, and effects.
- Collision is a single-valued heightfield and cannot represent premium authored traversal.
- No browser E2E, replay, performance harness, or full playthrough proof exists.
- Controller menus, accessibility, settings, persistence, failure recovery, audio, animation, VFX, and content depth are incomplete.
- The production bundle builds but emits a large-chunk warning.
- Docker Desktop was unavailable during the initial baseline; no local container pass may be claimed.

## Non-negotiable decisions

- Psychonauts 2 provides abstract quality pillars only; never copy its protected expression or assets.
- Builders never approve their own work.
- Every accepted checkpoint requires fresh evidence, a focused commit, a push, and remote-SHA verification.
- Agent comparison is an internal proxy. Human preference is reported only after a real human test.
- Preserve user work; never reset, force-push, merge, or change production without authorization.

## Next action

Complete WP0: install a reproducible browser harness with console/network assertions, deterministic hooks, screenshots, and measurable frame/resource reporting. Then use it to lock down state/input defects before replacing collision.
