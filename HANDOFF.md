# Handoff for Human Anatomy Explorer

Updated 26 December 2026. The mission is a detailed, aligned and inspectable full-body atlas, especially muscles, tendons and nerves. Keep the project inexpensive to run, with native browser modules, local assets and small reproducible tools. Read [README.md](README.md) for launch, interaction and URL examples.

## What changed

The default body now comes from two pinned, compatible Z-Anatomy exports. The older procedural rig had many stub regions and two debug probes. Those probes were removed. The old body remains available via `?rig=legacy` for comparison. It is incomplete and has a different coordinate system. Its code in `js/rig/` and `js/parts/` loads only for that address. The scripts and notes that built it are in Git history. Changes to `js/parts/` do not update the default body.

Six local GLB layers share a metre scale and a common origin. X increases towards the subject's left, Y points up and Z points forward. The viewer applies one small floor offset to the root. Keep the layers in that common space. The adult male reference has no female counterpart here. The viewer hides the sex selector on this atlas.

The current package includes 2,993 imported source objects before segmentation and schematic additions. The resulting 3,710 mesh parts contain 4,567,825 triangles and download as 17 MB. There are 2,074 distinct IDs with meshes, a further 196 selectable groups and 256 bidirectional muscle–nerve associations. Direct IDs count both sides together. A muscle name, a head, a tendon surface and a level may be separate selections. See [coverage](models/coverage.json) and [credits](models/CREDITS.md).

| Layer | Direct IDs | Mesh parts |
| --- | ---: | ---: |
| Skin | 1 | 1 |
| Muscle and connective tissue | 793 | 1,601 |
| Organs and senses | 162 | 206 |
| Cardiovascular and lymphatic | 517 | 828 |
| Nervous | 389 | 738 |
| Skeletal | 212 | 336 |

## Explorer modes

The body inspector resolves notes in `js/data.js`. Keep direct guidance in the 24 regional files or in `data/guidance/catalog.json` for generated IDs. A rebuild replaces `models/catalog.json`. The guidance overlay survives rebuilds. Move an overlay into the regional record if its ID becomes authored. Shared guidance and links live in `data/guidance/profiles.json` and `data/guidance/references.json`. Check all three tiers after changing region or tissue rules.

`js/brain.js` and `data/brain-research.json` load on first entry. The source layer also includes cord and roots, so isolate with `tissue === 'brain'`. The existing 260 surfaces preserve the source transforms. Two pairs of schematic markers use local coordinates and receive the floor offset once. Network curves join surface centroids on each side. A hub may name one `side`, as in the language network. An overview may list `links` between hubs of different networks. They are drawn in white and need a `linkNote`. `starts` are the everyday words above the regions and `bridges` lead from a region to a view in the body. The highlighted areas and connections illustrate research concepts and do not represent a measured connectome. Runtime overlays stay outside the atlas inventory. The viewer disposes of them on exit and restores the body view.

A ready-made view is a selection like any other: `{topic, side}`, where the topic is an ID from `data/views.json`. `staging()` in `js/app.js` decides how solid each mesh is while a selection is isolated. It serves pairs, views and a part opened inside a view (`sel.within`). Only what can cover a nerve turns see-through, and in a pair only muscle tissue. `angles` are directions for the left side and are mirrored for the right. After you edit the file, run `node tools/pack-views.mjs`. The validator fails when a light model is out of date, over 1 MB or missing a structure, when a view has no source, when one of its structures has no plain `summary`, when the wording makes a medical claim, or when `reviewed` lacks a name, credentials or date. Never set `reviewed` without a real clinician.

A view with `kind: 'question'` is an everyday question. It holds three to six `steps`, each with the structures it lights, and `settled` and `debated` lines. A step may set its own `frame` and `wide`. `js/route.js` adds two more kinds on demand, `route:<muscle>` and `level:<c6>`, in the same shape and marked `derived`. A reference that starts with `~` means the opposite side, and one that ends in `!` means the structure without its branches. The dashed line is one mesh called `Schematic route`. `syncGuide()` removes it when the route closes, when schematic additions are off and in brain mode. Which muscles get a route follows from `routed()` in `js/connections.js`: a nerve link and a root level that supplies a limb. The text and the points in the brain live in `data/routes.json`.

A patient link is `#view=<id>&side=L|R|both`. `js/atlas-stream.js` sees it before anything else loads and asks for one small file in place of the six layers. `body.light` hides the controls. Keep exercises, self-care notes and text fields off that page, and keep the purpose sentence identical in the README, `index.html` and `js/ui.js`.

