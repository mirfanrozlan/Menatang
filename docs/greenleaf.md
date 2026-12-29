# Greenleaf Forest · Phase 2

> **Historical report.** The Babylon.js version is now the main game and the original Three.js game has been removed. Its source remains in git at commit `60a96f4`.

[Compare eight matched views](greenleaf/index.html) · [Original visual audit and roadmap](visual-audit.md)

| Arrival after Phase 1 | Arrival after Phase 2 |
| --- | --- |
| ![Plain meadow and a single polygonal tree](lighting/forest-after.png) | ![A warm trail splits between the golden oak and the pine ridge](greenleaf/forest-after.png) |

## What changed

At the start of the first gathering quest the tamer faced a green valley with few clues about where to go. Turning toward the grove revealed berry bushes that were almost indistinguishable from the smaller trees. The trail now runs from the portal past Ranger Kai and through the clearing. It forks at an existing oak with a honey-colored crown and hanging flowers. On High, take the right branch from spawn to find the first Sweet Berry bush beside the trail.

The path uses the existing ground surface. Its width varies with the bends and the shoulders break into patches of grass, small stones and groups of cream, yellow and pink flowers. Cooler hollows and sunlit ridges keep the valley readable. The ground texture concentrates detail in the central 80 × 80 units. The rest of the map uses the same height and noise tints with a plain green texture edge.

Pines have layered, uneven skirts. Oaks have tapered branches and overlapping crowns. Moss covers the larger rocks. Greenleaf's berries and orange Crunch Roots have distinct silhouettes and keep their existing gathering prompts. The golden oak is scenery. All artwork is original procedural geometry and canvas paint. No new dependencies, downloaded assets or licenses were introduced.

| Sweet Berry before | Sweet Berry after |
| --- | --- |
| ![Original single green shape with small berries](greenleaf/berry-before.png) | ![Grouped red berries beside the trail with the same pickup prompt](greenleaf/berry-after.png) |

## Files and implementation

