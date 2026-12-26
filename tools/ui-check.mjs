// The quiet interface: every control stays reachable, and hidden state always announces itself.
import assert from 'node:assert/strict';

export default async function ui(ev, shot, send, delay) {
  const ok = async (test, msg) => assert.ok(await ev(typeof test === 'string' ? test : '('+test.toString()+')()'), msg || test.toString());
  const press = async (type, x, y) => { for (const t of ['mousePressed','mouseReleased']) await send('Input.dispatchMouseEvent',{type:t,x,y,button:'left',buttons:t==='mousePressed'?1:0,clickCount:1}); };
  const moveTo = (x,y) => send('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});
  await ev(`(() => {
    window.$ = s => document.querySelector(s);
    // Centre of an element if a pointer there would really reach it.
    window.spot = el => {
      if (typeof el === 'string') el = $(el);
      if (!el?.checkVisibility({opacityProperty:!el?.matches('input'),visibilityProperty:true}) || el.closest('[inert]')) return null;
      el.scrollIntoView({block:'nearest'});
      const r = el.getBoundingClientRect(), x = r.x+r.width/2, y = r.y+r.height/2, hit = document.elementFromPoint(x,y);
      return hit && (el.contains(hit) || hit.closest('label')?.contains(el)) ? [x,y,r.width,r.height] : null;
    };
  })()`);
  const click = async selector => {
    // The toolbar slides when a panel opens or closes, so wait until the target stands still.
    let at, last;
    do { last = String(at); at = await ev(`new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(spot(${JSON.stringify(selector)})))))`); } while (String(at) !== last);
    assert.ok(at, 'Cannot reach '+selector);
    await moveTo(at[0],at[1]);
    await press('click',at[0],at[1]);
    await delay(60);
  };
  const reach = async (names, where) => {
    const lost = await ev(`${JSON.stringify(names)}.filter(s=>{const all=[...document.querySelectorAll(s)];return !all.length||all.some(e=>!spot(e))})`);
    assert.deepEqual(lost,[],'Unreachable '+where);
  };
  const size = async (width,height,mobile=false) => {
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
    await send('Emulation.setTouchEmulationEnabled',{enabled:mobile});
    await delay(350);
  };
  await ev("localStorage.removeItem('anatomy.adjust')");

  // One type family. Numbers used to fall back to a coding font.
  await ok(() => {
    const family = getComputedStyle(document.body).fontFamily;
    return !/mono|consol/i.test(family) && document.fonts.check("13px 'IBM Plex Sans'") && [...document.body.querySelectorAll('*')].filter(e => getComputedStyle(e).fontFamily !== family).map(e => e.outerHTML.slice(0,90)).join() === '';
  }, 'Mixed type families');

  // At rest: an eye and a name per layer.
  await ok(() => !document.querySelector('.slider').checkVisibility() && !document.querySelector('.layer-head output').checkVisibility() && $('#layer-status').textContent === '5 of 6', 'Layers are not quiet at rest');
  await ok(() => { const r = $('.rail-scroll'); return r.scrollHeight <= r.clientHeight && $('#origin a').checkVisibility(); }, 'The default rail should fit without scrolling');
  await reach(['#search','[data-mode]','[data-study]','[data-k=on]','#layers-adjust','.rail-scroll > .fold > summary:not([hidden])','#origin a','#view-toggle','#btn-reset','#env-toggle','#help-toggle','#gizmo button[data-axis-view=front]','#open-drawer','#panel-details > summary'],'at rest');

  // Solo appears under the pointer, in place, and is really clickable.
  const [x,y] = await ev("spot('[data-layer=\"2\"] .name')");
  await moveTo(x,y); await delay(180);
  await click('[data-layer="2"] [data-k=solo]');
  await ok("anatomy.state.solo===2 && $('#layer-status').textContent==='Solo: Muscular' && $('#solo-indicator').hidden",'Solo in the rail');
  await click('#panel-details > summary');
  await delay(250);
  await ok("!$('#solo-indicator').hidden && $('#solo-indicator').textContent.includes('Muscular')",'Solo is silent with the rail closed');
  await ev("anatomy.goTo('biceps_brachii')");
  await delay(250);
  await click('#solo-indicator');
  await ok("anatomy.state.solo===null && $('#solo-indicator').hidden && document.activeElement.id==='btn-reset'",'Solo chip');
  await click('#open-panel');
  await delay(250);

  // Adjust reveals the whole mixer. Values speak up afterwards only when they differ.
  await click('#layers-adjust');
  await reach(['[data-k=opacity]','[data-k=solo]','[data-k=peel]:not([data-peel][hidden] *)'],'in Adjust');
  await ev(`for (const [s,v] of [['[data-layer="3"] [data-k=opacity]',30],['[data-layer="2"] [data-k=peel]',1]]) { $(s).value=v; $(s).dispatchEvent(new Event('input',{bubbles:true})); }`);
  await ok("$('[data-layer=\"3\"] .pass').checkVisibility() && $('[data-layer=\"2\"] [data-peel] output').checkVisibility()",'Pass-through hint or peel value');
  await shot('controls');
  await click('#layers-adjust');
  await ok("$('[data-layer=\"3\"] output').checkVisibility() && $('[data-layer=\"3\"] output').textContent==='30%' && $('[data-layer=\"2\"] .peeled').checkVisibility() && !$('[data-layer=\"4\"] output').checkVisibility()",'Changed values stay visible at rest');
  await click('[data-study=combined]');
  await ev('anatomy.finishTween()');

  // Tissue types, cross-section, tree and import.
  await click('#tissue-menu > summary');
  await reach(['[data-tissue]','#schematics'],'in Tissue types');
  await click('[data-tissue=tendon]');
  await ok("$('#filter-status').textContent==='4 off'",'Tissue status');
  await click('#schematics');
  await ok("$('#filter-status').textContent==='4 off · Schematics off'",'Schematic status');
  await click('#schematics');
  await click('#tissue-menu > summary');
  await click('#section-menu > summary');
  await reach(['#clip-on','[data-scope]','[data-axis]'],'in Cross-section');
  await click('[data-scope=body]');
  await click('[data-axis=y]');
  await ok("anatomy.clip.on && anatomy.clip.axis==='y' && $('#cut-status').textContent==='Axial 50%'",'One click starts a cut');
  await reach(['#clip-pos','#clip-flip','#clip-reset','#clip-edit','#clip-indicator'],'while cutting');
  await click('[data-axis=x]');
  await ok("[...document.querySelectorAll('[data-pos]')].filter(e=>e.checkVisibility()).length===1 && $('#clip-pos').dataset.pos==='x'",'One slider for the active plane');
  // Reading about a structure hides the rail. The chip leads back to the slider and keeps the selection.
  await ev("anatomy.goTo('heart');anatomy.finishTween()");
  await delay(300);
  await ok("$('#panel').inert",'The inspector replaces the rail at this width');
  await reach(['#d-focus','#d-isolate','#d-hide','#d-close','#collapse-drawer','#notes summary'],'in the inspector');
  await click('#clip-edit');
  await delay(250);
  await ok("document.activeElement.id==='clip-pos' && !!spot('#clip-pos') && anatomy.state.sel.id==='heart'",'Cut chip');
  await click('#clip-indicator');
  await ok("!anatomy.clip.on && $('#clip-edit').hidden && document.activeElement.id==='btn-reset'",'Turning off the cut');
  await click('#section-menu > summary');
  await click('#structure-menu > summary');
  await reach(['#tree > details > summary'],'in Browse structures');
  await ok("$('#count').checkVisibility() && $('#count').textContent==='2,074'");
  await click('#structure-menu > summary');
  await click('#external > summary');
  await ok("!!spot('.file-target') && $('#btn-rig').checkVisibility()",'External model');
  await click('#external > summary');
  for (const [button,items] of [['#view-toggle','#views button'],['#env-toggle','#environments button'],['#help-toggle','#shortcuts a']]) {
    await click(button);
    await reach([items],'in '+button);
    if (button==='#view-toggle') await shot('menu');
  }
  await click('#help-toggle');

  // Hide leaves a count behind, and Show hidden brings everything back.
  await ev("anatomy.goTo('heart');anatomy.finishTween()");
  await delay(250);
  await ok(() => { // The warning sits directly after the training advice it qualifies.
    const topics = [...document.querySelectorAll('#notes [data-topic]')].map(e => e.dataset.topic);
    return topics.indexOf('redFlags') === topics.indexOf('training') + 1 && $('#notes [data-topic=redFlags]').open;
  }, 'When to seek help is buried');
  await click('#d-hide');
  await click('#btn-unhide');
  await ok("!anatomy.state.hidden.size && document.activeElement.id==='btn-reset'",'Show hidden');

  // The brain rail scrolls to its last group.
  const opened = await ev("anatomy.setMode('brain').then(ok=>{anatomy.finishTween();return ok||document.body.innerText.match(/Could not[^\\n]*/)?.[0]||'cancelled'})");
  assert.equal(opened,true,'Brain mode did not open: '+opened);
  await delay(300);
  await reach(['#brain-views button','#brain-structures > details > summary','#external > summary'],'in the brain rail');
  await ev("$('.rail-scroll').scrollTop=0");
  await send('Input.dispatchMouseEvent',{type:'mouseWheel',x:140,y:500,deltaX:0,deltaY:3000});
  await delay(400);
  await ok("(()=>{const e=$('#external').getBoundingClientRect(),f=$('#origin').getBoundingClientRect();return $('.rail-scroll').scrollTop>0&&e.bottom<=f.top+1&&f.bottom<=innerHeight+1})()",'The brain rail does not scroll');
  await click('[data-brain-view=networks]');
  await reach(['#network-list button'],'in the network list');
  await ev("anatomy.setMode('body')");
  await delay(300);

  // Every state at once must fit between the rails and clear the gizmo, at each layout width.
  const layout = async (width,height,mobile) => {
    await size(width,height,mobile);
    const bad = await ev(`(()=>{
      const r=s=>$(s).getBoundingClientRect(), t=r('#camera-tools'), g=r('#gizmo'), out=[];
      const left=$('#panel').inert||${!!mobile}?0:r('#panel').right, right=$('#drawer').inert?innerWidth:r('#drawer').left;
      if (t.left<left||t.right>right) out.push('toolbar '+[left,t.left,t.right,right]);
      if (t.right>g.left&&t.top<g.bottom&&t.bottom>g.top) out.push('gizmo '+[t.right,g.left]);
      for (const s of ['.rail-scroll','#presets','#origin']) if ($(s).scrollWidth>$(s).clientWidth+1) out.push(s+' overflows');
      const min=${mobile?40:24};
      for (const b of document.querySelectorAll('#camera-tools > button, #camera-tools > .tool > button')) if (b.checkVisibility()&&(b.offsetHeight<min||b.offsetWidth<24)) out.push(b.id+' is '+b.offsetWidth+'x'+b.offsetHeight);
      return out;
    })()`);
    assert.deepEqual(bad,[],width+'x'+height);
  };
  await ev(`(()=>{const a=anatomy;a.goTo('heart');a.hideSelected();Object.assign(a.clip,{on:true,axis:'z',scope:'body'});a.updateClip();$('[data-layer="3"] [data-k=solo]').click();a.finishTween()})()`);
  for (const width of [1024,1130,1264,1600]) await layout(width,805);
  await ev("$('#open-drawer').click()");
  await layout(1360,805);
  await ev("$('#panel-details').open=false");
  await delay(200);
  await layout(1024,805);
  await ev("$('#collapse-drawer').click()");

  // Phones: a half-height sheet keeps the body in view, stays open for presets and grows for typing.
  for (const width of [500,600,640,360,390]) await layout(width,780,true);
  await ev("anatomy.unhideAll();$('[data-study=combined]').click();anatomy.finishTween()");
  await delay(100);
  await ev("$('#mobile-layers').click()");
  await delay(700);
  await click('#layers-adjust');
  await reach(['[data-study]','[data-k=on]','[data-k=opacity]','[data-k=solo]','.rail-scroll > .fold > summary','#origin a'],'in the phone sheet');
  const targets = async root => assert.deepEqual(await ev(`[...$('${root}').querySelectorAll('button,.visibility,.seg > label,input[type=range],summary')].filter(e=>e.checkVisibility()&&e.offsetHeight<40).map(e=>(e.id||e.textContent.trim().slice(0,20))+' '+e.offsetHeight)`),[],'Small touch targets in '+root);
  await ev("$('#section-menu').open=true;$('[data-axis=x]').click()");
  await targets('#panel');
  await ev("$('#clip-on').click();$('#section-menu').open=false;$('[data-study=combined]').click();anatomy.finishTween()");
  await click('[data-study=nerves]');
  await ev('anatomy.finishTween()');
  await delay(350);
  await ok("$('#panel-details').open && $('#panel').offsetTop>innerHeight*.35 && $('[data-study=nerves]').getAttribute('aria-pressed')==='true'",'A preset closes the sheet');
  await ok(() => { // The whole body fits above the sheet.
    const v = anatomy.HOME.target.clone(), a = anatomy, y = h => (1 - v.set(0,h,0).project(a.camera).y) / 2 * innerHeight;
    return y(1.72) > 44 && y(0) < $('#panel').offsetTop + 4;
  }, 'The sheet covers the body');
  await shot('mobile-layers');
  await ev("$('#search').focus()");
  await delay(120);
  await ok("$('#panel').offsetTop===48 && $('#panel').offsetHeight>innerHeight-60",'Search needs the full height');
  // The tap that leaves the search field must still land, although the sheet shrinks afterwards.
  await click('[data-study=skeletal]');
  await ok("$('[data-study=skeletal]').getAttribute('aria-pressed')==='true'",'A tap after searching is lost');
  await delay(350);
  await ok("$('#panel').offsetTop>innerHeight*.35",'The sheet stays tall after searching');

  // The body fills the screen again after the sheet closes, also mid-flight and after a visit to the brain.
  const framed = async what => { // a busy computer may notice the closed sheet late
    for (let i = 0; i < 20; i++) {
      await ev('anatomy.finishTween()');
      if (await ev("(()=>{const h=y=>anatomy.HOME.target.clone().set(0,y,0).project(anatomy.camera).y;return (h(1.72)-h(0))/2*innerHeight})()")>380) return;
      await delay(100);
    }
    assert.fail('The body stays small after '+what);
  };
  await ev('anatomy.finishTween()');
  await delay(150); // Let a frame apply the zoom limits to the resting camera.
  await ev("$('#panel-details').open=false");
  await delay(120);
  await framed('closing the sheet');
  await ev("$('#mobile-layers').click()");
  await delay(120);
  await ev("anatomy.finishTween();$('[data-study=combined]').click();$('#mobile-layers').click()");
  await delay(120);
  await framed('closing the sheet during a flight');
  await ev("$('#mobile-layers').click()");
  await delay(120);
  assert.equal(await ev("anatomy.finishTween();anatomy.setMode('brain')"),true);
  await delay(300);
  await ev("$('#mobile-layers').click();anatomy.setMode('body')");
  await delay(300);
  await framed('a visit to the brain');
  await ev("$('#view-toggle').click()");
  await targets('#views');
  await ev("$('#view-toggle').click()");

  // With a structure selected: side and actions share one row that stays put, orientation stays above the sheet,
  // and closing the sheet leaves Focus and Isolate within reach.
  await ev("anatomy.goTo('supraspinatus','R');anatomy.finishTween()");
  await delay(400);
  await ok(() => {
    const r = s => $(s).getBoundingClientRect(), side = r('#d-side'), act = r('.actions'), g = r('#gizmo'), sheet = r('#drawer');
    return Math.abs(side.top-act.top)<2 && side.right<=act.left && $('#d-path').offsetHeight<=40 && $('#gizmo').checkVisibility() && g.bottom<=sheet.top && g.top>48;
  }, 'The phone inspector layout');
  await ok("$('#selection').scrollTop=400,$('.controls').getBoundingClientRect().top<=$('#selection').getBoundingClientRect().top+1",'The actions scroll away');
  await targets('#d-body .controls');
  await shot('mobile-inspector');
  // The touch areas of the orientation letters overlap. The nearest letter must win from any angle.
  await ok(() => {
    const names = ['front','back','left','right','top','bottom'], wrong = [];
    for (const eye of [[.6,.2,.8],[-.5,.3,.8],[.8,-.3,-.5],[-.9,.1,-.4]]) for (const name of names) {
      anatomy.controls.setMode('turntable');
      anatomy.flyTo(anatomy.controls.target.clone().set(...eye).normalize().add(anatomy.controls.target), anatomy.controls.target.clone(), 0);
      anatomy.finishTween(); anatomy.controls.update();
      const b = $(`#gizmo [data-axis-view=${name}]`), r = b.getBoundingClientRect(), x = r.x+r.width/2, y = r.y+r.height/2;
      const crowded = [...document.querySelectorAll('#gizmo button')].some(c => { const q = c.getBoundingClientRect(); return c !== b && Math.hypot(q.x-r.x,q.y-r.y) < 3; });
      if (crowded) continue;
      document.elementFromPoint(x,y).dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:x,clientY:y,detail:1}));
      anatomy.finishTween();
      const d = anatomy.camera.position.clone().sub(anatomy.controls.target).normalize(), i = names.indexOf(name), want = [d.z,-d.z,d.x,-d.x,d.y,-d.y][i];
      if (want < .99) wrong.push(name+' '+want.toFixed(2));
    }
    return wrong.length ? console.error(wrong.join()) : true;
  }, 'A tap on an orientation letter turned to another side');
  await ev("$('#collapse-drawer').click()");
  await delay(400);
  await reach(['#btn-focus','#btn-isolate','#open-drawer'],'under a closed phone sheet');
  await ok("$('#btn-isolate').click(),anatomy.state.isolated && $('#btn-isolate').textContent==='Show all'",'Isolate from the bar');
  await ev("anatomy.select(null)");
  await ok("!$('#btn-focus').checkVisibility()",'Focus shows without a selection');

  // Two taps to a common problem, and the list in the rail comes into sight when it opens.
  await ev("$('#mobile-inspect').click()");
  await delay(400);
  await reach(['#common [data-problem=outer_elbow_pain]'],'on the empty phone inspector');
  await ev("$('#common [data-problem=outer_elbow_pain]').click();anatomy.finishTween()");
  await ok("anatomy.state.sel.topic==='outer_elbow_pain'",'A common problem from the empty inspector');
  await ev("anatomy.select(null);$('#mobile-search').click();$('#search').blur();$('#problem-menu > summary').click()");
  await delay(900);
  await ok(() => { const r = $('#problems button').getBoundingClientRect(); return r.top > $('#panel').getBoundingClientRect().top && r.bottom < innerHeight && r.height >= 40; }, 'The opened list is out of sight');
  await ev("$('#problem-menu').open=false");
  await send('Emulation.setTouchEmulationEnabled',{enabled:false});
  await send('Emulation.clearDeviceMetricsOverride');
  await delay(200);

  // The mixer stays as the user left it.
  await ev('location.reload()');
  await delay(600);
  for (let i=0; i<80 && !await ev('!!window.anatomy'); i++) await delay(100);
  await ok("document.querySelector('#layers').classList.contains('adjust')",'Adjust is forgotten');
  console.log('Quiet rail, state chips, every control, fonts, scrolling, widths and phone sheet passed');
}
