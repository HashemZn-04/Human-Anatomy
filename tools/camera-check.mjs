// Camera comfort: level horizon, poles, pivots, zoom, gizmo and idle frames, driven by real Chrome input.
import assert from 'node:assert/strict';

export default async function camera(ev, shot, send, delay) {
  const X = 782, Y = 368;
  const mouse = (type, x, y, extra={}) => send('Input.dispatchMouseEvent',{type,x,y,button:'left',buttons:type==='mouseReleased'?0:1,...extra});
  const drag = async (dx, dy, steps=12, extra={}, x=X, y=Y) => {
    await mouse('mousePressed',x,y,extra);
    for (let i=1; i<=steps; i++) { await mouse('mouseMoved',x+dx*i/steps,y+dy*i/steps,extra); await delay(12); }
    await mouse('mouseReleased',x+dx,y+dy,extra);
  };
  // Record every rendered frame, so a tilt or flip halfway through a move also fails.
  await ev(`(() => {
    const a=anatomy, hook=a.hooks.camera;
    window.track=[];
    a.hooks.camera=()=>{
      hook();
      const m=a.camera.matrixWorld.elements, c=a.controls;
      track.push({roll:m[1], up:m[5], phi:c.getPolarAngle(), theta:c.getAzimuthalAngle(), d:c.getDistance(), near:a.camera.near, t:performance.now(),
        ok:[...m,...a.camera.projectionMatrix.elements].every(Number.isFinite)});
    };
    window.home=()=>{a.controls.setMode('turntable');a.select(null);a.resetCamera();a.finishTween();};
  })()`);
  const wrap = a => Math.atan2(Math.sin(a),Math.cos(a));
  // Idle means a 200 ms stretch without a single redraw.
  const settled = async name => assert.ok(await ev(`(async()=>{
    for (let i=0, n=-1; i<20; i++) {
      if (n===anatomy.frame.count) return true;
      n=anatomy.frame.count;
      await new Promise(r=>setTimeout(r,200));
    }
  })()`), name+' keeps drawing while idle');
  const take = async (name, level=true) => {
    const t = await ev('track.splice(0)');
    assert.ok(t.length, name+' drew nothing');
    for (const [i,f] of t.entries()) {
      assert.ok(f.ok && f.near>0 && f.near<=f.d*.1+1e-12, name+' matrices and near plane');
      if (!level) continue;
      assert.ok(Math.abs(f.roll)<1e-9 && f.up>0, name+' tilted the horizon: '+f.roll);
      assert.ok(f.phi>=.008-1e-9 && f.phi<=Math.PI-.008+1e-9, name+' crossed a pole');
      if (i) assert.ok(Math.abs(wrap(f.theta-t[i-1].theta))<1.2, name+' flipped heading');
    }
    return t;
  };
  const reset = async () => { await ev('home()'); await settled('Reset'); await ev('track.length=0'); };

  await reset();
  for (const [dx,dy] of [[260,0],[180,140],[-240,-190],[0,120]]) { await drag(dx,dy); await delay(60); }
  await settled('Turntable drag');
  let t = await take('Turntable drag');
  for (let i=1; i<t.length; i++) assert.ok(Math.abs(wrap(t[i].theta-t[i-1].theta))<=.0751,'Angular step cap');

  // No drift after release, even from a violent flick.
  await drag(420,0,3);
  await delay(80);
  const rest = await ev('anatomy.controls.getAzimuthalAngle()');
  await delay(300);
  assert.equal(await ev('anatomy.controls.getAzimuthalAngle()'),rest,'Camera drifts after release');
  await take('Flick');

  // Push against each pole, then spin there. The heading may only follow the horizontal drag.
  for (const [name,sign,end] of [['Zenith',1,.008],['Nadir',-1,Math.PI-.008]]) {
    await reset();
    for (let i=0; i<7; i++) await drag(0,sign*300,20,{},X,sign>0?250:560);
    await delay(150);
    t = await take(name+' drag');
    assert.ok(Math.abs(t.at(-1).phi-end)<.01, name+' unreachable: '+t.at(-1).phi);
    assert.ok(Math.abs(wrap(t.at(-1).theta-t[0].theta))<1e-6, name+' changed heading');
    await drag(-200,0);
    await settled(name+' spin');
    t = await take(name+' spin');
    assert.ok(t.at(-1).theta-t[0].theta>.2, name+' spin direction');
    if (name==='Nadir') await shot('nadir');
  }

  // Presets and gizmo handles share view(). Click the real handles, including from behind.
  await reset();
  const axes = {right:[-1,0,0],back:[0,0,-1],top:[0,1,0],bottom:[0,-1,0],left:[1,0,0],front:[0,0,1]};
  for (const [name,axis] of Object.entries(axes)) {
    await ev(`document.querySelector('[data-axis-view=${name}]').click()`);
    await settled('Gizmo '+name);
    t = await take('Gizmo '+name);
    assert.ok(t.length>3, 'Gizmo '+name+' cut instead of easing');
    const dir = await ev('anatomy.camera.position.clone().sub(anatomy.controls.target).normalize().toArray()');
    assert.ok(axis.every((v,i)=>Math.abs(v-dir[i])<.0081), name+' alignment '+dir);
    assert.ok(await ev(`(()=>{const b=document.querySelector('[data-axis-view=${name}]'),r=b.getBoundingClientRect(),g=document.getElementById('gizmo').getBoundingClientRect();
      return Math.hypot(r.x+r.width/2-g.x-36,r.y+r.height/2-g.y-36)<1 && document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===b})()`), name+' handle faces the viewer');
  }
  // The gizmo must stay clear of the inspector and the toolbar.
  await ev("anatomy.goTo('biceps_brachii','R');anatomy.finishTween()");
  await delay(350);
  assert.ok(await ev(`(()=>{const r=id=>document.getElementById(id).getBoundingClientRect(),g=r('gizmo'),t=r('camera-tools');
    return g.right<=r('drawer').left && (t.right<=g.left || t.top>=g.bottom)})()`),'Gizmo overlaps the inspector or toolbar');
  await shot('gizmo');

  // Double-click: the pivot lands on the surface under the first press.
  await reset();
  const point = await ev(`anatomy.hitAt(${X},${Y}).point.toArray()`);
  for (const clickCount of [1,2]) { await mouse('mousePressed',X,Y,{clickCount}); await mouse('mouseReleased',X,Y,{clickCount}); }
  await settled('Double-click');
  const target = await ev('anatomy.controls.target.toArray()');
  assert.ok(Math.hypot(...target.map((v,i)=>v-point[i]))<1e-6,'Double-click pivot '+target+' expected '+point);
  assert.ok(await ev('!!anatomy.state.sel'),'Double-click lost the selection');
  await take('Double-click');

  // Zoom keeps the surface under the cursor, all the way to a millimetre, and back out.
  await reset();
  const wheel = (deltaY,x=X,y=Y) => send('Input.dispatchMouseEvent',{type:'mouseWheel',x,y,deltaX:0,deltaY});
  const px=X+40, py=Y-60;
  await ev(`window.anchor=anatomy.hitAt(${px},${py}).point`);
  for (let i=0; i<6; i++) { await wheel(-120,px,py); await delay(40); }
  await settled('Wheel zoom');
  const off = await ev(`(()=>{const p=anchor.clone().project(anatomy.camera);return Math.hypot((p.x+1)/2*innerWidth-${px},(1-p.y)/2*innerHeight-${py})})()`);
  assert.ok(off<1.5,'Surface slid '+off+' px from the cursor while zooming');
  t = await take('Wheel zoom');
  assert.ok(t.at(-1).d<t[0].d*.7,'Wheel zoom distance');
  for (let i=1; i<t.length; i++) assert.ok(t[i].d/t[i-1].d>.8,'Zoom step cap');
  for (let i=0; i<60 && await ev('anatomy.controls.getDistance()')>.0011; i++) { await wheel(-1200,px,py); await delay(50); }
  await settled('Millimetre zoom');
  t = await take('Millimetre zoom');
  assert.ok(t.at(-1).d<=.0011,'Millimetre zoom stopped at '+t.at(-1).d);
  assert.ok(await ev(`anatomy.camera.near < anatomy.hitAt(${px},${py}).point.distanceTo(anatomy.camera.position)*.5`),'Near plane cuts the specimen');
  assert.equal(await ev('anatomy.renderer.getContext().getError()'),0);
  for (let i=0; i<25; i++) { await wheel(1200); await delay(25); }
  await delay(200);
  await take('Zoom out');

  // Panning holds a point at the pivot depth under the cursor.
  await reset();
  await ev('window.anchor=anatomy.controls.target.clone()');
  const at = () => ev('(()=>{const p=anchor.clone().project(anatomy.camera);return [(p.x+1)/2*innerWidth,(1-p.y)/2*innerHeight]})()');
  for (const extra of [{button:'right',buttons:2},{modifiers:8}]) {
    const a = await at();
    await drag(90,-50,8,extra);
    await delay(200);
    const b = await at();
    assert.ok(Math.hypot(b[0]-a[0]-90,b[1]-a[1]+50)<1.5,'Pan is not 1:1: '+a+' to '+b);
  }
  await take('Pan');

  // Free Orbit is opt-in, persists, tumbles past the pole and returns level.
  await reset();
  assert.equal(await ev('anatomy.controls.mode'),'turntable');
  await ev("document.querySelector('[data-orbit=free]').click()");
  assert.equal(await ev("localStorage.getItem('anatomy.orbit')"),'free');
  for (let i=0; i<4; i++) await drag(60,300,20,{},X,250);
  await delay(150);
  t = await take('Free Orbit',false);
  assert.ok(t.some(f=>f.up<0),'Free Orbit did not tumble');
  await ev("document.querySelector('[data-orbit=turntable]').click();track.length=0;anatomy.invalidate()");
  await settled('Back to turntable');
  assert.ok(await ev('Math.abs(anatomy.camera.matrixWorld.elements[1])<1e-9 && anatomy.camera.matrixWorld.elements[5]>0'),'Turntable did not level the horizon');

  // Brain Explorer uses the same controller.
  await ev('home()');
  await ev("anatomy.setMode('brain').then(()=>anatomy.finishTween())");
  await delay(300);
  await ev('track.length=0');
  await drag(200,150);
  await settled('Brain drag');
  await take('Brain drag');
  await ev("anatomy.setMode('body')");
  await settled('Brain exit');
  await take('Brain exit');
  await reset();

  // Reduced motion: camera moves cut straight to the end.
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  assert.ok(await ev("anatomy.view('left'),Math.abs(anatomy.controls.getAzimuthalAngle()-Math.PI/2)<1e-6"),'Reduced motion still animates');
  await send('Emulation.setEmulatedMedia',{features:[]});
  await reset();
  await ev('document.activeElement.blur()');
  console.log('Level horizon, poles, gizmo, pivots, zoom, pan, Free Orbit and idle frames passed');
}
