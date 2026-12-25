# Procedural body — builder guide (for region geometry agents)

You are building the 3D geometry for ONE body region of a browser-based Human Anatomy Explorer (Three.js r170, ES modules,
no build step). Project root: `C:/Users/hashe/OneDrive/Documents/Personal Projects/Human Anatomy`.
The user wants a realistic, human-like body where *absolutely every* bone, muscle, nerve, organ and vessel is present and
everything fits together across the layer sliders (skin on top; muscles; organs; vessels; nerves; bones).

## What you own
- `js/parts/<part>.js` — your region builder. `export default function build({ add, bilateral, part })` (may be async).
- Nothing else. Do NOT edit shared files (`js/rig/*.js`, `js/app.js`, other parts, `data/*.json`). If a shared helper or
  landmark is wrong or missing, define what you need locally in your part file and mention it in your final summary.
- `data/<part>.json` is the knowledge base for your region, written by another agent (it may still be growing while you
  work). Every LEAF entry (an entry that no other entry names as `parent`) needs a mesh; group entries get no mesh.
  Re-read the file before you finish and cover any new leaves. Print ids quickly with:
  `node -e "const d=require('./data/<part>.json');const p=new Set(d.map(e=>e.parent));for(const e of d)if(!p.has(e.id))console.log(e.id,e.sided?'(L/R)':'',e.sex||'',e.depth||'')"`

## Mesh naming (this is how meshes link to the knowledge base)
- `add(name, geometry, look)`: `name` is the entry id for a midline structure (`'sternum_body'`), or `<id>_L` / `<id>_R`.
  Several meshes may share a name (e.g. a structure made of pieces) — they select together.
- `bilateral(id, leftGeometry, look)`: adds `<id>_L` and its mirror image `<id>_R`. **Author paired structures on the LEFT
  side (+X) and use bilateral().** Entries with `"sided": true` must exist on both sides.
- Sex-specific entries (`"sex": "M"|"F"`) are named normally; the engine shows them only for that sex.
- `look`: a preset from `js/rig/looks.js` (`muscle`, `muscleDeep`, `tendon`, `ligament`, `fascia`, `bone`, `cartilage`,
  `disc`, `tooth`, `nerve`, `ganglion`, `cord`, `artery`, `vein`, `portal`, `lymph`, `gland`, `organ`, `mucosa`, `fat`,
  `air`, `fluid`, `grey`, `white`) or a CSS colour string or `{ color, roughness }`. Muscles/tendons/ligaments get a
  fibre normal map automatically when the geometry has UVs (sweep/patch/slab provide UVs running along the fibres).
  Give organs believable, distinct colours.

## Coordinates and landmarks (`js/rig/landmarks.js` — READ IT FULLY FIRST)
Metres; feet on y = 0; the body faces +Z; anatomical RIGHT is −X; anatomical position (arms at the sides, palms forward,
thumbs lateral). Stature 1.75 m. `L` holds named landmarks (left side for paired points), `SPINE` holds vertebral body
centres (`{id, y, z, canal, r, h, center}`, c1…s5, co), `vertebra(id)`, `canalPath()` (spinal canal), `CONUS_Y`,
`ribPath(n)` (rib n head→anterior end, left), `costalCartilagePath(n)`, `finger(d)` (digit joints: base/CMC, MCP, PIP, DIP,
tip; thumb = CMC, MCP, IP, tip), `toe(d)`, plus `V`, `side(p, s)`, `lerp`, `mid`, `SIDES`.
These landmarks are THE contract between regions: bones are built on them and muscles/vessels/nerves attach to them, so
use them (or points derived from them) for every attachment, course and joint. Derive extra local landmarks from them.

## Helpers
`js/rig/sdf.js` — signed distance fields → meshes (best for bones, cartilage, organs, glands, brain parts):
`sphere(c,r)`, `ellipsoid(c,[rx,ry,rz],rotEuler?)`, `cone(a,b,ra,rb,{sx,sz}?)` (capsule/round cone; optional flattened
cross-section), `chain(points, radii, k?)`, `box(c, half, cornerR, rot?)`, `plane(n, d)`, `smooth(k, ...fs)` (smooth union),
`union`, `subtract(a, b, k?)`, `intersect(a, b, k?)`, `offset(f, r)`, `shell(f, t)` (hollow), `warp(f, fn)`, and
`mesh(f, cell?)` / `polygonize(f, cell, bounds?)` (surface nets; watertight, smooth, gradient normals). Cell size: 0.7–1.2 mm
for small bones/ossicles/carpals, 1.5–2.5 mm for long bones and organs. Smooth unions make organic shapes: e.g. a femur =
smooth(0.006, head sphere, neck cone, trochanter ellipsoids, shaft cone, condyle ellipsoids) minus the intercondylar notch.
`js/rig/geo.js`:
- `sweep(points, { radius, flat, up, radial, segments, twist })` — smooth tube with elliptical, varying cross-section along a
  Catmull-Rom path. `radius`/`flat` are profiles: a number, `[[t, v], ...]`, or `t => v`. `belly(r, {t0, t1, tendon})` is a
  fusiform muscle profile (tendon → belly → tendon, closed ends). `up` orients the thin axis of a flattened sweep.
  `tube(points, r)` for nerves/vessels/ducts.
