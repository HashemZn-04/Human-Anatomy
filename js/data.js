// Knowledge base: data/<part>.json files, one per body region, merged into DATA keyed by id.
// Each entry gets .part (its file) and .children (ids of entries naming it as parent).
import profiles from '../data/guidance/profiles.json' with { type: 'json' };
import additions from '../data/guidance/catalog.json' with { type: 'json' };
import references from '../data/guidance/references.json' with { type: 'json' };
import anatomy from '../data/guidance/anatomy.json' with { type: 'json' };
import views from '../data/views.json' with { type: 'json' };

// One file, and one inspector section, per body region.
export const PARTS = [
  'skin',
  'skeleton-skull', 'skeleton-axial', 'skeleton-upper-limb', 'skeleton-lower-limb',
  'muscles-head', 'muscles-neck', 'muscles-trunk', 'muscles-back', 'muscles-upper-limb', 'muscles-hand', 'muscles-hip-thigh', 'muscles-leg-foot',
  'organs-thorax', 'organs-abdomen', 'organs-pelvis', 'organs-head-neck',
  'vessels-head-thorax', 'vessels-abdomen-pelvis', 'vessels-limbs',
  'nervous-brain', 'nervous-cranial-autonomic', 'nervous-spinal-upper', 'nervous-spinal-lower',
];
export const DATA = {};
// Ready-made views of common problems: several structures, a faint setting and plain text.
export const topics = new Map(views.map(v => [v.id, v]));
export const topicSources = v => v.sources.map(key => references[key] ?? key);

export async function loadData() {
  const catalogue = fetch('models/catalog.json');
  const files = await Promise.all(PARTS.map(async part => {
    try {
      return [part, (await import(`../data/${part}.json`, { with: { type: 'json' } })).default];
    } catch (err) {
      console.error(`[anatomy] data/${part}.json failed to load:`, err);
      return [part, []];
    }
  }));
  for (const [part, list] of files) for (const d of list) {
    if (DATA[d.id]) console.warn(`[anatomy] duplicate id "${d.id}" in ${part} (also in ${DATA[d.id].part})`);
    DATA[d.id] = { ...d, part, children: [] };
  }
  const res = await catalogue;
  if (!res.ok) throw Error('Cannot load the atlas catalogue');
  for (const d of await res.json()) {
    if (DATA[d.id]) throw Error('Duplicate atlas entry '+d.id);
    DATA[d.id] = { ...d, ...additions[d.id], catalog:true, children:[] };
  }
  for (const d of Object.values(DATA)) if (d.parent && DATA[d.parent] && d.parent !== d.id) DATA[d.parent].children.push(d.id);
  return DATA;
}

export function ancestors(id) {
  const out = [];
  for (let p = DATA[id]?.parent; p && DATA[p] && !out.includes(p) && p !== id; p = DATA[p].parent) out.push(p);
  return out;
}
const descCache = new Map();
export function descendants(id) {
  if (!descCache.has(id)) {
    const out = new Set(), stack = [...(DATA[id]?.children ?? [])];
    while (stack.length) { const c = stack.pop(); if (!out.has(c)) { out.add(c); stack.push(...(DATA[c]?.children ?? [])); } }
    descCache.set(id, out);
  }
  return descCache.get(id);
}

