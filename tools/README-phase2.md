# Human Anatomy Explorer

An interactive 3D human anatomy explorer that runs in the browser. It is one self-contained file, [index.html](index.html).

- **Phase 1** built a procedural, colour-coded mannequin with layer filtering, deep-zoom focus, raycast inspection and a knowledge base.
- **Phase 2** expanded the knowledge base to 95 structures, added cross-section clipping planes, and added a glTF adapter that loads real anatomical `.glb` models (for example Z-Anatomy) through the same interaction code.

> Educational reference only, not medical advice.

## Run it

Open `index.html` in a current Chromium, Firefox or Safari browser. A double-click works. There is no build step. It needs an internet connection the first time, because Three.js, its decoders and Tailwind load from CDNs.

You can also serve it:

```bash
python -m http.server 8000
```

Then open <http://localhost:8000>, or `http://localhost:8000/?model=models/body.glb` to load a model straight away.

## Features

| Area | What you get |
|---|---|
| **4-layer filtering** | Each layer has a visibility checkbox, a **Solo** button and a 0–100% opacity ("X-ray") slider. The layers are L1 Integumentary, L2 Musculoskeletal & Visceral, L3 Nervous, and L4 Skeletal. The counts show the structures present in the loaded model. |
| **Camera** | `OrbitControls` with damping. Drag to orbit, right-drag to pan, scroll to zoom. The minimum distance is 3 cm. |
| **Deep-zoom focus** | Clicking or searching a part tweens both the camera and the orbit target to frame it. The tween swings around the body rather than through it. It picks the least-occluded viewing direction, ghosts whatever still blocks the view to 8%, and keeps the near plane tied to the zoom distance. |
| **Reset / Isolate** | **Reset camera** (or `R`) flies home and clears ghosting. **Isolate selected** (or `I`) hides everything else; the same button then reads **Show all**. |
| **Picking** | Only meshes that are visible and at ≥ 35% opacity can be picked. Hidden, soloed-out, faded, ghosted and clipped-away geometry is click-through. Clicking a cut face picks the structure it belongs to. |
| **Structure groups** | A structure split across several meshes highlights, outlines, isolates and frames as one. Examples are the skin segments, or a model's "long head" and "short head" of biceps. |
| **Inspection drawer** | Name, Latin name, a `Layer N: System` badge, region and side. Sections: **Primary function**, **Activation & stimulation**, **Pathology & injury prevention** (injuries, warning signs, prevention & mobility), and **Related structures**. Each related chip flies to that structure. |
| **Cross-sections** | Sagittal, coronal or axial plane. A slider sweeps it across the head & brain or the whole body, and **Flip** keeps the other side. Cut faces are drawn solid. |
| **Model loading** | **Load .glb…**, drag and drop, or `?model=URL`. Draco and meshopt compression are supported. Mesh names are matched to the knowledge base automatically, and **Procedural rig** switches back. |
| **Search** | Matches names, Latin names, ids and lay aliases ("funny bone", "acl", "pfc"), with native `<datalist>` autocomplete. If the part's layer is hidden, search reveals it, and it tells you when a structure isn't in the loaded model. |
| **Responsive** | Below 1024 px the drawer becomes a bottom sheet, and below 768 px the panel starts collapsed. The 3D view is offset so the focused part sits in the area the HUD leaves uncovered. |

Keyboard shortcuts: `F` focuses the selection, `I` isolates it, `R` resets the camera, `Esc` clears the selection. Shortcuts are ignored while typing in search, and when Ctrl, Cmd or Alt is held.

## Cross-sections

Turn on **Cross-section**, or just pick a plane:

| Plane | Keeps | Camera looks from |
|---|---|---|
| Sagittal | right half | the left |
| Coronal | back | the front |
| Axial | lower part | above |

**Flip** keeps the other side. **Slice: head & brain** cuts only meshes in the top 15% of the model's height: scalp, skull, brain and the upper neck. **Whole body** cuts everything.

The brain is built to read well in section:

- a gyrified cortex split into four lobes per hemisphere;
- a cerebral white-matter core;
- deep grey matter: caudate, putamen, globus pallidus, nucleus accumbens, thalamus, hypothalamus and substantia nigra;
- the limbic structures and the lateral ventricles.

A midsagittal cut shows the cingulate gyrus arching over the corpus callosum, with the thalamus, brainstem and cerebellum below. A coronal cut shows the cortical ribbon around the white matter, the insula, and the basal ganglia beside the ventricles.

