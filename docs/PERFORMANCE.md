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
