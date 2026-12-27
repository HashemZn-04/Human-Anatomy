// A deterministic crosswalk. Use the original names before glTF sanitises suffixes and numbers.
const ids={
  atlas_c1:'vertebra_c1', axis_c2:'vertebra_c2', body_of_sternum:'sternal_body', manubrium_of_sternum:'manubrium',
  inferior_nasal_concha_bone:'inferior_nasal_concha', sesamoid_bones_of_foot:'hallux_sesamoids',
  articular_disc_of_temporomandibular_joint:'temporomandibular_disc',
  articular_capsule_of_temporomandibular_joint:'temporomandibular_joint_capsule',
  arytenoid_cartilage:'arytenoid_cartilages', corniculate_cartilage:'corniculate_cartilages',
  intermediate_tendon_of_digastric_muscle:'digastric_intermediate_tendon',
  anterior_belly_of_digastric_muscle:'digastric_anterior_belly', posterior_belly_of_digastric_muscle:'digastric_posterior_belly',
  bucinator:'buccinator', levator_nasolabialis:'levator_labii_superioris_alaeque_nasi',
  superficial_layer_of_temporal_fascia:'temporal_fascia', epicranial_aponeurosis:'galea_aponeurotica',
  trochlea_of_superior_oblique_muscle:'trochlea_of_superior_oblique', suspensory_ligament_of_eyeball:'suspensory_ligament_of_eyeball',
  scalenus_medius:'middle_scalene',scalenus_anterior:'anterior_scalene',scalenus_posterior:'posterior_scalene',
  superficial_investing_cervical_fascia:'investing_cervical_fascia',
  rectus_anterior_capitis:'rectus_capitis_anterior', rectus_lateralis_capitis:'rectus_capitis_lateralis',
  rectus_posterior_major_capitis:'rectus_capitis_posterior_major',rectus_posterior_minor_capitis:'rectus_capitis_posterior_minor',
  obliquus_inferior_capitis:'obliquus_capitis_inferior', obliquus_superior_capitis:'obliquus_capitis_superior',
  posterior_crico_arytenoid:'posterior_cricoarytenoid',lateral_crico_arytenoid:'lateral_cricoarytenoid',
  external_part_of_thyro_arytenoid_muscle:'thyroarytenoid', ary_epiglottic_part_of_oblique_arytenoid_muscle:'aryepiglottic',
  thyro_epiglottic_part_of_thyro_arytenoid_muscle:'thyroepiglottic',
  external_abdominal_oblique:'external_oblique',internal_abdominal_oblique:'internal_oblique',
  abductor_digiti_minimi_of_hand:'abductor_digiti_minimi_hand', flexor_digiti_minimi_of_hand:'flexor_digiti_minimi_brevis_hand',
  opponens_digiti_minimi_muscle_of_hand:'opponens_digiti_minimi',
  abductor_digiti_minimi_of_foot:'abductor_digiti_minimi_foot', flexor_digiti_minimi_of_foot:'flexor_digiti_minimi_brevis_foot',
  plantar_aponeurosis:'plantar_fascia',fibular_collateral_ligament:'lateral_collateral_ligament',
  radial_collateral_ligament_of_wrist_joint:'radial_collateral_ligament_wrist',ulnar_collateral_ligament_of_wrist_joint:'ulnar_collateral_ligament_wrist',
  palmar_radio_ulnar_ligament:'palmar_radioulnar_ligament',dorsal_radio_ulnar_ligament:'dorsal_radioulnar_ligament',
  articular_disc_of_distal_radio_ulnar_joint:'tfcc_articular_disc',scapholunate_interosseous_ligament:'scapholunate_ligament',
  lunotriquetral_interosseous_ligament:'lunotriquetral_ligament',scaphotrapeziotrapezoidal_ligament:'scaphotrapeziotrapezoid_ligament',
  oesophagus:'esophagus',kidney:'kidneys',urethra:'male_urethra',vocal_fold:'vocal_folds',vestibular_fold:'vestibular_folds',
  amygdaloid_body:'amygdala', white_matter_of_telencephalon:'cerebral_white_matter', lateral_ventricle:'lateral_ventricles',
  ilio_inguinal_nerve:'ilioinguinal_nerve',
  anterior_interosseous_nerve_of_forearm:'anterior_interosseous_nerve',posterior_interosseous_nerve_of_forearm:'posterior_interosseous_nerve',
};
const titles={
  // Three source names do not match where their surfaces lie. The first sits on the outer surface below the
  // central sulcus, the second between the thalamus and the putamen, and the third inside the middle frontal gyrus.
  'Insula (Subcentral gyrus and ant. and post. sulci*)':'Subcentral gyrus','Lentiform nucleus':'Internal capsule','Paracentral sulcus':'Middle frontal sulcus',
  // This nerve turns behind the neck of the jaw and climbs the temple beside the superficial temporal artery.
  'Meningeal branch of maxillary nerve':'Auriculotemporal nerve',
  '????????':'Unidentified thoracic vein','?x':'Unidentified nasal artery','Bucinator':'Buccinator',
  'Lat_Fis-ant-Horizont':'Anterior horizontal ramus of lateral sulcus','Lat_Fis-ant-Vertical':'Anterior ascending ramus of lateral sulcus',
  'Lat_Fis-post':'Posterior ramus of lateral sulcus','Sulcus interm_prim-Jensen':'Intermediate sulcus of Jensen',
  'Ciliary body-curve':'Ciliary body',"Central canal'":'Central canal of medulla',
  'Ascending part of trapezius muscle':'Upper trapezius (descending fibres)',
  'Descending part of trapezius muscle':'Lower trapezius (ascending fibres)',
  'Transverse part of trapezius muscle':'Middle trapezius (transverse fibres)',
};
const ordinals='first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth'.split(' ');
const key=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'');
export function identify(e, data) {
  let name=titles[e.baseName]||e.baseName.trim().replace(/^\((.*)\)$/,'$1').replace(/\*/g,'').replace(/\s+/g,' ');
  let k=key(name.replace(/ nerve \([IVX]+\)$/,' nerve'));
  if(e.layer==='muscles' && !e.source && k!=='trochlea_of_superior_oblique_muscle')k=k.replace(/^(\w+)_colli_muscle$/,(_,m)=>m==='longus'?'longus_colli':m+'_cervicis')
    .replace(/^(long|short|medial|lateral)_head_of_((?:bi|tri)ceps_(?:brachii|femoris))$/,'$2_$1_head');
  if(e.layer==='bones'){
    k=k.replace(/^([a-z]+)_rib$/,(_,n)=>'rib_'+(ordinals.indexOf(n)+1))
      .replace(/^(\w+)_(metacarpal|metatarsal)_bone$/,(_,n,b)=>b+'_'+(ordinals.indexOf(n)+1))
      .replace(/^(\w+)_phalanx_of_(\w+)_finger_of_(hand|foot)$/,(_,level,n,limb)=>limb+'_'+level+'_phalanx_'+(ordinals.indexOf(n)+1));
    name=name.replace(/finger of foot/,'toe').replace(/finger of hand/,'digit of hand');
  }
  if(e.number){
    const n=ordinals[e.number-1],foot=/foot|plantar/.test(k), suffix=foot?'foot':'hand';
    if(k==='sesamoid_bones_of_foot')return {id:e.number===1?'tibial_sesamoid':'fibular_sesamoid',name};
    if(k==='levatores_breves_costarum')return {id:'levator_costae_brevis_'+e.number,name:'Levator costae brevis · rib '+e.number};
    if(/root_of_spinal_nerve|spinal_ganglion/.test(k)){
      // The top pair lies between C1 and C2. The eighth pair joins the first intercostal
      // nerves, then eleven pairs to T12 and two lumbar levels before the cauda equina.
      const i=e.number, level=i<=7?'C'+(i+1):i<=19?'T'+(i-7):'L'+(i-19);
      const label=k==='spinal_ganglion'?'dorsal root ganglion':k.startsWith('anterior')?'anterior root':'posterior root';
      return {id:k+'_'+level.toLowerCase(),name:level+' '+label};
    }
    if(/interossei|lumbrical/.test(k)){
      const kind=k.startsWith('lumbrical')?'lumbrical':k.split('_')[0]+'_interosseous';
      name=n[0].toUpperCase()+n.slice(1)+' '+kind.replace('_',' ')+' of '+suffix;
      k=n+'_'+kind+(kind==='palmar_interosseous'?'':'_'+suffix);
    }else{
      k=(e.layer==='muscles'?'external_intercostal_':'intercostal_nerve_')+e.number;
      name=(e.layer==='muscles'?'External intercostal muscle ':'Intercostal nerve ')+e.number;
    }
  }
  const short=k.replace(/_(bone|muscle)$/,'');
  const id=e.source==='schematic'?k:ids[k]||ids[short]||(data.has(short)||e.layer==='muscles'?short:k);
  if(e.zone!=='body'&&e.zone!=='attachment')return {id:e.zone,name:e.zone.replaceAll('_',' ')};
  return {id,name:name.replace(/ muscle$/,'')};
}