How it works: every in-scope material gets `clippingPlanes = [plane]`. Each clipped mesh gets a child "cap": the same geometry drawn flat with `BackSide`. Wherever the front surface is cut away you see the mesh's inside, so cut faces look solid without stencil passes.

The trade-off: structures lying wholly behind the plane stay visible through the cut. That gives a dissection-style view rather than a flat slice. Raycasts ignore hits on the cut-away side, and cap hits count as their mesh.

## Loading a real model (the glTF adapter)

```js
anatomy.loadModel('models/z-anatomy.glb');            // URL (CORS applies), or use the UI / drag-drop
anatomy.setModel(gltf.scene, 'my model', resolver);   // any Object3D, with an optional custom resolver
```

`loadModel` runs `GLTFLoader` (with Draco and meshopt decoders), then:

1. **`fitToFloor`** scales the model to 1.75 m tall (glTF is Y-up), puts the feet on y = 0 and centres it. A model in centimetres or offset in space comes out right.
2. **`setModel`** disposes the old model, clears selection, ghosts and isolation, and calls **`adoptModel`**.
3. **`adoptModel`** resolves every mesh to a knowledge-base entry. It tries the mesh's own name first, then each parent's name, because multi-primitive glTF meshes keep the name on a parent group. It uses the authored name, `userData.name`, since GLTFLoader strips `.` and spaces from `.name`.

Name resolution, in order:

| Rule | Examples |
|---|---|
| Naming convention `<id>[_L\|_R][_<n>]` | `biceps_brachii_R`, `skin_L_2`, `heart` |
| Exact English name, Latin name or id. Plural and words like "muscle", "bone", "nerve" are tolerated. | `Biceps brachii muscle.l`, `Musculus biceps brachii`, `Humerus.001` |
| Exact alias (whole name only) | `Achilles tendon`, `ACL` |
| Longest entry name contained as whole words | `Long head of biceps brachii.r`, `Superior lobe of right lung` |
| Side tokens | `.l`, `.r`, `_L`, `left`, `right`, `sinister`, `dexter` |

Two guards keep matching honest: `Median cubital vein` does **not** become the median nerve, and `Frontal bone` is **not** the frontal lobe.

When names carry no side, a structure with meshes on both sides of the midline is treated as bilateral and sided by position.

**Unmatched meshes** stay interactive. Their layer is guessed from the name: "nerve", "gyrus" and the like go to L3, "bone", "vertebra" and the like to L4, "skin" to L1, everything else to L2. The drawer says the part isn't in the knowledge base yet, and the console lists the unmatched names so you can map them:

```js
const ZA = { 'Musculus biceps brachii caput longum.l': 'biceps_brachii_L' };
anatomy.setModel(fitted, 'z-anatomy', n => anatomy.parseName(ZA[n] ?? '') || anatomy.resolveMeshName(n));
```

This was verified with a round trip. The procedural rig was exported with `GLTFExporter` under three naming styles ("Biceps Brachii.l", "Right Lung", "Musculus biceps brachii_R.003"), scaled to centimetres and offset. Reloaded through the adapter, 181 of 181 meshes mapped to all 95 structures with the correct sides.

## Architecture (inside `index.html`)

The module script is split into numbered sections:

1. **Config & data**: layers, thresholds, colours, and the inline JSON knowledge base `#anatomy-data`.
2. **Renderer / scene / camera**: ACES tone mapping, local clipping, `RoomEnvironment` image-based lighting, and an `EffectComposer` chain (`RenderPass → OutlinePass → OutputPass`) with 4× MSAA.
3. **Geometry helpers**:
   - `lathe()` builds smooth solids along a→b from a radius profile, with local Z kept anterior.
   - `drape()` and `wrapTorso()` shape flat muscles under the trunk surface.
   - `ellipsoid()`, `tube()`, `deform()` and `splitTriangles()` cover the rest.
