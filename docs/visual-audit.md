# Creature Rancher visual audit

**Phase 2 is complete.** [Read the Greenleaf Forest report](greenleaf.md) or [compare the eight forest views](greenleaf/index.html). The original Phase 1 assessment and measurements follow.

**Phase 1 is complete.** [Open the interactive comparison](lighting/index.html) to inspect 11 matching views across all eight maps. The viewer also works from the local filesystem without starting the game. [Jump to the test results](#verification).

| Greenleaf before | Greenleaf after |
| --- | --- |
| ![Dark trees against a gray perimeter slope](lighting/hills-before.png) | ![Shaded trunks, a blue horizon and the existing clouds](lighting/hills-after.png) |

## What the player saw before Phase 1

At the Greenleaf spawn, the tamer looks into a low valley. Grass blades, berries and the odd wild creature are already there, but the eye goes to a dark polygonal oak against a gray wall. Turn toward the gate and the top of the wall fills the sky. The back of the tamer's pack, trousers and shaded tree trunks are almost black. In Neon City, the illuminated towers are easier to see than the trading counter or the player by the fountain. Crystal Hollow and Emberfall have the same imbalance between emissive objects and walkable surfaces. These are the first problems to solve.

## Original project

The nine original files form a static ES module application. `index.html` pins Three.js r160 and its addons on jsDelivr. There is no package manifest, build configuration, lint configuration, test suite, React layer or external art directory. This client saves to localStorage. There is no multiplayer transport, server, authentication or database here to inspect or benchmark.

| Area | Existing implementation and constraints |
| --- | --- |
| Rendering | `js/main.js` owns a single WebGL renderer, sky shader, stars, camera, weather, particles and frame loop. High and Medium use a four-sample half-float target, RenderPass, UnrealBloomPass and OutputPass. Low draws directly. ACES at 1.1 combined with weak hemisphere fill loses shadow detail. Standard fog starts at 60 in the forest and ends at 210, beyond much of the generated map. |
| Maps | `js/data.js` contains eight destinations, lighting parameters, creatures and progression tables. `js/world.js` builds one seeded map at a time. Noise, height palettes and vertex colors already give the terrain variation. A steep square rim continues past the playable bound. Height queries also drive collision, spawning, swimming, lava, camera clearance and foot contact. Preserve them. |
| Greenleaf | Instanced two-tier pines, single-crown oaks, rocks, colored flower heads and up to 11,000 grass blades use seeded scatter. Wind, drifting clouds and occasional rain already work. The clearing has little sense of a route from Kai and the gate to berry bushes. The meadow and deep woods spawn zones weight selection but do not define separate physical regions. |
| Hub and other maps | The hub is **Neon City**. Willow Town is absent. The warehouse, stable, market, lab and gate face an open plaza. Shared window textures, blocky facades and bright roof strips compete with service signs. Keep the night skyline. Retain sand, snow and ice, water, lava, floating-island edges and cave visibility as distinct navigation cues. |
| Player and creatures | `js/models.js` builds faceted Lambert meshes, emissive accents, sprite labels, round contact discs and pivot animations. The tamer has a recognizable hat and pack, rigid limbs and little idle motion. The 15 species share several body plans. Leafbun has a yellow tail, straight ears and a sprout, but its green body blends into grass. Head turns and movement cycles exist. Blinks, breathing and ear reactions are missing. |
| Simulation and camera | `js/creatures.js` handles wandering, fleeing, turning to face the tamer, following and mount placement. `js/main.js` ties interaction radii to trust, food, foraging, travel and abilities. The controller smooths heading. The 60° orbit camera follows its target directly, clamps against terrain, water and ceilings, and changes distance while riding. It can pass through props. Keep input, seat heights, colliders and model origins stable. `js/game.js` owns saves, stacks, rewards and quests. |
| Interface | `index.html`, `css/style.css` and `js/ui.js` share a dark HUD, canvas minimap, panel shell, dialogs, prompts, banners and toasts. Bag, stable, shop, warehouse, lab, travel, journal, taming and help reuse controls. Dense keyboard hints, small dim quest text and platform emoji compete with the scene. Quest and key strips disappear at narrow widths. The loading message and paw logo give little preview of the world. |

### Technical risks

- Repeated props are already instanced, but map-wide batches disable frustum culling. Each creature, forage plant and cloud can still submit many separate meshes. Profile another player-sized group before adding more animated parts. Measure the whole frame, since the renderer normally resets its counters between passes.
- The shadow camera continuously follows the player without aligning its projection to shadow pixels. The original cleanup traverses geometries and materials but misses light shadow targets and instance buffers. The bloom chain is created even on Low.
- The graphics shortcut rebuilds the current map. This can reroll wilds and reset forage. Grass consumes the same seeded random stream as later forage placement. Treat this as existing simulation coupling. Future visual scattering should use its own seed and keep gameplay coordinates invariant.
- The HUD refreshes roughly ten times a second and replaces some markup even when unchanged. The prompt is updated each frame. Measure DOM costs before expanding the interface.

## Art direction

Aim for a warm illustrated field guide. In daylight, let honey-colored light pick out hat brims, leaf edges and the tops of ridges. Keep shadow faces legible with cool skylight and warm ground bounce. Shift distant layers toward pale blue-green. Use a small range of moss, fern and straw colors for vegetation so a berry-red cluster or the yellow tips of Leafbun's ears can lead the eye. At night use indigo, periwinkle and small pools of apricot or turquoise light. Reserve the brightest values for discoveries and active magic.

Repeat simple tapered leaf shapes in ears, awnings, sign brackets and journal dividers. Group vegetation into overlapping masses with quiet clearings around interaction points. Give characters rounder silhouettes than the scenery, clear eye highlights and planted feet. Carry the tamer's leather, cream paper and dark spruce into panel edges and typography. Keep rarity colors paired with text, readable focus states and a single prominent action in each panel.

## Priorities and acceptance criteria

1. **Rendering and lighting, this pass.** Compare all eight spawn views. Balance key light, ambient bounce, tone mapping, sky, haze and selective glow. Stabilize shadows, soften ground contact and check resource lifetime. Test all presets, travel and cave vision. Keep the scene free of an additional full-screen occlusion pass until profiling justifies it.
2. **Greenleaf terrain and vegetation, next.** Start with the visible route from the gate through the clearing to existing berries. Use a separate decorative seed, material color variation, broken path margins, grouped understory and multi-lobed crowns on current trunks. Keep clear views at normal and mounted camera heights. Compare sampled heights, colliders, forage positions and draw counts before adding density.
3. **Tamer and Leafbun.** Refine hat, pack straps, paws, leaf ears, eyelids and restrained breathing. Test approach, feeding, escape, swimming and mount poses. Reuse pivots and separate animation from AI. Extend the successful silhouette and motion rules to other species.
4. **Camera and hub.** Test short, damped camera corrections around trunks, rooftops and mount transitions. Preserve drag, wheel, pitch limits and movement axes. Give the existing plaza distinct service silhouettes, lit entrances, garden edges and readable signs without moving interaction points.
5. **Interface and remaining biomes.** Bring the field guide motif to the title, prompts, HUD and reusable panel components. Check contrast, narrow viewports, long nicknames and keyboard focus. Then review each hazard map with its intended mount and compare performance across representative devices.

Reuse the procedural geometry, canvas textures, shader animation clock and instancing helpers first. No external art is needed for Phase 1. If procedural parts prove limiting later, author a Leafbun test rig in Blender at the current scale, export glTF/GLB with named pivots and a small shared color atlas, and check the origin, bounds, mount anchors where applicable, material count and disposal in a single test scene. Record author, source, license and modifications alongside any imported asset.

## Implemented in Phase 1

| File | Rendering changes |
| --- | --- |
| `js/data.js` | Tuned sky and ground fill, sun direction and tint, fog, exposure and bloom for each biome. Kept Crystal Hollow's gameplay fog distances. |
| `js/lighting.js` | New module for map lights, the existing starfield, horizon, sun disc, sky haze and shadow alignment. The distant perimeter blends into the sky and exposes the existing clouds beyond the boundary. A vertex shader varies ground lighting slowly in Greenleaf, Sandspire and Frostveil. |
| `js/main.js` | Explicit sRGB output and per-map ACES exposure. High and Medium create the bloom chain on supported WebGL 2 devices. Switching to Low frees its render targets and passes. Direct rendering also works when the float color buffer extension is missing. |
| `js/models.js` | Actors receive shadows. All presets share a soft 64 × 64 contact mask. Cleanup releases shadow targets and instance buffers while preserving shared sprite geometry. |
| `js/world.js` | Connects the current terrain and existing Neon City fixtures to the lighting module. The plaza receives shadows and a 512 × 512 texture supplies light pools from the fountain and lamps without additional real-time lights. |
| `docs/visual-audit.md`, `docs/lighting/` | This report, a standalone comparison viewer and 22 original browser captures. These files are outside the game loading path. |

The 84-unit square shadow view replaces the previous 110-unit square. High and Medium keep their 2048 and 1024 maps and soft PCF filtering. Snapping the projection in light space limits shimmer as the player moves. A reusable 512 × 512 ambient occlusion mask darkens the ground under fixed props on shadowed terrain. This avoids another full-screen pass. All masks and light textures are generated in the browser. No new third-party assets, licenses or dependencies were introduced.

| Neon City before | Neon City after |
| --- | --- |
| ![Dark paving and nearly invisible market counter](lighting/city-before.png) | ![Visible shop, lamp pools and reflected fountain light on the plaza](lighting/city-after.png) |

## Verification

The static app ran over loopback in a temporary Chromium 153 profile. Browser checks used the installed Playwright tooling outside the project. The original files were copied before editing. Screenshots use the same camera, High preset, 1280 × 720 viewport, test seed 114 and stepped animation timing in each pair. The viewer includes the default spawn for every map and three extra camera angles in Greenleaf.

- **Source checks passed.** Node 25.8.1 parsed all eight JS modules with `node --check`. There are no build or lint scripts. `node --test` discovered zero tests.
- **All 24 map and preset combinations passed.** Compared original and updated terrain vertex positions where present, 1,849 height samples per case, boundaries, colliders, spawn, portal, interactions, forage, ice, water, lava and wild population limits. Checked nonvisual content tables for changes.
- **Browser smoke checks passed.** Tested New Game, tutorial dismissal, walking, jumping, bag, portal travel, Continue, resizing at device pixel ratio 1.5, the graphics shortcut, taming Leafbun through the feeding panel, mounting and dismounting Barkhorn, and a quality switch while mounted. Used a temporary save and existing developer helpers to reach gated scenarios. Glowmole extended cave fog from 48 to 70 units and removing it restored 48.
- **Rendering checks passed.** Verified shadow sizes, projection on the texel grid, exposure and fog across presets. Tested direct rendering by hiding the float buffer extension. No page, shader or WebGL errors were observed. Four repeated seeded quality cycles showed stable per-preset geometry and texture counts. Disposal events covered 21 old shadow targets and 243 instanced batches during the preset checks. These counts cannot establish total GPU memory usage.

### Measured performance

Greenleaf spawn, stationary camera, 22 wild creatures, Apple M4 via ANGLE Metal, 1280 × 720 at device pixel ratio 1. Each run used 60 warm-up frames and 240 measured intervals. Draw counts include shadows and post-processing, collected by resetting `renderer.info` once per animation frame. Each cell shows the original and updated values.

| Preset | Median frame interval | 95th percentile interval | Median draw calls | Median triangles | Textures at end |
| --- | --- | --- | --- | --- | --- |
| High | 16.7 → 16.7 ms | 16.7 → 16.7 ms | 460 → 438 | 197,057 → 196,245 | 14 → 16 |
| Medium | 16.7 → 16.7 ms | 16.8 → 16.7 ms | 433 → 411 | 123,318 → 122,506 | 14 → 16 |
| Low | 16.7 → 16.7 ms | 16.7 → 16.7 ms | 206 → 206 | 41,242 → 41,242 | 3 → 4 |

Frame delivery stayed near the browser's 60 Hz cadence. This sample shows fewer submissions in the two shadowed forest views and a small increase in texture count. It establishes no frame-rate improvement. Draw counts vary by camera, shadow direction and wild movement. For example, the single High screenshot frame at Frostveil rose from 191 to 219 calls.

### Limits and next step

Only desktop Chromium was measured. Safari, lower-power hardware, long travel sessions and multiplayer load remain unverified. The shadow view covers less distant scenery, so shadow transitions can become visible at its edge. Contact masks remain planar on steep slopes. The physical perimeter is still steep up close. Graphics changes still rebuild maps and can reset wild and forage state. The game still needs network access to its existing CDN.

Stop here for Phase 1. **Greenleaf terrain and vegetation** should come next. The clearest remaining issue is the empty space between the spawn, berry bushes and the tree line. Start with that short route and validate it against the current camera views, collision samples and frame counts before extending the approach elsewhere.
