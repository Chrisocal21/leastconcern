# LEAST CONCERN — COASTAL RESORT MASTER MODELING REFERENCE
Prepared December 26, 2026. Design/reference handoff for Chris and The Forge. No game code changes.

**APPROVED by Chris, Dec 26, 2026:** the original campus concept image and overall coastal resort visual direction. **REFERENCE ONLY:** the image is not a surveyed plan, usable GLB, final site position, final room count or authorization to install the resort before its build phase.

## Read first: non-negotiable identity and setting

- **APPROVED:** The resort is fictional, unnamed until Chris approves a name, and located on the coast of an island in the Pacific Northwest.
- Three Forks Ranch is an internal architectural reference only. Do not name the fictional resort after it or reproduce its logo, signs, artwork, exact footprint, floor plan, facade or grounds.
- Do not introduce new story or gameplay canon without Chris's approval. The resort's function as home, gathering place and restoration goal remains the established direction.
- The accompanying third-party photographs and architect renderings are for research, not production game assets. Respect their rights and create original game assets.
- All sketches, dimensions and modeling proposals below are original conceptual design suggestions. They are not verified real-world blueprints and do not supersede approved game design.

## Repository references

- [Architectural research](./LEAST_CONCERN_RESORT_ARCHITECTURE_RESEARCH.md): researched facts, proposed adaptation, room sizes and links.
- [Photo-source index](./LEAST_CONCERN_RESORT_PHOTO_INDEX.md): public original URLs and provenance for 81 research images. Third-party image files are deliberately not committed to this public repository.
- [Approved original concept PNG](./art-reference/least-concern-resort-coastal-concept.png): original coastal design study; not a dimensioned model.
- This document is the modeling and approval brief.

## Visual target

A realistic, previously luxurious, off-grid coastal retreat, built to survive a wet maritime climate. Cedar and timber construction over rough stone foundations, deep charcoal pitched roofs, tall gabled windows and protected walkways. Warm, human-scale communal rooms. Ocean-facing terraces, forests of conifers, moss, ferns, driftwood, rocky/pebbled shoreline, wind-exposed grasses. Practical greenhouse, garden beds, workshop and maintenance spaces.

Avoid rustic Western ranch identity: no sprawling pasture, ski resort, cattle estate, branded lodge decor, elaborate symmetrical copy of reference building, exact sculptures or signage. Weathered coastal character is more important than expensive ornamental details.

## 3D reference sequence

### 1. Original isometric campus concept — APPROVED

Show a single coherent campus at an elevated oblique angle. Lodge is the recognizable landmark; its wings remain visually separate. A lower glazed wellness pavilion, 2–3 small guest cabins, a greenhouse and practical garden/workshop are arranged on a sheltered coastal slope. Preserve clear readable pedestrian routes. Include ocean and woodland, but do not imply the small campus covers the whole island.

**Chris approved this visual direction on Dec 26, 2026.** Concept artwork does not establish exact dimensions or room adjacency. Site plan and blockout still require validation and approval.

### 2. Dimensioned fictional site plan

Use the in-game island scale, roughly 600 m across. Proposed development area about 110 × 100 m. Verify against existing terrain and player movement before deciding exact positions. Include intended site edges, paths, buildings, slope changes, shoreline and forest boundary. Identify major gameplay-facing spaces and preserve room for later restoration.

### 3. Exterior modeling sheet

Front, back, left and right elevations; roof view; two orthographic-looking three-quarter views. Keep the same approved geometry across all views. Indicate story heights, actual world units and openings. All drawings depict an original design, not the real source property. Don't use generative image variants as construction-exact orthographic drawings; derive final views from a consistent 3D blockout once one exists.

### 4. Roof-off plan and cutaways

Produce original ground-floor and upper-floor layouts. Clearly label Great Room, dining, kitchen, storage, guest accommodation, stairs, utility/workshop, wellness/medical spaces and outdoor access as proposed until approved. Mark doors and major circulation, room lengths and widths. Construct the actual game layout from the approved plan, not the real ranch floor plan. Separate roof and each story so later cutaways are easy.

### 5. Interior reference sheets

- Great Room: central fireplace, tall glass, warm structural timber, communal seating.
- Guest wing: reusable bedrooms and bathrooms, clear practical corridors.
- Dining and kitchen: communal tables, working counters, PANTRY/food storage.
- Spa/wellness wing: large light-filled hall, clinic-compatible room options.
- Cabin: modest compact guest accommodation that can later house survivors.
- Greenhouse and gardens: realistic horticulture work areas and a tool shed.

Each room receives one approved image and an asset list; furniture and props must be original.

### 6. Real 3D game production

First create a simple blockout in real meters. Then make separable modular assets; no single baked, impossible-to-edit resort model. Split shells, doors, roof modules, interiors, props, windows and landscaping. Use consistent dimensions, orientations, pivot placement and material scale across assets.

## Proposed initial modeling scale (subject to approval and in-game testing)

