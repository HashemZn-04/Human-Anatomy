// Approximate reconstructions only. Control points are in atlas millimetres.
// These pieces stay labelled as schematic in the viewer and can be switched off together.
import * as THREE from '../vendor/three.module.js';

export function supplements(entries) {
  const out=[];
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
    function path(layer,name,radius,via,aspect=1){
      const curve=new THREE.CatmullRomCurve3(via.map(v=>v.isVector3?v:at(...v)));
      const n=Math.max(16,Math.ceil(curve.getLength()*330));
      const geo=new THREE.TubeGeometry(curve,n,radius*.001,12,false);
      if(layer==='muscles'){
        const p=geo.attributes.position, v=new THREE.Vector3();
        for(let i=0;i<=n;i++){
          const c=curve.getPointAt(i/n), b=geo.binormals[i], taper=.18+.82*Math.sin(Math.PI*i/n)**.65;
          for(let j=0;j<=12;j++){
            const k=i*13+j;
            v.fromBufferAttribute(p,k).sub(c);
            v.addScaledVector(b,(aspect-1)*v.dot(b)).multiplyScalar(taper).add(c);
            p.setXYZ(k,v.x,v.y,v.z);
          }
        }
        geo.computeVertexNormals();
      }
      geo.computeBoundingBox();
      out.push({geo,baseName:name,originalName:name,side,layer,source:'schematic'});
    }
    const nerve=(...args)=>path('nerves',...args);
    const muscle=(name,r,w,points)=>path('muscles',name,r,points,w);
    const c3=[19,1514,-13],c4=[20,1499,-13],c5=[21,1486,-14],join=[33,1480,-1];
    nerve('Phrenic nerve',.96,[c3,[27,1495,-4],join,[39,1449,6],[42,1423,8],
      ...(side==='L'?[[39,1391,13],[42,1355,23],[56,1320,40],[74,1280,48],anchor('Diaphragm',71,1222,42)]
                    :[[32,1384,13],[35,1341,22],[40,1297,26],anchor('Diaphragm',30,1252,26)])]);
    for(const origin of [c4,c5])nerve('Phrenic nerve',.56,[origin,[27,origin[1]-3,-7],join]);
    const pivot=[46,1485,-18];
    nerve('Lesser occipital nerve',.61,[[18,1524,-18],[37,1506,-21],pivot,[47,1521,-32],[52,1564,-46],[52,1604,-61]]);
    nerve('Great auricular nerve',.7,[c3,[39,1494,-19],pivot,[55,1503,-4],[61,1541,0],[68,1563,-8]]);
    nerve('Transverse cervical nerve',.65,[c3,[42,1496,-20],pivot,[49,1480,3],[36,1470,27],[18,1470,41]]);
    for(const tip of [[29,1379,62],[85,1378,43],[143,1398,0]]){
      nerve('Supraclavicular nerves',.6,[c4,[36,1493,-21],pivot,[55,1450,0],[(55+tip[0])/2,1420,tip[2]*.75],tip]);
    }
    nerve('Ansa cervicalis',.59,[[24,1519,-7],[36,1505,3],[35,1460,11],[26,1450,14],[24,1473,15],anchor('Hypoglossal nerve (XII)',28,1508,13)]);
    nerve('Greater occipital nerve',.78,[[18,1522,-23],[25,1516,-41],[19,1535,-62],[22,1575,-78],[27,1624,-95],[26,1661,-74]]);
    nerve('Suboccipital nerve',.7,[[12,1545,-29],[21,1544,-40],[23,1554,-56]]);
    const sl=[24,1503,3];
    nerve('Superior laryngeal nerve',.7,[anchor('Vagus nerve (X)',26,1532,0),[25,1515,-2],sl]);
    nerve('Internal branch of superior laryngeal nerve',.49,[sl,[21,1494,10],[15,1489,16],[9,1486,15]]);
    nerve('External branch of superior laryngeal nerve',.45,[sl,[22,1486,8],[17,1472,12],anchor('Oblique part of cricothyroid muscle',12,1465,14)]);
    // T12 follows the inferior margin of the last rib into the abdominal wall.
    const between=(...v)=>anchor('Transversus abdominis muscle',...v)
      .lerp(anchor('Internal abdominal oblique muscle',...v),.5);
    nerve('Subcostal nerve',.78,[anchor('Spinal ganglion',15,1132,-38),[30,1127,-43],
      [48,1104,-57],[65,1081,-52],[75,1060,-42],between(93,1043,-22),between(107,1024,4),
      between(105,1004,32),between(87,975,60),anchor('Rectus abdominis muscle',52,945,74)]);
    const lateral=[120,1382,-24];
    for(const level of ['superior','middle']){
      nerve('Lateral cord of brachial plexus',1.4,[anchor('Anterior division of '+level+' trunk of brachial plexus',110,1400,-24),lateral,anchor('Median nerve',126,1378,-24)]);
    }
    nerve('Medial cord of brachial plexus',1.35,[anchor('Anterior division of inferior trunk of brachial plexus',103,1398,-12),[106,1394,-14],anchor('Ulnar nerve',105,1390,-14)]);
    nerve('Recurrent branch of median nerve',.55,[anchor('Median nerve',264,836,33),[269,830,38],[275,833,42],anchor('Abductor pollicis brevis',285,842,44)]);
    nerve('Inferior gluteal nerve',1.45,[[25,919,-41],[38,884,-49],[56,857,-65],[70,850,-70],anchor('Gluteus maximus muscle',101,846,-77)]);
    nerve('Inferior gluteal nerve',.86,[[56,857,-65],[68,832,-74],anchor('Gluteus maximus muscle',81,800,-73)]);
    nerve('Nerve to obturator internus',.95,[[23,920,-47],[35,880,-51],[45,850,-59],[41,839,-49],anchor('Obturator internus',38,841,-32)]);
    muscle('Semispinalis capitis',11,.64,[anchor('Vertebra T6',33,1320,-67),[29,1390,-72],[22,1471,-53],[18,1523,-54],anchor('Occipital bone',18,1583,-87)]);
    muscle('Psoas minor',4,.7,[anchor('Vertebra T12',17,1132,1),[25,1084,14],[39,997,37],[45,914,45],anchor('Hip bone',46,871,35)]);
    muscle('Articularis genus',4,.6,[anchor('Femur',90,587,1),[90,561,4],anchor('Suprapatellar bursa',89,547,7)]);
    muscle('Articularis cubiti',3,.55,[anchor('Humerus',217,1157,-47),[216,1137,-51],anchor('Articular capsule of elbow joint',216,1115,-53)]);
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
    muscle('Tensor veli palatini',2.4,.44,[[26,1577,17],[22,1563,24],[19,1550,28],[10,1550,29]]);
    muscle('Levator veli palatini',2.8,.65,[[28,1579,7],[21,1565,14],[13,1553,21],[3,1549,25]]);
    muscle('Musculus uvulae',1.1,.81,[[2,1551,36],[1.4,1549,24],[1,1543,15]]);
    muscle('Salpingopharyngeus',1.4,.7,[anchor('Auditory tube',13,1578,12),[17,1551,12],[17,1530,10],anchor('Palatopharyngeus muscle',17,1518,7)]);
    muscle('Tensor tympani',.88,.6,[[24,1578,11],[34,1580,3],[39,1581,0],anchor('Malleus',42,1581,0)]);
    muscle('Stapedius',.58,.8,[[38,1581,-11],[38,1581,-8],anchor('Stapes',39,1581,-5)]);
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
