# LEAST CONCERN — MASTER ART & STORY PRODUCTION HANDOFF

**Studio:** Probably Fine Studios  
**Prepared for:** Chris O'Connell, The Forge and Claude Code in VS Code  
**Date:** December 21, 2026  
**Purpose:** One self-contained reference for planning, sourcing, generating, reviewing, and implementing original art for the existing survival game. This is an art and narrative brief, not a code change or authorization to expand the game.

---

## 1. READ THIS FIRST

### Ownership and rules

- Chris makes final creative decisions. The Forge owns scope, development phases and decisions about what is actually built. Claude Code implements approved work in the existing project.
- This file replaces the need to request a separate written image prompt for each listed concept. Produce or source actual art files only when the available tools and the approved phase permit it.
- Start with Phase 1. Do not add rifles, trucks, camps, raider combat systems, or story missions early. Do not rewrite working gameplay simply to match a concept image.
- Inspect the existing repository and asset loaders before making changes. Adapt proposed file names to its established naming convention. Preserve original code and existing functionality; do not infer that an image is permission to alter gameplay.
- If image generation or 3D asset creation is not available inside VS Code, use the supplied prompts with an appropriate asset tool or prepare an asset request. Do not claim that a PNG, texture set, GLB or SVG exists until it actually exists and opens.
- Prefer reusable, lightweight real-world materials, licensed scans, procedural geometry and existing compatible assets over generating every prop as a unique image.
- All new visuals must be original. Do not reproduce another game's characters, UI, locations, logos or distinctive art.
- Verify any third-party license and attribution requirements before incorporating or redistributing assets. The links listed here come from the Forge's handoff; this document does not independently certify their current contents or licenses.

### Status key

- **APPROVED:** Explicitly established by Chris; preserve.
- **REFERENCE:** Existing art or existing game behavior; do not assume every shown feature is implemented or approved.
- **PROPOSED:** New concept or art specification; ask Chris/The Forge when approval is required.
- **LATER:** Prompt/brief only; do not implement early.

## 2. GAME AND ART CANON

### The premise — APPROVED

LEAST CONCERN is a first-person survival game in a web browser on one isolated island, roughly 600 meters across.

An AI tried to save humanity but its failure caused the loss of 82% of the human population. Nature has recovered, some animals have changed, and some automated systems remain active. Not every animal, machine or AI is an enemy.

A former vacation resort on the island has become the permanent home of stranded guests, staff and other survivors. People must restore what they can, live together, gather supplies, survive and protect their home from outside raiders or pirates. There is no escape objective and no way off the island for the player; the core story is about making an isolated community last.

**Central question:** Can people rebuild without recreating the systems that destroyed them?

The protected-wildlife classification theory is a strong Forge recommendation, **not yet approved story canon**. Do not silently lock it in. The name LEAST CONCERN is approved; the suggestion that the AI filed humanity under that label and the numbered tag reveal remain a strong proposed narrative interpretation.

### Existing foundation — REFERENCE

The Forge's handoff reports the original working game includes:

- One island, beaches, lake, pines, olive trees, rock and bushes, central peak.
- Day/night (20-minute cycle), hunger, thirst and energy.
- Chopping, mining, cloth crafting, snap-based multi-floor construction.
- Rabbits, deer, boars and wolves.
- Night enemies that stalk the player and fear fire; attacks on the player's base every fifth night.

Verify the current fork before relying on any of these details. The resort is a creative direction, not a claim that this building or community simulation is already implemented.

### Development order

| Phase | Scope | Art work |
|---|---|---|
| 0 | Existing game setup | Preserve working source and asset behavior |
| 1 | Island world look | **FIRST: materials, plants, rocks, water, sky, modular building pieces** |
| 2 | Inventory | Small icon set |
| 3 | Harvesting | Tools, resources, ore |
| 4 | Hand/bench crafting | Workbench, furnace, tanning rack |
| 5 | Weather, warmth, food, animals | Clothing, wildlife, relevant props |
| 6–9 | Rifle, truck, enemy camps, missions | **LATER: no production/implementation yet** |

Night enemy, system clues, resort details and logo design are creative concepts in the sections below. They are not authorization to implement a later phase.

## 3. VISUAL STYLE BIBLE — APPROVED DIRECTION

**Grounded semi-realism.** Natural materials, practical real-world dimensions, convincing silhouettes, calm colors, and believable coastal light. Nature is beautiful and has reclaimed unused spaces. The danger should come from tension and the contrast between peace and vulnerability, not a constantly bleak apocalypse look.

One consistent island, multiple conditions:

| Mood | Environment | Light and color |
|---|---|---|
| A — Golden Coast | Same island | Low-angle warm light, pale sand, golden grasses, olive and pine |
| B — Reclaimed Paradise | Same island | Clear daylight, lush greens, readable natural shadows |
| C — Forgotten Coast | Same island | Cool overcast, damp-looking surfaces, subdued moss and slate sky |
| Night | Same island | Dark blue-gray shadows, moonlight, believable silhouette visibility |