| File | Change |
| --- | --- |
| [js/greenleaf.js](https://github.com/mirfanrozlan/Menatang/blob/60a96f4/js/greenleaf.js) | Generates the trail texture, tree and crop meshes, wildflowers, stones and grass. Trail paint and plant exclusion use the same curves. Small details sit on the visible terrain triangles at each resolution. Instanced groups of trees, grass and leafy plants are split into spatial cells for culling. |
| [js/world.js](https://github.com/mirfanrozlan/Menatang/blob/60a96f4/js/world.js) | Applies the forest palette and passes the existing tree, rock and flower positions into the new module. Preserves the original map generator's sample order and uses separate seeds for added decoration. Each crop type shares a mesh template and each node retains independent visibility. |
| [js/models.js](https://github.com/mirfanrozlan/Menatang/blob/60a96f4/js/models.js) | Adds height-dependent wind for whole trees. Trunks stay planted as crowns sway with the existing animation clock. |
| [docs/greenleaf/](greenleaf/index.html), [docs/lighting/index.html](lighting/index.html), [docs/compare.css](compare.css), [docs/compare.js](compare.js) | Adds the Phase 2 comparison, shares viewer controls and styles, and links both galleries. Four recaptured baseline images matched the Phase 1 files byte for byte and are reused. Keep the docs folder together for offline viewing. |
| [docs/greenleaf.md](greenleaf.md), [docs/visual-audit.md](visual-audit.md) | This report and a link from the earlier audit. |

## Verification

The comparisons used a snapshot taken before Phase 2, an isolated Chromium profile and temporary Playwright scripts outside the game. Screenshots use High at 1280 × 720 with matching camera positions and stepped frames. The test harness gave wild spawning and weather the same random sequence after each map built, independent of the number of Three.js objects created. Live game randomness is unchanged.

- **Map integrity** passed for all eight maps on High, Medium and Low. Compared terrain vertex positions where present, 1,849 height samples per case, bounds, spawn, colliders, portal, interactables, forage coordinates and rewards, wild limits, ice and hazards. Nonvisual content tables matched.
- **Sightlines** passed for the two main branches. Early bends put the camera inside oak crowns on the return trip. Adjusting the curves kept all 289 sampled centerline positions clear of colliders with the mounted radius. For each preset, 1,156 camera-to-target rays tested both directions at the default pitch on foot and at Barkhorn height. None hit the static instanced trees or rocks. This test excludes the portal platform, arbitrary camera rotations and wind displacement.
- **Gathering** passed on all presets for Sweet Berries and Crunch Roots. Verified the E prompt, inventory and statistic increases, independent hiding, and visibility just before and at the scheduled respawn using simulated time. Confirmed shared geometry and materials per crop, finite instance data, texture disposal on preset changes, and Ranger Kai's dialog.
- **Gameplay and rendering** passed New Game, Continue, walking, jumping, bag, travel, Leafbun feeding and taming, Barkhorn mounting, a quality change while riding, dismounting, Glowmole cave vision, resizing at device pixel ratio 1.5 and direct rendering without the floating-point color buffer extension. Developer helpers reached gated scenarios. All maps and presets rendered without observed WebGL, shader or page errors. Four repeated seeded quality cycles had stable per-preset geometry and texture counts. Observed disposal of 396 instanced batches and 21 shadow targets across the map checks.
- **Source and viewer checks** passed. Node 25.8.1 parsed nine game modules and the gallery script with `node --check`. There are no configured build or lint tasks. `node --test` discovered zero tests. Both offline galleries loaded their 19 pairs, linked the full images, supported mouse and keyboard controls and fit a 360-pixel viewport.

## Measured costs

Desktop Chromium 153 on Apple M4 via ANGLE Metal, Greenleaf spawn, 22 wild creatures, 1280 × 720, device pixel ratio 1. Each entry shows Phase 1 → Phase 2. A stationary run per preset used 60 warm-up frames and 240 sampled intervals, with renderer counters reset once per frame to include shadows and post-processing.

| Preset | Median interval | 95th percentile | Median draw calls | Median triangles | Textures at end |
| --- | --- | --- | --- | --- | --- |
| High | 16.7 → 16.7 ms | 16.7 → 16.8 ms | 438 → 435 | 196,245 → 231,441 | 16 → 17 |
| Medium | 16.7 → 16.7 ms | 16.7 → 16.8 ms | 411 → 432 | 122,506 → 141,280 | 16 → 17 |
| Low | 16.7 → 16.7 ms | 16.7 → 16.8 ms | 183 → 175 | 40,916 → 54,129 | 1 → 2 |

Median delivery stayed near the browser's 60 Hz cadence. More triangles are submitted on every preset. Medium adds 21 median draw calls. The extra ground texture measures 1536 × 1536 on High and Medium and 1024 × 1024 on Low. Low omits the grass field and keeps a smaller selection of flowers and ground cover.

Median synchronous JavaScript time for `buildMap` increased from 11.8 to 21.3 ms on High, 6.7 to 13.5 ms on Medium and 3.6 to 8.5 ms on Low. These are nine alternating samples per version after two warm-ups each. They exclude the first render, shader compilation and GPU upload. Frame timing and resource counts do not establish GPU headroom or mobile performance.

## Limits and next step

Changing quality still rebuilds the map and can reset wilds and forage. Each preset retains its own original forage layout, so the fixed paths pass different plants. The orbit camera can still enter trees off the sampled routes. An experimental distant treeline showed a seam where the rim fades into the sky and was removed. Safari, mobile GPUs and multiplayer load remain untested.

**Phase 3 should focus on the tamer and Leafbun.** The new environment makes the rigid backpack, blocky limbs and small creature faces more conspicuous. Start with the hat, pack straps, paws, ears and eyes. Keep the controller, pivots, seat, AI and taming rules intact. Compare the feeding, walking, swimming and mounted views before extending those treatments to other species.
