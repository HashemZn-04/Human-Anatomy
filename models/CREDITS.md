# Model credits and licences

The adapted 3D layers, their geometry, embedded labels and schematic additions in Human Anatomy Explorer are shared under [Creative Commons Attribution-ShareAlike 4.0 International](https://creativecommons.org/licenses/by-sa/4.0/). Keep these credits and the licence with the models, identify further changes and share adaptations under the applicable ShareAlike terms. This notice applies to the models. Software licences are separate. The original contributors have not reviewed or endorsed this viewer.

## Atlas sources

[Z-Anatomy](https://github.com/Z-Anatomy/Models-of-human-anatomy/tree/4a317a3b751835be3f4dcbc5550d3b7cd2cb8e97) - The libre 3D atlas of anatomy - CC-BY-SA 4.0. Credit to Gauthier Kervyn, Marcin Zielinski and the project contributors. See the [original attributions](https://github.com/Z-Anatomy/Models-of-human-anatomy#attributions).

[BodyParts3D](https://lifesciencedb.jp/bp3d/) - The Database Center for Life Science - [CC-BY-SA 2.1 Japan](https://creativecommons.org/licenses/by-sa/2.1/jp/). © The Database Center for Life Science, DBCLS. Credit to Kousaku Okubo and contributors through Z-Anatomy.

[Live Anatomy Atlas by musi27](https://github.com/musi27/live-anatomy-atlas/tree/b1b1a6c8ee0d65a6cf433b65c65514725554f11a/public/models) supplied the body-rest and upper-limb-left layer exports. The adapted models are CC BY-SA 4.0. This edition includes revised tendons, organs, nerves and vessel paths and replacement kidney and ear models. See the [full credits and changes](https://github.com/musi27/live-anatomy-atlas/blob/b1b1a6c8ee0d65a6cf433b65c65514725554f11a/LICENSES/CREDITS.md) and [known model issues](https://github.com/musi27/live-anatomy-atlas/blob/b1b1a6c8ee0d65a6cf433b65c65514725554f11a/KNOWN_MODEL_ISSUES.md).

[242 lab human anatomy by Liyucheng1997](https://github.com/Liyucheng1997/242_lab-human-anatomy/tree/f81491d245a069fe49882a1770d5bb7342c120c7/public/models) supplied the Z-Anatomy skin and muscular GLBs under CC BY-SA 4.0. These supply the skin, additional fascia and coverings, shading and muscle fibre coordinates.

## Component credits

Cranial Nerves and Foramina, University of Dundee, Centre for Anatomy and Human Identification, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), via Z-Anatomy.

[Brain for Blender](https://brainder.org/research/brain-for-blender/), Anderson M. Winkler, Brainder. Cortical gyri, sulci and white matter via Z-Anatomy, originally [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/), adapted under CC BY-SA 4.0.

Kidneys from [BodyParts3D](https://lifesciencedb.jp/bp3d/), © The Database Center for Life Science, FJ3145 and FJ3147, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Live Anatomy Atlas positioned the kidneys and added renal pelves and vessels.

Inner ears, ossicles and eardrums from the OpenEar ZETA specimen, Sieber D., Erfurt P., John S. et al., [The OpenEar library of 3D models of the human temporal bone based on computed tomography and micro-slicing](https://doi.org/10.1038/sdata.2018.297), Scientific Data 6, 180297 (2019), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), adapted via Live Anatomy Atlas.

## Changes in this edition

The viewer places both exports in a common coordinate system. The build adjusts winding and normals, reflects the right ciliary body to replace a misplaced left object, transfers muscle shading, refines selected surfaces and separates attachment regions, heads and individual structures. It assigns sides and tissue labels, corrects three brain labels that did not match the position of their surfaces (now the subcentral gyrus, the internal capsule and the middle frontal sulcus), infers some levels by position and stores positions in steps of less than 0.03 mm. The viewer applies illustrative colours, strands and highlights. Very thin nerves are made up to 0.66 mm more prominent at whole-body viewing distances and keep their stored shape in close-ups. Dark bands across a nerve mark an estimated path. Surface markings and subdivisions are interpretive.

The nerves outside the skull, orbit and jaw are drawn again. The build takes the centre line of each source nerve, settles it against the surrounding muscle, bone and vessel and gives it a round, tapering shape. Thickness follows published averages where they exist and an estimate elsewhere. Four nerves did not match descriptions of their course and are drawn from published measurements or, for the shoulder nerve, written descriptions: the posterior antebrachial cutaneous nerve, the superior lateral brachial cutaneous nerve, the infrapatellar branch of the saphenous nerve and the sural communicating branch. Three nerve labels are corrected: the auriculotemporal nerve, the anterior cutaneous branches of the femoral nerve and the medial crural branches of the saphenous nerve. The result is a fitted illustration, not a record of a dissection.

Additional muscles, tendinous structures and nerve paths are schematic reconstructions based on atlas landmarks and anatomical descriptions. They are labelled in the inspector and can be switched off. The scheme does not represent measured courses, dimensions or insertion sites. Muscle and nerve comparisons show selected relationships, including partial supplies. They do not imply the presence of every terminal branch.

## Using the layers in other software

Each layer is a gzip-compressed GLB container that holds its meshes in a compact filtered form, marked `HAE_filtered_layer`. The form is described at the top of [atlas-format.js](../js/atlas-format.js), which also contains the decoder. Nothing is encrypted or locked. Run `node tools/atlas-export.mjs <folder>` to write every layer as an ordinary glTF 2.0 file with its names, tissue labels and source flags. The small files in `views/` hold selected structures from the same layers, for links that open on a phone. The licence and the credits above apply equally to them and to exported files.

## Reading and anatomical context

[Spinal nerves](https://www.ncbi.nlm.nih.gov/books/NBK542218/), [spinal cord anatomy](https://www.ncbi.nlm.nih.gov/books/NBK11160/), [levatores breves costarum](https://www.elsevier.com/resources/anatomy/muscular-system/muscles-of-thorax/levatores-breves-costarum/20611) and [abdominal wall nerves](https://www.ncbi.nlm.nih.gov/books/NBK556034/).

[Phrenic nerve](https://www.ncbi.nlm.nih.gov/books/NBK513325/), [cervical plexus](https://pmc.ncbi.nlm.nih.gov/articles/PMC9845551/), [brachial plexus](https://www.ncbi.nlm.nih.gov/books/NBK531473/) and [superior laryngeal nerve](https://pmc.ncbi.nlm.nih.gov/articles/PMC4316678/).

[Upper limb nerves](https://www.ncbi.nlm.nih.gov/books/NBK526056/), [median nerve](https://pmc.ncbi.nlm.nih.gov/articles/PMC10253229/), [inferior gluteal nerve](https://www.ncbi.nlm.nih.gov/books/NBK558966/) and [muscles of the foot](https://www.ncbi.nlm.nih.gov/books/NBK539705/).

Nerve thickness: ultrasound means for the [arm](https://pubmed.ncbi.nlm.nih.gov/33527596/) ([second study](https://pubmed.ncbi.nlm.nih.gov/33950986/)), the [leg](https://pubmed.ncbi.nlm.nih.gov/35777005/) ([second study](https://pubmed.ncbi.nlm.nih.gov/36583383/)), the [femoral and sciatic nerves](https://pmc.ncbi.nlm.nih.gov/articles/PMC7664720/) and the [neck roots and vagus](https://pubmed.ncbi.nlm.nih.gov/33838065/).

Nerve courses: [posterior antebrachial cutaneous nerve](https://pubmed.ncbi.nlm.nih.gov/31653469/), [sural communicating branch](https://pmc.ncbi.nlm.nih.gov/articles/PMC6960080/), [infrapatellar branch](https://pmc.ncbi.nlm.nih.gov/articles/PMC9593300/) and [superior lateral brachial cutaneous nerve](https://teachmeanatomy.info/encyclopaedia/s/superior-lateral-cutaneous-nerve-of-the-arm/).

## Software notices

[Three.js](../vendor/three.LICENSE), [three-mesh-bvh](../vendor/bvh.LICENSE), [Draco](../vendor/draco.LICENSE) and [meshoptimizer](../vendor/meshoptimizer.LICENSE). The interface is set in [IBM Plex Sans](../vendor/ibm-plex-sans.LICENSE), SIL Open Font License 1.1. These local copies retain their own licence notices.