`focusOn()` frames a structure by its own mesh. It scores each direction on a few surface points, then fades whatever covers 48 of them. Around a nerve it fades everything outside the nervous layer. For a pair it picks the direction where the muscle covers the least of its nerve, counts faint bones at half weight and avoids looking through the body from the other side. `aimClip()` puts a cut through whatever is isolated. A part opened inside a view keeps the reader's direction. `reveal()` puts the selected meshes of a hidden tissue type in `state.revealed`, so the type itself stays off. `state.side` is the last side used, and brain mode keeps its own. Opacities blend in linear light, so 1% already shows as a hint and 10% looks like a quarter.

`js/orbit.js` holds the camera controller. Turntable mode builds every orientation from a longitude and latitude, so roll is always zero. Free Orbit is opt-in and stored in `anatomy.orbit`. The render loop in `js/app.js` requests a frame only while something changes. Call `invalidate()` after setting the camera directly or altering the scene. Use `flyTo` for animated moves and preserve the shared HUD rectangle when changing rails. That rectangle also covers the half-height phone sheet. `js/environments.js` uses one sky program with three lighting rigs. `js/landscape.js` generates the Forest and Alaska panoramas in a worker with a lower-resolution fallback. Invalidate only after a visible change.

The interface follows one rule. At rest a control shows its name, and a value appears only when it differs from the default. Schematic, licence and safety notices always show. Anything that alters the view while its control is out of sight needs a `.state` button in the bottom bar. `.seg` is the single style for choosing one option. Words and numbers share one font stack, `--font-sans`. It starts with IBM Plex Sans from `vendor/` and falls back to fonts that ship with an operating system. There is no monospace face.

## Where to work