// Group-only selections can have several tissues. Match the structure's
// region before inferring a type from the first visible descendant.
function profileKey(d, types) {
  const {id, part} = d;
  // Attachment surfaces can precede their muscle in a group's mesh list.
  const type = types.includes('muscle') ? 'muscle' : types[0];
  switch (part) {
    case 'skin': return 'skin';
    case 'skeleton-skull':
      if (/teeth|molar|canine|incisor/.test(id)) return 'tooth';
      if (/sinus|ethmoid|nasal/.test(id)) return 'sinus';
      if (/ossicle|malleus|incus|stapes/.test(id)) return 'hearing';
      if (/mandible|temporomandibular/.test(id)) return 'jaw';
      return 'skull';
    case 'skeleton-axial':
      return /rib|stern|costal|xiphoid|manubri/.test(id) ? 'rib' : 'spine';
    case 'skeleton-lower-limb':
      if (/meniscus/.test(id)) return 'knee';
      return /labrum|symphysis|cartilage|interpubic_disc/.test(id) ? 'cartilage' : 'bone';
    case 'skeleton-upper-limb': return 'bone';
    case 'vessels-limbs':
    case 'vessels-head-thorax':
    case 'vessels-abdomen-pelvis': {
      if (type === 'lymph' || /node|lymph|thoracic_duct/.test(id)) return 'lymph';
      const limb = part === 'vessels-limbs' && !/penis|pudendal/.test(id);
      if (type === 'vein' || /vein|vena_cava|venous/.test(id)) return limb ? 'vein' : 'veinCentral';
      if (limb) return 'artery';
      return part === 'vessels-head-thorax' && id !== 'abdominal_aorta' ? 'arterialChest' : 'arterialGut';
    }
    case 'organs-thorax':
      if (id === 'esophagus') return 'stomach';
      if (/thymus/.test(id)) return 'thymus';
      return /lung|pleura|bronch|trachea/.test(id) ? 'lungs' : 'heart';
    case 'organs-abdomen':
      if (id === 'suprarenal_gland') return 'adrenal';
      if (/renal_pelvis|ureter|kidney/.test(id)) return 'urinary';
      if (/liver|bile|hepatic|gallbladder|cystic_duct/.test(id)) return 'liver';
      return /stomach/.test(id) ? 'stomach' : 'gut';
    case 'organs-pelvis':
      if (/penis/.test(id)) return 'penile';
      return /testis|epididymis|deferens|seminal|ejaculatory/.test(id) ? 'male' : 'urinary';
    case 'organs-head-neck':
      if (/thyroid.*gland|thyroid_lobe|thyroid_isthmus|pyramidal_lobe/.test(id)) return 'thyroid';
      if (/cochlea|auditory_tube|tympanic|^vestibule$/.test(id)) return 'hearing';
      if (type === 'sense' || /eye|lens|retina|lacrimal|cornea|iris|vitreous|zonular|sclera|ciliary/.test(id)) return 'vision';
      if (id === 'pineal_gland') return 'brain';
      if (id === 'mucosa_of_nasal_cavity') return 'sinus';
      if (id === 'gingiva') return 'tooth';
      return type === 'larynx' || (/laryn|vocal/.test(id) && !/pharynx/.test(id)) ? 'voice' : 'swallow';
    case 'nervous-brain':
      if (id === 'cauda_equina') return 'root';
      return id === 'spinal_cord' || d.parent === 'spinal_cord' ? 'cord' : 'brain';
    case 'nervous-cranial-autonomic':
      if (/optic|oculomotor|abducens|trochlear/.test(id)) return 'vision';
      if (/vestibul|cochlear/.test(id)) return 'hearing';
      if (/laryngeal/.test(id)) return 'voice';
      if (/glossopharyngeal|hypoglossal/.test(id)) return 'swallow';
      if (type === 'autonomic' || /sympathetic|vagus/.test(id)) return 'autonomic';
      return 'nerve';
    case 'nervous-spinal-upper':
    case 'nervous-spinal-lower':
      if (type === 'root' || /spinal_ganglion|root_of_spinal_nerve/.test(id)) return 'root';
      if (/intercostal|subcostal/.test(id)) return 'intercostal';
      if (/brachial_plexus/.test(id)) return 'plexus';
      if (id === 'phrenic_nerve') return 'lungs';
      if (/sciatic|tibial|fibular|sural|saphenous|plantar|nerve_of_foot/.test(id)) return 'legNerve';
      return part === 'nervous-spinal-lower' ? 'pelvicNerve' : 'nerve';
    case 'muscles-head':
      if (/auricular/.test(id)) return 'face'; // before the eye's oblique muscles
      if (/rectus|tars|oblique|oculi|palpebra|orbit|eyeball|extraocular|tendinous_ring/.test(id)) return 'vision';
      if (/tympani|middle_ear|stapedius/.test(id)) return 'hearing';
      if (/mandibular|masseter|mastication|temporalis|pterygoid/.test(id)) return 'jaw';
      if (/tongue|pharyng|gloss|palat|uvula|arytenoid/.test(id)) return 'swallow';
      return 'face';
    case 'muscles-neck':
      if (/vocal|laryn|arytenoid|crico|epiglott/.test(id)) return 'voice';
      if (/hyoid|digastric|thyroidea/.test(id)) return 'swallow';
      return 'neck';
  }
  if (/pulley/.test(id)) return 'pulley';
  if (/bursa/.test(id)) return 'bursa';
  if (type === 'sheath' || /sheath/.test(id)) return 'sheath';
  if (/levator_ani|pubo_analis|coccygeus|anal_sphincter/.test(id)) return 'pelvic';
  if (type === 'abdominalSheet') return 'aponeurosis';
  if (type === 'tendon' || /tendon/.test(id)) return 'tendon';
  if (type === 'fascia' || /fascia/.test(id)) return 'fascia';
  if (type === 'aponeurosis' || /aponeurosis/.test(id)) return 'aponeurosis';
  const support = type === 'ligament' || /ligament|retinacul|articular_capsule|membrane|labrum/.test(id);
  switch (part) {
    case 'muscles-back':
      if (/trapezius|rhomboid|latissimus|levator_scapulae/.test(id)) return 'shoulder';
      if (/cervicis|capitis|colli/.test(id)) return 'neck';
      return support ? 'spine' : 'back';
    case 'muscles-hand': return support ? 'ligament' : 'hand';
    case 'muscles-upper-limb':
      if (support) return /humeral|clavicular|acromial|glenoid|scapula|conoid|trapezoid/.test(id) ? 'shoulderJoint' : 'ligament';
      return /carpi|digitor|pollic|indicis|digiti|pronator|supinator|forearm|palmaris/.test(id) ? 'forearm' : 'shoulder';
    case 'muscles-leg-foot':
      if (/fibular_head|superior_tibiofibular/.test(id)) return 'knee';
      if (/gastrocnemius|soleus|plantaris|triceps_surae|posterior_leg/.test(id)) return 'calf';
      return support ? 'ankle' : 'foot';
    case 'muscles-hip-thigh':
      if (/knee|patell|cruciate|menisc|collateral|popliteal|popliteofibular/.test(id)) return 'knee';
      return support ? 'ligament' : 'hip';
    case 'muscles-trunk':
      if (/pectoral|subclavius|serratus/.test(id)) return 'shoulder';
      return /costal|costae|costarum|rib|thoracis|diaphragm/.test(id) ? 'thorax' : 'core';
  }
  return Object.hasOwn(profiles, type) ? type : 'organ';
}

