import assert from 'node:assert/strict';

export default async function checkBrain(ev,shot,send,delay,fromURL) {
  const test = async fn => assert.ok(await ev('('+fn.toString()+')()'),fn.toString());
  const click = async selector => ev(`document.querySelector('${selector}').click();anatomy.finishTween()`);
  if (fromURL) await test(()=>anatomy.brain?.view==='anatomy');
  else {
    await test(()=>{
      const resources=performance.getEntriesByType('resource');
      return !anatomy.brain && !resources.some(r=>r.name.includes('brain-research.json')) &&
        resources.filter(r=>r.name.endsWith('.glb.gz')).length===6;
    });
    await click('[data-mode=brain]');
    for (let i=0;i<50 && !await ev('!!anatomy.brain');i++) await delay(100);
  }
  await ev('anatomy.finishTween()');
  await test(()=>{
    const a=anatomy, visible=a.meshes.filter(m=>m.visible);
    return a.brain?.view==='anatomy' && visible.length===260 && a.pickables.length===260 &&
      visible.every(m=>m.userData.tissue==='brain' && a.brain.profile(m.userData.id)) &&
      new Set(visible.map(m=>m.userData.id)).size===142 && a.controls.getDistance()<.55;
  });
  await shot('brain');
  await test(()=>{
    const a=anatomy, f=a.hud.rect();
    a.pointer.ndc.set((f.left+f.right)/innerWidth-1,1-(f.top+f.bottom)/innerHeight);
    const hit=a.pick();
    if (!hit) return false;
    a.select(hit); a.finishTween();
    return a.state.sel?.id===hit.userData.id && !document.getElementById('drawer').inert;
  });
  for (const id of ['broca','wernicke','amygdala','hippocampus','nucleus_accumbens','substantia_nigra']) {
    await click('[data-profile='+id+']');
    const result=await ev(`(() => {
      const a=anatomy, b=a.brain, p=b.profile('${id}'), group=[...a.state.group];
      const checks = ['research','practice','references'].every(t=>document.querySelector('#notes [data-topic='+t+']')?.textContent.length>15);
      if (a.state.sel?.id!=='${id}' || !group.length || !checks) return false;
      if (p.marker) return group.length===2 && group.every(m=>m.visible && m.userData.source==='schematic' && b.bounds.containsPoint(m.position)) &&
        !!document.querySelector('#d-warning .caution');
      if (p.side && !group.every(m=>m.userData.side==='L')) return false;
      if ('${id}'==='wernicke' && !group.some(m=>m.userData.id==='superior_temporal_gyrus_lateral_part' && m.material.clippingPlanes)) return false;
      return p.ids.every(key=>group.some(m=>m.visible && m.userData.id===key && m.material.opacity===1));
    })()`);
    assert.ok(result, 'Brain mapping and profile for '+id);
    if (id==='broca') await shot('broca');
  }
  await click('[data-brain-view=networks]');
  await test(()=>anatomy.brain.view==='networks' && anatomy.brain.network==='all');
  const times = {};
  for (const id of ['dmn','sn','cen','dan','van','smn','vn','limbic','triple','all']) {
    times[id]=await ev(`(() => {
      const start=performance.now();
      document.querySelector('#network-list [data-network=${id}]').click();
      anatomy.finishTween();
      return +(performance.now()-start).toFixed(2);
    })()`);
    await delay(100);
    assert.equal(await ev('anatomy.brain.network'),id);
    await test(()=>{
      const b=anatomy.brain, system=b.system(b.network), arcs=b.arcs.children.filter(m=>m.userData.kind==='arcs');
      return arcs.length>0 && arcs.every(m=>m.visible && m.isMesh && m.geometry.index.count>0 &&
        m.material.opacity>.5 && m.geometry.attributes.position.array.every(Number.isFinite)) &&
        (system.members || [b.network]).every(id=>arcs.some(m=>m.userData.network===id)) &&
        b.parts.some(m=>m.visible && m.material.opacity<.15) && b.members.size>0 &&
        [...b.members.keys()].every(m=>m.visible && m.material.opacity===1) &&
        !!document.querySelector('#notes [data-topic=dynamics]') && anatomy.renderer.getContext().getError()===0;
    });
    if (id==='dmn') {
      await shot('connectome');
      await test(()=>{
        const a=anatomy, b=a.brain;
        const nodes=b.arcs.children.find(o=>o.renderOrder===103);
        const pt=b.center.clone().fromBufferAttribute(nodes.geometry.attributes.position,0);
        pt.y-=.002;
        pt.project(a.camera);
        a.pointer.ndc.set(pt.x,pt.y);
        const hit=a.pick();
        return hit?.userData.kind==='hubs' && hit.userData.label.includes('DMN') &&
          !hit.userData.label.includes('undefined');
      });
    }
    if (id==='triple') await shot('triple');
  }
  console.log('Network switch CPU ms',times);
  await delay(500);
  await test(async ()=>{
    const a=anatomy,count=a.frame.count;
    for(let i=0;i<6;i++){
      a.canvas.dispatchEvent(new PointerEvent('pointermove',{clientX:innerWidth/2+i,clientY:8}));
      await new Promise(requestAnimationFrame);
    }
    return a.frame.count===count;
  });
  await click('[data-brain-view=anatomy]');
  await test(()=>!anatomy.brain.arcs.children.length && anatomy.pickables.length===260);
  await test(()=>{
    const input = document.getElementById('search');
    input.value = 'right hippocampus';
    input.dispatchEvent(new Event('input'));
    document.getElementById('search-form').requestSubmit();
    anatomy.finishTween();
    const picked = anatomy.state.sel;
    anatomy.toggleIsolate();
    anatomy.finishTween();
    const isolated = anatomy.state.isolated && anatomy.pickables.every(m=>m.userData.id==='hippocampus' && m.userData.side==='R');
    anatomy.hideSelected();
    const hidden = anatomy.state.hidden.size>0 && !anatomy.state.sel;
    anatomy.unhideAll();
    anatomy.resetCamera();
    anatomy.finishTween();
    return picked?.id==='hippocampus' && picked.side==='R' && isolated && hidden && anatomy.pickables.length===260;
  });
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await delay(300);
  await click('#mobile-layers');
  await click('[data-profile=amygdala]');
  await shot('mobile-brain');
  await test(()=>{
    const drawer=document.getElementById('drawer');
    return !drawer.inert && !document.getElementById('panel-details').open && drawer.offsetTop>300 &&
      document.documentElement.scrollWidth<=innerWidth && anatomy.state.sel?.id==='amygdala';
  });
  await send('Emulation.clearDeviceMetricsOverride');
  await delay(250);
  await click('[data-mode=body]');
  await test(()=>!anatomy.brain && !anatomy.scene.getObjectByName('Functional associations') &&
    anatomy.meshes.filter(m=>m.visible).length>1000 && !anatomy.state.sel);
  await test(async ()=>{
    const a=anatomy;
    a.goTo('biceps_brachii','L');a.toggleIsolate();a.finishTween();
    const saved=a.camera.position.clone();
    a.clip.on=true;a.updateClip();
    await a.setMode('brain','networks','sn');a.finishTween();
    if (a.clip.on || a.brain.network!=='sn') return false;
    await a.setMode('body');a.finishTween();
    return a.state.isolated && a.state.sel.id==='biceps_brachii' && a.clip.on && a.camera.position.distanceTo(saved)<.00001;
  });
  await click('[data-study=combined]');
  await delay(600);
  console.log('Brain isolation, ray picking, landmark and regional profiles, network arcs, mobile and body restoration passed');
}
