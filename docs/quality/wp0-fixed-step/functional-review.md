# WP0 Fixed-Step Independent Functional Review

Date: 2026-08-14

## Verdict

Accepted for the bounded fixed-step/replay foundation after three independent review passes. This acceptance covers deterministic movement, jump, dash, look, camera obstruction, and input-edge handling in the declared corpus. It does not prove a complete playthrough or provide player-facing replay tooling.

## Gauntlet history

1. Rejected because the first replay bypassed production dash, camera, and timestamped input.
2. Rejected because camera obstruction still depended on renderer-driven `matrixWorld` refreshes.
3. Accepted after production and tests shared `stepSimulation`, input became tick-addressed, camera blockers became explicit proxies, and collision transforms synchronized inside the authoritative tick.

## Accepted evidence

- Fixed simulation step: 1/60 second; maximum five catch-up ticks per frame.
- Identical intermediate checkpoints at 30, 60, and 120 Hz schedules, deterministic jitter, and a bounded two-second stall.
- Canonical inputs include movement, jump held/pressed, sprint, dash, gamepad look, and pointer look.
- Short pulses survive zero-step render frames and fire once; current input is not applied retroactively to catch-up ticks.
- Replay schema rejects unknown fields, invalid seed/timing, and unsupported duration.
- Tests traverse the production `stepSimulation`, real `CharacterController`, `FollowCamera`, and `createRobozWorld().sampleSurface`.
- An animated obstruction fixture proves transform synchronization occurs before the camera raycast.
- Explicit camera proxies exclude decorative world art from obstruction rays.

## Final validation

| Check | Result |
| --- | --- |
| TypeScript | Pass |
| Vitest | Pass; 5 files, 20 tests |
| Production build | Pass; QA mutation markers absent |
| Functional E2E | Pass; 6/6 in independent full run |
| Targeted browser rerun after proxy fix | Pass |
| P0/P1 | None in accepted scope |

The production JavaScript bundle remains above Vite's 500 kB warning threshold.

## Boundaries

- No complete route or objective reachability is claimed.
- No reusable browser recorder/player is claimed.
- Physical gamepad sampling begins at render time before canonical tick inputs exist.
- Proxy collision is intentionally simpler than rendered triangle geometry.
