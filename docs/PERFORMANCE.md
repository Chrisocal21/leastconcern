# Performance

The limit (from the handoff): in the worst of the 5 spots, the laptop holds at least 60 fps, and still holds it with render resolution raised by 25%.

## How to run the speed test

1. `cd game` then `pnpm dev --port 3000`
2. Open http://localhost:3000, click Play
3. For spot 4, stand at your built base first (load a save that has one)
4. Press **F9**. Do not touch the mouse or keys for about 2 minutes.
5. When it finishes, the results are copied to the clipboard and downloaded as a file. Paste them below.

It tests Beach, Forest, Peak, Base and Night, each at 100% and 125% resolution. Pressing F9 during a menu does nothing.

Note: spot 5 is the base at midnight. A true raid night needs night 5 of a save. If you have one, load it and run again.

## Baseline

Not measured yet. Run on both machines. On the laptop, check which graphics chip the browser uses (Windows Settings > System > Display > Graphics).

### Gaming PC

RTX 3070, WebGL2 backend (opened over the network, so no WebGPU), 165 Hz screen.

#### Speed test 2026-12-22 03:42

- Browser: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36
- Graphics chip (browser reports): ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 (0x00002484) Direct3D11 vs_5_0 ps_5_0, D3D11)
- Backend: webgl
- Window: 1918x992, device pixel ratio 1
- Seed: 1987

| Spot | Resolution | fps | ms | 1% low fps | Draw calls | Triangles |
|---|---|---|---|---|---|---|
| Beach | 100% | 165 | 6.1 | 132 | 188 | 356025 |
| Forest | 100% | 164 | 6.1 | 116 | 35 | 353229 |
| Peak | 100% | 163 | 6.1 | 74 | 42 | 353313 |
| Base (where you stood) | 100% | 165 | 6.1 | 144 | 179 | 355917 |
| Night (same place) | 100% | 165 | 6.1 | 145 | 162 | 239559 |
| Beach | 125% | 164 | 6.1 | 100 | 201 | 356253 |
| Forest | 125% | 165 | 6.1 | 143 | 42 | 353313 |
| Peak | 125% | 165 | 6.1 | 155 | 32 | 353165 |
| Base (where you stood) | 125% | 164 | 6.1 | 96 | 206 | 356241 |
| Night (same place) | 125% | 162 | 6.2 | 57 | 162 | 239559 |

Browsers cap fps at the monitor refresh rate. The 125% rows show the real headroom: if fps holds there, there is room.

**Verdict, Dec 22, 2026: passes.** Every row sits at the 165 Hz screen cap, so this machine shows no headroom limit at all. It cannot be the judge. Not compared like for like with the laptop (WebGL2 here, WebGPU there). Peak at 100% had a 74 fps 1% low and Night at 125% had a 57, so the small hitches seen on the laptop show up here too. That points to the game, not the chip.

### Laptop (integrated AMD Radeon, 144 Hz screen)

Machine not confirmed by Chris. The chip is an integrated Radeon, so this is almost certainly the laptop.

#### Speed test 2026-12-22 03:38

- Browser: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36
- Graphics chip (browser reports): ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001681) Direct3D11 vs_5_0 ps_5_0, D3D11)
- Backend: webgpu
- Window: 1536x776, device pixel ratio 1.25
- Seed: 1987

| Spot | Resolution | fps | ms | 1% low fps | Draw calls | Triangles |
|---|---|---|---|---|---|---|
| Beach | 100% | 328 | 3 | 98 | 140 | 355345 |
| Forest | 100% | 200 | 5 | 74 | 80 | 353981 |
| Peak | 100% | 143 | 7 | 112 | 61 | 353585 |
| Base (where you stood) | 100% | 143 | 7 | 106 | 150 | 355461 |
| Night (same place) | 100% | 140 | 7.1 | 40 | 66 | 237923 |
| Beach | 125% | 129 | 7.8 | 56 | 143 | 355433 |
| Forest | 125% | 113 | 8.8 | 58 | 35 | 353229 |
| Peak | 125% | 122 | 8.2 | 55 | 35 | 353229 |
| Base (where you stood) | 125% | 125 | 8 | 60 | 141 | 355353 |
| Night (same place) | 125% | 134 | 7.4 | 62 | 97 | 238545 |

Browsers cap fps at the monitor refresh rate. The 125% rows show the real headroom: if fps holds there, there is room.

**Verdict, Dec 22, 2026: passes the limit on average fps.** Worst spot at 125% resolution is Forest at 113 fps, far over 60.

**What the numbers say**

