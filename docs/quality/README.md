# Quality Evidence Contract

Each accepted checkpoint stores reproducible evidence below this directory.

Required metadata for captures and measurements:

- Commit SHA and dirty/clean state.
- Exact command and route.
- Browser, viewport, device scale factor, operating system, and relevant hardware.
- Whether the artifact is title, gameplay, pause, settings, failure, victory, or full playthrough.
- Console and failed-request result.
- For performance: warmup, sample duration, FPS distribution, frame-time percentiles, draw calls, triangles, and texture/geometry counts.
- Reviewer identity/role and explicit statement of whether the review is agent proxy or genuine human review.

Do not overwrite old evidence. Store each revision in a commit- or checkpoint-specific directory and link it from `docs/GAUNTLET_PROGRESS.md`.
