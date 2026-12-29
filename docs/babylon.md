# Creature Rancher · Greenleaf engine study

> **Historical report.** The Babylon.js version is now the main game and the original Three.js game has been removed. Its source remains in git at commit `60a96f4`.

**Recommendation — keep Three.js for the current game.** Babylon.js is viable for this scene. The results support using the new art direction and separating simulation from rendering. They do not establish that an engine migration would improve the game enough to justify its cost.

[Compare five matched views](babylon/index.html) · [Raw measurements](babylon/measurements.json) · [Prototype source](../babylon/src/main.ts)

| Current Three.js | Experimental Babylon.js |
| --- | --- |
| ![Three.js tamer at the fork](babylon/forest-before.png) | ![Babylon.js tamer, Leafbun and golden oak at the fork](babylon/forest-after.png) |
| ![Three.js portal and Ranger Kai](babylon/gate-before.png) | ![Babylon.js portal and Ranger Kai](babylon/gate-after.png) |
| ![Three.js berry bush on the right trail](babylon/berry-before.png) | ![Babylon.js berry bush and gather prompt](babylon/berry-after.png) |

The gallery also covers the [pine ridge](babylon/ridge-after.png) and [both routes from above](babylon/overhead-after.png). The [Barkhorn ride](babylon/ride.png) and [Low preset](babylon/low.png) are supplemental prototype captures.

## Play and compare

This workspace had no Git metadata. All work lives under `babylon/`, `docs/babylon/` and this report. No original game files changed. The prototype has its own entry point, dependencies, lifecycle, and in-memory state. It never loads, writes or clears the original save.

Use a recent Node.js and npm. From the repository root, run these commands on a fresh checkout.

```sh
cd babylon
npm ci
npm start
```

The development server binds to loopback. Stop it with Ctrl+C. The original game also works with its previous static server.

