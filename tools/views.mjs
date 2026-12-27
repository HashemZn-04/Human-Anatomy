import assert from 'node:assert/strict';
import coverage from '../models/coverage.json' with { type: 'json' };
export default async function verify(ev,shot,send,delay,layers) {
 const go=async expression=>{await ev(expression+';anatomy.finishTween()');await delay(450);};
 const visible=()=>ev('anatomy.meshes.filter(m=>m.visible).length');
 const study=async name=>go('document.querySelector("[data-study='+name+']").click()');
 const check=async (test,msg)=>assert.ok(await ev(test),msg);
 const test=async test=>check(test,test);
 const dom=fn=>test('('+fn.toString()+')()');
 await dom(()=>{
   const panel=document.getElementById('panel'), toolbar=document.getElementById('camera-tools');
   const area=e=>e.offsetWidth*e.offsetHeight;
   return (area(panel)+area(toolbar)+area(document.getElementById('inspector-tools'))) <= .25*innerWidth*innerHeight
     && Math.abs(toolbar.getBoundingClientRect().left+toolbar.offsetWidth/2-(innerWidth+panel.offsetWidth)/2)<1;
 });
 await dom(()=>{
   const help=document.getElementById('help-toggle'), sheet=document.getElementById('shortcuts');
   help.click();
   const opened=!sheet.hidden;
   dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
   help.blur();
   return opened&&sheet.hidden;
 });
 await test("anatomy.meshes.every(m=>anatomy.DATA[m.userData.id]&&m.geometry.boundingSphere.radius>0)");
 await test("anatomy.meshesOf({id:'biceps_brachii',side:'L'}).every(m=>m.userData.side==='L')");
 await test("anatomy.meshesOf({id:'brachial_plexus'}).length>=26");
 await test("anatomy.meshesOf({id:'cranial_nerves'}).length>=24");
 await test("anatomy.meshesOf({id:'rib_1'}).length===2");
 await test("anatomy.meshesOf({id:'costal_cartilages'}).length===20");
 await test("anatomy.meshesOf({id:'pes_anserinus'}).length===6");
 await test("anatomy.meshesOf({id:'distal_biceps_tendon'}).length>=2");
 await test("anatomy.meshesOf({id:'phrenic_nerve'}).length>0");
 console.log(await ev('anatomy.selfTest().fails.slice(-6)'));
 console.log('GPU',await ev('anatomy.renderer.getContext().getParameter(0x1f02)'));
 await go('anatomy.view("back")');
 await shot('back');
 await go('document.querySelector("[data-layer=\\"1\\"] [data-k=solo]").click();anatomy.view("front")');
 await shot('skin');
 await dom(()=>{
   const skin=document.querySelector('[data-layer="1"]'), opacity=skin.querySelector('[data-k=opacity]');
   const set=value=>{
     opacity.value=value;
     opacity.dispatchEvent(new Event('input',{bubbles:true}));
     return skin.querySelector('.pass').hidden===(value>=35) &&
       anatomy.pickables.some(m=>m.userData.layer===1)===(value>=35);
   };
   const original=opacity.value;
   return set(34)&&set(35)&&set(original);
 });
 await study('muscles');
 await go('anatomy.camera.position.set(.18,1.33,1.02); anatomy.controls.target.set(0,1.31,0);anatomy.invalidate()');
 await shot('chest');
 await test("anatomy.pickables.every(m=>[2,6].includes(m.userData.layer))");
 await go("anatomy.pointer.ndc.set(.31,.02);anatomy.select(anatomy.pick(),false)");
 await test("!!anatomy.state.sel");
 await go("anatomy.hideSelected()");
 await test("anatomy.state.hidden.size>0");
 await go("anatomy.unhideAll()");
 await test("!anatomy.state.hidden.size");
 await study('nerves');
 console.log('nerve study',await visible());
 await shot('nerves');
 await go('anatomy.goTo("brachial_plexus","L")');
 await shot('plexus');
 await study('tendons');
 await shot('tendons');
 await go('anatomy.goTo("calcaneal_tendon","L");anatomy.toggleIsolate()');
 await shot('heel');
 // Faint bones may stay around an isolated structure, and nothing else. Without the skeletal layer it stands alone.
 const alone = "anatomy.meshes.filter(m=>m.visible&&!anatomy.pickables.includes(m)).every(m=>m.userData.layer===6&&m.material.opacity<=.1)";
 await test("anatomy.pickables.length===1&&anatomy.pickables.every(m=>m.userData.id==='calcaneal_tendon'&&m.userData.side==='L')&&anatomy.meshes.filter(m=>m.visible).length>100");
 await test(alone);
 await go("document.querySelector('#d-body [data-side=both]').click()");
 await test("anatomy.state.group.size===2&&anatomy.state.isolated&&anatomy.pickables.length===2");
 await go("document.querySelector('#d-body [data-side=R]').click();anatomy.LAYERS[6].on=false;anatomy.refresh()");
 await test("anatomy.state.sel.side==='R'&&anatomy.state.isolated&&anatomy.meshes.filter(m=>m.visible).length===1");
 await study('deep');
 await shot('deep');
 await go("anatomy.goTo('brain')");
 await test("!anatomy.state.sel.side&&anatomy.state.group.size>=250");
 await go("anatomy.goTo('lungs','L')");
 await test("anatomy.state.group.size===2&&[...anatomy.state.group].every(m=>m.userData.side==='L')");
 await study('organs');
 await shot('organs');
 await go("anatomy.goTo('heart');Object.assign(anatomy.clip,{on:true,scope:'body'});anatomy.updateClip()");
 await test("!anatomy.state.sel.side&&anatomy.state.group.size===21");
 await test("anatomy.meshes.some(m=>m.material.clippingPlanes&&m.visible)");
 await shot('section');
 await dom(()=>{
   document.querySelector('[data-scope=head]').click();
   const cut=document.querySelector('[data-pos=z]');
   cut.value=313;
   cut.dispatchEvent(new Event('input',{bubbles:true}));
   const ready=anatomy.clip.scope==='head'&&anatomy.clip.axis==='z'&&anatomy.clip.pos===.313
     &&!document.getElementById('clip-indicator').hidden&&document.getElementById('clip-pos')===cut;
   document.getElementById('clip-reset').click();
   return ready&&!anatomy.clip.on&&document.getElementById('clip-indicator').hidden;
 });
 await study('muscles');
 await go("document.getElementById('search').value='right biceps brachii';document.getElementById('search-form').requestSubmit()");
 await test("anatomy.state.sel.id==='biceps_brachii'&&anatomy.state.sel.side==='R'");
 await test("!document.getElementById('drawer').inert&&!!document.querySelector('#notes .facts')");
 await test("!document.querySelector('#d-warning .caution')");
 await shot('biceps');
 await go("document.querySelector('[data-pair=musculocutaneous_nerve]').click()");
 await test("anatomy.state.sel.partner==='musculocutaneous_nerve'&&anatomy.state.isolated");
 await test("anatomy.pickables.every(m=>m.userData.side==='R')");
 await test(alone);
 await test("anatomy.pickables.every(m=>m.material.opacity===(m.userData.tissue==='muscle'?.48:1))&&anatomy.pickables.some(m=>/tendon/.test(m.userData.tissue))");
 await test("anatomy.meshes.some(m=>m.visible&&m.userData.id==='musculocutaneous_nerve')");
 await dom(()=>{ // the camera goes where the muscle leaves most of its nerve in the clear
   anatomy.finishTween();
   anatomy.camera.updateMatrixWorld();
   const nerve=anatomy.pickables.filter(m=>m.userData.layer===5);
   let seen=0,all=0;
   for(const m of nerve){
     const {position}=m.geometry.attributes;
     for(let i=0;i<position.count;i+=Math.ceil(position.count/40)){
       const p=m.position.clone().fromBufferAttribute(position,i).applyMatrix4(m.matrixWorld).project(anatomy.camera);
       all++;
       seen+=anatomy.hitAt((p.x+1)/2*innerWidth,(1-p.y)/2*innerHeight)?.object.userData.layer!==2;
     }
   }
   return all>20&&seen/all>.5;
 });
 await shot('pair');
 await dom(()=>{
   const active=document.querySelector('[data-pair=musculocutaneous_nerve][aria-pressed=true]');
   if(!active?.textContent.includes('click to exit'))return false;
   active.click();
   const {isolated,sel}=anatomy.state;
   return !isolated&&!sel.partner&&sel.id==='biceps_brachii'&&sel.side==='R';
 });
 await go("anatomy.goTo('musculocutaneous_nerve','L');document.querySelector('[data-pair=biceps_brachii]').click()");
 await test("anatomy.state.sel.partner==='biceps_brachii'&&anatomy.state.isolated&&anatomy.pickables.every(m=>m.userData.side==='L')");
 await go("document.querySelector('#d-body [data-side=R]').click()"); // the pair changes side as one
 await test("anatomy.state.sel.partner==='biceps_brachii'&&anatomy.state.sel.side==='R'&&anatomy.state.isolated&&anatomy.pickables.every(m=>m.userData.side==='R')");
 await go("anatomy.toggleIsolate()");
 await test("!anatomy.state.isolated&&!anatomy.state.sel.partner");
 await go("document.getElementById('schematics').click()");
 await test("!anatomy.meshes.some(m=>m.visible&&m.userData.source==='schematic')");
 await go("anatomy.goTo('biceps_brachii','L')");
 await test("!anatomy.state.schematics&&!anatomy.meshesOf(anatomy.state.sel).some(m=>m.userData.source==='schematic')");
 await test("!anatomy.presentIdSet().has('phrenic_nerve')");
 await go("document.getElementById('schematics').click()");
 await test("anatomy.presentIdSet().has('phrenic_nerve')");
 await dom(()=>{
   const search=document.getElementById('search');
   const find=(query,id,side)=>{
     document.getElementById('open-panel').click();
     search.value=query;
     search.dispatchEvent(new Event('input'));
     document.querySelector('#parts [aria-selected=true]').click();
     const sel=anatomy.state.sel;
     return sel.id===id&&sel.side===side;
   };
   return find('L heel cord','calcaneal_tendon','L')&&!document.querySelector('#d-warning .caution')&&
     find('diaphragm nerve R','phrenic_nerve','R')&&
     document.querySelector('#d-warning .caution')?.textContent.includes('Schematic reconstruction');
 });
 // A hidden tissue type stays hidden. Only the selected bursa shows, until the selection moves on.
 await go("anatomy.goTo('biceps_brachii','R');anatomy.goTo('gluteus_medius')");
 await test("anatomy.state.sel.side==='R'"); // the last side used
 await go("anatomy.state.excluded.add('bursa');anatomy.goTo('subacromial_bursa','L')");
 await test("anatomy.state.excluded.has('bursa')&&anatomy.meshes.filter(m=>m.visible&&m.userData.tissue==='bursa').every(m=>anatomy.state.group.has(m))&&[...anatomy.state.group].every(m=>m.visible)");
 await go("anatomy.goTo('biceps_brachii','L')");
 await test("!anatomy.meshes.some(m=>m.visible&&m.userData.tissue==='bursa')");
 await go("anatomy.state.excluded.delete('bursa');anatomy.refresh()");
 await go("anatomy.goTo('saphenous_nerve','L')");
 await test("!document.querySelector('[data-pair]')");
 await go("anatomy.goTo('spinal_ganglion_t8','R')");
 await test("anatomy.state.group.size===1&&document.getElementById('d-body').textContent.includes('Level inferred')");
 await go('anatomy.select(null);anatomy.resetCamera()');
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await go('document.getElementById("panel-details").open=false;anatomy.resetCamera()');
 await shot('mobile');
 await go('anatomy.goTo("sciatic_nerve","R")');
 await shot('mobile-nerve');
 await dom(()=>{
   const panel=document.getElementById('panel-details'), drawer=document.getElementById('drawer');
   if(panel.open||drawer.inert)return false;
   document.getElementById('mobile-layers').click();
   if(!panel.open||!drawer.inert)return false;
   document.getElementById('mobile-inspect').click();
   return !panel.open&&!drawer.inert&&anatomy.state.sel.id==='sciatic_nerve';
 });
 const schematicIds=await ev("[...new Set(anatomy.meshes.filter(m=>m.userData.source==='schematic').map(m=>m.userData.id))].sort()");
 const link=await ev("document.querySelector('#origin a').href");
 await send('Page.navigate',{url:link});
 await delay(500);
 for(let i=0;i<20&&!await ev("!!document.querySelector('#credits h1')");i++)await delay(150);
 await test("document.querySelectorAll('#schematic a').length===55&&document.querySelectorAll('#missing li').length===96");
 await test("document.querySelectorAll('#tissue-table tbody tr').length===22&&document.querySelectorAll('#layer-table tbody tr').length===6&&document.querySelectorAll('#credits a').length>12");
 await test("document.documentElement.scrollWidth<=innerWidth");
 await send('Emulation.clearDeviceMetricsOverride');
 await shot('coverage');
 assert.deepEqual(await ev("[...document.querySelectorAll('#schematic a')].map(a=>a.getAttribute('href')).sort()"),
   schematicIds.map(id=>'../index.html?focus='+encodeURIComponent(id)+'&isolate=1').sort());
 await dom(()=>['layer-table','tissue-table'].every(id=>{
   const table=document.getElementById(id), header=table.tHead.rows[0].cells[2];
   return ['descending','ascending'].every(order=>{
     header.querySelector('button').click();
     const counts=[...table.tBodies[0].rows].map(row=>Number(row.cells[2].textContent.replaceAll(',','')));
     return header.getAttribute('aria-sort')===order&&counts.every((n,i)=>!i||(order==='ascending'?n>=counts[i-1]:n<=counts[i-1]));
   });
 }));
 console.log('Interactions and credits passed');

 // Verify shared views and diagnostics independently of in-page state.
 await send('Page.navigate',{url:new URL('../index.html?study=nerves&focus=phrenic_nerve&side=L&isolate=1&report=1',link).href});
 await delay(500);
 for(let i=0;i<100&&!await ev("!!document.getElementById('report')");i++)await delay(200);
 assert.deepEqual(await ev("(({meshes,triangles})=>[meshes,triangles])(JSON.parse(document.getElementById('report').textContent))"),[coverage.surfaces,coverage.triangles]);
 await dom(()=>{
   const report=JSON.parse(document.getElementById('report').textContent);
   return !report.errors.length&&!report.selfTestFails.length
     &&anatomy.state.sel.side==='L'&&anatomy.state.isolated&&!!document.querySelector('#d-warning .caution');
 });
 console.log('Shared selection and JSON report passed');

 // The local skin layer also serves as an independent, self-contained file import.
 const waitFor=async expression=>{
   for(let i=0;i<100;i++){
     await delay(150);
     if(await ev(expression))return;
   }
   throw Error('Timed out waiting for '+expression);
 };
 await send('Page.navigate',{url:new URL('../index.html?rig=legacy&parts=skeleton-upper-limb&layers=1,6&op=1:45',link).href});
 await waitFor("window.anatomy?.model.name==='procedural body'");
 await test("anatomy.meshes.length>0&&anatomy.LAYERS[1].opacity===.45&&!document.getElementById('btn-rig').disabled");
 await dom(async ()=>{
   const transfer=new DataTransfer();
   const bytes=await (await fetch('sample.glb')).arrayBuffer();
   transfer.items.add(new File([bytes],'sample.glb',{type:'model/gltf-binary'}));
   dispatchEvent(new DragEvent('dragenter',{dataTransfer:transfer}));
   const shown=!document.getElementById('drop').hidden;
   dispatchEvent(new DragEvent('drop',{dataTransfer:transfer}));
   return shown&&document.getElementById('drop').hidden;
 });
 await waitFor("anatomy.model.name==='sample.glb'");
 await test("anatomy.meshes.length===1&&anatomy.meshes[0].visible");
 await ev("document.getElementById('btn-rig').click()");
 await waitFor("anatomy.model.name==='Z-Anatomy'");
 await test("anatomy.meshes.length>0&&anatomy.meshes.every(m=>m.userData.part==='skeleton-upper-limb')");
 console.log('Legacy rig, GLB drop and atlas restore passed');
 layers();
 await send('Page.navigate',{url:new URL('../index.html?model=sample.glb&op=1:75',link).href});
 await waitFor("window.anatomy?.model.name==='sample.glb'");
 await test("anatomy.meshes.length===1&&anatomy.meshes[0].material.opacity===.75");
 assert.equal(layers(),0,'An external model should not download the atlas');
 await send('Page.navigate',{url:new URL('../index.html?model=models/coverage.json&parts=skin&layers=1',link).href});
 await waitFor("window.anatomy?.model.name==='Z-Anatomy'&&anatomy.meshes.length===1&&anatomy.meshes[0].visible");
 console.log('Direct external URL and invalid file fallback passed');
 layers();
 await send('Page.navigate',{url:new URL('../index.html?mode=brain&brainView=networks&network=cen&env=forest&parts=nervous-brain',link).href});
 await waitFor("window.anatomy?.brain?.network==='cen'");
 await dom(async ()=>{
   const a=window.anatomy;
   await a.environments.ready;
   return a.brain.view==='networks' && a.environments.current==='forest' &&
     a.brain.arcs.children.length>0 && a.renderer.getContext().getError()===0;
 });
 assert.equal(layers(),1,'A partial atlas should download only its own layer');
 console.log('Shared network, environment and partial atlas URL passed');
}