// Label a model feature by the specific job of that tissue. Keep a parent
// explanation separate from any recommendations for the smaller structure.
function feature(d, type, profile) {
  const { id, name } = d;
  if (id.endsWith('_tendon_surface')) {
    const parent = DATA[d.parent]?.name || 'a muscle';
    return type === 'abdominalSheet'
      ? 'The broad attachment of ' + parent + ' spreads tension across the abdominal wall.'
      : 'This tendinous attachment transmits force from ' + parent + ' to its anchoring tissue.';
  }
  if (id.startsWith('intercostal_nerve_')) {
    const n = Number(id.split('_').at(-1));
    return name + ' arises from T' + n + ' and runs in the chest wall.' +
      (n >= 7 ? ' It continues into the abdominal wall, supplying muscles and skin.' : '');
  }
  if (/posterior_root_of_spinal/.test(id)) return name + ' conveys sensory signals into the spinal cord.';
  if (/anterior_root_of_spinal/.test(id)) return name + ' carries outgoing signals from the spinal cord to the spinal nerve.';
  if (/spinal_ganglion/.test(id)) return name + ' contains the cell bodies of sensory neurons beside the spinal cord.';
  if (/node/.test(id) && type === 'lymph') return name + ' filters lymph from nearby drainage territories and brings immune cells into contact with foreign material.';
  if (/nucleus_pulposus/.test(id)) return name + ' is the gel-like core of this spinal disc. It distributes pressure as the spine bears weight.';
  if (/intervertebral_disc/.test(id)) return name + ' cushions adjacent vertebrae and permits small movements between them.';
  if (/costal_cartilage/.test(id)) return name + ' gives the front of the rib cage flexibility during a breath.';
  if (/external_intercostal_/.test(id)) return name + ' spans adjacent ribs to help raise the rib cage during inhalation.';
  if (/levator_costae_brevis_/.test(id)) return name + ' links a vertebra to the rib below and helps elevate that rib.';
  if (/bursa/.test(id)) return name + ' is a thin fluid-filled sac. It helps neighbouring tissues slide past each other with less friction.';
  if (/pulley/.test(id)) return name + ' keeps the flexor tendon close to the bone during gripping, limiting bowstringing.';
  if (/sheath/.test(id)) return name + ' surrounds a moving tendon and provides a lubricated surface for sliding.';
  if (/fascia|intermuscular_septum/.test(id)) return name + ' is a connective tissue plane that separates and supports neighbouring muscles.';
  if (/retinaculum/.test(id)) return name + ' holds moving tendons close to the joint as the limb changes position.';
  if (/capsule/.test(id)) return name + ' encloses the joint and helps guide its range of movement.';
  if (/ligament/.test(id)) return name + ' contributes passive support by limiting separation of its attachment points under tension.';
  if (/interosseous_foot/.test(id)) return name + ' lies between metatarsals and helps control toe position during stance.';
  if (/lumbrical_foot/.test(id)) return name + ' links a deep flexor tendon to the toe extensor mechanism, coordinating movement across toe joints.';
  if (profile === 'cord') {
    if (/corticospinal/.test(id)) return name + ' carries motor commands from the cerebral cortex towards spinal circuits.';
    if (/spinothalamic/.test(id)) return name + ' relays sensory information from the spinal cord towards the thalamus.';
    if (/spinocerebellar/.test(id)) return name + ' carries information about ongoing movement to the cerebellum for coordination.';
    if (/fasciculus_proprius/.test(id)) return name + ' connects nearby spinal levels to coordinate activity between segments.';
    if (/gracile_fasciculus|cuneate_fasciculus/.test(id)) return name + ' carries fine touch, vibration and position signals towards the brainstem.';
    if (/spinal_tract/.test(id)) return name + ' carries descending signals from the brainstem to spinal movement circuits.';
  }
  if (profile === 'brain') {
    if (/sulcus/.test(id)) return name + ' marks a fold in the cerebral cortex and helps locate neighbouring cortical regions.';
    if (/gyrus|gyri/.test(id)) return name + ' is a raised fold of cerebral cortex connected to wider brain networks.';
    if (id === 'internal_capsule') return name + ' carries fibres between the cerebral cortex, thalamus, brainstem and spinal cord.';
    if (/nucleus|nuclei/.test(id)) return name + ' groups nerve cell bodies that process and relay signals within the brain.';
    if (/ventricle|aqueduct/.test(id)) return name + ' is part of the system of spaces through which cerebrospinal fluid circulates.';
    if (/commissure/.test(id)) return name + ' contains fibres crossing the midline to connect the two sides of the brain.';
    if (d.parent === 'cerebellum') return name + ' is a cerebellar subdivision within circuits that help adjust movement and balance.';
  }
  if (/lobe_of_.*lung/.test(id)) return name + ' contains branching airways and air sacs that exchange gases with the blood.';
  if (/segment_of_liver/.test(id)) return name + ' is a territory of liver tissue defined by branches of its internal blood supply and bile ducts.';
  if (/taenia/.test(id)) return name + ' is a longitudinal band of smooth muscle along the colon that helps move its contents.';
  if (/segmental_bronchus|lobar_bronchus/.test(id)) return name + ' conducts air between a larger airway and a particular region of the lung.';
  if (/leaflet/.test(id)) return name + ' moves with pressure changes to help keep blood flowing in one direction through the heart.';
  if (/cutaneous|digital_branch/.test(id) && type === 'nerve') return name + ' conveys sensory information from the skin to a larger nerve pathway.';
  if (/muscular_branch/.test(id) && type === 'nerve') return name + ' carries signals between the parent nerve and muscles in its territory.';
  if (/brachial_plexus/.test(id)) return name + ' redistributes fibres between the cervical spinal nerves and the peripheral nerves of the upper limb.';
  if (type === 'nerve') return name + ' carries signals along a peripheral nerve pathway. Its fibre types depend on the structures it reaches.';
  if (type === 'artery') return name + ' is part of the arterial supply. Its branches carry blood towards smaller vessels in the tissues it serves.';
  if (type === 'vein') return name + ' collects blood and channels it into a larger venous drainage pathway.';
  return profiles[profile].summary;
}

