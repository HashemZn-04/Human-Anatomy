import { DATA, ancestors } from './data.js';

// Selected motor relationships from the anatomy notes and references in models/CREDITS.md. A link need not
// be the only innervation of a muscle or show the terminal twig entering it.
const motor={
  oculomotor_nerve:'superior_rectus inferior_rectus medial_rectus inferior_oblique levator_palpebrae_superioris',
  abducens_nerve:'lateral_rectus', trochlear_nerve:'superior_oblique',
  facial_nerve:'orbicularis_oculi orbicularis_oris buccinator zygomaticus_major zygomaticus_minor frontalis occipitalis mentalis platysma stylohyoid digastric_posterior_belly stapedius corrugator_supercilii depressor_anguli_oris depressor_labii_inferioris depressor_septi_nasi levator_anguli_oris levator_labii_superioris levator_labii_superioris_alaeque_nasi nasalis procerus risorius auricularis_anterior auricularis_superior auricularis_posterior temporoparietalis depressor_supercilii transversus_menti helicis_major helicis_minor tragicus antitragicus transverse_auricular_muscle oblique_auricular_muscle',
  anterior_division_of_mandibular_nerve:'temporalis masseter lateral_pterygoid',
  mandibular_nerve:'medial_pterygoid tensor_tympani tensor_veli_palatini',
  nerve_to_mylohyoid_muscle:'mylohyoid digastric_anterior_belly',
  glossopharyngeal_nerve:'stylopharyngeus',
  vagus_nerve:'levator_veli_palatini musculus_uvulae palatoglossus palatopharyngeus salpingopharyngeus superior_pharyngeal_constrictor middle_pharyngeal_constrictor inferior_pharyngeal_constrictor',
  hypoglossal_nerve:'genioglossus hyoglossus styloglossus superior_longitudinal_muscle_of_tongue inferior_longitudinal_muscle_of_tongue transverse_muscle_of_tongue vertical_muscle_of_tongue geniohyoid thyrohyoid chondroglossus',
  accessory_nerve:'trapezius sternocleidomastoid',
  recurrent_laryngeal_nerve:'posterior_cricoarytenoid lateral_cricoarytenoid thyroarytenoid vocalis transverse_arytenoid oblique_arytenoid aryepiglottic thyroepiglottic',
  external_branch_of_superior_laryngeal_nerve:'cricothyroid',
  ansa_cervicalis:'omohyoid sternohyoid sternothyroid',
  subclavian_nerve:'subclavius',
  subcostal_nerve:'pyramidalis rectus_abdominis transversus_abdominis external_oblique internal_oblique quadratus_lumborum serratus_posterior_inferior',
  ilioinguinal_nerve:'transversus_abdominis internal_oblique',
  iliohypogastric_nerve:'transversus_abdominis internal_oblique',
  phrenic_nerve:'diaphragm', long_thoracic_nerve:'serratus_anterior',
  greater_occipital_nerve:'semispinalis_capitis',
  suboccipital_nerve:'rectus_capitis_posterior_major rectus_capitis_posterior_minor obliquus_capitis_superior obliquus_capitis_inferior',
  dorsal_scapular_nerve:'rhomboid_major rhomboid_minor levator_scapulae',
  thoracodorsal_nerve:'latissimus_dorsi',
  axillary_nerve:'deltoid teres_minor', suprascapular_nerve:'supraspinatus infraspinatus',
  superior_subscapular_nerve:'subscapularis', inferior_subscapular_nerve:'subscapularis teres_major',
  lateral_pectoral_nerve:'pectoralis_major', medial_pectoral_nerve:'pectoralis_major pectoralis_minor',
  musculocutaneous_nerve:'biceps_brachii brachialis coracobrachialis',
  radial_nerve:'triceps_brachii anconeus brachioradialis brachialis extensor_carpi_radialis_longus articularis_cubiti',
  deep_branch_of_radial_nerve:'supinator extensor_carpi_radialis_brevis',
  posterior_interosseous_nerve:'extensor_digitorum extensor_digiti_minimi extensor_carpi_ulnaris abductor_pollicis_longus extensor_pollicis_brevis extensor_pollicis_longus extensor_indicis',
  median_nerve:'pronator_teres flexor_carpi_radialis palmaris_longus flexor_digitorum_superficialis first_lumbrical_hand second_lumbrical_hand',
  anterior_interosseous_nerve:'flexor_pollicis_longus pronator_quadratus flexor_digitorum_profundus',
  recurrent_branch_of_median_nerve:'abductor_pollicis_brevis opponens_pollicis superficial_head_of_flexor_pollicis_brevis',
  ulnar_nerve:'flexor_carpi_ulnaris flexor_digitorum_profundus',
  deep_branch_of_ulnar_nerve:'adductor_pollicis palmar_interossei dorsal_interossei_hand third_lumbrical_hand fourth_lumbrical_hand opponens_digiti_minimi abductor_digiti_minimi_hand flexor_digiti_minimi_brevis_hand deep_head_of_flexor_pollicis_brevis',
  superficial_branch_of_ulnar_nerve:'palmaris_brevis',
  superior_gluteal_nerve:'gluteus_medius gluteus_minimus tensor_fasciae_latae', inferior_gluteal_nerve:'gluteus_maximus',
  nerve_to_obturator_internus:'superior_gemellus obturator_internus', nerve_to_quadratus_femoris_muscle:'inferior_gemellus quadratus_femoris',
  nerve_to_piriformis_muscle:'piriformis',
  femoral_nerve:'iliacus sartorius rectus_femoris vastus_lateralis vastus_intermedius vastus_medialis pectineus articularis_genus',
  obturator_nerve:'adductor_longus adductor_brevis adductor_magnus gracilis obturator_externus adductor_minimus',
  sciatic_nerve:'biceps_femoris semimembranosus semitendinosus adductor_magnus',
  tibial_nerve:'gastrocnemius soleus plantaris popliteus tibialis_posterior flexor_digitorum_longus flexor_hallucis_longus',
  medial_plantar_nerve:'abductor_hallucis flexor_digitorum_brevis flexor_hallucis_brevis first_lumbrical_foot',
  lateral_plantar_nerve:'abductor_digiti_minimi_foot quadratus_plantae second_lumbrical_foot third_lumbrical_foot fourth_lumbrical_foot adductor_hallucis flexor_digiti_minimi_brevis_foot dorsal_interossei_foot plantar_interossei_foot opponens_digiti_minimi_muscle_of_foot',
  superficial_fibular_nerve:'fibularis_longus fibularis_brevis',
  deep_fibular_nerve:'tibialis_anterior extensor_hallucis_longus extensor_digitorum_longus fibularis_tertius extensor_digitorum_brevis extensor_hallucis_brevis',
  pudendal_nerve:'external_anal_sphincter levator_ani',
  intercostal_nerves:'internal_intercostal_muscles innermost_intercostal_muscles transversus_thoracis'
};
for(let i=1;i<=11;i++){
  const list=['external_intercostal_'+i];
  if(i>=2&&i<=5)list.push('serratus_posterior_superior');
  if(i>=7)list.push('rectus_abdominis','external_oblique','internal_oblique','transversus_abdominis');
  if(i>=9)list.push('serratus_posterior_inferior');
  motor['intercostal_nerve_'+i]=list.join(' ');
}
// Said beside a link that is partial or takes a shared route.
const notes={
  'hypoglossal_nerve geniohyoid':'C1 fibres that travel with this nerve',
  'hypoglossal_nerve thyrohyoid':'C1 fibres that travel with this nerve',
  'sciatic_nerve adductor_magnus':'Hamstring part, through the tibial division',
  'radial_nerve brachialis':'A small lateral part',
  'ulnar_nerve flexor_digitorum_profundus':'Inner part, to the ring and little fingers',
  'anterior_interosseous_nerve flexor_digitorum_profundus':'Outer part, to the index and middle fingers',
  'sciatic_nerve biceps_femoris':'Long head through the tibial division, short head through the common fibular division',
  'pudendal_nerve levator_ani':'Shared with direct branches of S3 and S4. They have no mesh here',
  'dorsal_scapular_nerve levator_scapulae':'Direct branches of C3 and C4 also supply it. They have no mesh here',
};
export const linkNote=(a,b)=>a==='vagus_nerve'||b==='vagus_nerve' ? 'Through the pharyngeal plexus' : notes[a+' '+b]??notes[b+' '+a];
export const connections=new Map();
for(const [nerve,list] of Object.entries(motor)){
  const muscles=list.split(' ');
  connections.set(nerve,muscles);
  for(const muscle of muscles){
    if(!connections.has(muscle))connections.set(muscle,[]);
    connections.get(muscle).push(nerve);
  }
}