- Triangles stay at about 355k in every spot, even looking at open sea from the peak. The game draws the whole island every frame. This confirms the handoff: plant culling is the first Phase 1 task, and it should buy back real headroom.
- The screen is capped at 144 Hz. Beach at 100% shows 328, so that run was not capped, but the other rows sit at about 143. Use the 125% rows and the 1% lows, not the 100% averages.
- **1% lows are the weak spot:** 40 fps at Night (100%), and 55 to 62 in every 125% row. Averages are high but there are small stutters. Rerun Night, because the first run may have hit a one-off hitch.
- Night has fewer triangles (238k) because shadows are not drawn then.
- Draw calls drop to 35 in two 125% rows. That is probably the counter reading only the last pass, so treat draw calls as rough until checked.


## After Three.js 0.186.1 upgrade (Dec 22, 2026), laptop

Same machine and window as the Phase 0 baseline (integrated AMD Radeon, WebGPU, 1536x776, 144 Hz).

| Spot | 100% fps | 125% fps | 125% 1% low |
|---|---|---|---|
| Beach | 140 | 118 | 48 |
| Forest | 143 | 112 | 50 |
| Peak | 144 | 119 | 48 |
| Base | 143 | 121 | 48 |
| Night | 143 | 130 | 57 |

- **No slowdown from the upgrade.** Worst spot (Forest, 125%) is 112 fps, against 113 before.
- The Night 1% low of 40 did not come back (now 103), so it was a one-off.
- 1% lows at 125% are still 48 to 57. The stutters are still there. Triangles are still about 355k everywhere, so the whole island is still drawn. Plant culling is next.

## After plant culling and ground textures (Dec 22, 2026), laptop, 125% resolution

| Spot | fps | 1% low | Draw calls | Triangles |
|---|---|---|---|---|
| Beach | 104 | 67 | 345 | 254812 |
| Forest | 119 | 43 | 157 | 201612 |
| Peak | 133 | 63 | 124 | 167988 |
| Base | 110 | 62 | 334 | 249692 |
| Night | 131 | 63 | 273 | 230418 |

Result: every spot is above 60 fps. Triangles dropped from about 355k to 170-255k. Beach and Base lost about 12 fps against the earlier run because draw calls went from about 200 to about 340 (more, smaller plant meshes). Forest 1% low of 43 needs a second look. Ticked as passing. If it gets tight later, try bigger tiles.

## With real Quaternius trees, first try (Dec 22, 2026), laptop, 125%

| Spot | fps | 1% low | Triangles |
|---|---|---|---|
| Beach | 85 | 45 | 368k |
| Forest | 74 | 28 | 381k |
| Peak | 132 | 67 | 198k |
| Base | 87 | 45 | 392k |
| Night | 99 | 45 | 296k |

Settings then: 30 detailed trees per kind within 40 m. Average fps stayed above 60, but 1% lows fell to 28-45 and Forest dropped from 119 to 74. Cut to 10 per kind within 28 m. Retest with F9.

## Real trees, second try: 10 per kind within 28 m (Dec 22, 2026), laptop, 125%

| Spot | fps | 1% low | Triangles |
|---|---|---|---|
| Beach | 98 | 61 | 147k |
| Forest | 101 | 40 | 296k |
| Peak | 130 | 71 | 195k |
| Base | 83 | 57 | 338k |
| Night | 108 | 26 | 294k |

Result: all above 60 fps average. Accepted. Watch Forest and Night 1% lows (40 and 26); Night 100% was 52, so the 26 may be a one-off.

## Laptop, Dec 26, 2026: fails, far below the limit

Run by Chris on the laptop (integrated AMD Radeon, WebGPU, 1536x776, pixel ratio 1.25). Graphics on High (the default: shadows on, full resolution). First laptop test since Dec 22. Since then: new trees, grass, rocks, trails, rain, fishing and more.

| Spot | Resolution | fps | ms | 1% low fps | Draw calls | Triangles |
|---|---|---|---|---|---|---|
| Beach | 100% | 16 | 60.9 | 12 | 546 | 1306259 |
| Forest | 100% | 16 | 62 | 13 | 552 | 1398673 |
| Peak | 100% | 24 | 41.5 | 13 | 292 | 750179 |
| Base (where you stood) | 100% | 16 | 61 | 13 | 556 | 1333084 |
| Night (same place) | 100% | 16 | 61 | 11 | 570 | 1364464 |
| Beach | 125% | 14 | 69.6 | 11 | 545 | 1299450 |
| Forest | 125% | 14 | 73.7 | 11 | 554 | 1408868 |
| Peak | 125% | 21 | 48.6 | 14 | 294 | 760374 |
| Base (where you stood) | 125% | 14 | 70.3 | 11 | 556 | 1331365 |
| Night (same place) | 125% | 12 | 80.5 | 4 | 506 | 1273419 |

