# Human Anatomy Explorer

An interactive 3D atlas of an adult male body. Six aligned layers cover skin, the muscular system and connective tissues, organs, circulation, the nervous system and the skeleton. The atlas is for learning. It has not been clinically validated.

[Full body](tools/previews/front.png) · [Chest and shoulder](tools/previews/chest.png) · [Nerves](tools/previews/nerves.png) · [Tendons](tools/previews/tendons.png) · [Muscle and nerve together](tools/previews/pair.png)

## Open the viewer

On Windows, double-click **start.cmd**. Leave the console open while using the atlas. It starts a local server, opens your browser and automatically chooses another port if 8000 is busy. Close the console or press Ctrl+C to stop. The launcher needs Python 3. On other systems run `python3 tools/serve.py`. Use `--no-browser` to just print the local address.

Use a recent WebGL 2 browser, preferably Chrome or Edge. Opening the HTML file directly blocks module loading. All six default layers and their JS dependencies are local. The compressed models occupy about 62 MiB and take extra memory to decode. An internet connection is only needed for external links, remote model imports or a first rebuild from source.

## Explore

1. Start in the combined view. Drag to rotate, right-drag to pan and scroll to zoom. On touchscreens, pinch to zoom and use two fingers to pan. Click a structure to inspect it. Choose **Layers** to return to the controls or **Inspector** to reopen the selection.
2. Choose **Muscles** and search for **right biceps brachii**. Select **Musculocutaneous Nerve** under **Motor supply** to isolate the pair. The nerve is gold and the muscle is translucent. Click the same name to return. Links also work from a nerve to a muscle.
3. Choose **Nerves** and search for **left brachial plexus** or **T8 dorsal root ganglion**. The skeleton is faint so you can see the nerve positions. Use the side buttons to compare paired structures.
4. Try **Tendons** and search for **left Achilles tendon** or **pes anserinus**. Use **Deep muscle** or the muscular layer’s **Peel** slider to uncover deeper structures.
5. Open **Fine controls** for individual tissue families including ligaments, fascia, aponeuroses, tendon sheaths, spinal roots and autonomic structures. Clear **Include schematic additions** to exclude the extra reconstructions from both the model and search.
6. Switch on skin and lower its opacity to see the underlying layers. A tick marks 35% on each slider. Below that mark, clicks pass through the layer. The **Cross-section** controls cut the head or whole body along one axis at a time.

| Control | Action |
| --- | --- |
| / | Search names, aliases and IDs. Use L, R or Both to choose a side |
| F / I | Focus / isolate selection |
| H / U | Hide selection / show hidden structures |
| 1–6 | Toggle anatomical layers |
| R / Esc | Reset camera / clear selection |

## Coverage

The current release has **2,074 named selections** with their own geometry, **195 additional groups** and **3,708 mesh parts**. A name may describe a head of a muscle, a set of branches, an entire structure or a surface. Left and right usually share one name.

| Tissue | Named selections | Mesh parts |
| --- | ---: | ---: |
| Muscle | 309 | 634 |
| Tendons and tendinous portions | 173 | 359 |
| Ligaments and joint structures | 213 | 415 |
| Cranial and peripheral nerves | 151 | 314 |
| Spinal roots and ganglia, including the grouped cauda equina | 64 | 127 |

There are 184 selected muscle–nerve relationships. Some muscles have several nerve supplies. A pairing shows the structures in their atlas positions. The exact twig reaching a muscle may be absent. Tendinous portions often use marked surface regions of the muscles and may combine several attachments.

This is an incomplete anatomical reference. It includes **55 schematic additions** with warnings in the viewer. Some spinal levels and muscle subdivisions are inferred from the source geometry. Fine innervation, small tendon slips, deep fascia and anatomical variants remain incomplete. The project knowledge base has 96 individual entries without separate geometry, including the female urethra, several wrist and throat ligaments, fine organ subdivisions and developmental structures. This list describes the project's existing entries and cannot measure the completeness of human anatomy.

Open **Coverage** in the viewer for [sortable tables](tools/previews/coverage.png) and links to inspect each schematic addition. The same information is available in [coverage.json](models/coverage.json). See [model credits, changes and references](models/CREDITS.md). The adapted atlas models use [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

## Saved views and external models

Append a query to the local address shown by the launcher.

- `?study=nerves&focus=brachial_plexus&side=L`
- `?study=muscles&focus=rotator_cuff&side=R&isolate=1`
- `?study=tendons&focus=calcaneal_tendon&side=both`
- `?study=deep&view=back`
- `?layers=1,2,6&op=1:15,2:85&peel=2:1`
- `?study=organs&clip=x:0.5&scope=body`

Use **External model** or drop a self-contained GLB onto the page to inspect another model. Imported labels are matched by name when possible. **Restore atlas** reloads the bundled layers. A `?model=URL` link loads the requested model directly and falls back to the atlas if the import fails. Remote files require browser access to the target host.

## Performance checks

Run `node tools/browser-check.mjs --bench` to measure a fresh Chrome profile without changing the screenshots. For a comparison against the original viewer, use `node tools/browser-check.mjs --bench 03c457b` in a checkout with that commit. The comparison reads the older viewer code from Git and serves it alongside the same local data, vendor files and geometry. It leaves the working tree untouched.

Three alternating runs per version on this Windows machine gave the following medians in headless Chrome. The timings depend on CPU load, browser and graphics hardware.

| Measurement | Original | Updated |
| --- | ---: | ---: |
| Navigation to viewer API ready | 4,089 ms | 1,657 ms |
| Navigation to second animation callback after readiness | 5,340 ms | 2,923 ms |
| Redraws during 12 pointer moves over empty canvas | 12 | 0 |
| 200 right biceps mesh lookups | 29.5 ms | 0.3 ms |
| Right biceps selection, mean of five calls | 130.3 ms | 66.1 ms |
| Whole-body cut update, mean of 20 calls | 6.15 ms | 1.43 ms |

The second callback estimates the first draw. It does not measure display latency. Selection and cut timings cover synchronous work and exclude animation and subsequent GPU rendering. The first selection can still take longer while spatial indexes are being prepared. The median first biceps selection was 168 ms originally and 159 ms after the change.

The bundled loader streams gzip data, reads typed arrays directly from each layer and reuses the 256 possible shading weights. These views retain the layer buffer until the model is released. Other GLB layouts use the general loader. The viewer caches group membership and section bounds, tests spatial bounds before triangles, and builds picking indexes during idle time or when needed. The selection outline runs when camera movement settles. Search uses indexed names, and the structure tree is built on first opening.

These changes keep the viewer offline with no build step. A Rust/WebAssembly port would still need browser code for WebGL, UI rendering and file access. The measurements supported eliminating redundant work in those paths first. No Rust toolchain is required to run the viewer.

## Project files

- `index.html` and `css/app.css` define the viewer. The import map uses `vendor/`.
- `js/atlas.js` loads and shades the six compressed GLBs. `js/app.js` controls the scene, picking, isolation, camera and clipping. `js/ui.js` handles the study views, controls and inspector.
- `js/data.js` combines 24 regional JSON files from `data/` with the generated `models/catalog.json`. A record has an ID, name, layer, part and optional parent. The richer regional records include notes, aliases, optional facts and related IDs. `js/connections.js` contains motor relationships.
- `tools/build-atlas.mjs` rebuilds the assets from pinned exports. No build step is required to view the shipped atlas. See [the handoff](HANDOFF.md) for build and verification instructions.