- `patch(ray, { inset, thick, nu, nv, taperU, taperV })` — a slab SHRINK-WRAPPED UNDER THE SKIN: the outer face sits
  `inset` m below the skin. `thick` is metres or `(u, v) => metres` (it tapers to 0 at the borders). `ray(u, v) => {o, d}`
  gives a point inside the body and an outward direction; u runs along the fibres (origin → insertion), v across.
  Ray fans: `around(a, b, th0, th1, {u0, u1})` (rays from the axis a→b; angles in degrees, 0 = anterior, 90 = lateral (left),
  180 = posterior, −90 = medial; th0/th1 may be functions of u, so a fan can converge onto a tendon), `radial(c, (u,v) =>
  [yaw, pitch])`, `towards(innerFn, outerFn)`. Example (see `js/parts/muscles-upper-limb.js`): the deltoid fan.
- `slab(surface(u,v) => Vector3, { thick, nu, nv, side })` — free-standing sheets: diaphragm, intercostals, mesentery,
  retinacula, interosseous membrane, pleura, dura.
- `lathe(a, b, profile, sx, sz)`, `ellipsoid(c, r, rot)`, `deform(geo, fn)`, `splitTriangles(geo, keyOf)`, `merge(geos)`,
  `mirror(geo)`.
`js/rig/body.js`: `bodySDF()` (the skin surface; negative inside), `skinHit(o, dir)`, `underSkin(p, inset)`,
`skinNormal(p)`, `depthBelowSkin(p)`.

## How the layers must fit together (the user's key requirement)
- Nothing may poke through the skin (the report lists offenders in `outsideSkin`). Subcutaneous bone (skull vault, nasal
  bones, mandible, clavicle, acromion, scapular spine, olecranon, ulnar border, iliac crest, sacrum, patella, tibial shaft,
  malleoli, metacarpal/metatarsal heads) should sit ~2–4 mm under the skin — check with `depthBelowSkin`.
- Muscles must COVER the body like an écorché: superficial muscles are `patch()`es at inset 0.003–0.006 whose outlines tile
  the surface with no big gaps; deeper muscles lie under them (larger inset, or `sweep()` between bony attachments) and on
  the bones. Tendons continue to their bony insertions. Aponeuroses/fascia fill the gaps that are fascia in reality
  (e.g. linea alba, thoracolumbar fascia, galea, IT band, palmar/plantar aponeurosis).
- Organs sit in their cavities, inside the rib cage / pelvis, not intersecting each other or the bones, and leave room for
  vessels and nerves. Hollow organs can be modelled solid.
- Vessels and nerves follow real courses between muscles and along bones (use the landmarks), branching where named
  branches exist, with sensible calibres (aorta ~12 mm radius; femoral artery ~4 mm; digital ~0.6 mm; sciatic ~5 mm;
  digital nerves ~0.5 mm).
- Budget: keep your whole part under ~300k triangles (bones and organs via `mesh()` at sensible cells; sweeps with
  radial 8–12). Avoid enormous polygonize grids (the mesher throws above ~22M nodes: split big shapes or use a coarser cell).

## Verification loop (do this repeatedly — screenshots are how you see your work)
Shell scripts (Git Bash) in `S="C:/Users/hashe/OneDrive/Documents/Personal Projects/Human Anatomy/tools"`; write screenshots to `O="C:/Users/hashe/AppData/Local/Temp/anatomy-shots"` (mkdir -p it first):
- Screenshot: `sh "$S/shot.sh" "$APP?<params>" "$O/<yourpart>-<n>.png" 1500,1026 30000` then Read the PNG.
  `APP=file:///C:/Users/hashe/OneDrive/Documents/Personal%20Projects/Human%20Anatomy/index.html`
- Report: `sh "$S/report.sh" "<params>"` prints JSON: `parts.<part>.{meshes,triangles,error}`, `missingMeshes.<part>` (leaf ids
  without a mesh), `meshesWithoutData` (names that match no id — fix the name), `outsideSkin`, `selfTestFails`, `errors`.
  (selfTestFails about `related`/`parent` ids are the data agents' business; ignore them.)
- Useful params: `parts=skin,<yourpart>,<deps>` (build only these modules — much faster), `only=<yourpart>` (hide
  everything else), `op=1:0` (skin opacity %; `op=1:25` to see it faintly), `layers=2,6`, `solo=6`, `peel=2:1`,
  `focus=<id>&side=L` (select and frame), `isolate=1`, `cam=ex,ey,ez,tx,ty,tz` (exact camera; e.g. front of the left
  forearm: `cam=0.45,1.0,0.55,0.27,0.98,0`), `view=front|back|left|right|top`, `clip=x:0.5&scope=body` (sagittal cut),
  `sex=F`. The panel covers the left ~290 px of the screenshot; aim cameras accordingly or zoom in.
- Other agents run screenshots too: run at most one headless Chrome at a time yourself.
- Before finishing: the report must show no `error` for your part, an empty (or justified) `missingMeshes.<part>`, no
  `meshesWithoutData` from your part, and nothing of yours in `outsideSkin`. Look at your region from the front, back,
  side and close up, with the neighbouring layers on (e.g. `layers=2,6` for muscles on bone) and judge it against an atlas:
  correct position, shape, proportions, attachments and relations. Fix what looks wrong.

Finish with a short summary: meshes built, any structures you could not model and why, landmark problems, triangle count.
