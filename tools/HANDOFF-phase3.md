# Handoff: Phase 3 rebuild (as of 27 Nov 2026)

Read this first in a new chat. It covers what the user asked for, what exists, what is half-done, and the exact next steps.

## 1. What the user asked for (Phase 3)

> Reassess the file structure (it was one HTML file) and optimise it. Then build on every element of the app: include
> *absolutely all* bones, muscles and nerves; make the model more realistic and human-like; make the muscles and tendons
> actually cover most of the body; include all the organs (as their own layer, separate from muscles, with skin kept on
> top), with everything meshing together across the layer sliders. "Go wild."

Later constraints from the user:
- **Keep precision and quality, but be cost-efficient, "not like in ultracode".** Two big parallel agent runs hit the usage limit on 26 Nov.
- Use the `ponytail` skill for coding work (see memory). Keep it lean: no speculative abstractions, native/stdlib first.

Phases 1–2 (Oct 2026) built the original single-file app with 95 structures, clipping planes and a glTF adapter. `README.md` still describes that version; update it at the end.

## 2. Status at a glance

| Area | State |
|---|---|
| File structure / engine | **Done** and verified (headless Chrome): ES modules, plain CSS, 6 layers, new UI features. |
| Skin (body surface) | **Done.** One SDF-sculpted mesh (~323k triangles) with face, ears, hands, feet, painted lips/eyes/brows/areolae. |
| Brain | Ported from Phase 2 and fitted to the new head. Not yet extended with the new brain entries. |
| Knowledge base (`data/*.json`) | **699 entries.** 6 of 23 regions fully authored + fact-checked; the other 17 are partial or near-empty; the cross-link repair has not run. |
| Region geometry (`js/parts/*.js`) | Mostly **empty stubs**. `skeleton-upper-limb.js` is partly built (unreviewed). Two files contain leftover debug probes (see §7). |
| README | Outdated (describes Phase 2). |

## 3. Architecture (new file structure)

```
index.html            markup only + import map (three r170, three-mesh-bvh 0.8.3 from jsDelivr)
start.cmd             serves the folder (python -m http.server 8000) and opens the browser — ES modules don't run from file://
css/app.css           plain CSS (Tailwind Play CDN removed)
js/main.js            boot: data → procedural body (progress bar) → UI → URL params → self-test → optional JSON report
js/app.js             core: renderer, scene, LAYERS, view state, refresh(), selection (incl. groups), camera tween/focus, picking (BVH), clipping, model swap
js/ui.js              DOM: layer rows (+ Peel slider), sex toggle, structure tree, search, inspector drawer, views, cross-section, keyboard/pointer
js/adapter.js         name resolution (parseName / resolveByKnowledge), adopt(), glTF loading (Draco + meshopt), fitToFloor
js/data.js            loads data/<part>.json via JSON module imports; DATA, ancestors/descendants, inherited fields
js/selftest.js        runs on load; console + report
js/rig/index.js       PARTS list; buildRig() imports js/parts/<part>.js one by one; a failing part is logged and skipped
js/rig/landmarks.js   THE shared skeleton contract: named landmarks (L), SPINE, ribPath(n), costalCartilagePath(n), finger(d), toe(d), canalPath(), CONUS_Y
js/rig/sdf.js         SDF primitives/ops + surface-nets mesher polygonize()/mesh()
js/rig/body.js        bodySDF() (the skin), skinHit, underSkin, skinNormal, depthBelowSkin
js/rig/geo.js         sweep/tube/belly/profile, patch()+around/radial/towards (shrink-wrap under the skin), slab, lathe, ellipsoid, deform, splitTriangles, merge, mirror
js/rig/looks.js       material presets (muscle, bone, nerve, artery, …) + procedural muscle-fibre normal map
js/parts/<region>.js  one builder per region (24 incl. skin), paired 1:1 with data/<region>.json
data/<region>.json    knowledge base, one file per region (arrays of entries)
tools/                agent/dev tooling (see §6)
```