// Spinal levels named in a muscle's own nerve supply: "Femoral nerve (L2-L4)" gives L2, L3 and L4.
const ORDER=Object.entries({C:8,T:12,L:5,S:5}).flatMap(([region,n])=>Array.from({length:n},(_,i)=>region+(i+1)));
export function rootLevels(id){
  const fact=[id,...ancestors(id)].map(k=>DATA[k]?.facts?.Innervation).find(Boolean)??'', found=new Set();
  for(const [,region,from,region2,to] of fact.matchAll(/\b([CTLS])(\d{1,2})(?:\s*[-–]\s*([CTLS])?(\d{1,2}))?/g)){
    const a=ORDER.indexOf(region+from), b=to?ORDER.indexOf((region2||region)+to):a;
    for(let i=a;a>=0&&i<=b;i++)found.add(ORDER[i]);
  }
  return ORDER.filter(l=>found.has(l));
}
// The levels that supply the limbs. The trunk's muscles are supplied by many levels in turn, so they have no page.
export const LEVELS=['C5','C6','C7','C8','T1','L2','L3','L4','L5','S1','S2'];
// The muscle whose route from the brain can be drawn: a limb muscle with a linked nerve and known levels.
export function routed(id){
  if(DATA[id]?.layer!==2)return null;
  const muscle=[id,...ancestors(id)].find(k=>connections.has(k));
  return muscle&&!/^(greater_occipital|pudendal)/.test(connections.get(muscle)[0])&&rootLevels(muscle).some(l=>LEVELS.includes(l))?muscle:null;
}