- `tools/atlas-source.mjs` fetches 25 files from pinned revisions, decodes Draco using local libraries and applies original transforms. It fixes inward winding on affected meshes and replaces a misplaced left ciliary body by reflecting the right. The primary source is the Live Anatomy Atlas export, with its replacement ears and kidneys. Only the skin and muscle reference come from the second export. Consult the [upstream model notes](https://github.com/musi27/live-anatomy-atlas/blob/b1b1a6c8ee0d65a6cf433b65c65514725554f11a/KNOWN_MODEL_ISSUES.md) before changing sources.
- `tools/atlas-geometry.mjs` preserves the main silhouettes, transfers local shading and fibre data, refines smaller muscle surfaces and separates tendon markings. It splits disconnected components for lumbricals, interossei, short rib elevators, external intercostals, intercostal nerves, roots, ganglia and hallux sesamoids. Component counts are checked. Spinal levels C2 through L2 are inferred by order and vertebral exits, anchored by the first intercostal nerve. Other lumbar and sacral rootlets remain bundled.
- `tools/atlas-labels.mjs` maps source names to IDs, tissues, layers and groups. Three source names in the brain did not match the position of their surfaces and are corrected there: the subcentral gyrus (labelled insula), the internal capsule (labelled lentiform nucleus) and the middle frontal sulcus (labelled paracentral sulcus). Check a brain label against a cross-section before you write about it. `tools/atlas-supplements.mjs` contains estimated paths and landmark anchors in millimetres. After a path is drawn, `clear()` eases it out of the solid structures it does not belong in. Name the ones it may cross in `through`. The verifier fails if an estimated nerve runs more than 2 mm inside an unrelated structure. `tools/atlas-solid.mjs` holds the shared inside test. Keep the schematic source flag on approximations. Remove the matching reconstruction when adding a better mesh.
- `tools/build-atlas.mjs` merges labels with 699 authored entries in 24 regional data files, assigns regions and depths and writes the catalogue and coverage report. `tools/atlas-pack.mjs` writes the six gzip-compressed layers in the filtered form described in `js/atlas-format.js` and checks each one by decoding it again. Source names, tissue, side, provenance and ID are in each mesh's extras. `tools/atlas-export.mjs` writes ordinary GLB files for other software. For authored entries the regional record is authoritative. During a rebuild each newly authored ID should replace its generated entry. Rebuild before validating.
- `js/atlas-worker.js` downloads and decodes the layers. Its order travels in the worker's name, because Chrome holds back messages to a new worker while the page is busy. `js/atlas.js` shades the layers with three programs: `strands`, `nerve` and `plain`. Keep that number low, since every extra program lengthens start-up and the first cut. It replaces one line of the Three.js lighting code and stops with a message if a new Three.js release changes that line. Colours, strands, highlights and the nerve enhancement are illustrative. The enhancement follows on-screen size, stops at 0.66 mm and is zero in close-ups. `js/app.js` handles rendering on demand, selection, visibility, clipping and comparison. `js/ui.js` handles search, tree, presets and inspector. `js/connections.js` lists selected motor associations. `js/adapter.js` handles optional GLBs.
- `tools/pending-links.json` preserves unresolved candidate cross-links for review. Check both endpoints and their meaning before restoring any.
- `models/index.html` displays the coverage report, isolated schematic links and the Markdown credits. Credit the source exports and retain CC BY-SA 4.0 for adapted model files. Keep software notices alongside the vendored dependencies.

## Build and check

Viewing uses Python 3 and a recent WebGL 2 browser. For the build and the tests use Node 24, tested with 24.20. No npm install is required. Run these commands from the project directory.

```sh
node tools/build-atlas.mjs --check
node tools/build-atlas.mjs
node tools/validate.mjs --links
node tools/verify-atlas.mjs --fit --all
node tools/browser-check.mjs
```

The first command does a dry run. The second overwrites generated model files. Both use the system temporary directory for a cache named human-anatomy-b1b1a6c8-f81491d2. A missing cache requires network access to the pinned GitHub exports. Change the cache key if you change the source revisions. The validation, geometry and browser checks work on the shipped files without a rebuild.

The browser test uses a temporary local server and a separate headless Chrome profile. The default Chrome location is the standard Windows Program Files path. Set the CHROME environment variable to select another installation. It writes [screenshots](tools/previews/) on each run. A full run starts eight independent parts, two at a time, and takes about a minute and a half. The parts live in `tools/views.mjs`, `tools/ui-check.mjs`, `tools/camera-check.mjs`, `tools/studio-check.mjs`, `tools/brain-check.mjs`, `tools/topics-check.mjs`, `tools/routes-check.mjs` and `tools/guidance-check.mjs`. Use `--views`, `--ui`, `--camera`, `--studio`, `--brain`, `--topics`, `--routes` or `--guidance` to run one and `--bench` for timings. See the README for the comparison and profiling options. The optional browser query `?report=1` writes a diagnostic JSON block into the page. The browser's outsideSkin helper is for the legacy SDF only. Test the atlas with the Node verifier.

## Current verification and limitations

- The data check passed across 2,370 entries including the generated catalogue. It reports 45 warnings for authored entries without an optional facts table. The inspector tests cover guidance for all 2,270 selections and groups. The brain validator checks mesh mappings, network graphs and source keys. No clinician has reviewed any of the content. AI agents checked the anatomy text, the 13 problem views, the question pages, the routes and the brain networks against sources, which is not a clinical review. Independent experts still need to read the clinical and neuroscience content. Link validation covers internal references and URL format. Remote availability can change.
- Geometry validation passed for indices, finite coordinates, selected left and right pairs, anatomy groups, motor references and report counts. All 2,620,918 internal vertices were tested against the skin. No vertex was more than 1.5 mm outside. No estimated nerve runs more than 2 mm inside a structure it should not cross. These tests cannot rule out other intersections, missing attachments or incorrect nerve paths.
- The browser test passed in Chrome with WebGL 2. It covers selection by ray and search, side switches, presets, clipping, isolation, hiding, schematic filtering, comparisons in both directions, the coverage page and a mobile viewport. It also opens every ready-made view on each side and from each angle, and checks patient links, handouts and the way back from a copied link. Actual mobile GPU performance remains untested.
- 55 named selections are explicitly schematic. The coverage file lists 96 individual authored entries without separate meshes. One is sex-specific to female anatomy, leaving 95 in the default male self-test. Four additional grouping IDs have no represented child. The project list is incomplete as an inventory of human anatomy. Some anatomical variants and developmental structures do not belong on a single adult reference.
- The tendon filter includes labelled surface zones. At shared insertions the boundaries are estimated. Muscle–nerve links can describe partial supply and the terminal path may be absent. The section view shades clipped back faces and can show openings on thin sheets.

## Rust and WebAssembly

Not used in this release. Reopen the question only if all of these hold: one pure-compute function takes over 50 ms of main-thread time per user action at the 95th percentile on a mid-range phone, a JavaScript fix and a web worker have both been tried, and a prototype is at least three times faster including the memory copy. The largest such cost today is building the picking trees, about 640 ms in total and mostly in idle time. Try a worker with the existing library first.

## Priorities for further work

1. Compare the geometry to an independent anatomical inventory by region and side. Start with small hand and foot structures, perineal muscles, branch-level cranial and autonomic nerves, joint coverings and separate tendon slips. Track missing structures even when they have no current data entry.
2. Prefer registered, permissively usable anatomical source meshes when replacing schematics. Review paths against neighbouring bones, muscles and vessels in cross-section. Check origin and insertion with anatomical references before declaring a structure complete.
3. Expand the educational records and check the older health-related text with qualified reviewers. Keep approximate labels distinct from verified facts. Update the tests, counts and credits with each release.