### Key design decisions
- **Six layers:** 1 Integumentary (skin) · 2 Muscular (muscles, tendons, ligaments, fascia) · 3 Organs (viscera, glands, sense organs) · 4 Cardiovascular & lymphatic · 5 Nervous · 6 Skeletal (bones, teeth, cartilage, discs, menisci). Skin defaults to 18% opacity.
- **Coordinates:** metres; feet on y = 0; facing +Z; anatomical right = −X; anatomical position (palms forward); 1.75 m adult male proportions (ANSUR II + standard vertebral levels).
- **Author paired structures on the LEFT (+X)** and add them with `ctx.bilateral(id, geo, look)`, which mirrors to `<id>_R`.
- **Everything fits together through the landmarks.** Bones are built on them; muscles, vessels and nerves attach to them. The skin is an SDF, and superficial muscles are `patch()`es shrink-wrapped a few mm under it, so the muscle coat takes the body's shape (écorché look).
- **Mesh naming = data ids:** `<id>`, `<id>_L`, `<id>_R` (optionally `_<n>`). Group entries (named as `parent` by others) have no mesh; selecting one selects all descendants.
- **Data schema** (validated by `tools/validate.mjs`): `id, name, latin, layer, system, region, parent?, sided, sex?, depth? (1–3, required for layer-2 leaves), aliases, facts{label: value}, function, activation[], pathology{injuries, warningSigns, prevention}, related[]`. Leaves with a parent may inherit activation/pathology.
- **Engine features added:** group selection with "Part of" breadcrumbs and "Includes" chips; Hide (H) / Show hidden (U); Peel slider (hides muscle depth 1, then 2); male/female toggle (meshes with `sex`); structure tree (layer › region › hierarchy); Front/Back/Left/Right/Top views; 1–6 keys toggle layers; BVH-accelerated picking.
- **URL parameters** (see the top of `js/main.js`): `focus, side, isolate, view, solo, layers, op (opacity %), peel, sex, only (part modules), hide, clip, scope, flip, cam (exact camera), parts (build only these modules), model, report=1`.

## 4. Knowledge base status (`data/`)

Validator: `node tools/validate.mjs` (add `--links` to check cross-file ids; `--ids` lists all ids).

| Region file | Entries | State |
|---|---|---|
| skeleton-skull | 46 | authored + fact-checked ✅ |
| skeleton-axial | 53 | authored + fact-checked ✅ |
| skeleton-upper-limb | 41 | authored + fact-checked ✅ |
| skeleton-lower-limb | 54 | authored + fact-checked ✅ |
| muscles-head | 110 | authored + fact-checked ✅ |
| muscles-neck | 53 | authored + fact-checked ✅ |
| muscles-hand | 52 | mostly authored, not fact-checked |
| muscles-hip-thigh | 62 | mostly authored, not fact-checked |
| muscles-back | 41 | partial |
| muscles-upper-limb | 39 | partial |
| organs-head-neck | 33 | partial |
| organs-thorax | 30 | partial |
| nervous-brain | 22 | old entries only (27 validator errors: missing `sided` etc.) |
| muscles-leg-foot | 21 | partial |
| organs-pelvis | 17 | partial |
| organs-abdomen | 7 | old entries only |
| nervous-spinal-upper | 7 | old entries only |
| muscles-trunk | 5 | old entries only |
| nervous-spinal-lower | 3 | old entries only |
| skin, nervous-cranial-autonomic, vessels-head-thorax | 1 each | old entries only |
| vessels-abdomen-pelvis, vessels-limbs | 0 | empty |

The validator currently reports 53 errors, all in the unfinished files (old migrated entries lacking `sided`/`depth`). `related`/`parent` ids pointing at not-yet-written structures are expected until all files exist. Then run `node tools/link.mjs` (dry run) and `node tools/link.mjs --write`. It maps broken ids to existing ones by normalised name and drops the rest; afterwards top up entries with fewer than 3 `related`.

## 5. Geometry status (`js/parts/`)

- `skin.js` ✅, `nervous-brain.js` (ported Phase 2 brain + spinal cord, fitted to the new landmarks; needs the new data leaves).
- `muscles-upper-limb.js` contains only a **sketch** deltoid/biceps/distal biceps tendon (an API example; the builder must rewrite it).
- `skeleton-upper-limb.js`: **partly built** by an interrupted builder. It runs: 68 meshes, but ~507k triangles (over the ~300k budget) and unreviewed.
- `skeleton-axial.js` and `skeleton-skull.js`: **contain leftover debug probes from interrupted builders that throw errors on boot** ("AXDBG …", "F x0: …"). The app still boots (failing parts are skipped), but reset them to stubs (or let their builders overwrite them) before anything else.
- All other parts: empty stubs (`export default function build({ add, bilateral }) {}`).