export function tissueOf(e,id){
  if(e.zone==='attachment'&&['external_oblique','internal_oblique','transversus_abdominis'].includes(id))return 'abdominalSheet';
  if(id==='bicipital_aponeurosis')return 'aponeurosis';
  if(id==='pes_anserinus'||id==='proximal_hamstring_tendon'||id==='common_flexor_tendon'||e.zone==='attachment'||/^(calcaneal_tendon|quadriceps_tendon|tendon_of_extensor_digitorum_longus|distal_biceps_tendon|triceps_tendon|omohyoid_intermediate_tendon|digastric_intermediate_tendon|common_tendinous_ring|tendinous_arch_of_levator_ani)$/.test(id))return 'tendon';
  if(/^(thyroid_cartilage|arytenoid_cartilages|cricoid_cartilage|corniculate_cartilages|conus_elasticus|quadrangular_membrane)$/.test(id))return 'larynx';
  if(/^(intervertebral_disc_|nucleus_pulposus_|medial_meniscus|lateral_meniscus|triradiate_cartilage|acetabular_labrum|interpubic_disc|temporomandibular_disc|sacrococcygeal_symphysis|pubic_symphysis)/.test(id))return 'cartilage';
  if(/leaflet|^spleen$|lobe_of_thymus|tonsil$|pharyngeal_tonsil/.test(id)&&!id.includes('cerebellum'))return 'organ';
  if(id==='circumflex_artery_of_heart')return 'artery';
  if(id==='suspensory_ligament_of_eyeball')return 'ligament';
  if(/hypophysis$/.test(id))return 'brain';
  if(e.layer==='nerves'){
    if(/lacrimal|cochlea$|tympanic_membrane|auditory_tube|^vestibule$|^(ciliary_body|cornea|lens|retina|iris|vitreous_body|sclera|zonular_fibres)$|eyeball/.test(id))return 'sense';
    if(/sympathetic/.test(id))return 'autonomic';
    if(/spinal_nerve|spinal_ganglion|cauda_equina/.test(id))return 'root';
    if(/nerve|chorda_tympani|brachial_plexus|ansa_cervicalis/.test(id)&&!/nucleus|nuclei/.test(id))return 'nerve';
    if(/spinal_cord|spinal_dura|^central_canal$|^intermedio|proprius|spinal_reticular_process|intermediate_substance|^(gracile|cuneate)_fasciculus|spinal_tract|spinocerebellar|spinothalamic|spinotectal|posterolateral_tract/.test(id))return 'cord';
    return 'brain';
  }
  if(e.layer==='bones')return /cartilage/.test(id)?'cartilage':/molar|canine|incisor/.test(id)?'tooth':'bone';
  if(['ligaments','muscles','coverings'].includes(e.layer)){
    if(/bursa|sheath|synovial/.test(id))return 'sheath';
    if(/aponeurosis|^plantar_fascia$|^galea_|linea_alba|iliotibial_tract/.test(id))return 'aponeurosis';
    if(/fascia(?!e_latae)|intermuscular_septum/.test(id))return 'fascia';
    if(e.layer!=='muscles'||/tarsus|trochlea_of_|iliopectineal_arch|ligament/.test(id))return 'ligament';
    return 'muscle';
  }
  return {arteries:'artery',veins:'vein',lymphatics:'lymph',skin:'skin',organs:'organ'}[e.layer];
}
export const layerOf={
  skin:1, abdominalSheet:2, muscle:2, tendon:2, aponeurosis:2, fascia:2, ligament:2, sheath:2,
  organ:3,sense:3,larynx:3, artery:4, vein:4, lymph:4,
  brain:5,cord:5,root:5,nerve:5,autonomic:5,bone:6,cartilage:6,tooth:6
};