**Verdict: fails.** The limit is 60 fps at 125%; the laptop does 12 to 21. Dec 22 it did about 100. Draw calls went from about 150 to 550, triangles from about 300k to 1.3M.

### Why (measured on the dev PC, Dec 26)

- 125% is only about 12% slower than 100% on the laptop, so the screen size is not the main cost.
- On the dev PC, the time spent inside the draw step was 20.5 ms of processor time a frame, game rules only 3 ms. Half resolution changed nothing (44 fps both). Shadows off: 53 fps, draw step 13.5 ms.
- Hiding all plants took the dev PC from 20 to 53 fps in one run, and 425 of 534 draw calls went with them. No single plant kind was the cause: rocks, bushes and trees were cut into 80 m tiles (120 m for trees), and every tile costs one draw call per material.

### Fix 1: bigger plant tiles (Dec 26)

Tiles of 240 m for rocks, bushes, junk and trees. Same look (screenshots under 1% different, which is grass sway). F9 on the dev PC, same session, back to back:

| Spot | 80/120 m: 100% | 240 m: 100% | 80/120 m: 125% | 240 m: 125% |
|---|---|---|---|---|
| Beach | 43 | 54 | 40 | 42 |
| Forest | 45 | 51 | 38 | 39 |
| Peak | 62 | 60 | 46 | 46 |
| Base | 41 | 55 | 40 | 43 |
| Night | 41 | 54 | 37 | 42 |

Draw calls 536 to 275 at the beach. Triangles went up a little (1.28M to 1.48M), because bigger tiles skip less of what is behind you. 1000 m tiles were tried too: 246 calls but 1.53M triangles and no better at 125%.

Still to do: the laptop needs about 4 times more speed to pass. Next candidates: draw the sun's shadow less often, find the 1.6 to 2 ms "Object" system in the game rules, and fewer triangles for far trees. Chris runs F9 on the laptop again after each.

### Gaming PC after Fix 1 (Dec 26, 2026)

Run by Chris on the gaming PC (RTX 3070, WebGPU this time, 1920x991, pixel ratio 1) with streaming running at the same time. Fix 1 is live: draw calls 165 to 290, was about 540.

| Spot | Resolution | fps | ms | 1% low fps | Draw calls | Triangles |
|---|---|---|---|---|---|---|
| Beach | 100% | 81 | 12.3 | 54 | 274 | 1477689 |
| Forest | 100% | 100 | 10 | 11 | 198 | 1280808 |
| Peak | 100% | 134 | 7.5 | 67 | 183 | 1297931 |
| Base (where you stood) | 100% | 109 | 9.2 | 55 | 281 | 1485342 |
| Night (same place) | 100% | 107 | 9.3 | 55 | 253 | 1434938 |
| Beach | 125% | 137 | 7.3 | 77 | 231 | 1400585 |
| Forest | 125% | 141 | 7.1 | 70 | 165 | 1113001 |
| Peak | 125% | 141 | 7.1 | 77 | 178 | 1262523 |
| Base (where you stood) | 125% | 106 | 9.4 | 64 | 202 | 1195019 |
| Night (same place) | 125% | 99 | 10.1 | 58 | 290 | 1557534 |

**Reading it:** passes, but no longer at the 165 Hz cap like Dec 22 (that run was WebGL2, so not like for like). The first rows (Beach and Forest at 100%) are slower than the same spots at 125%, which only makes sense as warm-up: the first seconds of the test still build shaders, and streaming shares the machine. Forest at 100% had one big hitch (1% low 11). Night at 125% is the slowest steady row, 99 fps. Not the judge: the laptop is.

### Laptop after Fix 1 (Dec 26, 2026, 15:43): still fails, 2 to 2.5 times faster

| Spot | Resolution | fps | ms | 1% low fps | Draw calls | Triangles |
|---|---|---|---|---|---|---|
| Beach | 100% | 41 | 24.3 | 23 | 275 | 1496501 |
| Forest | 100% | 36 | 27.5 | 19 | 275 | 1536032 |
| Peak | 100% | 42 | 23.7 | 21 | 186 | 1283639 |
| Base (where you stood) | 100% | 46 | 21.9 | 24 | 257 | 1463096 |
| Night (same place) | 100% | 46 | 21.9 | 21 | 277 | 1498726 |
| Beach | 125% | 31 | 31.9 | 15 | 278 | 1510082 |
| Forest | 125% | 27 | 37 | 9 | 276 | 1539418 |
| Peak | 125% | 31 | 31.9 | 16 | 187 | 1287025 |
| Base (where you stood) | 125% | 34 | 29.2 | 13 | 256 | 1466556 |
| Night (same place) | 125% | 35 | 28.5 | 14 | 276 | 1490213 |