Self-test and report: `sh tools/report.sh "parts=skin,<part>"` prints JSON with per-part meshes/triangles/errors, `missingMeshes` (leaf ids without a mesh), `meshesWithoutData`, `outsideSkin` (pieces poking through the skin) and runtime errors.

## 6. Tooling (`tools/`)

| File | Use |
|---|---|
| `validate.mjs` | Schema + duplicate-id check over all data files; `--links`, `--ids`. |
| `link.mjs` | Repairs broken `parent`/`related` ids (dry run by default, `--write` to save). |
| `shot.sh` | Headless Chrome screenshot of the app: `sh tools/shot.sh "<app-url>?<params>" out.png 1200,820 30000`. Uses `file://` + `--allow-file-access-from-files`, GPU via ANGLE/D3D11. In headless=new, the page's innerHeight is ~126 px less than the window height. |
| `report.sh` | `sh tools/report.sh "<params>"`: boots the app with `?report=1` and prints its JSON report. |
| `BUILD_GUIDE.md` | The brief every geometry agent follows: ownership, naming, helpers, fitting rules, verification loop, budgets. |
| `geometry-workflow.js` | Workflow script: per region, an Opus builder then an independent Opus reviewer that fixes defects, at most 5 regions in flight. Pass `args: {regions: [...]}`. Contains the per-region placement notes and which already-built regions to fit to. |
| `data-workflow.js` | Workflow script: Sonnet author continues each unfinished file, then an Opus adversarial fact-check, at most 6 in flight. The 6 complete regions are skipped (`COMPLETE` set). |

App URL for the scripts: `file:///C:/Users/hashe/OneDrive/Documents/Personal%20Projects/Human%20Anatomy/index.html`.

## 7. Next steps (in order)

1. **Reset** `js/parts/skeleton-axial.js` and `js/parts/skeleton-skull.js` to empty stubs (they hold debug probes that throw).
2. **Finish the data:** run `tools/data-workflow.js` (Workflow tool, `scriptPath`). Then run `node tools/validate.mjs` and `node tools/link.mjs --write`, and top up thin `related` lists.
3. **Geometry wave 1** (foundation): `skeleton-skull`, `skeleton-axial`, `skeleton-upper-limb` (finish, cut triangles), `skeleton-lower-limb`, then `organs-thorax`, `organs-abdomen`, `organs-pelvis`, `organs-head-neck`, `nervous-brain`.
4. **Wave 2:** all 8 muscle regions (they need the bones in place).
5. **Wave 3:** `vessels-head-thorax`, `vessels-abdomen-pelvis`, `vessels-limbs`, `nervous-cranial-autonomic`, `nervous-spinal-upper`, `nervous-spinal-lower`.
6. **Whole-body review**, layer by layer: overlaps between regions, coverage gaps, total triangles and boot time with every part (target a few seconds), mobile sanity.
7. **Update `README.md`** for Phase 3: architecture, layers, URL params, data schema, tooling, known limits.

Run waves 1–3 one at a time and read each result before the next (`args: {regions: [...]}` on `tools/geometry-workflow.js`).

## 8. Cost guidance (the user asked for this)

- Prefer small waves (≤ 5–6 agents in flight). Use Sonnet for bulk writing and Opus for verification and for geometry.
- The main chat should orchestrate, not do heavy work itself: every main-chat step re-sends the whole conversation.
- Use scripts instead of agents for mechanical work (validation, link repair).
- Geometry agents: read files once, take about 6–10 screenshots at 1200×820, and use `parts=` so the app builds only what's needed.
- Usage-limit stops are recoverable. Agents write progress to disk, and both workflow scripts are written to continue partial files.

## 9. Gotchas

- Opening `index.html` by double-click shows a hint to use `start.cmd` (modules are blocked on `file://`).
- The old monolithic `index.html` (with the inline JSON) was replaced. Its 95 entries live on, migrated into `data/*.json`.
- `?report=1` timings are meaningless under headless `--virtual-time-budget` (virtual clock); use triangle counts as the budget.
- Run headless Chrome instances with separate `--user-data-dir`s (the scripts do this); keep a handful in parallel at most.
- Shell `cd` into subfolders can move the session's working directory; prefer absolute paths.
- `skin` is meshed at 4 mm cells (~1 s); finer whole-body grids exceed the mesher's 22M-node guard.