4. **Procedural rig**: metres, feet at y = 0, facing +Z, anatomical right = −X. It has 180 meshes. The cerebrum is one gyrified ellipsoid split into lobes per hemisphere by triangle classification. The white-matter core and deep nuclei sit inside it.
5. **Model adapter**: `parseName`, `normalizeName`, `resolveByKnowledge`, `guessLayer`, `adoptModel`.
6. **View state**: `refresh()` turns layer, solo, isolation, ghost and clip state into per-mesh opacity, transparency, clipping, caps, visibility and the `pickables` list. `partsOf()` builds structure groups, and `paint()` applies the highlight.
7. **Camera**: `flyTo()`/`stepTween()` (quaternion slerp plus geometric distance), `fitDistance()` (fits the HUD-free area), and `focusOn()` (deep zoom).
8. **Selection & picking**: `castHits()` (clip-aware raycast, caps map to their meshes), `pick()`, `select()`, `toggleIsolate()`, `goTo()`, `freeRect()`, and pointer and keyboard input.
9. **UI**: layer rows, counts, the drawer (all data text is HTML-escaped), search, featured and related chips.
10. **Cross-section**: `updateClip()` (plane, frame helper, auto-view of the cut face) and the controls.
11. **glTF adapter**: `fitToFloor`, `setModel`, `loadModel`, file input, drag and drop, `?model=`.
12. **Loop & boot**: dynamic near plane, HUD-aware `setViewOffset`, selection pulse, and `selfTest()`.

`window.anatomy` exposes `DATA, LAYERS, state, clip, meshes, scene, camera, controls, adoptModel, setModel, loadModel, buildRig, parseName, resolveByKnowledge, resolveMeshName, updateClip, select, focusOn, goTo, refresh, selfTest`.

## Data schema

`#anatomy-data` is an object keyed by `id`:

```json
{
  "id": "biceps_brachii",
  "name": "Biceps Brachii",
  "latin": "Musculus biceps brachii",
  "layer": 2,
  "system": "Muscular System",
  "region": "Upper Arm",
  "aliases": ["bicep", "biceps"],
  "function": "Origin -> insertion, innervation (roots), actions...",
  "activation": ["Named exercise + cue", "..."],
  "pathology": {
    "injuries": ["Condition: mechanism", "..."],
    "warningSigns": ["Red flag + when to seek care", "..."],
    "prevention": ["Protocol with standard parameters", "..."]
  },
  "related": ["musculocutaneous_nerve", "distal_biceps_tendon", "radius"]
}
```

Each phase's data came from parallel expert-author agents, followed by an adversarial medical fact-check agent per group that rewrote every error it found. Phase 1 fixed over 100 points. Phase 2 fixed many more, for example:

- reward and "dopamine" claims recast as associations;
- concussion return-to-play aligned to the Amsterdam 2022 six-step strategy;
- SPARX exercise doses and thunderclap-headache red flags corrected;
- thirst moved to the lamina terminalis.

Another agent then added 3–6 `related` links to every entry. Every link was validated against the id list.

## Structures (95)

**L1 · Integumentary** (1)

| Structure | Scientific name | System | Region | Mesh id |
|---|---|---|---|---|
| Skin | *Cutis* | Integumentary System | Whole Body | `skin` |

**L2 · Musculoskeletal & Visceral** (46)

