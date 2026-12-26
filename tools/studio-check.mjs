import assert from 'node:assert/strict';

export default async function studio(ev, shot, send, delay) {
  const assertPage = async fn => assert.ok(await ev('(' + fn.toString() + ')()'), fn.toString());
  await delay(350);
  const times = {};
  for (const env of ['forest', 'alaska', 'holo']) {
    times[env] = await ev(`(() => {
      const start = performance.now();
      document.getElementById('env-toggle').click();
      document.querySelector('[data-env=${env}]').click();
      return Math.round(performance.now()-start);
    })()`);
    assert.equal(await ev("anatomy.environments.current"),env);
    assert.equal(await ev("localStorage.getItem('anatomy.environment')"),env);
    await ev('Promise.resolve(anatomy.environments.ready).then(()=>document.activeElement.blur())');
    if (env!=='holo') await shot(env);
    else await delay(350);
    await assertPage(async () => {
      const a=window.anatomy, gl=a.renderer.getContext();
      if (!a.scene.getObjectByName('Anatomy sky')?.visible || gl.getError()!==gl.NO_ERROR) return false;
      const before=a.frame.count;
      for(let i=0;i<5;i++) {
        a.canvas.dispatchEvent(new PointerEvent('pointermove',{clientX:innerWidth-50-i,clientY:110}));
        await new Promise(requestAnimationFrame);
      }
      return a.frame.count===before;
    });
  }
  console.log('Environment switch CPU ms', times);
  for (const [name,sign] of [['bottom',-1], ['top',1]]) {
    await ev(`document.getElementById('view-toggle').click();document.querySelector('[data-view=${name}]').click();anatomy.finishTween()`);
    await delay(180);
    const y = await ev('anatomy.camera.position.clone().sub(anatomy.controls.target).normalize().y');
    assert.ok(Math.abs(y-sign)<1e-7, name+' alignment');
    await assertPage(()=>anatomy.renderer.getContext().getError()===0);
  }
  // Drag through the zenith. An upright-only controller would clamp or flip.
  const mouse = (type,y,buttons) => send('Input.dispatchMouseEvent',{type,x:782,y,button:'left',buttons});
  await mouse('mousePressed',310,1);
  await mouse('mouseMoved',355,1);
  await mouse('mouseReleased',355,0);
  await delay(400);
  await assertPage(()=>anatomy.camera.up.z<-.8 && anatomy.camera.position.z < anatomy.controls.target.z);
  await ev("anatomy.view('top');anatomy.finishTween()");
  await delay(80);
  for (let i=0; i<18; i++) {
    await ev("anatomy.canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:-1200,clientX:777,clientY:368}))");
  }
  await delay(150);
  await assertPage(()=>{
    const a=anatomy, d=a.controls.getDistance();
    return d<=.002 && a.camera.near>0 && a.camera.near<d*.1 && a.camera.projectionMatrix.elements.every(Number.isFinite);
  });
  await ev("anatomy.resetCamera();anatomy.finishTween();document.activeElement.blur()");
  await delay(250);
  console.log('Both poles, continuous pitch, millimetre zoom and idle rendering passed');
}
