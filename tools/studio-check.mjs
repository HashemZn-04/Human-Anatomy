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
  console.log('Environments and idle rendering passed');
}
