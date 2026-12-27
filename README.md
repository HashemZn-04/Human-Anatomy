# Human Anatomy Explorer

An interactive 3D atlas of an adult male body. Six aligned layers cover skin, the muscular system and connective tissues, organs, circulation, the nervous system and the skeleton. Human Anatomy Explorer is an educational anatomy atlas. It shows where structures are and how they relate. It does not assess symptoms or recommend treatment. Its content has not been clinically validated.

[Brain](tools/previews/brain.png) · [Brain networks](tools/previews/connectome.png) · [Full body](tools/previews/front.png) · [Chest and shoulder](tools/previews/chest.png) · [Nerves](tools/previews/nerves.png) · [Tendons](tools/previews/tendons.png) · [Muscle and nerve together](tools/previews/pair.png) · [Ready-made view](tools/previews/topic.png) · [Patient link](tools/previews/patient-link.png)

## Open the viewer

On Windows, double-click **start.cmd**. Leave the console open while using the atlas. It starts a local server, opens your browser and automatically chooses another port if 8000 is busy. Close the console or press Ctrl+C to stop. The launcher needs Python 3. On other systems run `python3 tools/serve.py`. Use `--no-browser` to just print the local address.

Use a recent WebGL 2 browser, preferably Chrome or Edge. Opening the HTML file directly blocks module loading. All six default layers and their JS dependencies are local. The compressed models occupy about 16 MiB, plus 4 MiB of small files for patient links. They take extra memory to decode. An internet connection is only needed for external links, remote model imports or a first rebuild from source.

## Explore