// A short explanation: the written summary, or the first sentence of the anatomy.
function brief(d) {
  if (d.summary) return d.summary;
  const first = d.function?.split(/(?<=\.)\s+(?=[A-Z])/)[0];
  return first?.replaceAll('—', ', ') || '';
}

export function resolveGuidance(id, types = []) {
  if (!Object.hasOwn(DATA, id)) return null;
  const d = DATA[id], lineage = ancestors(id).map(key => DATA[key]).filter(Boolean);
  const key = profileKey(d, types), profile = profiles[key];
  const authored = brief(d);
  if (!profile) {
    console.warn('[anatomy] Missing guidance profile', key, id);
    return {
      summary: authored || d.name, context: 'Guidance unavailable for this selection.',
      tier: authored ? 'direct' : 'regional', inheritedFrom: null,
      training: [], maintenance: [], resolution: [], redFlags: [], sources: [],
    };
  }
  const parent = lineage.find(entry => brief(entry));
  const inheritedFrom = !authored && parent ? parent.id : null;
  const tier = authored ? 'direct' : inheritedFrom ? 'parent' : 'regional';
  const context = inheritedFrom ? 'Parent context · ' + parent.name :
    tier === 'regional' ? profile.label + ' · General guidance' : '';
  let summary = authored || feature(d, types[0], key);
  if (inheritedFrom && summary.length + brief(parent).length < 360) {
    summary += ' ' + brief(parent);
  }

  // Allow a muscle's exercise to inform its tendon, but keep recovery and
  // warning signs specific to tendons. Never pass advice between unlike organs.
  const fields = {}, sources = new Set(d.references ?? []);
  for (const field of ['training', 'maintenance', 'resolution', 'redFlags']) {
    const from = d[field] ? d : lineage.find(entry => entry[field] &&
      (profileKey(entry, []) === key || (field === 'training' && key === 'tendon' && id.endsWith('_tendon_surface'))));
    fields[field] = from?.[field] ?? profile[field];
    for (const ref of from?.references ?? []) sources.add(ref);
  }
  for (const ref of profile.references ?? []) sources.add(ref);
  // Chapters behind the anatomy text: the record's own, its group's, or only its region's.
  const chapter = [d, ...lineage].map(entry => anatomy.records[entry.id]).find(Boolean);
  const named = keys => [...keys].map(ref => references[ref]).filter(Boolean);
  return { summary, ...fields, tier, inheritedFrom, context, sources: named(sources),
    anatomySources: named(chapter ?? anatomy.regions[d.part] ?? []), regional: !chapter };
}