**Verdict: fails, 27 to 35 fps at 125%** (was 12 to 21). Fix 1 helped the laptop far more than the dev PC. Now 125% is about 25% slower than 100% (it was 12%), so the graphics chip's own work (pixels, triangles, the shadow pass) is now a real part of the cost, not only draw calls. Triangles are 1.5M, five times Dec 22.

### Fix 2: sun shadow every other frame, tried and dropped (Dec 26)

Found on the way: the test machine here has the same chip as Chris's laptop (AMD Radeon 0x1681), so these runs track the laptop, a little faster (pixel ratio 1, no other windows). Back to back, same session:

| Spot | Before: 100% | Shadow every other frame: 100% | Kept (night skip, no clouds): 100% | Before: 125% | Kept: 125% |
|---|---|---|---|---|---|
| Beach | 47 | 47 | 47 | 37 | 38 |
| Forest | 45 | 47 | 45 | 35 | 35 |
| Peak | 50 | 52 | 51 | 40 | 40 |
| Base | 47 | 47 | 47 | 38 | 38 |
| Night | 46 | 50 | 50 | 38 | 40 |

Every other frame gave nothing by day and made 1% lows worse (uneven frames), so it was not kept. Kept: the shadow map is not drawn at night (the sun is dark then, so no change to the look), and the 14 cloud sprites are gone (Chris asked). **What it means:** the laptop is no longer held back by the processor. 125% is about 20% slower than 100%, so the graphics chip's work on each pixel is now the limit. Next: measure which per-pixel cost is biggest before fixing anything.

### What costs the laptop, per pixel (Dec 26)

Measured here at Chris's laptop pixel count for 125% (pixel ratio 1.5625), standing at the start spot, noon. Base 30 fps, the same as Chris's F9.

| Test | fps |
|---|---|
| As it was | 30 |
| Rocks, bushes and far trees hidden | 43 |
| Near trees hidden | 35 |
| Grass and ferns, terrain, water, resort hidden (each) | under 1.5 gain |
| Pixel ratio 1 (fewer pixels) | 48 |
| Edge smoothing off (MSAA) | 35 |
| Shadows off | 30 (no gain) |
| Bark: no cut-out test, front faces only | 1 fps: broke the shadow pass (it shares one material and copies each material's settings; bark and leaves in one tree must agree). Front faces alone: no gain. Not kept. |
| Plants lit with plain diffuse lighting (Lambert) | 38 |
| Plants, ground and rocks with Lambert | 42 |

### Fix 3: plain diffuse lighting for plants, ground and rocks (Dec 26)

Plants, the ground and rocks were lit with the full physical model, which works out shine for every pixel. All three are fully rough, so there is no shine to show. Lambert lights them the plain way. Screenshots: about 1 to 2% of pixels change by a visible amount (partly grass sway), brightness the same within 1%.

F9 on this machine (laptop chip, pixel ratio 1), back to back with the earlier run:

| Spot | Before: 100% | Fix 3: 100% | Before: 125% | Fix 3: 125% |
|---|---|---|---|---|
| Beach | 47 | 67 | 38 | 54 |
| Forest | 45 | 61 | 35 | 47 |
| Peak | 51 | 68 | 40 | 53 |
| Base | 47 | 67 | 38 | 54 |
| Night | 50 | 75 | 40 | 57 |

Chris's laptop renders more pixels (pixel ratio 1.25), so expect his numbers lower. Still to try: edge smoothing (about 5 fps, but edges get more jagged, so Chris decides), and the near trees.

### Laptop after Fix 3 (Dec 26, 2026, 16:51): close, still under the limit

| Spot | Resolution | fps | ms | 1% low fps | Draw calls | Triangles |
|---|---|---|---|---|---|---|
| Beach | 100% | 61 | 16.3 | 36 | 261 | 1493050 |
| Forest | 100% | 59 | 17 | 26 | 268 | 1552765 |
| Peak | 100% | 59 | 17.1 | 27 | 180 | 1324438 |
| Base (where you stood) | 100% | 55 | 18 | 29 | 255 | 1490971 |
| Night (same place) | 100% | 64 | 15.5 | 27 | 182 | 1015657 |
| Beach | 125% | 52 | 19.2 | 27 | 265 | 1504069 |
| Forest | 125% | 44 | 22.5 | 18 | 272 | 1581735 |
| Peak | 125% | 52 | 19.1 | 11 | 233 | 1538700 |
| Base (where you stood) | 125% | 46 | 21.8 | 25 | 254 | 1494461 |
| Night (same place) | 125% | 49 | 20.3 | 22 | 182 | 1017361 |

**Verdict: fails, but close.** 44 to 52 fps at 125% (was 27 to 35 after Fix 1, 12 to 21 this morning). 100% is around 60. Forest at 125% is the worst spot, 16 fps short. Peak at 125% had one big hitch (1% low 11).