1. Start in the combined view. Drag to rotate, right-drag to pan and scroll to zoom. On touchscreens, pinch to zoom and use two fingers to pan. Click a structure to inspect it. Choose **Layers** to return to the controls or **Inspector** to reopen the selection. The camera picks the side that shows a structure best and fades what covers it. Around a nerve, everything but the other nerves fades. Click faded tissue to select it, or move a layer's opacity slider to bring that layer back.
2. Choose **Muscles** and search for **right biceps brachii**. Select **Musculocutaneous Nerve** under **Motor supply** to isolate the pair. The nerve is yellow and the muscle is translucent. Click the same name to return. Links also work from a nerve to a muscle. **Isolate** keeps the nearby bones faint for orientation, and a stray click leaves it alone. **Show all**, × or Esc ends it. Hide the Skeletal layer to see a structure alone. Changing side keeps the pair and the isolation, and the next search opens on the side you last used.
3. Choose **Nerves** and search for **left brachial plexus** or **T8 dorsal root ganglion**. The skeleton is faint so you can see the nerve positions. Motor roots are orange, sensory roots and ganglia are cream, the brachial plexus is amber and other nerves are yellow. The nerves are fitted to the muscles and bones of this one body, with a thickness taken from published averages. Courses vary between people. Dark bands across a nerve mark an estimated path. Use the side buttons to compare paired structures.
4. Try **Tendons** and search for **left Achilles tendon** or **pes anserinus**. Use **Deep muscle** to uncover deeper structures, or set **Peel away** yourself as described in step 6.
5. Open **Tissue types** for individual tissue families including ligaments, fascia, aponeuroses, tendon sheaths, spinal roots and autonomic structures. Searching for a structure whose type is off shows that structure only. Clear **Include schematic additions** to exclude the extra reconstructions from both the model and search.
6. Click a layer's name to show or hide it. Point at a layer for **Solo**, or press [**Adjust**](tools/previews/controls.png) to open opacity, solo and peel for every layer. The browser remembers that choice. With **Adjust** closed, a layer shows a value only when you have changed it. A tick marks 35% on each opacity slider. Below that mark, clicks pass through the layer.
7. Open **Cross-section** and pick **Sagittal**, **Axial** or **Coronal** to cut the head or whole body. With a structure isolated or a ready-made view open, the cut starts through its middle. While something alters the view, the bottom bar says so in blue: **Show hidden** brings structures back, **Cut: Sagittal** leads to the slider and the × beside it ends the cut. With the panel closed, a solo layer appears there too.
8. Use **Views** to look straight down from the top or up from below. The default **Turntable** rotation keeps the horizon level and stops gently at each pole. Choose **Free orbit** in the same menu to tumble without limits. Double-click a surface to orbit around that point. The wheel zooms towards the surface under the pointer and pinching zooms towards the midpoint of your fingers. The labelled axes in the bottom-right corner show your orientation. Click one to look from that side. Use **Reset view** to restore the standard orientation.
9. Open **Common problems** for 13 ready-made views, or search in everyday words such as **slipped disc** or **funny bone**. Each view shows a few structures in a faint setting, with a short explanation, its limits, warning signs and sources. Use the buttons to change the side and the viewpoint. Click a part to read about it, and the view's name or an empty spot to go back. **Reset view** returns to the view's first angle, and × closes it. The empty **Inspector** lists the same views, two taps away on a phone.
10. Open **Everyday questions** for [How does pain work?](tools/previews/question.png) and three more. Each answer has a few numbered steps. Open a step to light its structures and read the anatomical names. The page also says what is settled and what is still debated.
11. Select a limb muscle and choose **Route from the brain** under **Motor supply**. The [route](tools/previews/route.png) starts on the opposite side of the brain and runs through the brainstem, spinal cord and nerve to the muscle. A dashed line joins the parts and marks a guide, not a real tract. On a phone the [five steps](tools/previews/mobile-route.png) sit under the model.
12. Search for a spinal level such as **C6** or **L5** to see [the limb muscles it commonly supplies](tools/previews/level.png), with the range of levels for each. Search for a movement such as **knee extension** to find the muscles that produce it.
13. Use **Share** in the inspector to print a handout, save a picture with its credits or copy a link. See [Links for patients](#links-for-patients).
14. Choose **Holographic**, [Forest](tools/previews/forest.png) or [Alaska](tools/previews/alaska.png) from **Scene**. The browser remembers your selection when storage is available. A link with `?env=` overrides it for that page.

| Control | Action |
| --- | --- |
| / | Search names, aliases and IDs. Use L, R or Both to choose a side |
| F / I | Focus / isolate selection |
| H / U | Hide selection / show hidden structures |
| 1–6 | Show or hide layers, top to bottom |
| R / Esc | Reset camera / clear selection |

## Inspector guidance

The [inspector](tools/previews/biceps.png) gives an explanation, training where applicable, maintenance, general self-care information, warning signs and references. In the default atlas, 778 selectable IDs or groups have a direct explanation, 549 use parent context and 943 use regional or tissue guidance. Each advice section can draw from a more specific source. For example, a tendon surface can inherit its muscle's training guidance while keeping tendon-specific precautions. The source links need a connection. Reading the notes works offline.

These are educational examples. A clinician can assess symptoms and advise on safe loading and recovery.

## Brain

Choose **Brain** at the top of the panel. On a phone, open the layers control first. **Regions** shows 260 surfaces for 142 targets. Eight everyday words such as **Memory** or **Balance** lead to a first region or network. Pick a surface or look up a region such as [Broca’s area](tools/previews/broca.png). Functional areas use approximate anatomical landmarks. The atlas has no surface for the insula, so the groove around it marks the place. The amygdala and hippocampus use atlas meshes. The nucleus accumbens and substantia nigra use two pairs of schematic markers, controlled by **Include schematic additions** under **Tissue types** in the body atlas. They are separate from the 55 body atlas additions.

**Networks** shows nine functional systems, including a [language network](tools/previews/language.png) drawn on the left, where it leads in most people. Choose an individual system, the overview, the [triple-network interaction](tools/previews/triple.png), chosen and captured attention, or learning a skill. Press a hub's name or its dot to pick it out. White curves join different networks, and a note beside them says what they stand for. Select a curve to inspect its network. Each curve illustrates an association between regional centres. The lines encode no measured pathways, signal direction, strength or timing. Network definitions and boundaries vary across studies. Each network opens with one plain sentence and says what is settled and what is still debated. Research notes and references accompany the anatomy and networks. Links under **In the body** lead from a region to a page in the full-body atlas.

Use **Full body** to return to the previous body camera, layer settings, hidden structures, selection and cut.

## Coverage

The current release has **2,074 named selections** with their own geometry, **196 additional groups** and **3,710 mesh parts**. A name may describe a head of a muscle, a set of branches, an entire structure or a surface. Left and right usually share one name.

| Tissue | Named selections | Mesh parts |
| --- | ---: | ---: |
| Muscle | 309 | 634 |
| Tendons and tendinous portions | 173 | 359 |
| Ligaments and joint structures | 213 | 415 |
| Cranial and peripheral nerves | 151 | 316 |
| Spinal roots and ganglia, including the grouped cauda equina | 64 | 127 |

There are 256 selected muscle–nerve relationships. Some muscles have several nerve supplies. A pairing shows the structures in their atlas positions. The exact twig reaching a muscle may be absent. Tendinous portions often use marked surface regions of the muscles and may combine several attachments.

This is an incomplete anatomical reference. It includes **55 schematic additions** with warnings in the viewer. Some spinal levels and muscle subdivisions are inferred from the source geometry. Fine innervation, small tendon slips, deep fascia and anatomical variants remain incomplete. The project knowledge base has 96 individual entries without separate geometry, including the female urethra, several wrist and throat ligaments, fine organ subdivisions and developmental structures. This list describes the project's existing entries and cannot measure the completeness of human anatomy.

Open **Coverage** in the viewer for [sortable tables](tools/previews/coverage.png) and links to inspect each schematic addition. The same information is available in [coverage.json](models/coverage.json). See [model credits, changes and references](models/CREDITS.md). The adapted atlas models use [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

## Links for patients

**Copy link** on a ready-made view gives an address such as `#view=sciatica&side=R`. It opens a light page with the model, its name, a short explanation, side and viewpoint buttons, when to seek help, sources and a way to the full atlas. The page needs no account. It has no exercises and nowhere to type, so nobody can put a name in it. It downloads about 1 MB on a host that compresses files. The part after `#` stays in the browser and is never sent to the server.

A link made on your own computer only works there. Host the folder online before you send one to anybody.

**Print handout** makes a page with the picture on white, the explanation, warning signs, sources and credits. It leaves training notes out and works offline.

The 13 problem views and the four question pages are written from the sources they list. No clinician has reviewed them yet, and each page says so. After a review, fill in `reviewed` in `data/views.json` with the reviewer's name, credentials and date. The page then shows them.

## Saved views and external models

**Copy link** also captures an ordinary view: layers, tissue types, peel, selection, pair, cut, scene and camera. You can also append a query to the local address shown by the launcher.

- `?mode=brain&brainView=anatomy&focus=broca`
- `?mode=brain&brainView=networks&network=dmn`
- `?mode=brain&brainView=networks&network=triple&env=alaska`
- `?env=forest&view=top`
- `?study=nerves&focus=brachial_plexus&side=L`
- `?study=muscles&focus=rotator_cuff&side=R&isolate=1`
- `?study=tendons&focus=calcaneal_tendon&side=both`
- `?study=deep&view=back`
- `?layers=1,2,6&op=1:15,2:85&peel=2:1`
- `?study=organs&clip=x:0.5&scope=body`
- `?topic=carpal_tunnel&side=L`
- `?topic=how_pain_works`
- `?topic=route:biceps_brachii&side=R`
- `?topic=level:c6&side=L`
- `?study=muscles&focus=biceps_brachii&side=R&pair=musculocutaneous_nerve`

Environment IDs are `holo`, `forest` and `alaska`. Network IDs are `all`, `triple`, `dmn`, `sn`, `cen`, `dan`, `van`, `smn`, `vn`, `limbic`, `language`, `attention` and `learning`.

Use **External model** or drop a self-contained GLB onto the page to inspect another model. Imported labels are matched by name when possible. **Restore atlas** reloads the bundled layers. A `?model=URL` link loads the requested model directly and falls back to the atlas if the import fails. Remote files require browser access to the target host.

## Performance checks

Run `node tools/browser-check.mjs --bench` to measure a fresh Chrome profile without changing the screenshots. Compare with an earlier release using `node tools/browser-check.mjs --bench 98d0129`. The test serves that release whole, with its own code, data and models. Run it with nothing else open and alternate the two versions. Use `--bench --profile` for a sampled CPU profile. Profiling adds overhead.

Three alternating runs per version on this Windows machine gave the following medians in headless Chrome. Timing varies with processor load, browser and GPU.

| Measurement | Previous release | Current release |
| --- | ---: | ---: |
| Downloaded on opening | 69.2 MB | 19.5 MB |
| Navigation to viewer API ready | 1,087 ms | 917 ms |
| Navigation to first complete drawing | 1,879 ms | 1,469 ms |
| Memory for JavaScript objects and geometry | 166.1 MB | 138.7 MB |
| Drawing the whole body once | 17.4 ms | 17.6 ms |
| First whole-body cut, to the finished frame | 623 ms | 614 ms |
| First fade of the muscle layer, to the finished frame | 338 ms | 144 ms |
| Redraws during 12 pointer moves over empty canvas | 0 | 0 |
| First right biceps selection | 69 ms | 68 ms |
| Right biceps selection, mean of five calls | 20.9 ms | 22.8 ms |

Repeat selections take about 2 ms longer than before. Selection timings cover synchronous work and exclude the animation and subsequent GPU rendering. The first selection depends in part on how much indexing the browser can do in idle time.

One worker streams, unpacks and decodes the six layers while the page starts the 3D view. Three shader programs serve every tissue, and they compile while the layers load. The viewer draws opaque tissue from the outside in, which skips hidden pixels. It caches group membership and section bounds, tests spatial bounds before triangles, and builds picking indexes during idle time or when needed. Focus rays stop at the selected surface and stop testing directions that already have too many obstructions. The selection outline runs when camera movement settles. Search uses indexed names, and the structure tree is built on first opening.

These changes keep the viewer offline with no build step. A Rust/WebAssembly port would still need browser code for WebGL, UI rendering and file access. The measurements supported eliminating redundant work in those paths first. No Rust toolchain is required to run the viewer.

## Project files

- `index.html` and `css/app.css` define the viewer. Its typeface, IBM Plex Sans, is a local file in `vendor/`. The import map uses `vendor/`.
- `js/orbit.js` implements the level turntable, optional free orbit and cursor-centred zoom. `js/environments.js` handles lighting and the shared sky shader. `js/landscape.js` generates local panoramas on demand.
- `js/brain.js` and `data/brain-research.json` load on entry to brain mode. They define anatomy profiles, sources, landmark positions, network memberships and illustrative connections.
- `js/atlas-stream.js` starts `js/atlas-worker.js`, which loads the six layers and decodes them with `js/atlas-format.js`. `js/atlas.js` shades them. `node tools/atlas-export.mjs <folder>` writes them as ordinary GLB files. `js/app.js` controls the scene, picking, isolation, camera and clipping. `js/ui.js` handles the study views, controls and inspector.
- `js/data.js` combines 24 regional JSON files from `data/` with the generated `models/catalog.json`. A record has an ID, name, layer, part and optional parent. The regional records include notes, aliases, optional facts and related IDs. The files in `data/guidance/` add targeted notes for generated IDs, tissue and regional profiles and the reference directory. `js/connections.js` contains motor relationships.
- `js/route.js` and `data/routes.json` load on first use. They work out the route from the brain to a limb muscle and the page for a spinal level from the nerve links and levels in the data.
- `data/views.json` holds the ready-made views and the everyday questions. `node tools/pack-views.mjs` copies their structures from the six layers into `models/views/`, one small file for each patient link.
- `tools/build-atlas.mjs` rebuilds the assets from pinned exports. No build step is required to view the shipped atlas. See [the handoff](HANDOFF.md) for build and verification instructions.
