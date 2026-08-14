# Baseline Visual Review

Date: 2026-08-14

Baseline: `41985fd4ebc4ea6712157aaa3ee64126fa0d2524`

Reviewer: independent harsh visual critic agent

Review type: agent-proxy comparison, not a human blind review

Repository edits by reviewer: none

## Verdict

The title presentation is attractive, but gameplay reads as an early prototype. The difference in fidelity is severe enough that the title promises a different level of character, environment, material, lighting, and composition quality from the running game.

The session loaded title, gameplay, and pause states at 1280×720 and 1920×1080. The captured console contained only Vite connection debug messages, with no warnings or errors, and no required asset failure was observed. FPS was not available through the read-only capture surface, so this audit makes no performance claim.

## Evidence

- [Title 1280×720](captures/title-1280x720.jpg)
- [Gameplay 1280×720](captures/gameplay-1280x720.jpg)
- [Pause 1280×720](captures/pause-1280x720.jpg)
- [Title 1920×1080](captures/title-1920x1080.jpg)
- [Clean gameplay 1920×1080](captures/gameplay-clean-1920x1080.jpg)
- [Pause 1920×1080](captures/pause-1920x1080.jpg)
- [Pause-transition ghosting](captures/gameplay-1920x1080.jpg)
- [Five-second movement sample](captures/gameplay-motion-1280x720.mp4)
- [Capture manifest](capture-manifest.md)

Official benchmark pages were inspected but their images are not redistributed in this repository:

- [Double Fine — Psychonauts 2](https://www.doublefine.com/games/psychonauts-2)
- [Xbox Wire launch imagery](https://news.xbox.com/fr-fr/2021/08/25/psychonauts-2-est-disponible-dans-le-xbox-game-pass/)
- [Xbox Wire preview imagery](https://news.xbox.com/en-us/2021/07/19/hands-on-preview-psychonauts-2/)

## P1

1. Extreme title/runtime fidelity discontinuity.
2. Repeated primitive geometry and procedural dressing lack a convincing authored world identity.
3. Uniformly bright lighting, elementary shadows, compressed values, and dominant neon-green terrain flatten the scene.
4. Roboz has a readable silhouette but insufficient expression, articulation, surface breakup, and secondary motion.
5. Oversized props, empty expanses, and weak landmark hierarchy obscure route composition.
6. Sparse VFX and feedback fail to communicate weight, abilities, and impact.

## P2

- Permanent objective, mission toast, and control legend compete for attention.
- UI polish exceeds world polish, worsening cross-screen inconsistency.
- Pause transition remains visibly superimposed during the captured resume state.
- The wider 1080p view exposes repetition and empty space rather than deeper staging.
- Character highlights sometimes clip surface definition.

## Honest agent-proxy scores

| Quality pillar | Roboz baseline | Psychonauts 2 abstract benchmark |
| --- | ---: | ---: |
| Title presentation | 8.0/10 | 9.0/10 |
| Runtime character appeal | 3.5/10 | 9.0/10 |
| Environment authorship | 2.5/10 | 9.5/10 |
| Materials and lighting | 2.5/10 | 9.0/10 |
| Composition and readability | 3.0/10 | 9.0/10 |
| VFX and interaction spectacle | 3.0/10 | 9.0/10 |
| UI presentation | 6.5/10 | 8.5/10 |
| Cross-screen cohesion | 3.0/10 | 9.0/10 |
| Overall visual bar | **3.4/10** | **9.0/10** |

## Largest visual gap

The largest gap is an absent unified authored art direction in the playable world, not raw polygon count. One compact hero environment must establish deliberate shapes, landmark composition, layered materials, expressive lighting, environmental storytelling, and matching character/VFX treatment before the game expands its level area.