**Do not** make three different terrain palettes or biomes to enforce these moods. Geometry, terrain features, building placement and asset identity remain consistent. The renderer, sky, time-of-day lighting, atmosphere and available surface responses produce changes; implementing new weather or seasons requires the relevant phase.

Suggested palette for art matching; approximate, not locked color swatches:

| Material | Starting swatch | Character |
|---|---|---|
| Dry sand | #C9B68B | Pale, warm, matte |
| Damp sand | #8D8775 | Darker, slightly smoother |
| Dry grass | #A99B62 | Straw and muted golden olive |
| Healthy grass | #657D43 | Natural green, not neon |
| Pine foliage | #394F38 | Dark desaturated green |
| Olive foliage | #7F8B68 | Gray-green broadleaf canopy |
| Forest earth | #695B45 | Brown, organic, matte |
| Coastal rock | #88877F | Weathered gray with mineral variation |
| Fresh cut wood | #B28B62 | Warm tan grain |
| Weathered wood | #766A57 | Gray-brown, worn edges |
| Lake water | #506E65 | Subtle green-blue |
| Sea water | #467D91 | Blue-green, depth-dependent |
| Night atmosphere | #243344 | Cool, subdued; not solid black |

No neon cyberpunk, cartoon, anime, exaggerated polygons, shiny plastic, stylized zombie clichés, enormous fantasy cliffs, or giant hotel complexes. Preserve the original island's scale.

## 4. ESTABLISHED VISUAL REFERENCES

These two concept images have already been produced. Use the actual images when downloaded, or their prompts and the descriptions below if only this document is available. They are not runtime textures or 3D models.

### Reference A — Three coastal island mood studies

**APPROVED:** Chris wants all three as the same world's lighting/weather conditions. The resort shown is preliminary.