| Open | What to expect |
| --- | --- |
| [Babylon.js](http://127.0.0.1:4173/babylon/) | Starts in Greenleaf immediately. Requires WebGL 2. Reload resets the session. |
| [Three.js](http://127.0.0.1:4173/) | The unchanged title screen. Its import map needs jsDelivr. Use a fresh browser profile to start a new save without affecting an existing one. |
| [Comparison](http://127.0.0.1:4173/docs/babylon/) | Drag the divider or use arrow keys. The gallery also works offline with its parent folder's shared CSS and JS. |

For a static deployment run `npm run build` inside `babylon/` and serve its `index.html`, `style.css` and `dist/` together over HTTP. The build bundles the two reused project modules. Babylon needs no runtime CDN, art downloads or server-side game logic.

**First walk.** Follow the wooden berry sign to the right of the golden oak. The first two bushes are near (−21.8, 28.6) and (−31.9, 23.0). Red dots are berries and orange dots are roots. Gather three berries, approach a white creature marker, feed a wild creature and choose a partner. Walk up to Barkhorn quietly. Raise its bond to 3 and earn the saddle through Ranger Kai's existing objectives to ride. The gate and Kai are behind the starting view.

| Input | Action |
| --- | --- |
| WASD or arrows, Shift, Space | Move relative to camera, sprint, jump |
| Drag, wheel | Orbit, zoom |
| E, Esc | Use nearest action, close dialog |
| I, C, J, H | Bag and feeding, creatures, journal, guide |
| R, Q | Mount or dismount, use Forest Sprint |
| G, P | Cycle High / Medium / Low, toggle live rendering counters |

## Repository assessment

The original is a static ES module client. The root HTML imports Three.js r160 and addons from jsDelivr. The original tree contained nine JS modules, one game stylesheet, two screenshot galleries and their reports. There was no package manifest, build system, linter, automated suite, external game-art library, database, multiplayer implementation or server. The PNGs under `docs/` are references for inspection.

| Existing files | Reuse and migration implications |
| --- | --- |
| [data.js](../js/data.js), [game.js](../js/game.js) | Eight destinations including Neon City, 15 species, foods, trust rules, abilities, quests, localStorage and inventory functions. Greenleaf is B001 and the new-state spawn. The prototype imports real content and reuses state creation, stacks, bond, XP, story checks and rewards. The build redirects only the seeded RNG import in game.js, avoiding a transitive dependency on Three.js. Save functions are unused. |
| [world.js](https://github.com/mirfanrozlan/Menatang/blob/60a96f4/js/world.js), [greenleaf.js](https://github.com/mirfanrozlan/Menatang/blob/60a96f4/js/greenleaf.js) | Generated height field, planted props, colliders, trail widths and crop locations are reusable numerical rules. Three.js curves, geometry, materials, instancing, canvas upload and clone visibility need adapters or replacement. Grass and cloud random draws precede forage generation, so changing quality in the original can change the map. |
| [main.js](https://github.com/mirfanrozlan/Menatang/blob/60a96f4/js/main.js), [creatures.js](https://github.com/mirfanrozlan/Menatang/blob/60a96f4/js/creatures.js) | Input conventions, movement constants, interaction distances and behavior rules translate. Scene ownership, vectors, active companion models, labels, AI and animation are intertwined. Travel, hazards and the complete controller are outside this experiment. |
| [lighting.js](https://github.com/mirfanrozlan/Menatang/blob/60a96f4/js/lighting.js), [models.js](https://github.com/mirfanrozlan/Menatang/blob/60a96f4/js/models.js) | Existing procedural silhouettes, color families and poses informed the art. Three.js shader injection, Lambert materials, pivots, light targets, post-processing and resource traversal are engine-specific. There are no existing GLBs, rigs or terrain texture files to load. |
| [index.html](https://github.com/mirfanrozlan/Menatang/blob/60a96f4/index.html), [UI](https://github.com/mirfanrozlan/Menatang/blob/60a96f4/js/ui.js), [CSS](https://github.com/mirfanrozlan/Menatang/blob/60a96f4/css/style.css) | DOM, canvas minimap and keyboard patterns are portable. The existing UI assumes the complete game object, shops, travel, saves and matching element IDs. This slice uses a smaller dedicated HUD and native dialogs. The comparison viewer directly reuses the documentation controls. |

## What changed

- **Map identity.** Same 104.5-unit playable half-bound, spawn (0, 4), gate (0, −9), Kai (4.5, −6), seed 11, continuous elevation and all original High colliders. The 110 pines, 70 oaks, 40 rocks, 16 Sweet Berry bushes and eight Crunch Roots keep their sites. The trails use the original three knot sequences and variable widths, sampled more densely. All Babylon presets share one layout. Greenleaf has no water plane or swimming area, so the valley remains dry.
- **Art.** A honey-colored oak with hanging flower chains marks the fork. Layered fir skirts, asymmetrical crowns, fluted bark, exposed roots, moss, fallen wood, ferns, mushrooms, grass and clusters of cosmos, buttercups and daisies flank the trail. Small rocks and contact shading soften the dirt transitions. A berry sign and lantern, portal stonework, painted sky, distant firs, floating pollen and wind give the scene landmarks and motion. The tamer has a feathered hat, scarf, leather pack, straps and bedroll. Leafbun, Barkhorn, Pebbletoad and Ranger Kai have distinct modeled silhouettes. The HUD portrait and icons are original inline SVG.
- **Rendering.** Babylon.js 9.40.0, strict TypeScript, esbuild and WebGL 2. Right-handed coordinates preserve the movement axes. Custom GLSL converts the authored sRGB colors into linear light, combines directional light with hemisphere fill, adds restrained rim light and distance haze, rolls off highlights at 1.09 exposure and encodes sRGB once. Filtered directional shadows use a texel-aligned 54-unit projection and nine hardware comparison samples. The scene renders directly with antialiasing. No bloom, reflection targets, SSAO, HDR composer or WebGPU path was added.
- **Performance and ownership.** Thin instances group ground cover into cullable cells. Trees use reusable near and far instance buffers, updated after three units of travel or on a quality change. Crops and animal parts share template geometry. The shadow pass limits its caster list, including nearby off-camera objects. Preset changes replace the shadow target without respawning animals or resetting harvested nodes. Controls use an abort signal, removed creatures release their clones, and final page disposal stops the loop and releases the scene and engine.
- **Playability.** The 60° camera retracts against terrain, trunks, crown estimates and the gate, then eases back. Initial pitch and distance are 0.218 radians and 8 units for a lower view of the fork. The original starts at 0.38 and 9. Both preserve the same drag sensitivity and zoom range. Locomotion uses the original acceleration, 6-unit walk speed, sprint, gravity, jump, mount speed and cylindrical collision rules. A sampled height field and circles are sufficient here. A physics plugin would add cost without addressing a demonstrated controller issue in this map.

| Preset | DPR cap / pixel cap | Shadow target | Near trees | Grass per active cell |
| --- | --- | --- | --- | --- |
| High | 1.6 / 3.0 MP | 2048² | 42 units | 100% |
| Medium | 1.16 / 1.8 MP | 1024² | 32 units | about 62% |
| Low | 1.0 / 0.95 MP | Disabled | 21 units | about 26% |

## Measurements

Chromium 153.0.8010.12, Apple M4 via ANGLE Metal, 1280 × 720 at DPR 1, clear weather, 22 wild creatures, spawn view with matched yaw, pitch, zoom and FOV. A fresh profile ran each client. The harness used the matching local Three.js npm distribution for the pinned CDN imports, hid the introductory overlay and delayed wild roaming. The two games have different creature positions, plant geometry, UI, shadows and post-processing. These are measurements of the two builds. They cannot isolate an engine's contribution.

Each stationary preset had 60 warm-up frames, 180 measured animation-frame intervals and a separate pass of 62 valid WebGL timer queries. The harness counts draw calls and submitted triangles across all WebGL passes, including instances, shadows and full-screen effects. Columns show medians except mean FPS and p95. The timer measures elapsed GPU work within drawing callbacks. Browser timing, adaptive clock speeds and driver scheduling can vary across runs. Percentage utilization was unavailable.

| Build | FPS | Interval / p95 ms | GPU ms | Draws | Triangles |
| --- | ---: | ---: | ---: | ---: | ---: |
| Three High | 60.0 | 16.7 / 16.7 | 14.18 | 350 | 228,273 |
| Babylon High | 60.0 | 16.7 / 16.7 | 8.57 | 177 | 557,514 |
| Three Medium | 60.0 | 16.7 / 16.8 | 12.40 | 425 | 140,078 |
| Babylon Medium | 60.0 | 16.7 / 16.7 | 8.62 | 163 | 442,772 |
| Three Low | 60.0 | 16.7 / 16.7 | 1.87 | 187 | 54,269 |
| Babylon Low | 60.0 | 16.7 / 16.8 | 6.50 | 84 | 285,554 |

**High, rotating at spawn.** One full turn over 180 intervals gave 60.0 fps and 16.7 ms p95 on each build. Three submitted 408 median draws and 218,451 triangles. Babylon submitted 169 and 514,796. Fewer submissions in the prototype accompany substantially heavier geometry. The original Low has much lighter GPU work. Medium did not show a clear timer advantage over High in the prototype. Presets change several settings together, so these timings do not establish the isolated cost of shadows.

**Startup.** With local delivery the original requested 20 JS files totaling 1,501,531 uncompressed bytes. Its last script finished at 45 ms and the first WebGL submission was at 211 ms from navigation, including the automated New Game action. Babylon requested one 1,412,031-byte bundle, with the script complete at 8 ms and first submission at 202 ms. Each is a single observation. First submission can precede a complete interactive frame. Public CDN latency, network compression, shader caches and repeat visits were not benchmarked.

**Texture budget.** Babylon reported three cached textures on High and Medium, one on Low. A 2048² RGBA8 mipmapped meadow costs approximately 21.3 MiB. The observed R16F and depth32F shadow attachments add about 24 MiB on High or 6 MiB on Medium. Estimated totals are 45.3, 27.3 and 21.3 MiB. The original's meadow alone is approximately 12 MiB on High and Medium and 5.3 MiB on Low with mipmaps. Its renderer reported 22, 18 and 5 textures respectively, using different accounting. Counts are not comparable VRAM totals. These estimates exclude the browser canvas, CPU backing, antialiasing, driver overhead, geometry and other render targets. Full device memory was unavailable.

## Verification and reproducibility

From `babylon/` with dependencies installed, run the following.

```sh
npm run build
npm test
npx playwright install chromium
npm run compare
```

The install step is only needed without an available browser. Alternatively set `CHROMIUM_PATH` to the local Chromium executable, as used here. The comparison task starts a temporary loopback server and refreshes the captures and measurements in this folder. A GPU-capable WebGL 2 browser is needed for representative results.

- Strict TypeScript and the production bundle succeeded. Node 25.8.1 parsed the original nine modules, gallery JS, build script and tests. The original project has no lint, build or test configuration. There is no lint script in the experiment. Starting and ending checksums for the original game HTML, CSS and JS matched.
- Eight automated simulation tests passed. They cover engine independence, deterministic layout, mounted trail clearance, acceleration, sprint, jumping, landing, bounds, collision, both crops and regrowth, taming, partner bonuses and saddle progression. Across 1,796 sampled camera positions on the two main routes in both directions, on foot and mounted, the camera stayed above the ground and at least 4.73 units from its target. This uses the collision approximation and excludes the portal approach.
- Browser comparison passed for 2,809 exact height samples, 221 collider records, all 24 crop coordinates and quantity ranges, spawn and population. Keyboard and pointer checks exercised walking, jumping, drag, zoom, Kai, the gate, gathering, taming Barkhorn, bag feeding, saddle unlock, riding, sprint, dismount, help and resizing to 390 × 844. Some checks stage positions directly. Two preset cycles returned to 530 meshes, 10 materials and two scene textures, retaining harvest progress. Storage stayed empty in the prototype profile. Scene disposal passed. No page, shader or WebGL errors were observed in the final run.
- Five matched screenshot pairs loaded in the comparison viewer at 360 px width. The original, prototype, bundled JS and viewer returned HTTP 200 from the development server.

## Changed files and provenance

All listed paths are additions. No game assets were downloaded. Existing project documentation and screenshots remain intact.

| Location | Purpose |
| --- | --- |
| `babylon/index.html`, `style.css` | Standalone page, HUD, illustrated SVG icons and responsive dialogs |
| `babylon/package.json`, `package-lock.json`, `tsconfig.json`, `build.mjs`, `.gitignore` | Isolated dependencies, strict checking, bundling, local server and generated-file exclusions |
| `babylon/src/main.ts`, `camera.ts`, `play.ts`, `hud.ts` | Input, orbit, update loop, simulation, minimap and forest interactions |
| `babylon/src/layout.ts`, `geometry.ts`, `terrain.ts`, `grove.ts`, `meadow.ts`, `landmarks.ts` | Numeric layout, indexed mesh builders, paths, trees, understory, forage, portal and pollen |
| `babylon/src/actors.ts`, `light.ts` | Character templates and poses, shaders, lighting, shadow lifecycle |
| `babylon/tests/forest.test.mjs`, `tests/browser.mjs` | Simulation assertions, cross-engine checks, measurements and captures |
| `docs/babylon.md`, `docs/babylon/index.html`, `measurements.json`, 12 PNGs | Report, slider viewer, raw results, five screenshot pairs and two supplemental views |

All new meshes, texture paint and UI artwork are procedural or hand-authored for this project. No proprietary models, game characters, source art, music or external texture sets were used. The npm runtime dependency is [Babylon.js core](https://www.npmjs.com/package/@babylonjs/core) 9.40.0, Apache-2.0. The build copies its license and notice alongside the generated `dist/game.js`. Development uses [Three.js](https://www.npmjs.com/package/three) 0.160.0 and [esbuild](https://www.npmjs.com/package/esbuild) under MIT, and [Playwright](https://www.npmjs.com/package/playwright) and [TypeScript](https://www.npmjs.com/package/typescript) under Apache-2.0. Dependency versions are locked. The original game retains its CDN dependencies.

## Limits and migration decision

- This is a single-player, session-only forest. The portal explains the boundary. No city, travel, random rain, other hazards, full abilities, persistent saves, daily quests, shops, multiplayer, or additional maps were ported. It uses the first four existing story objectives. A tamed Leafbun improves gathering and Barkhorn supports riding and Forest Sprint. Pebbletoad's timed item finder is omitted. First encounters and subsequent roaming are seeded for easy inspection. Spawn weights, proximity behavior and simplified animation differ from the original.
- Desktop keyboard and pointer input are required. A responsive canvas is provided. Touch locomotion, Safari, Firefox, integrated and mobile GPUs, long sessions, sustained streaming, context loss and multiplayer load remain unverified. The 60 Hz test does not establish maximum throughput. The live counters use Babylon instrumentation. The report uses WebGL calls directly.
- The price of the higher detail is more geometry, even on Low. Tree transitions, grass culling and shadow edges may be visible. Shadow casters use the rest pose for shader-driven foliage. Very close off-trail cameras, mounted poses, steep edges and followers may clip. Logs, shrubs and the sign are decorative and retain the original collider layout. The focused 88-unit terrain texture leaves distant areas simpler. The sky mountains are a backdrop.
- The procedural cast has no skeletal rigs, facial animation library, authored gait cycles or dedicated saddle mesh. For final production, model the tamer and the three forest species in Blender around the tested feet, hand and seat anchors. Rig idle, walk, run, feed and ride clips. Export GLB with material and joint names held stable, generate lower-detail meshes, and review silhouettes and foot contact along these same routes. Make or license bark, leaf and ground atlases only if the procedural treatment falls short at the intended zoom. No missing files are required to run this build.

**Planning estimate.** Reaching feature parity with the existing eight destinations and 15 creatures would take roughly **9–15 person-weeks** for an experienced graphics/game developer familiar with both engines. Allow 1–2 weeks to separate state, input, saves and UI from rendering, 3–5 for the other environments, weather, lighting and hazards, 3–5 for the remaining creatures, abilities, movement, travel and companion interactions, and 2–3 for regression testing, device profiling and tuning. This judgment assumes the current procedural art scope and stable requirements. Production character art, multiplayer, backend work and new design are excluded.

The typed simulation, independently disposable scene, adjustable shadow targets and thin-instance controls worked well for the slice. Babylon still needed custom batching, shaders, collision logic and camera handling. The visual changes come largely from authored assets, composition and lighting that can also be applied in Three.js. There was no controlled authoring-time study, and the current comparison changes content and rendering strategy together. Keep the existing game as the delivery path. Reconsider engine selection only after owner review and a matched-content test on the weakest supported hardware. No further migration was performed.