| Structure | Scientific name | System | Region | Mesh id |
|---|---|---|---|---|
| Deltoid | *Musculus deltoideus* | Muscular System | Shoulder | `deltoid` |
| Biceps Brachii | *Musculus biceps brachii* | Muscular System | Upper Arm | `biceps_brachii` |
| Brachialis | *Musculus brachialis* | Muscular System | Upper Arm | `brachialis` |
| Triceps Brachii | *Musculus triceps brachii* | Muscular System | Upper Arm | `triceps_brachii` |
| Brachioradialis | *Musculus brachioradialis* | Muscular System | Forearm | `brachioradialis` |
| Superficial Forearm Flexors | *Musculi flexores superficiales antebrachii* | Muscular System | Forearm | `forearm_flexors` |
| Forearm Extensors | *Musculi extensores antebrachii* | Muscular System | Forearm | `forearm_extensors` |
| Distal Biceps Tendon | *Tendo musculi bicipitis brachii et aponeurosis musculi bicipitis brachii* | Muscular System - Tendon | Elbow | `distal_biceps_tendon` |
| Ulnar Collateral Ligament of the Elbow | *Ligamentum collaterale ulnare (articulatio cubiti)* | Articular System - Ligament | Elbow | `ulnar_collateral_ligament` |
| Pectoralis Major | *Musculus pectoralis major* | Muscular System | Chest | `pectoralis_major` |
| Rectus Abdominis | *Musculus rectus abdominis* | Muscular System | Anterior Abdomen | `rectus_abdominis` |
| Trapezius | *Musculus trapezius* | Muscular System | Upper Back and Neck | `trapezius` |
| Latissimus Dorsi | *Musculus latissimus dorsi* | Muscular System | Mid and Lower Back | `latissimus_dorsi` |
| Gluteus Maximus | *Musculus gluteus maximus* | Muscular System | Buttock | `gluteus_maximus` |
| Quadriceps Femoris | *Musculus quadriceps femoris* | Muscular System | Anterior Thigh | `quadriceps_femoris` |
| Hamstrings | *Musculi ischiocrurales (musculus biceps femoris, musculus semitendinosus, musculus semimembranosus)* | Muscular System | Posterior Thigh | `hamstrings` |
| Gastrocnemius | *Musculus gastrocnemius* | Muscular System | Calf | `gastrocnemius` |
| Achilles Tendon | *Tendo calcaneus* | Muscular System - Tendon | Posterior Ankle | `calcaneal_tendon` |
| Heart | *Cor* | Cardiovascular System | Thorax (Mediastinum) | `heart` |
| Lungs | *Pulmones* | Respiratory System | Thorax (Pleural Cavities) | `lungs` |
| Liver | *Hepar* | Digestive System - Accessory Organ | Right Upper Abdomen | `liver` |
| Stomach | *Gaster* | Digestive System | Upper Abdomen (Epigastrium) | `stomach` |
| Kidneys | *Renes* | Urinary System | Retroperitoneum (Flank) | `kidneys` |
| Intestines | *Intestinum tenue et intestinum crassum* | Digestive System | Abdominopelvic Cavity | `intestines` |
| Pancreas | *Pancreas* | Digestive System - Accessory Organ / Endocrine | Upper Abdomen (Retroperitoneum) | `pancreas` |
| Spleen | *Splen (Lien)* | Lymphatic System | Left Upper Abdomen | `spleen` |
| Gallbladder | *Vesica biliaris (Vesica fellea)* | Digestive System - Biliary Tract | Right Upper Abdomen | `gallbladder` |
| Urinary Bladder | *Vesica urinaria* | Urinary System | Pelvis | `urinary_bladder` |
| Esophagus (Oesophagus) | *Oesophagus* | Digestive System | Neck, Thorax and Upper Abdomen | `esophagus` |
| Trachea | *Trachea* | Respiratory System | Neck and Upper Thorax | `trachea` |
| Aorta | *Aorta* | Cardiovascular System | Thorax and Abdomen | `aorta` |
| Thyroid Gland | *Glandula thyroidea* | Endocrine System | Anterior Neck | `thyroid_gland` |
| Sternocleidomastoid | *Musculus sternocleidomastoideus* | Muscular System | Anterolateral Neck | `sternocleidomastoid` |
| Serratus Anterior | *Musculus serratus anterior* | Muscular System | Lateral Chest Wall | `serratus_anterior` |
| External Oblique | *Musculus obliquus externus abdominis* | Muscular System | Lateral Abdominal Wall | `external_oblique` |
| Supraspinatus | *Musculus supraspinatus* | Muscular System - Rotator Cuff | Superior Shoulder | `supraspinatus` |
| Infraspinatus | *Musculus infraspinatus* | Muscular System - Rotator Cuff | Posterior Shoulder | `infraspinatus` |
| Diaphragm | *Diaphragma* | Muscular System - Respiratory Muscle | Thoracoabdominal Junction | `diaphragm` |
| Iliopsoas | *Musculus iliopsoas* | Muscular System | Lumbar Spine and Anterior Hip | `iliopsoas` |
| Gluteus Medius | *Musculus gluteus medius* | Muscular System | Lateral Hip | `gluteus_medius` |
| Hip Adductors | *Musculi adductores femoris* | Muscular System | Medial Thigh | `hip_adductors` |
| Tibialis Anterior | *Musculus tibialis anterior* | Muscular System | Anterior Lower Leg | `tibialis_anterior` |
| Soleus | *Musculus soleus* | Muscular System | Posterior Lower Leg | `soleus` |
| Anterior Cruciate Ligament | *Ligamentum cruciatum anterius* | Articular System - Ligament | Knee Joint | `anterior_cruciate_ligament` |
| Patellar Ligament | *Ligamentum patellae* | Articular System - Ligament | Anterior Knee | `patellar_ligament` |
| Plantar Fascia | *Aponeurosis plantaris* | Connective Tissue - Fascia | Sole of Foot | `plantar_fascia` |

**L3 · Nervous System** (33)