export const groups={
  posterior_forearm_compartment:['Posterior compartment of forearm','muscles-upper-limb','upper_limb_muscles'],
  upper_limb_ligaments:['Ligaments of upper limb','muscles-upper-limb'],
  elbow_ligaments:['Elbow ligaments','muscles-upper-limb','upper_limb_ligaments'],
  fascia_of_leg_and_foot:['Fascia of leg and foot','muscles-leg-foot'],
  tracheobronchial_tree:['Tracheobronchial tree','organs-thorax'],
  external_intercostal:['External intercostals','muscles-trunk'],
  intercostal_nerves:['Intercostal nerves','nervous-spinal-upper'],
  thoracolumbar_fascia:['Thoracolumbar fascia','muscles-back'],
  intrinsic_foot_muscles:['Intrinsic foot muscles','muscles-leg-foot'],
  lumbricals_foot:['Lumbricals of foot','muscles-leg-foot','intrinsic_foot_muscles'],
  dorsal_interossei_foot:['Dorsal interossei of foot','muscles-leg-foot','intrinsic_foot_muscles'],
  plantar_interossei_foot:['Plantar interossei of foot','muscles-leg-foot','intrinsic_foot_muscles'],
  flexor_hallucis_brevis:['Flexor hallucis brevis','muscles-leg-foot','intrinsic_foot_muscles'],
  adductor_hallucis:['Adductor hallucis','muscles-leg-foot','intrinsic_foot_muscles'],
  extensor_carpi_ulnaris:['Extensor carpi ulnaris','muscles-upper-limb','forearm_extensors'],
  levator_ani:['Levator ani','muscles-trunk'],
  eye:['Eye','organs-head-neck'],
  pharynx:['Pharynx','organs-head-neck'],
  thymus:['Thymus','organs-thorax'],
  inferior_vena_cava:['Inferior vena cava','vessels-abdomen-pelvis'],
  brain:['Brain and surrounding structures','nervous-brain'],
  levatores_breves_costarum:['Levatores breves costarum','muscles-trunk'],
  anterior_root_of_spinal_nerve:['Anterior spinal nerve roots','nervous-spinal-upper','spinal_nerves'],
  posterior_root_of_spinal_nerve:['Posterior spinal nerve roots','nervous-spinal-upper','spinal_nerves'],
  spinal_ganglion:['Dorsal root ganglia','nervous-spinal-upper','spinal_nerves'],
  mandibular_nerve:['Mandibular nerve (V3) and divisions','nervous-cranial-autonomic','trigeminal_nerve'],
  spinal_nerves:['Spinal nerve roots and ganglia','nervous-spinal-upper'],
  cervical_plexus:['Cervical plexus','nervous-spinal-upper'],
  cranial_nerves:['Cranial nerves','nervous-cranial-autonomic'],
  lumbosacral_plexus:['Lumbosacral plexus and branches','nervous-spinal-lower'],
  lumbar_plexus:['Lumbar plexus and branches','nervous-spinal-lower','lumbosacral_plexus'],
  sacral_plexus:['Sacral plexus and branches','nervous-spinal-lower','lumbosacral_plexus'],
};
const parents=[
  [/^levator_costae_brevis_/,'levatores_breves_costarum'],
  [/^(?:anterior_root_of_spinal_nerve|posterior_root_of_spinal_nerve|spinal_ganglion)_[ctl]\d+$/,id=>id.replace(/_[ctl]\d+$/,'')],
  [/division_of_mandibular_nerve|^(inferior_alveolar|lingual|mental|buccal|auriculotemporal)_nerve$/,'mandibular_nerve'],
  [/^nerve_to_mylohyoid_muscle$/,'inferior_alveolar_nerve'],
  [/part_of_deltoid|head_of_deltoid/,'deltoid'],[/part_of_pectoralis_major|head_of_pectoralis_major/,'pectoralis_major'],
  [/^(upper|middle|lower)_trapezius/,'trapezius'],[/part_of_masseter/,'masseter'],[/head_of_lateral_pterygoid/,'lateral_pterygoid'],
  [/part_of_orbicularis_oculi/,'orbicularis_oculi'],[/part_of_cricothyroid/,'cricothyroid'],
  [/head_of_gastrocnemius/,'gastrocnemius'],[/part_of_tibial_collateral_ligament/,'medial_collateral_ligament'],
  [/part_of_iliofemoral_ligament/,'iliofemoral_ligament'], [/layer_of_thoracolumbar_fascia/,'thoracolumbar_fascia'],
  [/^external_intercostal_\d/,'external_intercostal'],[/^intercostal_nerve_\d/,'intercostal_nerves'],
  [/^(extensor_(digitorum|digiti_minimi|carpi_radialis_longus|carpi_radialis_brevis|pollicis_longus|pollicis_brevis|indicis)|abductor_pollicis_longus)$/,'forearm_extensors'],
  [/^supinator$/,'posterior_forearm_compartment'], [/^anconeus$/,'posterior_arm_compartment'],
  [/lumbrical_foot$/,'lumbricals_foot'], [/dorsal_interosseous_foot$/,'dorsal_interossei_foot'],[/plantar_interosseous_foot$/,'plantar_interossei_foot'],
  [/^(abductor_hallucis|abductor_digiti_minimi_foot|flexor_digiti_minimi_brevis_foot|flexor_digitorum_brevis|extensor_digitorum_brevis|extensor_hallucis_brevis|quadratus_plantae|opponens_digiti_minimi_muscle_of_foot)$/,'intrinsic_foot_muscles'],
  [/^(pubo_analis|iliococcygeus|pubococcygeus)$/,'levator_ani'],[/^tendon_of_extensor_digitorum_longus$/,'extensor_digitorum_longus'],
  [/^nucleus_pulposus_/ ,id=>id.replace('nucleus_pulposus','intervertebral_disc')],
  [/^intervertebral_disc_/,id=>({c:'cervical',t:'thoracic',l:'lumbar'})[id.split('_')[2][0]]+'_intervertebral_discs'],
  [/^costal_cartilage_of/,'costal_cartilages'], [/^(upper|lower)_.*incisor$/,id=>id.split('_')[0]+'_incisors'],
  [/^(upper|lower)_canine$/,id=>id+'s'],[/^(upper|lower)_.*molar/,id=>id.split('_')[0]+(id.includes('premolar')?'_premolars':'_molars')],
  [/^(ascending_aorta|aortic_arch|thoracic_aorta|abdominal_aorta)$/,'aorta'],[/^inferior_vena_cava_/,'inferior_vena_cava'],
  [/lobe_of_(right|left)_lung/,'lungs'],[/lobe_of_thymus/,'thymus'], [/bronchus(?!_of_heart)/,'tracheobronchial_tree'],
  [/segment_of_liver/,'liver'],[/^(duodenum|jejunum|ileum|caecum|vermiform_appendix|.*_colon|rectum|anal_canal)$/,'intestines'],
  [/^(oropharynx|nasopharynx|laryngopharynx)$/,'pharynx'],[/leaflet_of_right_atrioventricular/,'tricuspid_valve'],
  [/leaflet_of_left_atrioventricular/,'mitral_valve'],[/leaflet_of_pulmonary/,'pulmonary_valve'],[/coronary_leaflet/,'aortic_valve'],
  [/papillary_muscle_of/,'papillary_muscles'],[/^.*hypophysis$/,'pituitary_gland'],
  [/^(ciliary_body|cornea|lens|retina|iris|vitreous_body|sclera|zonular_fibres)$|eyeball/,'eye'],
  [/^.*brachial_plexus$/,'brachial_plexus'],[/^(anterior_root_of_spinal_nerve|posterior_root_of_spinal_nerve|spinal_ganglion)$/,'spinal_nerves'],
  [/^(ansa_cervicalis|great_auricular_nerve|lesser_occipital_nerve|transverse_cervical_nerve|supraclavicular_nerves|phrenic_nerve)$/,'cervical_plexus'],
  [/^(olfactory|optic|oculomotor|trochlear|trigeminal|abducens|facial|vestibulocochlear|glossopharyngeal|vagus|accessory|hypoglossal)_nerve$/,'cranial_nerves'],
  [/^(ophthalmic|maxillary)_nerve$|root_of_trigeminal/,'trigeminal_nerve'],
  [/^(cochlear|vestibular)_nerve$/,'vestibulocochlear_nerve'],[/^recurrent_laryngeal_nerve$|^superior_laryngeal_nerve$/,'vagus_nerve'],
  [/^chorda_tympani$/,'facial_nerve'],[/^(tibial|common_fibular)_nerve$/,'sciatic_nerve'],
  [/^(deep|superficial)_fibular_nerve$/,'common_fibular_nerve'],[/^(medial|lateral)_plantar_nerve$/,'tibial_nerve'],
  [/^(iliohypogastric|ilioinguinal|genitofemoral|femoral|obturator|lateral_femoral_cutaneous)_nerve$/,'lumbar_plexus'],
  [/^(sciatic|superior_gluteal|inferior_gluteal|posterior_femoral_cutaneous|pudendal)_nerve$|^nerve_to_(piriformis|quadratus_femoris|obturator_internus)/,'sacral_plexus'],
  [/^communicating_branch_of_median/,'median_nerve'],[/^saphenous_nerve$/,'femoral_nerve'],[/^(?:.*_)?branch(?:es)?_of_((?:[a-z]+_)+nerve)$/,id=>id.split(/branches_of_|branch_of_/).at(-1)],
  [/^(midbrain|pons|medulla_oblongata)$/,'brainstem'],[/cingulate_gyrus_/,'cingulate_gyrus'],
  [/frontal_(?:gyrus|sulcus)|^precentral_|^orbital_gyri|^straight_gyrus/,'frontal_lobe'],
  [/^postcentral_|^angular_gyrus|^supramarginal_gyrus|^superior_parietal_lobule|^intraparietal/,'parietal_lobe'],
  [/^temporal_(pole|plane)|^transverse_temporal_|^(inferior|middle|superior)_temporal_(gyrus|sulcus)/,'temporal_lobe'],
  [/^occipital_pole|^cuneus|^calcarine_|^(inferior|superior|transverse|lateral)_occipital_/,'occipital_lobe'],
  [/vermis|cerebellum|semilunar_lobule|^culmen$|^declive$|flocculus|^central_lobule|quadrangular_lobule|biventral_lobule|gracile_lobule/,'cerebellum']
];
export function parentOf(id, tissue){
  if(['artery','vein','lymph'].includes(tissue)&&!/(?:aorta$|aortic_arch|^inferior_vena_cava_)/.test(id))return;
  if(tissue==='cord')return 'spinal_cord';
  if(/head_of_(pronator_teres|flexor_carpi_ulnaris|flexor_digitorum_superficialis|extensor_carpi_ulnaris|flexor_pollicis_brevis|adductor_pollicis|flexor_hallucis_brevis|adductor_hallucis)$/.test(id))return id.split('head_of_')[1];
  if(id==='circular_sulcus_of_insula')return 'insula'; // the only surface that marks the hidden insula
  const v=parents.find(([re])=>re.test(id))?.[1];
  return typeof v==='function'?v(id):v;
}
