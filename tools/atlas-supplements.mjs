// Approximate reconstructions only. Control points are in atlas millimetres.
// These pieces stay labelled as schematic in the viewer and can be switched off together.
import * as THREE from '../vendor/three.module.js';
import { Solid } from './atlas-solid.mjs';

export function supplements(entries) {
  const out=[];
  const solids=entries.filter(e=>['muscles','bones','arteries','veins','organs'].includes(e.layer))
    .map(e=>({name:e.baseName,side:e.side,bone:e.layer==='bones',solid:new Solid(e.geo)}));
  for(const side of ['L','R']){
    const sign=side==='L'?1:-1;
    const at=(x,y,z)=>new THREE.Vector3(sign*x,y,z).multiplyScalar(.001);
    // Start and terminate on the named atlas surfaces when the endpoints are available.
    function anchor(name,x,y,z){
      const item=entries.find(e=>e.baseName===name&&(!e.side||e.side===side));
      if(!item)throw Error('Missing landmark '+name);
      const ref=at(x,y,z), p=item.geo.attributes.position, v=new THREE.Vector3();
      let best=Infinity,point;
      for(let i=0;i<p.count;i++){
        const d=v.fromBufferAttribute(p,i).distanceToSquared(ref);
        if(d<best){best=d;point=v.clone();}
      }
      return point;
    }
    // Control points set the course. Then ease the path out of anything it still clips: nerves
    // out of every solid, muscles out of bone. The shift is smoothed, not the path, so the course
    // keeps its shape and gains no kinks. Ends named by anchor() stay where they are.
    function clear(via,room,bones,through){
      const rough=new THREE.CatmullRomCurve3(via.map(v=>v.isVector3?v:at(...v)));
      const course=rough.getSpacedPoints(Math.max(4,Math.ceil(rough.getLength()/.004))), last=course.length-1;
      const shift=course.map(()=>new THREE.Vector3()), points=course.map(p=>p.clone());
      const near=solids.filter(s=>(!bones||s.bone)&&(!s.side||s.side===side)&&!through?.test(s.name)&&points.some(p=>s.solid.box.distanceToPoint(p)<.004));
      const fixed=i=>i===0&&via[0].isVector3||i===last&&via.at(-1).isVector3;
      for(let step=0;step<40;step++){
        const before=shift.map(s=>s.clone());
        for(let i=0;i<=last;i++){
          if(fixed(i))continue;
          const p=points[i], push=new THREE.Vector3();
          for(const {solid} of near){
            if(solid.box.distanceToPoint(p)>room)continue;
            const {depth,point}=solid.probe(p);
            if(depth>-room)push.add(point.sub(p).multiplyScalar(depth>0?1:-1).setLength(depth+room));
          }
          shift[i].lerp(before[Math.max(0,i-1)].clone().lerp(before[Math.min(last,i+1)],.5),.6).addScaledVector(push,.5);
        }
        points.forEach((p,i)=>p.copy(course[i]).add(shift[i]));
      }
      return new THREE.CatmullRomCurve3(points);
    }
    function path(layer,name,radius,via,aspect=1,through){
      const curve=clear(via,radius*.001*(layer==='muscles'?aspect:1),layer==='muscles',through);
      const n=Math.max(16,Math.ceil(curve.getLength()*(layer==='nerves'?500:330)));
      const geo=new THREE.TubeGeometry(curve,n,radius*.001,12,false);
      if(layer==='muscles'){
        const p=geo.attributes.position, v=new THREE.Vector3();
        for(let i=0;i<=n;i++){
          const c=curve.getPointAt(i/n), b=geo.binormals[i], taper=.18+.82*Math.sin(Math.PI*(i/n))**.65;
          for(let j=0;j<=12;j++){
            const k=i*13+j;
            v.fromBufferAttribute(p,k).sub(c);
            v.addScaledVector(b,(aspect-1)*v.dot(b)).multiplyScalar(taper).add(c);
            p.setXYZ(k,v.x,v.y,v.z);
          }
        }
        geo.computeVertexNormals();
      }
      // Soft bands every 10 mm across an estimated nerve, so it never passes for source geometry.
      if(layer==='nerves')geo.setAttribute('shade',new THREE.Float32BufferAttribute(Array.from({length:13*(n+1)},
        (_,k)=>.6+.4*Math.cos(Math.floor(k/13)/n*curve.getLength()*200*Math.PI)),1));
      geo.computeBoundingBox();
      if(!Number.isFinite(geo.boundingBox.min.x+geo.boundingBox.max.x))throw Error('The path of '+name+' '+side+' has an invalid point');
      out.push({geo,baseName:name,originalName:name,side,layer,source:'schematic'});
    }
    const nerve=(name,r,points,through)=>path('nerves',name,r,points,1,through);
    const muscle=(name,r,w,points,through)=>path('muscles',name,r,points,w,through);
    const c3=[19,1514,-13],c4=[20,1499,-13],c5=[21,1486,-14],join=[30,1484,-6];
    // Down the front of anterior scalene, over the dome of the pleura, then between the pericardium
    // and the lung. Both enter the chest behind the subclavian vein. The right one then follows the
    // superior vena cava, the left one the aortic arch.
    nerve('Phrenic nerve',.96,[c3,[26,1498,-7],join,[35,1466,3],[40,1447,8],[42,1424,9],
      ...(side==='L'?[[33,1413,12],[23,1398,12],[26.5,1380,19],[43.6,1350,25],[58.5,1330,36],[69.5,1310,41],[82,1290,46],[85.5,1270,47],[83.5,1260,44],[80.4,1250,43],[77,1245,43],anchor('Diaphragm',73,1238,43)]
                    :[[38,1416,9],[32,1411,10],[27.5,1405,10.5],[28.5,1397,14.5],[29,1385,19],[29.5,1350,19],[36.5,1310,25],[37.3,1280,25],anchor('Diaphragm',32,1254,26)])],/pericardium|pleura/i);
    for(const origin of [c4,c5])nerve('Phrenic nerve',.56,[origin,[26,origin[1]-2,-10],join]);
    const pivot=[46,1485,-18];
    nerve('Lesser occipital nerve',.61,[[20,1520,-19],[36,1505,-21],[42,1494,-19.5],[45.5,1489,-19],[48.5,1490,-20.5],[49.5,1498,-24],[49,1523,-33],[52,1560,-46],[59,1577,-51],[67,1602,-58]]);
    nerve('Great auricular nerve',.7,[c3,[38,1497,-19],[43,1488.5,-18.5],[47,1486.5,-16],[51,1491,-11],[55,1503,-4],[61,1541,0],[68,1563,-8]]);
    // Around the back of sternocleidomastoid, then through platysma to the skin.
    nerve('Transverse cervical nerve',.65,[c3,[42,1496,-20],pivot,[49,1480,3],[36,1470,27],[18,1470,41]],/platysma/i);
    for(const tip of [[29,1379,64],[86,1378,51],[147,1402,8]]){
      nerve('Supraclavicular nerves',.6,[c4,[36,1493,-21],pivot,[55,1450,0],[(55+tip[0])/2,1420,tip[2]*.75],tip]);
    }
    // The superior root leaves the hypoglossal nerve beside the internal carotid and runs down the front
    // of the carotid sheath. The inferior root returns on the inner side of the jugular vein to C2 and C3.
    nerve('Ansa cervicalis',.59,[anchor('Hypoglossal nerve (XII)',27,1535,15),[25.8,1524,13],[26,1512,12.5],[25.5,1499,13],[24,1483,14.5],
      [23.3,1474,13.6],[22.4,1469,11.6],[22,1467.5,8.7],[22.4,1469.5,6],[23.2,1475,4.6],[24,1500,4],[25.5,1512,-4],[21,1518,-11]]);
    // Under the lower border of obliquus capitis inferior, then through trapezius to the scalp.
    nerve('Greater occipital nerve',.78,[anchor('Spinal ganglion',12,1530,-30),[20.5,1514.5,-36],[24,1512.5,-43],[24,1521,-52],[22,1540,-58],[20,1555,-69],[22,1577,-84],[25,1601,-99],[28,1630,-104],[29,1657,-97]],/trapezius|spinalis capitis|occipitalis/i);
    nerve('Suboccipital nerve',.7,[[12,1546,-28],[19,1546,-36],anchor('Rectus posterior major capitis muscle',20,1548,-45)]);
    const sl=[24,1503,3];
    nerve('Superior laryngeal nerve',.7,[anchor('Vagus nerve (X)',26,1532,0),[25,1515,-2],sl]);
    nerve('Internal branch of superior laryngeal nerve',.49,[sl,[21,1494,10],[15,1489,16],[9,1486,15]]);
    nerve('External branch of superior laryngeal nerve',.45,[sl,[22,1486,8],[17,1472,12],anchor('Oblique part of cricothyroid muscle',12,1465,14)]);
    // T12 follows the inferior margin of the last rib into the abdominal wall.
    const between=(...v)=>anchor('Transversus abdominis muscle',...v)
      .lerp(anchor('Internal abdominal oblique muscle',...v),.5);
    nerve('Subcostal nerve',.78,[anchor('Spinal ganglion',15,1132,-38),[30,1127,-43],
      [48,1104,-57],[65,1081,-52],[75,1060,-42],between(93,1043,-22),between(107,1024,4),
      between(113,1000,41),between(99,983,62),between(84,976,69),anchor('Rectus abdominis muscle',69,974,75)],/abdominis|abdominal oblique/i);
    const lateral=[120,1382,-24];
    for(const level of ['superior','middle']){
      nerve('Lateral cord of brachial plexus',1.4,[anchor('Anterior division of '+level+' trunk of brachial plexus',110,1400,-24),lateral,anchor('Median nerve',126,1378,-24)]);
    }
    // The source musculocutaneous nerve starts 80 mm away, inside coracobrachialis. It leaves the cord
    // on the outer side and stays lateral to the median nerve.
    nerve('Lateral cord of brachial plexus',1.2,[lateral,[128,1379.5,-16.5],[139,1371,-11],[154,1359,-6.5],[166.5,1344,-9],[171,1328,-11],anchor('Musculocutaneous nerve',175,1312,-9)],/coracobrachialis/i);
    nerve('Medial cord of brachial plexus',1.35,[anchor('Anterior division of inferior trunk of brachial plexus',103,1398,-12),[106,1394,-14],anchor('Ulnar nerve',105,1390,-14)]);
    nerve('Recurrent branch of median nerve',.55,[anchor('Median nerve',264,836,33),[269,830,38],[275,833,42],anchor('Abductor pollicis brevis',285,842,44)]);
    // Round the inner side of the sciatic nerve, not out of it.
    nerve('Inferior gluteal nerve',1.45,[[25,919,-41],[37,884,-51],[42,869,-65],[48,862,-73],[57,855,-74],[70,850,-72],anchor('Gluteus maximus muscle',101,846,-77)],/gluteus maximus/i);
    nerve('Inferior gluteal nerve',.86,[[57,855,-74],[68,832,-74],anchor('Gluteus maximus muscle',81,800,-73)],/gluteus maximus/i);
    nerve('Nerve to obturator internus',.95,[[23,920,-47],[35,880,-51],[45,850,-59],[41,839,-49],anchor('Obturator internus',38,841,-32)]);
    // Deep to trapezius and splenius, up to the bone between the nuchal lines.
    muscle('Semispinalis capitis',9,.45,[anchor('Vertebra T6',33,1320,-67),[30,1390,-76],[22,1471,-52],[20,1523,-49],[17,1544,-58],anchor('Occipital bone',17,1562,-65)]);
    muscle('Psoas minor',4,.7,[anchor('Vertebra T12',17,1132,1),[25,1084,14],[39,997,37],[45,914,45],anchor('Hip bone',46,871,35)]);
    muscle('Articularis genus',4,.4,[anchor('Femur',91,590,12),[90,568,12],anchor('Suprapatellar bursa',89,552,12)]);
    muscle('Articularis cubiti',3,.45,[anchor('Humerus',217,1152,-52),[216.5,1140,-51],[215.5,1128,-51],anchor('Articular capsule of elbow joint',215,1118,-53)]);
    muscle('Palmaris brevis',5,.24,[anchor('Palmar aponeurosis',252,816,46),[240,815,49],[231,814,46]]);
    muscle('Bicipital aponeurosis',9,.13,[[221,1103,-8],[208,1085,-5],[196,1065,-7]]);
    muscle('Common flexor tendon',3,.55,[anchor('Humerus',190,1114,-31),[191,1108,-30],anchor('Flexor carpi radialis',195,1095,-25)]);
    muscle('Scalenus minimus',2.7,.62,[anchor('Vertebra C7',31,1458,-8),[38,1433,-5],anchor('First rib',53,1415,-6)]);
    muscle('Vocalis',1.2,.65,[[3,1472,25],[4,1474,16],anchor('Arytenoid cartilage',4,1475,9)]);
    muscle('Oblique arytenoid',1.1,.6,[[8,1474,5],[0,1477,3],[-5,1481,6]]);
    muscle('Chondroglossus',2,.55,[anchor('Hyoid bone',12,1501,32),[10,1512,37],[12,1523,48]]);
    muscle('Styloglossus',2.9,.6,[[38,1554,1],[27,1530,21],[14,1522,45],[11,1521,65]]);
    muscle('Palatoglossus',2.7,.54,[[6,1549,24],[16,1541,26],[15,1528,34],[11,1524,41]]);
    muscle('Superior longitudinal muscle of tongue',4,.32,[[5,1529,31],[8,1536,48],[7,1532,64],[4,1528,74]]);
    muscle('Inferior longitudinal muscle of tongue',3,.55,[[8,1508,33],[9,1515,50],[7,1521,68],[4,1526,74]]);
    for(let z=38;z<=65;z+=5){
      muscle('Transverse muscle of tongue',2,.72,[[1,1526,z],[7,1528,z],[14,1526,z]]);
      muscle('Vertical muscle of tongue',1.8,.68,[[10,1534,z],[11,1527,z],[10,1519,z]]);
    }
    // Tensor starts in front of the auditory tube and turns round the hamulus. Levator starts behind it.
    muscle('Tensor veli palatini',2.1,.44,[[22,1577,14],[19.5,1569,18],[15,1562,22.5],[13.2,1556,27],[12.5,1552,30.5],[8,1550,31],[3,1550,30]]);
    muscle('Levator veli palatini',2.6,.65,[[21.5,1577,-1],[17,1569,12],[14.5,1561,17.5],[9,1554,22],[3,1549.5,25]]);
    muscle('Musculus uvulae',1.1,.81,[[2,1551,36],[1.4,1549,24],[1,1543,15]]);
    muscle('Salpingopharyngeus',1.4,.7,[anchor('Auditory tube',13,1578,12),[17,1551,12],[17,1530,10],anchor('Palatopharyngeus muscle',17,1518,7)]);
    // Both lie in canals of the temporal bone.
    muscle('Tensor tympani',.88,.6,[[24,1578,11],[34,1580,3],[39,1581,0],anchor('Malleus',42,1581,0)],/bone/i);
    muscle('Stapedius',.58,.8,[[38,1581,-11],[38,1581,-8],anchor('Stapes',39,1581,-5)],/bone/i);
    muscle('Depressor supercilii',1.7,.55,[[14,1592,78],[13,1600,81],[12,1612,82]]);
    muscle('Superior tarsal muscle',3,.18,[[30,1604,63],[31,1603,69],anchor('Superior tarsus',32,1601,73)]);
    muscle('Inferior tarsal muscle',3,.16,[[30,1578,64],[30,1580,68],anchor('Inferior tarsus',30,1582,73)]);
    if(side==='L'){
      muscle('Transversus menti',1.9,.6,[[24,1507,72],[12,1498,75],[0,1497,77],[-12,1498,75],[-24,1507,72]]);
      out.at(-1).side=null;
      muscle('Levator glandulae thyroideae',1.75,.44,[anchor('Hyoid bone',3,1496,32),[4,1487,33],anchor('Thyroid gland',4,1472,33)]);
      out.at(-1).side=null;
    }
    muscle('Orbitalis muscle',1.75,.35,[[25,1581,36],[32,1578,42],[39,1578,51]]);
    muscle('Auricularis anterior',3,.33,[[64,1607,18],[68,1597,6],[71,1587,-5]]);
    muscle('Auricularis superior',5,.26,[[69,1627,-14],[70,1613,-14],[73,1599,-14]]);
    muscle('Auricularis posterior',2,.46,[[60,1576,-37],[66,1578,-28],[70,1581,-19]]);
    muscle('Helicis major',1,.55,[[76,1580,-5],[78,1594,-4],[79,1601,-9]]);
    muscle('Helicis minor',.8,.48,[[75,1585,-6],[78,1587,-10],[79,1586,-14]]);
    muscle('Tragicus',.94,.62,[[74,1572,-4],[76,1577,-6],[77,1580,-8]]);
    muscle('Antitragicus',.87,.59,[[76,1569,-13],[79,1573,-17],[80,1581,-20]]);
    muscle('Transverse auricular muscle',.94,.59,[[76,1583,-15],[80,1584,-19],[85,1586,-23]]);
    muscle('Oblique auricular muscle',1,.48,[[73,1587,-17],[74,1591,-20],[75,1597,-24]]);
  }
  return out;
}