| Structure | Scientific name | System | Region | Mesh id |
|---|---|---|---|---|
| Spinal Cord | *Medulla spinalis* | Central Nervous System | Vertebral Canal | `spinal_cord` |
| Brachial Plexus | *Plexus brachialis* | Peripheral Nervous System | Neck and Axilla | `brachial_plexus` |
| Median Nerve | *Nervus medianus* | Peripheral Nervous System | Arm, Forearm and Hand | `median_nerve` |
| Ulnar Nerve | *Nervus ulnaris* | Peripheral Nervous System | Arm, Forearm and Hand | `ulnar_nerve` |
| Radial Nerve | *Nervus radialis* | Peripheral Nervous System | Arm, Forearm and Hand | `radial_nerve` |
| Sciatic Nerve | *Nervus ischiadicus* | Peripheral Nervous System | Buttock and Posterior Thigh | `sciatic_nerve` |
| Vagus Nerve | *Nervus vagus* | Peripheral Nervous System - Cranial Nerve X | Brainstem, Neck, Thorax and Abdomen | `vagus_nerve` |
| Frontal Lobe | *Lobus frontalis* | Central Nervous System - Cerebrum | Cranial Cavity - Anterior | `frontal_lobe` |
| Parietal Lobe | *Lobus parietalis* | Central Nervous System - Cerebrum | Cranial Cavity - Superior | `parietal_lobe` |
| Temporal Lobe | *Lobus temporalis* | Central Nervous System - Cerebrum | Middle Cranial Fossa | `temporal_lobe` |
| Occipital Lobe | *Lobus occipitalis* | Central Nervous System - Cerebrum | Cranial Cavity - Posterior | `occipital_lobe` |
| Cerebellum | *Cerebellum* | Central Nervous System - Hindbrain | Posterior Cranial Fossa | `cerebellum` |
| Brainstem | *Truncus encephali* | Central Nervous System - Brainstem | Posterior Cranial Fossa | `brainstem` |
| Corpus Callosum | *Corpus callosum* | Central Nervous System - Commissural White Matter | Cranial Cavity - Midline | `corpus_callosum` |
| Thalamus | *Thalamus* | Central Nervous System - Diencephalon | Cranial Cavity - Deep Central | `thalamus` |
| Hippocampus | *Hippocampus (formatio hippocampi)* | Central Nervous System - Limbic System | Medial Temporal Lobe | `hippocampus` |
| Amygdala | *Corpus amygdaloideum* | Central Nervous System - Limbic System | Medial Temporal Lobe | `amygdala` |
| Cerebral White Matter | *Substantia alba cerebri* | Central Nervous System - Cerebral White Matter | Deep Cerebrum | `cerebral_white_matter` |
| Hypothalamus | *Hypothalamus* | Central Nervous System - Diencephalon | Base of Brain (Diencephalon) | `hypothalamus` |
| Pituitary Gland | *Hypophysis (Glandula pituitaria)* | Endocrine System - Neuroendocrine | Skull Base (Sella Turcica) | `pituitary_gland` |
| Caudate Nucleus | *Nucleus caudatus* | Central Nervous System - Basal Ganglia | Deep Cerebrum (Basal Ganglia) | `caudate_nucleus` |
| Putamen | *Putamen* | Central Nervous System - Basal Ganglia | Deep Cerebrum (Basal Ganglia) | `putamen` |
| Globus Pallidus | *Globus pallidus lateralis et medialis* | Central Nervous System - Basal Ganglia | Deep Cerebrum (Basal Ganglia) | `globus_pallidus` |
| Nucleus Accumbens | *Nucleus accumbens* | Central Nervous System - Basal Ganglia (Ventral Striatum) | Ventral Forebrain (Ventral Striatum) | `nucleus_accumbens` |
| Substantia Nigra | *Substantia nigra (pars compacta et pars reticularis)* | Central Nervous System - Midbrain | Midbrain | `substantia_nigra` |
| Insula (Insular Cortex) | *Insula (Lobus insularis)* | Central Nervous System - Cerebrum | Deep Lateral Cerebrum | `insula` |
| Cingulate Gyrus | *Gyrus cinguli* | Central Nervous System - Limbic Cortex | Medial Cerebrum | `cingulate_gyrus` |
| Lateral Ventricles | *Ventriculi laterales* | Central Nervous System - Ventricular System | Deep Cerebrum (Ventricular System) | `lateral_ventricles` |
| Femoral Nerve | *Nervus femoralis* | Peripheral Nervous System | Anterior Thigh | `femoral_nerve` |
| Common Fibular Nerve | *Nervus fibularis communis (nervus peroneus communis)* | Peripheral Nervous System | Lateral Knee and Leg | `common_fibular_nerve` |
| Axillary Nerve | *Nervus axillaris* | Peripheral Nervous System | Shoulder | `axillary_nerve` |
| Musculocutaneous Nerve | *Nervus musculocutaneus* | Peripheral Nervous System | Upper Arm | `musculocutaneous_nerve` |
| Phrenic Nerve | *Nervus phrenicus* | Peripheral Nervous System | Neck and Thorax | `phrenic_nerve` |