| Component | First blockout dimensions |
| --- | --- |
| Main lodge | 55–65 m long × 22–28 m deep; two occupied levels |
| Great Room | 12 × 11 m; 8–10 m vaulted ceiling |
| Wellness pavilion | About 18 × 20 m |
| Guest cabin | About 10 × 12 m; 2–3 buildings initially |
| Greenhouse | About 8 × 12 m |
| Developed campus | About 110 × 100 m; not the full 600 m island |

These are original game-design envelopes, not real measurements from the source. Keep the actual player controller, traversability and camera scale authoritative. A large model with inaccessible rooms is not a useful survival-game environment.

## Meshy / Blender / browser guidelines

- For architectural building shells, a manual modular blockout is preferred as the first pass: dimensions, wall openings, floor levels, roof continuity and collisions need precision.
- Meshy is useful for discrete original props and sculptural modules: chairs, beds, stone fireplaces, decorative timber beams, storage, tools and garden props; use approved images.
- Chris's preferred Meshy flow: one reference image or design at a time → Chris approves → submit the approved image to Meshy → Chris downloads and integrates. Do not send high-poly or disconnected models straight into the game without review.
- Export original models as GLB/glTF, world units in meters, consistent axis orientation matching the existing project. Separate render meshes from colliders; prefer simple collision primitives.
- Use compatible PBR materials, atlases/shared textures and modular mesh reuse; optimize model budgets against the project's existing limits rather than inventing permanent triangle/texture budgets.
- Provide front/back/side references as needed, no logos or legible brand names. Root pivots and scale should be checked in Blender or the engine.
- Real asset creation and game integration are distinct steps. Do not touch code, make repository commits, or push assets unless Chris separately asks. This documentation and reference-art commit is specifically authorized. Preserve current phase order and do not install this campus now.

## Production asset groups

| Priority | Asset group | Examples |
| --- | --- | --- |
| 1 | Base architecture | Original lodge shell, wall segments, gable and window modules, roof, floors, doors |
| 2 | Great Room | Structural beams, masonry fireplace, seating, lamps, tables, carpet |
| 3 | Guest spaces | Room shells, beds, doors, tables, wardrobes, sinks, shower |
| 4 | Community kitchen | Prep surfaces, storage, cabinets, appliances, dining furniture |
| 5 | Cabins | Reusable cottage exterior and basic interior layout |
| 6 | Farm/maintenance | Greenhouse, beds, planting, shed, tools, storage |
| 7 | Wellness | Original hall, pools/clinic-compatible props if approved |
| 8 | World context | Pine/cedar-inspired conifer assets, ferns, moss, coastal rocks, driftwood, paths |

## Review checklist

- [ ] Fictional name left TBD; no real branding.
- [ ] Coastal Pacific Northwest aesthetic, not mountain ranch.
- [ ] Original massing/roofline/facades distinct from real reference.
- [x] Campus concept approved by Chris (Dec 26, 2026).
- [ ] Site envelope fits the island and supports established game loops.
- [ ] Layout approved before high-detail modeling.
- [ ] All model/reference views depict consistent geometry.
- [ ] Units, axes and pivots verified before integration.
- [ ] Original production artwork and props; research photos never used unlicensed as textures.
- [ ] No game code or story changes made by the reference/modeling assistant.


## Original concept art included

![Approved original Pacific Northwest coastal resort concept](art-reference/least-concern-resort-coastal-concept.png)

This generated architectural image has Chris's **APPROVED visual direction**, not approval of an exact model or surveyed plan. It shows an original lodge with an ocean-facing gable, charcoal metal roof, rough stone, covered porch, separate glazed pool pavilion, three cabins, greenhouse and gardens. Its exact dimensions and interior connections are unverified. Use it to align the art direction; do not treat the image as a mesh or blueprint.

### Generation prompt used

Create an original master architectural 3D concept reference for the fictional unnamed coastal resort in the first-person browser survival game Least Concern. It must NOT depict or copy an actual resort; no names, lettering, logos, signs or text. A realistic detailed 3D architectural maquette/isometric aerial oblique view of a compact Pacific Northwest island resort campus, around 110 by 100 meters, on a small elevated coastal slope, with dense Sitka spruce and western red cedar forest behind, a rocky pebble coast with driftwood and ocean visible in foreground. The hero structure is a fully ORIGINAL timber and rough stone lodge 60m long, two occupied stories, asymmetrical L-shaped footprint with central double-height great room framed by tall gabled glass facing ocean, exposed warm wood trusses, three offset gable volumes, weathered charcoal standing-seam roofs, wide covered verandas, stone lower walls, multiple distinct dormers. An offset lower contemporary glazed wellness wing has its own low hip roof, joined by short covered connection. Three modest standalone original guest cottages on the wooded slope, understated gables and covered porches; one working greenhouse with simple glass roof, raised vegetable beds and practical tool shed near lodge; compact gravel footpaths and natural terraced lawn. Coastal site authentically wet and temperate, rugged rather than manicured mountain ranch. Photoreal 3D game environment art, elevated 40-degree aerial view with restrained daylight and light marine overcast; real proportions, visually legible architecture, no oversized props, no people, no labels, no diagram text. Compose landscape full width, entire resort with coastline visible. Pre-collapse maintained resort, realistic not fantasy, design study not a surveyed blueprint.