- Optional local reference: `art/references/lc-world-moods.png`
- [Original mood study PNG](https://chatgpt.com/api/library/files/libfile_1279bf6425d0819191a5b64b2b519966/download)

**Original prompt:**

> Create an ORIGINAL game environment concept-art comparison sheet for an indie browser survival game called Least Concern. Use the most recent supplied screenshot exclusively as a terrain/camera reference and paint over/reimagine it, not as a style reference. A single image with THREE equally sized wide panoramic horizontal panels stacked vertically, each showing the EXACT same first-person eye-level composition, topography, tree placements, outlines of objects and building placements: looking inland from the sandy beach toward the island's gentle central rocky hill/peak, broad shallow valley, rolling grassy hills, pines and olive-like broadleaf trees, rock in left foreground. The island is about 600m across, DO NOT invent a huge mountain range. Include the same modest once-functional coastal eco-resort in mid-distance on the right-side gentle hillside, a few believable low-rise timber and weathered stone buildings with roofs, no huge hotels, modest architecture, reclaimed by vegetation but still habitable. Keep the composition calm, gorgeous, human-scale and practical to model in a web browser. The exact same view appears three times, with different color palettes and lighting ONLY. TOP panel: warm Mediterranean/California-inspired dry coast, cream sand, golden grasses, muted olive, pine green, late-afternoon honey light. MIDDLE panel: lush temperate maritime coast, emerald grass, ferns, pine and sage, natural clear oceanic morning daylight, cool blue-green sky. BOTTOM panel: moody coastal Pacific overcast, slate blue horizon, muted moss, weathered gray stone, damp sand, subtle mist, soft gray light without obscuring the hill or resort. Each panel should be high-quality semi-realistic grounded game concept screenshot, with simplified strong shapes, realistic proportions and clean readable materials, natural atmospheric light. No low-poly faceted triangles, no anime, no cartoon, no neon, no enemies, no vehicles, no wall defenses, no user interface, no text, no graphic overlays. No borders except a very fine separation between the three panels. The image is a visual style study only, not a final game screenshot.

### Reference B — Four biomes, day and night

**REFERENCE:** Concept sheet based on the approved mood direction. Exact map geometry and resort architecture remain unapproved.

- Optional local reference: `art/references/lc-world-day-night.png`
- [Original world sheet PNG](https://chatgpt.com/api/library/files/libfile_c8571ad6a5748191835fef372be99b94/download)

**Original prompt:**

> Create a polished original ENVIRONMENT WORLD SHEET for LEAST CONCERN, an indie semi-realistic first-person survival game on a compact 600-meter temperate coastal island. Use the most recent generated three-panel mood study as the visual art direction reference: same natural mixed pine and olive-like trees, rounded terrain, muted coastal greens, gray stone, varied light, believable weathered timber-and-stone resort. All moods are now one world: golden-hour warmth, lush clear daylight, cool overcast. Make a well-organized 2 columns by 4 rows comparison grid, exactly EIGHT equal landscape panels, each separated by thin borders. No captions or lettering. In each row the LEFT is day and the RIGHT is the identical camera and setting at night. Row 1: BEACH, a sandy shore with shallow clear blue-green sea water lapping shoreline, pebbles, driftwood, grass and the modest weathered low-rise coastal resort visible in the distance among pines, daylight left and moonlit beach at night right. Row 2: FOREST, first-person walkable lush pine/olive forest with varied trunk spacing, ferns, bushes, realistic forest floor, scattered small stones; soft natural daylight left and blue-black forest night right with silhouettes and moonlight. Row 3: LAKE, freshwater lake on the island with low hills and mixed woodland along banks, rocky and grassy edges, gentle reflections and reeds; sunny day left and same moonlit view right. Row 4: HIGHLANDS, rounded modest rocky central peak looking across the small island's forested slopes, exposed stratified gray rock and hardy grasses, distant sea visible; warm late-afternoon light left and cool clear night right. All night shots are genuinely darker but still readable as playable environments, not completely black. All eight panels must have consistent materials, shapes and believable human scale, natural proportions, art directed for a browser game with low geometry and realistic textures, semi-realistic, strong large shapes. No exaggerated mountains, no giant open-world valleys, no cinematic alien architecture, no neon, no blocky low-poly faceted objects, no anime, no UI, no guns, no enemies, no figures, no text. The entire sheet is a coherent production art reference, not a final screenshot. Vertical or near-square layout sufficient to show all eight panels: four distinct biomes, day and night side-by-side.

### Biome targets

| Biome | Look and function |
|---|---|
| Beach | Sand-to-grass transition, driftwood, pebbles, small dunes, clear sea, practical resort access |
| Forest | Irregular pine and broadleaf trees, patches of ferns, readable forest floor, clear walkable space |
| Lake | Reeds, gentle sloping banks, freshwater reflection, rocky and grassy shore |
| Highlands | Exposed layered rock, sparse hardy grasses, few wind-shaped trees, long views |
| Resort | Modest pre-collapse timber-and-stone coastal architecture, weathering and vegetation, visibly repairable |

## 5. GENERAL ASSET PRODUCTION RULES

### Suggested technical targets, not new engineering mandates

| Asset category | Triangle budget (Forge handoff) |
|---|---:|
| Rocks | Up to 1,500 |
| Bushes and stumps | Up to 1,000 |
| Trees | Up to 3,000 |
| Modular building pieces | Up to 1,000 |

Keep budgets as maxima, not goals. Favor repeated meshes, texture reuse, shared materials and suitably reduced detail for distant objects. Aim for believable large shapes first and small detail second. Confirm the renderer and hardware support before choosing texture compression or more expensive rendering techniques.

- Use meters consistently if the engine's existing units support that convention. Preserve gameplay collision fit, movement clearance and snap anchors. Building modules use the existing 3-meter grid.
- Suggested texture sizes for production: 512 or 1024 px for common repeatable props; up to 2048 only for visible reusable surfaces when justified. Avoid a unique high-resolution map for every little object.
- Suggested texture channels: albedo/base color, normal and roughness; optional ambient occlusion; metallic only where physically relevant. Use the existing material system rather than creating unnecessary new shader features.
- Ground textures: tile seamlessly, view perpendicular to surface, no lighting baked into albedo, no obvious repeated landmark or cast shadows.
- Use geometry or material variation to blend biome edges. Avoid hard square texture boundaries.
- Models: export GLB/glTF only if supported by the actual loader. Center/scale orientation should match repository conventions; keep pivots, snap points and collision proxies consistent.
- Vegetation: avoid overly transparent overlapping meshes and excessively dense placements; check silhouettes at first-person distance.
- Icons: transparent background where needed, consistent scale, light direction and padding. Actual UI integration must match the existing interface and phase.
- Concepts: PNG art sheets, no game UI mockups or text unless labels are requested. A concept sheet is not a usable model, texture atlas, or sprite sheet.

### Sources from the Forge handoff

| Resource | Intended use |
|---|---|
| [Island Survival](https://github.com/alexandrosang21/island-survival) / [playable reference](https://forest.angelov.gr/) | Existing baseline; verify current MIT attribution and third-party assets |
| [threejs-worldgen](https://github.com/AskAlice/threejs-worldgen) | Procedural sky, trees, grass, weather reference |
| [GeoloJS](https://github.com/maxliebscher/GeoloJS) | Terrain rock/cliff shapes and layering |
| [cozywater](https://github.com/LeanEntropy/cozywater) | Water direction and shader-compatible reference |
| [Poly Haven](https://polyhaven.com/) | Candidate real-world scan textures and meshes: rocks, stumps, ferns, boulders |

Verify individual source availability, license, attribution, and compatibility. Never download a proprietary commercial game asset or remove its branding to reuse it.

### Shared image-generation style prefix

Use this prefix for every newly generated original concept unless a specific prompt says otherwise:

> Original game production art for LEAST CONCERN, a grounded, semi-realistic browser survival game on a compact temperate coastal island. Authentic real-world proportions and materials, restrained natural colors, realistic wear and weathering, clean readable large forms, practical buildable shapes, consistent scale, natural neutral lighting, no logos, no reference to an existing game, no low-poly faceting, no cartoon/anime, no neon cyberpunk, no decorative text. The result is an art reference, not a claim that a runtime-ready asset has been created.

For actual texture generation, use the texture-specific requirements and avoid perspective, staging, and baked illumination. For model reference sheets, use consistent orthographic or near-orthographic views and neutral backgrounds.

## 6. PHASE 1 — WORLD MATERIALS AND ENVIRONMENT ASSET PACK

**Priority: produce/source this pack first.** Keep the existing island playable during the migration.

### 6.1 Master material sheet

**Suggested file:** `lc-materials-sheet.png`  
**Purpose:** Establish coherent real material samples and construction shapes in one concept sheet before choosing final texture/model assets.

**Prompt:**

> Create an organized original visual-production material sheet for LEAST CONCERN. One consistent natural temperate coastal island style. Four clearly separated horizontal sections. Section 1: six square, straight-down swatches of dry pale coastal sand, damp darker shoreline sand, mixed grass and soil, forest dirt with pine needles, rocky gravel, and weathered gray bedrock. Section 2: isolated stone shapes including small shoreline pebbles, rounded boulder, angular broken rock, layered exposed cliff face; same local gray mineral palette, no fantasy formations. Section 3: full-length tree and vegetation shape references at realistic relative size: tall irregular pine, young pine, gnarled olive-like tree, dense knee-high shrub, fern, reeds, coastal tufts and cut stump. Section 4: wood construction samples of untreated logs, rough-sawn timber, straight planks and a simple timber wall/floor module, in new, rain-weathered and repaired conditions. Use neutral studio background for objects and orthographic inspection, realistic surface detail, simple silhouettes, sensible structural scale. No text, no logos, no hero weapons, no indoor scene, no dramatic lighting. Each sample is distinct; align it clearly with the others.

### 6.2 Terrain surface asset list

Suggested production names; use one consistent naming convention.

| ID | Surface and visual target | Source/produce guidance |
|---|---|---|
| LC-MAT-01 | Dry beach sand; fine grains, sparse shell/grit | Seamless PBR surface, no shadows |
| LC-MAT-02 | Wet beach sand; packed, darker, understated reflectance | Same family as dry sand |
| LC-MAT-03 | Meadow short grass and visible soil | Natural green, sparse clumps |
| LC-MAT-04 | Dry coastal grass and straw | Golden olive, avoid bright yellow |
| LC-MAT-05 | Forest earth and pine needles | Organic dirt, twigs, muted brown |
| LC-MAT-06 | Trail/dirt/gravel | Compact worn material suitable for paths |
| LC-MAT-07 | Gray bedrock and layered cliff stone | Match boulder hue |
| LC-MAT-08 | Lakebank mud/soil | Darker wet dirt, subtle sediment |
| LC-MAT-09 | Rough-sawn timber | Grain, small knots, warm tan |
| LC-MAT-10 | Weathered wood | Grayed grain, cracks, weathering |
| LC-MAT-11 | Resort stone masonry | Local gray stone plus muted mortar, if approved |
| LC-MAT-12 | Worn concrete/plaster | Resort utility surfaces, if approved |

**Individual texture prompt template:**

> Seamless tileable physically based texture reference, straight overhead orthographic flat surface, [SURFACE FROM TABLE], repeatable natural variation, neutral evenly diffuse light, absolutely no perspective, directional shadows, vignetting, props, labels, photo frame, specular hotspot, or prominent landmark. Authentic true-to-life material, realistic scale, square composition. Produce a clean base-color reference; derive or source matching normal and roughness only through an appropriate material workflow. Keep the same ground palette as LEAST CONCERN.

Use separate texture files for each supported channel where needed. Do not create a fake normal map by labeling an ordinary color image as a normal map.

### 6.3 Rock and vegetation reference/model list

| ID | Candidate asset | Required shape and scale |
|---|---|---|
| LC-ROCK-01 | Pebble cluster | Small coastal stones, varied rounded forms |
| LC-ROCK-02 | Ground rock | Knee-high asymmetric weathered stone |
| LC-ROCK-03 | Medium boulder | Human-scale, rounded/fractured silhouette |
| LC-ROCK-04 | Large boulder | Stable believable base, layered detail |
| LC-ROCK-05 | Cliff/outcrop module | Layered local gray rock, no floating pieces |
| LC-VEG-01 | Mature pine | Tall irregular cone, visible trunk and branches |
| LC-VEG-02 | Young pine | Shorter, fuller canopy, clear silhouette |
| LC-VEG-03 | Olive-like broadleaf tree | Gnarled trunk, branching gray-green canopy |
| LC-VEG-04 | Bush | Waist-high or smaller clustered natural leaves |
| LC-VEG-05 | Fern | Arching fronds, sparse enough for repeat instances |
| LC-VEG-06 | Grass tuft | Small natural clusters in green and dry variations |
| LC-VEG-07 | Shore reeds | Slender upright stems clustered near lake |
| LC-VEG-08 | Stump | Cut ring top, rough bark, grounded base |
| LC-VEG-09 | Fallen log/driftwood | Weathered timber, visually distinct from healthy tree |

**Individual object-model reference prompt:**

> One isolated [ASSET FROM TABLE] from LEAST CONCERN, at a believable real-world scale, shown in consistent front, side, rear and three-quarter neutral-light views on a plain gray or white background. Authentic weathered coastal material, natural asymmetry, strong uncomplicated silhouette, no excessive micro-detail or confusing parts, no ground plane obscuring the base, no text or branding. Design suitable for a lightweight browser-game mesh with reusable materials. Keep dimensions and pivot/base clear for modeling. No copying existing game assets.

Prioritize plausible model geometry and lightweight implementation over unique generated art. Procedural trees should match these silhouettes, not try to recreate a single exact hero tree.

### 6.4 Water, sky and lighting

- Sea: pale blue-green near shallows, deeper desaturated blue offshore; restrained wave movement, readable shoreline transition.
- Lake: quieter, slightly green-blue freshwater, reflections broken gently by ripples; vegetation near banks.
- Sky: clear blue morning, warm golden-hour horizon, gray overcast, and naturally dark night. Avoid giant dramatic sci-fi clouds or painted backdrops disconnected from world lighting.
- Night: keep silhouettes readable in nearby areas; a camp or building light is a local practical light source, not permanent global brightness.

**Prompt:**

> A four-panel environment reference of the same coastal island shore, identical camera and landscape, showing clear daytime, warm golden-hour sunset, cool overcast, and deep moonlit night. Emphasize natural sky gradient, modest clouds, calm water reflections, transparent shallows, subtle wind ripples, readable depth transition, and soft natural atmospheric distance. Realistic coastal scale, no artificial glow, no neon, no HUD or text. Treat each panel as a lighting and material response reference, not a texture or skybox.

### 6.5 Modular wooden construction

**Preserve the existing 3 m snap grid.** Use actual working module dimensions and attachment behavior. These are candidate art forms, not changes to structural rules. If a piece below is not currently supported, mark it as proposal rather than adding it now.

| ID | Candidate piece | Visual requirement |
|---|---|---|
| LC-BLD-01 | Foundation / floor | Square timber platform sized to existing 3 m grid |
| LC-BLD-02 | Full wall | Straight planks or rough logs, consistent edges |
| LC-BLD-03 | Doorway wall | Same outer dimensions; believable opening |
| LC-BLD-04 | Window wall | Same outer dimensions; clear opening |
| LC-BLD-05 | Door | Practical wood construction, existing hinge/collision conventions |
| LC-BLD-06 | Roof/roof slope | Match existing supported angles and snap edges |
| LC-BLD-07 | Support beam/post | Consistent thickness and joinery |
| LC-BLD-08 | Stairs/ladder | Only if already supported; preserve climb/step clearances |
| LC-BLD-09 | Railing | Only if supported; matching simple timber construction |

Visual states: fresh rough-cut timber; gray rain-weathered timber; repaired timber with a few replaced boards. Do not imply separate durability mechanics unless already confirmed.

**Prompt:**

> A modular wooden survival construction kit production sheet, neutral background, each piece isolated and shown in a consistent near-isometric three-quarter view with matched scale and orthographic front view where useful. Include square 3-meter-fit floor/foundation, full timber wall, doorway wall, window wall, matching simple door, roof section, support post, and any stair/ramp geometry already supported. Real wood dimensions, visible practical joinery and structural logic, rough-sawn warm timber with weathered gray-brown variation and believable repaired boards. No weaponry, fantasy ornament, industrial neon, excessive bolts, or mismatched grid proportions. Show pieces as visually separate components, not a complete building. Keep edge interfaces unmistakable and easy to assemble.

### 6.6 Resort — PRELIMINARY ENVIRONMENT CONCEPT, NOT A BUILD ORDER

**Dec 26, 2026 — APPROVED visual direction:** Chris approved the original Pacific Northwest coastal resort concept. For the current art reference, research, visual and future 3D modeling sequence, use [LEAST_CONCERN_RESORT_MASTER_REFERENCE.md](./LEAST_CONCERN_RESORT_MASTER_REFERENCE.md). Three Forks Ranch is a research precedent only; the fictional resort is unnamed, uses an original distinct design, and must not copy the real property's identity or layout. This newer visual reference supersedes earlier resort art suggestions only where they differ. It does not change build phases, story, verified terrain, or establish exact building counts and dimensions; the site plan/blockout remains unapproved.

![Approved coastal resort concept](./art-reference/least-concern-resort-coastal-concept.png)


**Goal:** The former resort feels like a believable coastal retreat that people can restore, not a fortress or skyscraper. Preserve the island's compact footprint. Its placement, building count, layout and interaction systems require approval.

| Candidate building/prop | Visual direction |
|---|---|
| Main lodge / common room | Weathered timber beams, local stone base, simple sloped roof, wide porch |
| Small guest cabins | Repeated low-rise modules, understated windows and doors |
| Maintenance shed | Practical timber/concrete service building, faded weathering |
| Walkways / stairs | Existing paths and circulation, simple timber or worn stone |
| Water/service infrastructure | Quiet, practical tanks, utility housings and fixtures |
| Outdoor communal space | Modest covered seating or patio, survivable open common area |

**Prompt:**

> Original modest coastal eco-resort concept for LEAST CONCERN, on a compact pine-and-olive island. First-person human-scale view from a sandy path, low timber-and-gray-stone lodge, a few simple guest cabins, roofs and maintenance structures, weathered windows and porches, nature reclaiming unused corners. Clearly once a peaceful vacation destination, now a practical home for stranded survivors. Natural proportions and realistic building materials, subdued color palette, warm sunlight, no massive hotels, no ruined city, no barricades or weapons, no real brand names, no signage text, no futuristic architecture. Keep repeated building forms modular and visually simple for a browser game.

## 7. PHASE 2 — INVENTORY ICONS (LATER UNTIL APPROVED)

Design modest, instantly recognizable icons. Choose the existing UI style after inspecting it; avoid imposing a new full inventory interface.

**Initial candidate set:**
wood/log, branch/stick, stone, rope/fiber, cloth, ore, coal, water container, berry/food, meat, tool placeholders where already supported.

- Suggested PNG size: 256×256 transparent; icon occupies about 75–85% of square with consistent margins.
- Use same viewpoint, neutral overhead/front-left light and simple grounded material shading.
- Show one actual item, no backgrounds, text, border, glow, rarity marker or decorative badge.
- Only add icons corresponding to confirmed in-game items.

**Individual prompt:**

> One original isolated survival inventory icon of [ITEM], simple recognizable real-world object, lightly worn authentic materials, centered on a transparent background, consistent near-isometric three-quarter viewpoint and soft neutral light, bold readable silhouette at 32–64 px, full object visible, no text, no border, no drop shadow outside the image, no branding, no fantasy embellishment. Match all other LEAST CONCERN inventory icons.

## 8. PHASE 3 — HARVESTING, TOOLS AND RESOURCES (LATER UNTIL APPROVED)

Art candidates, subject to the existing inventory/recipe schema:

| Candidate | Material direction |
|---|---|
| Stone | Local weathered gray rock |
| Ore | Natural mineral-rich lump, distinct mineral veins without glowing |
| Coal | Dark matte/glossy fracture, realistic black-gray |
| Wood/log | Cut end grain consistent with local trees |
| Stick/branch | Rough natural bark, irregular shape |
| Fiber/rope | Natural tan plant fiber and simple braid |
| Simple axe | Wood handle and functional head; believable wear |
| Pick/mining tool | Practical proportions, metal/stone head as approved in recipes |
| Resource deposits | Grounded local rock patch or ore-bearing stone, readable but not magical |

Produce tool/model refs and icons using Section 5 and 7 prompt templates. Do not invent resource recipes, upgrade trees, weapon systems or combat stats.

**Resource reference prompt:**

> A production reference of one [RESOURCE OR TOOL] in realistic proportions, three distinct orthographic/modeling views on a neutral background, practical natural materials used by survivors, lightly weathered wood/stone/metal, clear silhouettes, no hands or character, no branding, no text, no glowing magical effects, game-ready model reference only.

## 9. PHASE 4 — CRAFTING STATIONS (LATER UNTIL APPROVED)

| Candidate | Visual direction |
|---|---|
| Cloth crafting surface | Rough cloth laid flat, clear workspace |
| Workbench | Simple stable timber bench, broad top, believable legs and joinery |
| Furnace | Compact earthy stone/brick/metal heat-working structure, professionally sensible form |
| Tanning rack | Plain wooden frame with crossbars and stretched material |

The exact footprints, interaction zones, recipe logic and progression belong to the current game design. Do not invent them from the art.

**Prompt:**

> Four distinct original survival crafting station model reference concepts: a rough cloth crafting mat, a sturdy wooden hand-workbench, a compact practical furnace made of stone and weathered metal, and a simple timber tanning rack. Neutral studio light, each isolated with front, side and three-quarter views, human-scale realistic proportions, understandable construction, no unnecessary decoration, no characters, no text, no branding, consistent LEAST CONCERN wood and local stone palette. Not a finished 3D model.

## 10. PHASE 5 — WEATHER, CLOTHING, FOOD AND ANIMALS (LATER UNTIL APPROVED)

### Wildlife

Preserve recognizability of existing species: rabbit, deer, boar, wolf. Use believable real animal proportions, behavior, anatomy and movement references. Do not imply all animals are mutated or aggressive.

| Candidate | Art guidance |
|---|---|
| Rabbit | Natural small body, ears, subdued fur |
| Deer | Graceful authentic silhouette, muted brown-gray coat |
| Boar | Stocky realistic anatomy, coarse hair |
| Wolf | Natural elongated canine proportions, gray-brown coat |
| Changed wildlife | Proposed separate creature concepts; subtle biological difference rather than automatic fantasy monster |

**Animal model reference prompt:**

> One original [ANIMAL] for LEAST CONCERN, realistic species anatomy and scale, natural subdued fur/skin colors, believable coastal woodland wildlife, neutral standing pose shown in side, front, rear and three-quarter views, plain background, no aggressive spectacle, no logo, no text. Simplify tiny details for a browser-game mesh while preserving recognizable anatomy and silhouette.

### Clothing and provisions

Candidate art: worn outdoor jacket, work shirt, practical trousers, boots, rain layer, folded cloth, basic food supplies, water container. These are illustrative, not confirmed recipes or stats.

**Prompt:**

> Original practical survivor [CLOTHING OR FOOD ITEM], realistic outdoor and repairable everyday materials, wear appropriate for a stranded coastal community, consistent subdued natural color palette, isolated product or modeling reference on neutral background, clean readable silhouette, no brands, no horror decoration, no text.

## 11. NIGHT ENEMY — THREE ORIGINAL CONCEPT OPTIONS (PROPOSED, DO NOT IMPLEMENT)

Existing design constraints to honor: emerges only at night, initially stalks, stops moving when watched, avoids fire. No use of the original game's Hollow Ones name/lore. Keep night enemy separate from organized raider attacks until Chris decides whether and how those threats coexist.

| Option | Look | Narrative fit |
|---|---|---|
| A — Stillback (working name) | Changed nocturnal quadruped, low body, dark textured hide, distinctive but natural silhouette | Altered ecological niche; stays motionless when spotted, retreats from fire/light |
| B — Reserve Warden (working name) | A practical, weathered autonomous field-maintenance machine, low stance and unassuming sensor housing | Old safety behavior causes it to halt when observed; heat/fire interferes with its ordinary operation; reserve concept is not approved |
| C — Shore Watcher (working name) | Human night scout in weathered maritime outdoor clothing, face mostly hidden, restrained natural proportions | A stealthy outsider freezes to avoid detection and avoids illumination; organized pirates belong to a later phase |

**Creative recommendation:** Start the first enemy concept review with A. It creates a distinct, non-human uncertainty without turning the resort defense into a gun-focused game too soon. B is the strongest link to the AI mystery if Chris approves the reserve premise.

**Concept sheet prompt:**

> Three distinct original night-stalker character/creature design directions for LEAST CONCERN on a temperate coastal island, shown side-by-side as isolated full-body silhouettes and detailed three-quarter views under neutral dim outdoor light. A: subtly changed nocturnal quadruped called Stillback for internal reference, anatomically coherent low stance and subdued animal-like dark textured coat, not a copied monster. B: compact weathered field maintenance machine with practical protected sensor housings, non-humanoid and believable as equipment left running, no futuristic armor or weapons. C: anonymous human coastal scout in worn practical outdoor clothing, natural proportions, restrained silhouette, no depicted weapons. All three should visually suggest stealth, freezing in place when seen and avoidance of illuminated spaces. No gore, no attack scene, no text, no neon, no borrowed characters.

Review creature readability in actual dark lighting before production. Don't redesign the current enemy behaviors during an art pass.

## 12. SIGNS OF THE SYSTEM — QUIET STORY PROPS (PROPOSED)

Do not turn the island into a futuristic robot theme park.

| Object | Art direction |
|---|---|
| Numbered field tag | Worn practical metal/plastic tag, small machine-readable identifier, no real conservation logo |
| Survey post | Modest weather-resistant field pole, small faded identification markings |
| Monitoring device/drone | Quiet environmental survey equipment, practical sensor housing, no weapons |
| Feeding / monitoring station | Believable weatherproof fixture or enclosure, local vegetation grown around it |

**Prompt:**

> A quiet original set of environmental monitoring props for LEAST CONCERN: small worn numbered identification tag, modest field survey post, weathered unarmed environmental monitoring drone/device, and a practical feeding or wildlife observation station. Display four isolated objects with consistent neutral lighting and real-world materials including dull metal, sun-faded plastic, rubber, local stone and simple decals. Functional industrial/environmental equipment that has been left running, subtly unsettling without being futuristic. No logo from real conservation organizations, no weapons, no neon, no text beyond necessary fictional identification.

Proposed reveal prop if Chris approves the classification direction: tag stamped **LEAST CONCERN**, with a number belonging to the player. This is not final canon until approved.

## 13. ONE-PAGE NARRATIVE DIRECTION — REVISED RESORT PREMISE

**Approved core:** AI failure, 82% population loss, changed wildlife, surviving machines, island resort community, outsiders/raiders, survival together and no player escape.

Before the catastrophe, the island was a modest, self-contained coastal resort. Guests, staff, and other people were cut off when the broader systems they depended on failed. The resort's buildings and service areas became the foundation for the survivors' home. Their first priorities were water, food, shelter and keeping each other alive.

Outside the resort, wildlife adapted to a quieter world. Some animals are familiar; others behave in unexpected ways. Not all of them are dangerous. Automated equipment occasionally functions without anyone operating it, hinting that the system responsible for the catastrophe did not simply disappear.

The player begins by surviving immediate needs, learning the island and finding out how much of the resort can still be used or restored. The central conflict is not escape: it is how to remain alive together and protect the place they call home.

As the story develops, outside raiders begin threatening the community. Their existence reinforces the island's vulnerability and the scarcity of the wider world. Keep detailed raider plot, encounter design, and the explanation for why their vessels do not offer the player an escape route open for Chris and The Forge. Do not solve that contradiction by inventing a new travel mechanic.

The broader AI explanation should emerge gradually through quiet environmental clues rather than a large exposition sequence. If the Forge's recommended reserve interpretation is approved, the island is an environment being monitored, and a numbered field tag eventually reveals that the system categorizes the player as protected wildlife under LEAST CONCERN. That is the title's proposed dramatic payoff—not established canon.

**Suggested reveal order (proposed):** immediate survival → resort as home → evidence that old systems still run → signs of unusual animal behavior → outside people threatening the island → small pieces of the AI mystery. Do not implement the later encounters until the corresponding phases.

The ending must not imply escape is the only successful outcome. The story asks whether the survivors can coexist and build a decent life without repeating the mistakes that led to the failure.

Do not use the source game's Nereis shipwreck, IRIS research station, underground signal, 1987 timeline, or Hollow Ones terminology.

## 14. LOGO CONCEPT DIRECTIONS — APPROVAL REQUIRED

**Name:** LEAST CONCERN (approved December 21, 2026).
**Possible tagline:** Humanity is stable. You are being managed. (not final).
The label evokes safety and indifference at the same time. No trademark clearance is claimed; verify before investing in or distributing final branding.

### Four proposed black-and-white directions

| Direction | Concept |
|---|---|
| A — Field Tag | A simple geometric hanging identification tag paired with a restrained uppercase wordmark |
| B — Survey Stamp | A strong compact field-survey stamp shape with simple broken border and uppercase wordmark |
| C — Classification Label | A practical archival field label, restrained typography and an original geometric reference mark |
| D — Ear Tag | An abstract rounded wildlife ear-tag silhouette with a notch/hole, minimal wordmark |

My recommendation: **A — Field Tag**, because it links the title, survival context and potential story reveal while remaining simple enough for a small icon. The reserve classification is still a proposal, so the mark should work even if the final story meaning changes.

**Logo prompt:**

> Four completely original minimal black-on-white logo design directions for a grounded survival game named LEAST CONCERN. Four distinct options: a practical field identification tag, a compact field survey stamp, a modern ecological classification label, and an abstract animal ear tag. Each row shows exactly the text LEAST CONCERN spelled correctly in a strong restrained uppercase wordmark and one separate simplified icon. Pure black shapes on white, no color, no gradients, no texture, no shadows, no glow, no mockup, no decorative artwork, no symbols or logo copied from a conservation organization, no stock emblem. Icons must be legible at 16–32 pixel browser-tab size and suitable for original SVG redraw.

Deliver approved logo concepts as wordmark and separate icon after Chris selects one; redraw the final original mark as clean monochrome SVG and test 16, 32, 48 and 192 px. Only export PNG sizes needed by repository/site requirements.

## 15. SUGGESTED ASSET ORGANIZATION AND HANDOFF

This is a proposed taxonomy, not permission to reorganize the repository. Follow its current folders when they differ.

```text
art/
  references/
    lc-world-moods.png
    lc-world-day-night.png
    lc-materials-sheet.png
  textures/
    terrain/
    rock/
    wood/
    resort/
  models/
    environment/
    vegetation/
    building/
    props/
  icons/
    inventory/
  concepts/
    creatures/
    system/
    resort/
    brand/
  notes/
    asset-manifest.md
    source-and-license-notes.md
```

For each actual added asset, record: filename, asset ID, current phase, asset type, dimensions or triangle count, texture channels if applicable, intended in-game use, source/creation prompt, license or origin, and approval status. Keep source files and concept art distinct from loaded runtime assets; don't ship massive concept sheets in game bundles.

## 16. ACCEPTANCE CHECKLIST — FIRST PASS

Before a Phase 1 art pass is considered complete:

- [ ] Existing game still launches, and survival, harvesting, crafting and building continue working.
- [ ] Island dimensions, terrain and existing gameplay behavior are preserved unless explicitly changed by The Forge.
- [ ] Beach, forest, lake and highlands share one visual style.
- [ ] All three approved lighting moods can be represented without changing world identity; verified day/night visuals remain consistent.
- [ ] Rock and plant silhouettes remain clear and natural from first-person and distant views.
- [ ] Ground materials tile without obvious seams and blend at biome boundaries.
- [ ] Meshes stay inside the supplied budgets; collision/scale and 3 m modular snap interfaces behave as before.
- [ ] Night remains dark yet navigable, with readable local silhouettes.
- [ ] Materials, models and icons are actual usable files in the appropriate format; concept art is kept separate.
- [ ] Third-party provenance/permissions are recorded.
- [ ] Browser performance is tested on Chris's target laptop; adjust asset density or fidelity as needed. No fixed frame-rate claim is made without testing.
- [ ] No weapon, truck, camp, combat expansion, or later story system has been started prematurely.
- [ ] Review representative screenshots with Chris and The Forge before progressing to the next approved phase.

**First actionable task:** inspect the current art pipeline, then produce/source and review the Phase 1 materials sheet and environment assets (Sections 6.1–6.5), one coherent pack at a time. Keep the approved island moods and original working survival mechanics intact. The remaining sections are the prepared creative backlog.