**L4 · Skeletal** (15)

| Structure | Scientific name | System | Region | Mesh id |
|---|---|---|---|---|
| Skull | *Cranium* | Skeletal System - Axial | Head | `skull` |
| Vertebral Column | *Columna vertebralis* | Skeletal System - Axial | Spine | `vertebral_column` |
| Rib Cage | *Cavea thoracis* | Skeletal System - Axial | Thorax | `rib_cage` |
| Clavicle | *Clavicula* | Skeletal System - Appendicular | Shoulder Girdle | `clavicle` |
| Scapula | *Scapula* | Skeletal System - Appendicular | Shoulder Girdle | `scapula` |
| Humerus | *Humerus* | Skeletal System - Appendicular | Upper Arm | `humerus` |
| Radius | *Radius* | Skeletal System - Appendicular | Forearm | `radius` |
| Ulna | *Ulna* | Skeletal System - Appendicular | Forearm | `ulna` |
| Bones of the Hand | *Ossa manus* | Skeletal System - Appendicular | Hand and Wrist | `hand_bones` |
| Pelvis | *Cingulum pelvicum* | Skeletal System - Appendicular | Pelvis | `pelvis` |
| Femur | *Femur (Os femoris)* | Skeletal System - Appendicular | Thigh | `femur` |
| Tibia | *Tibia* | Skeletal System - Appendicular | Lower Leg | `tibia` |
| Fibula | *Fibula* | Skeletal System - Appendicular | Lower Leg | `fibula` |
| Bones of the Foot | *Ossa pedis* | Skeletal System - Appendicular | Foot and Ankle | `foot_bones` |
| Patella | *Patella* | Skeletal System - Appendicular (Sesamoid Bone) | Anterior Knee | `patella` |

## Self-test

`selfTest()` runs on every load. It logs `[anatomy self-test] ok: 95 entries, 180 meshes (procedural rig)`, or an error listing what broke. It checks:

- every entry is complete and its `related` ids exist;
- every entry has a mesh in the procedural rig, and every mesh has data or a label;
- `parseName` handles sides, indexes and unknown names;
- `resolveByKnowledge` maps seven real-world name styles and rejects the two false-positive traps;
- `guessLayer` is correct;
- hidden and faded layers are never pickable;
- hits on the cut-away side of a clip plane are ignored.

## Simplifications and known limits

- **Geometry:** the placeholder geometry is approximate. An automated check confirmed that no muscle, bone, organ or nerve pokes through the skin by more than a stray vertex.
- **Cross-sections:** cut faces use back-face caps, not stencils, so structures behind the plane show through the cut. The outline shows a selection's full unclipped silhouette.
- **Model scale:** `fitToFloor` assumes a full standing body; a lone organ or brain is scaled to 1.75 m. Multi-material meshes keep their first material. Self-contained `.glb` works from disk; a `.gltf` with external buffers needs to be served (`?model=`).
- **Styling:** the Tailwind Play CDN logs a "not for production" warning. Swap it for a compiled stylesheet when this gets a build step.

## Phase 2 review fixes

An adversarial review of Phase 1 (3 reviewers, each finding checked by a skeptic) confirmed 13 issues. All are fixed:

- **Input**
  - Keyboard shortcuts no longer stop working after using a layer control, and Ctrl/Cmd/Alt combinations no longer trigger them.
  - Right-clicks and two-finger pinches no longer select.
  - Search no longer jumps while you type an exact name such as "Ulna" on the way to "Ulnar nerve".
- **Selection and camera**
  - Selection, isolation and framing now work per structure, not per mesh.
  - Hiding a selected part's layer deselects it.
  - Deep zoom no longer zooms out on tablet widths.
  - Focus distance can't become infinite or NaN.
- **Accessibility and layout**
  - The closed drawer is hidden from focus and screen readers.
  - The outline colour is consistent.
  - The panel height respects mobile browser toolbars.
  - A touch hover no longer sticks.
- **Self-test:** it no longer reports false failures while a layer is soloed or a part isolated.
