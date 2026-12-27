// Ready-made views, sharing and the light page behind a patient link.
import assert from 'node:assert/strict';

export default async function topics(ev, shot, send, delay, layers) {
  const ok = async (test, msg) => assert.ok(await ev(typeof test === 'string' ? test : '('+test.toString()+')()'), msg || test.toString());
  const base = await ev("location.origin + location.pathname");
  const go = async url => {
    await send('Page.navigate', { url:'about:blank' }); // a change of fragment alone would not load the page again
    await send('Page.navigate', { url });
    for (let i = 0; i < 150; i++) {
      if (await ev("!!window.anatomy && location.protocol === 'http:'").catch(() => false)) return ev("window.$ = s => document.querySelector(s); 0");
      await delay(100);
    }
    throw Error('Timed out opening ' + url);
  };
  const size = (width, height, mobile = false) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor:1, mobile });
  await ev("window.$ = s => document.querySelector(s); 0");

  // One closed row in the rail holds them all, in alphabetical order.
  await ok(() => {
    const buttons = [...document.querySelectorAll('#problems button')], names = buttons.map(b => b.textContent);
    return !$('#problem-menu').open && names.length === [...anatomy.topics.values()].filter(t => !t.kind).length && names.join() === names.toSorted((a, b) => a.localeCompare(b, 'en')).join();
  }, 'The list of common problems');
  await ev("$('#problem-menu').open = true; $('[data-problem=sciatica]').click(); anatomy.finishTween(); 0");
  await shot('topic');

  // Every view, side and angle draws its structures, frames them and keeps a clear nerve.
  const broken = await ev(`(async () => {
    const a = anatomy, bad = [], { Box3, Vector3 } = await import('three');
    const inRect = (v, rect) => { const p = v.clone().project(a.camera), x = (p.x + 1) / 2 * innerWidth, y = (1 - p.y) / 2 * innerHeight; return x > rect.left && x < rect.right && y > rect.top && y < rect.bottom; };
    for (const [id, t] of a.topics) for (const side of t.side === 'both' ? [null] : ['L', 'R', 'both']) {
      const at = id + ' ' + side, s = side === 'both' ? null : side;
      if (!a.showTopic(id, side)) { bad.push(at + ' did not open'); continue; }
      const shown = new Set(t.show.flatMap(id => a.meshesOf({ id, side:s })));
      for (const id of [...t.show, ...t.context]) if (!a.meshesOf({ id, side:s }).length) bad.push(at + ' lacks ' + id);
      for (const m of a.meshes) {
        const o = m.visible ? m.material.opacity : 0;
        if (shown.has(m) ? o < .48 : o > .15) { bad.push(at + ' ' + m.name + ' is drawn at ' + o); break; }
        if (shown.has(m) && /nerve|ligament|bone/.test(m.userData.tissue) && !/retinaculum/.test(m.userData.id) && o < 1) { bad.push(at + ' ' + m.name + ' should be solid'); break; }
      }
      if (s && a.state.group.values().some(m => m.userData.side && m.userData.side !== s)) bad.push(at + ' shows the other side');
      for (const [i, angle] of t.angles.entries()) {
        a.frameTopic(a.state.sel, i); a.finishTween(); a.camera.updateMatrixWorld();
        const box = new Box3();
        for (const id of angle.frame ?? t.show) for (const m of a.meshesOf({ id, side:s })) box.expandByObject(m);
        const c = box.getCenter(new Vector3()), rect = a.hud.rect();
        if (!inRect(c, rect)) bad.push(at + ' ' + angle.name + ' is off centre');
        if (a.camera.position.distanceTo(c) < box.getSize(new Vector3()).length() / 2) bad.push(at + ' ' + angle.name + ' starts inside the model');
      }
    }
    return bad;
  })()`);
  assert.deepEqual(broken, []);
  await ok("anatomy.showTopic('low_back_pain', 'L') && anatomy.state.sel.side === null && !anatomy.showTopic('nonsense')", 'A view without sides, or without a name');

  // Opening one part keeps the view around it, and nothing leads on to exercises.
  await ev("anatomy.showTopic('sciatica', 'R'); $('[data-part=piriformis]').click(); anatomy.finishTween(); 0");
  await ok(() => {
    const { state } = anatomy, disc = anatomy.meshesOf({ id:'intervertebral_disc_l5_s1' })[0], bone = anatomy.meshesOf({ id:'sacrum' })[0];
    return state.isolated && state.sel.id === 'piriformis' && state.sel.side === 'R' && state.sel.within.topic === 'sciatica'
      && disc.material.opacity === .35 && bone.material.opacity === .14 && !$('[data-topic=training],[data-topic=resolution],[data-topic=maintenance]');
  }, 'A part inside a view');
  await ev("$('#d-path [data-problem=sciatica]').click(); 0");
  await ok("anatomy.state.sel.topic === 'sciatica' && anatomy.state.sel.side === 'R' && !$('#notes').textContent.match(/exercise|stretch|strengthen/i)", 'The way back to the view');
  await ev("anatomy.select(anatomy.meshesOf({ id:'sciatic_nerve', side:'R' })[0]); 0");
  await ok("anatomy.state.isolated && anatomy.state.sel.within?.topic === 'sciatica'", 'Picking on the model keeps the view');
  await ev("window.gone = [...anatomy.state.group]; anatomy.hideSelected(); 0");
  await ok("anatomy.state.sel.topic === 'sciatica' && gone.length && gone.every(m => !m.visible)", 'Hiding a part returns to the view');
  await ev("$('#schematics').click(); 0");
  await ok("anatomy.state.sel?.topic === 'sciatica' && anatomy.state.isolated", 'Switching reconstructions keeps the view');
  await ev("$('#schematics').click(); anatomy.unhideAll(); anatomy.toggleIsolate(); 0");
  await ok("!anatomy.state.isolated && anatomy.meshes.filter(m => m.visible).length > 1000 && $('#d-hide').disabled", 'Show all');
  await ev("anatomy.select(null); anatomy.goTo('biceps_brachii', 'L'); 0");
  await ok("!anatomy.state.sel.within && $('[data-topic=training]') && [...document.querySelectorAll('.reading summary')].some(e => e.textContent === 'General self-care information')", 'Ordinary notes are unchanged');

  // Opening a view takes the highlight off whatever was selected before.
  await ok(`(() => { anatomy.select(null); anatomy.goTo('biceps_brachii', 'R'); const m = [...anatomy.state.group][0]; anatomy.showTopic('sciatica'); anatomy.toggleIsolate(); anatomy.select(null);
    return m.material.emissive.equals(m.userData.baseEmissive); })()`, 'No leftover highlight');

  // A view stays open until it is closed. Reset and a stray click lead back to it, and a part is seen from where the reader stands.
  const click = async (x, y) => { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button:'left', clickCount:1 }); await ev("anatomy.finishTween(); 0"); };
  const heading = "anatomy.camera.position.clone().sub(anatomy.controls.target).normalize().toArray()";
  await ev("anatomy.showTopic('sciatica', 'R'); anatomy.finishTween(); 0");
  const start = await ev(heading);
  await ev("$('[data-part=sciatic_nerve]').click(); anatomy.finishTween(); 0");
  assert.ok((await ev(heading)).every((v, i) => Math.abs(v - start[i]) < .01), 'Opening a part turned the model');
  const empty = await ev("(() => { const r = anatomy.hud.rect(), at = [r.left + 30, r.top + 120]; return anatomy.hitAt(...at) ? null : at; })()");
  assert.ok(empty, 'An empty spot to click');
  await click(...empty);
  await ok("anatomy.state.sel?.topic === 'sciatica' && anatomy.state.isolated", 'A stray click steps back to the view');
  await click(...empty);
  await ok("anatomy.state.sel?.topic === 'sciatica' && anatomy.state.isolated", 'A stray click leaves the view open');
  await ev("anatomy.view('left'); anatomy.finishTween(); $('#btn-reset').click(); anatomy.finishTween(); 0");
  await ok("anatomy.state.sel?.topic === 'sciatica' && anatomy.state.sel.side === 'R'", 'Reset keeps the view');
  assert.ok((await ev(heading)).every((v, i) => Math.abs(v - start[i]) < .01), 'Reset returns to the first angle');
  await ev("$('#d-close').click(); $('#btn-reset').click(); 0");
  await ok("!anatomy.state.sel", 'Closing the view');
  // A cut inside a view goes through what is shown and leaves the camera alone.
  await ev("anatomy.showTopic('rotator_cuff', 'R'); anatomy.finishTween(); 0");
  const still = await ev(heading);
  await ev("$('#clip-on').click(); anatomy.finishTween(); 0");
  await ok(() => { const x = -anatomy.clipPlane.constant * anatomy.clipPlane.normal.x, xs = [...anatomy.state.group].flatMap(m => { m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld); return [b.min.x, b.max.x]; });
    return anatomy.clip.on && x > Math.min(...xs) && x < Math.max(...xs); }, 'The cut misses the view');
  assert.deepEqual(await ev(heading), still, 'The cut moved the camera');
  await ev("$('#clip-reset').click(); 0");
  // Isolated structures survive a stray click, and a near miss leaves a thin nerve selected.
  await ev("anatomy.select(null); anatomy.goTo('extensor_carpi_radialis_brevis', 'R'); anatomy.toggleIsolate(); anatomy.finishTween(); 0");
  await click(...await ev("(() => { const r = anatomy.hud.rect(), at = [r.left + 30, r.top + 120]; return at; })()"));
  await ok("anatomy.state.isolated && anatomy.state.sel?.id === 'extensor_carpi_radialis_brevis'", 'A stray click in Isolate');
  await ev("anatomy.goTo('sciatic_nerve', 'R'); anatomy.finishTween(); 0");
  await delay(500); // the picture still slides into the space beside the inspector
  const miss = await ev(`(() => { const r = anatomy.hud.rect(), a = anatomy, own = (x, y) => a.state.group.has(a.hitAt(x, y)?.object);
    for (let y = r.top + 150; y < r.bottom - 100; y += 20) for (let x = r.left + 60; x < r.right - 60; x += 4) if (own(x, y) && !a.hitAt(x - 16, y) && own(x - 16 + 20, y)) return [x - 16, y];
    return null; })()`);
  assert.ok(miss, 'A spot beside the nerve');
  await click(...miss);
  await ok("anatomy.state.sel?.id === 'sciatic_nerve'", 'A near miss beside a nerve');
  // A pair is seen from its own side of the body.
  for (const [muscle, nerve] of [['supraspinatus', 'suprascapular_nerve'], ['deltoid', 'axillary_nerve'], ['biceps_brachii', 'musculocutaneous_nerve']]) for (const side of ['L', 'R']) {
    await ev(`anatomy.goTo('${muscle}', '${side}'); anatomy.compareWith('${nerve}'); anatomy.finishTween(); 0`);
    const [x] = await ev(heading);
    assert.ok((side === 'L' ? x : -x) > -.1, `${muscle} ${side} is seen through the body`);
  }
  // Show all survives a change of side, and keeps the bursa that the view selected.
  await ev("anatomy.showTopic('carpal_tunnel', 'L'); $('[data-part=median_nerve]').click(); anatomy.toggleIsolate(); $('#d-side [data-side=R]').focus(); $('#d-side [data-side=R]').click(); 0");
  await ok("!anatomy.state.isolated && anatomy.state.sel.side === 'R' && document.activeElement.dataset.side === 'R'", 'Changing side after Show all');
  await ev("anatomy.showTopic('achilles_pain', 'R'); $('[data-part=subtendinous_calcaneal_bursa]').click(); anatomy.toggleIsolate(); 0");
  await ok("!anatomy.state.isolated && [...anatomy.state.group].every(m => m.visible) && anatomy.state.excluded.has([...anatomy.state.group][0].userData.tissue)", 'Show all keeps the selected bursa');

  // Everyday words find a view, and an exact structure name still finds the structure.
  const search = text => ev(`(() => { const s = $('#search'); s.value = ${JSON.stringify(text)}; s.dispatchEvent(new Event('input', { bubbles:true })); $('#parts [role=option]').click(); return anatomy.state.sel.topic ?? anatomy.state.sel.id; })()`);
  for (const [text, id] of [['funny bone', 'ulnar_nerve_at_the_elbow'], ['tennis elbow', 'outer_elbow_pain'], ['slipped disc', 'sciatica'], ['sciatic nerve', 'sciatic_nerve'], ['carpal tunnel', 'carpal_tunnel'],
    ['supras', 'supraspinatus'], ['sciati', 'sciatica'], ['sciatic n', 'sciatic_nerve'], ['knee pain', 'front_of_knee_pain'], ['lateral elbow', 'outer_elbow_pain'], ['frozen shoulder', 'articular_capsule_of_glenohumeral_joint'],
    ['rotator cuff', 'rotator_cuff'], ['rotator cuff nerves', 'rotator_cuff'], ['supraspinatus tear', 'rotator_cuff'], ['ulnar nerve', 'ulnar_nerve'], ['ecrb', 'extensor_carpi_radialis_brevis'], ['fcr', 'flexor_carpi_radialis'], ['pec minor', 'pectoralis_minor'], ['golfers elbow', 'forearm_flexors'], ['l5 nerve root', 'sciatica'], ['cubital tunnel', 'ulnar_nerve_at_the_elbow']])
    assert.equal(await search(text), id, 'Search for ' + text);

  // The opacity slider still works on tissue faded around a nerve, and a click on faded muscle selects it.
  await ev("anatomy.select(null); anatomy.goTo('ulnar_nerve', 'R'); anatomy.finishTween(); 0");
  const faded = await ev(`(() => { const r = anatomy.hud.rect(), a = anatomy;
    for (let x = r.left + 20; x < r.right; x += 25) for (let y = r.top + 60; y < r.bottom; y += 25) if (!a.hitAt(x, y) && a.hitAt(x, y, [...a.state.ghosts])?.object.userData.tissue === 'muscle' && document.elementFromPoint(x, y).id === 'scene') return [x, y];
    return null; })()`);
  await ev("(() => { const s = $('#layers [data-layer=\"2\"] [data-k=opacity]'); s.value = 60; s.dispatchEvent(new Event('input', { bubbles:true })); })()");
  await ok("anatomy.meshesOf({ id:'biceps_brachii', side:'R' }).filter(m => m.visible).every(m => m.material.opacity === .6)", 'The opacity slider after focusing a nerve');
  await ev("$('[data-study=combined]').click(); anatomy.goTo('ulnar_nerve', 'R'); anatomy.finishTween(); 0");
  assert.ok(faded, 'Faded muscle to click');
  await click(...faded);
  await ok("anatomy.DATA[anatomy.state.sel?.id]?.layer === 2", 'A click on faded muscle');

  // Another tissue type leaves the selected one alone.
  await ev("anatomy.goTo('thenar_fascia', 'L'); $('[data-tissue=ligament]').click(); 0");
  await ok("anatomy.state.sel?.id === 'thenar_fascia' && [...anatomy.state.group].every(m => m.visible)", 'Switching off another tissue type');
  await ev("$('[data-study=combined]').click(); 0");

  // Brain mode has its own last side.
  await ev("anatomy.goTo('biceps_brachii', 'R'); anatomy.setMode('brain').then(() => { anatomy.goTo('broca'); anatomy.setMode('body'); return 0; })");
  await ok("anatomy.state.side === 'R'", 'The last side after brain mode');

  // Brain mode puts the view away and brings it back, and its search says where to look for the rest.
  await ev("anatomy.showTopic('carpal_tunnel', 'L'); 0");
  await ev("anatomy.setMode('brain').then(() => 0)");
  await ok("!$('#problem-menu').checkVisibility() && $('#share-print').closest('#share').hidden", 'Brain mode');
  await ok("(s => { s.value = 'sciatica'; s.dispatchEvent(new Event('input', { bubbles:true })); const t = $('#parts').textContent; s.value = ''; s.dispatchEvent(new Event('input', { bubbles:true })); return /Switch to Full body/.test(t); })($('#search'))", 'A body search in brain mode');
  await ev("anatomy.setMode('body').then?.(() => 0) ?? 0");
  await ok("anatomy.state.sel.topic === 'carpal_tunnel' && anatomy.state.isolated && anatomy.meshes.filter(m => m.visible).length < 200", 'Back from brain mode');

  // Share: the link, the picture and the printed page.
  await ev(`window.copied = null; Object.defineProperty(navigator, 'clipboard', { value:{ writeText:async t => { copied = t; } } });
    window.print = () => { window.printed = true; }; HTMLAnchorElement.prototype.click = function () { window.saved = this.download; }; 0`);
  const share = async id => { await ev(`$('#share-toggle').click(); $('#${id}').click(); 0`); await delay(500); };
  await share('share-link');
  assert.equal(await ev('copied'), base + '#view=carpal_tunnel&side=L');
  await ok("$('#toast').textContent.includes('this computer only')", 'A link to localhost says so');
  await share('share-picture'); for (let i = 0; i < 50 && !await ev('!!window.saved'); i++) await delay(100); // the picture can take a while on a busy computer
  assert.equal(await ev('saved'), 'carpal_tunnel.png');
  await share('share-print');
  await ok(() => {
    const text = $('#handout').textContent, img = $('#handout img');
    return window.printed && img.naturalWidth > 300 && /Carpal tunnel/.test(text) && /Left side/.test(text) && /See a GP if/.test(text) && /CC BY-SA/.test(text)
      && /does not assess symptoms/.test(text) && /Not yet reviewed by a clinician/.test(text) && /estimated reconstructions/.test(text) && !/exercise|How to train/i.test(text);
  }, 'The handout text');
  await ok(() => {
    const backdrop = () => anatomy.scene.children.filter(o => o.isMesh && o.visible).length, before = backdrop();
    const c = anatomy.picture(true), g = c.getContext('2d'), { data } = g.getImageData(0, 0, c.width, c.height);
    let white = 0, drawn = 0;
    for (let i = 0; i < data.length; i += 4) data[i] > 250 && data[i+1] > 250 && data[i+2] > 250 ? white++ : drawn++;
    return white > drawn && drawn > 5000 && before > 0 && backdrop() === before && anatomy.meshesOf({ id:'radius', side:'L' })[0].material.opacity === .14;
  }, 'The handout picture should be on white');
  await send('Emulation.setEmulatedMedia', { media:'print' });
  await ok("$('#handout').checkVisibility() && !$('#scene').checkVisibility() && !$('#drawer').checkVisibility()", 'Only the handout prints');
  const { data } = await send('Page.printToPDF', { paperWidth:8.27, paperHeight:11.69 });
  assert.ok(Buffer.from(data, 'base64').toString('latin1').match(/\/Type\s*\/Page\b/g).length <= 2, 'A handout should fit on two pages');
  await send('Emulation.setEmulatedMedia', { media:'' });
  await ev("anatomy.goTo('biceps_brachii', 'L'); 0");
  await share('share-print');
  await ok("/Biceps Brachii/.test($('#handout').textContent) && !/How to train|curl/i.test($('#handout').textContent)", 'A handout of one muscle leaves its exercises out');
  console.log('Views, search and sharing passed');

  // The address of an ordinary view brings the same view back.
  await ev(`$('[data-study=nerves]').click(); anatomy.goTo('biceps_brachii', 'L'); $('[data-pair]').click(); anatomy.finishTween();
    Object.assign(anatomy.clip, { on:true, scope:'body', axis:'y', pos:.7 }); anatomy.updateClip(); 0`);
  const describe = `(() => { const a = anatomy, s = a.state; return JSON.stringify([a.meshes.filter(m => m.visible).length, s.sel.id, s.sel.side, s.sel.partner, s.isolated, [...s.excluded].sort(), a.clip.on, a.clip.axis,
    a.clip.pos.toFixed(2), Object.values(a.LAYERS).map(l => [l.on, l.opacity.toFixed(2), l.peel])]); })()`;
  for (const change of ['0', "anatomy.select(null); anatomy.goTo('femur', 'R'); anatomy.hideSelected(); anatomy.goTo('sartorius', 'R'); anatomy.LAYERS[2].opacity = .5; anatomy.refresh(); anatomy.finishTween(); 0"]) {
    await ev(change);
    const before = await ev(describe), eye = await ev('anatomy.camera.position.toArray()'), link = await ev('anatomy.link()');
    await go(link);
    await ev('anatomy.finishTween(); 0');
    assert.equal(await ev(describe), before, link);
    await ok(`anatomy.camera.position.distanceTo({ x:${eye[0]}, y:${eye[1]}, z:${eye[2]} }) < .005`, 'The camera of ' + link);
  }
  console.log('Links to ordinary views passed');

  // The light page: one small model, its text, and no way to type or to reach the full notes.
  layers();
  await size(1280, 900);
  await go(base + '#view=sciatica&side=L');
  await ok(() => {
    const seen = s => [...document.querySelectorAll(s)].filter(e => e.checkVisibility() && !e.closest('[inert]'));
    return anatomy.state.sel.topic === 'sciatica' && anatomy.state.sel.side === 'L' && !seen('input,textarea,[data-part],#panel,#camera-tools,#inspector-tools,.actions').length
      && $('#notes').textContent.includes('cannot control when you pee') && $('#notes').textContent.includes('Drag the picture to turn it') && document.title.startsWith('Sciatica') && !/exercise|self-care|How to train/i.test($('#notes').textContent)
      && $('#notes').textContent.includes('CC BY-SA') && anatomy.meshes.length < 200;
  }, 'The light page');
  assert.equal(layers(), 1, 'The light page should load one model file');
  await shot('patient-link');
  await ev("dispatchEvent(new KeyboardEvent('keydown', { key:'Escape', bubbles:true })); document.body.dispatchEvent(new KeyboardEvent('keydown', { key:'h', bubbles:true })); $('[data-side=R]').click(); 0");
  await ok("anatomy.state.sel.topic === 'sciatica' && anatomy.state.sel.side === 'R'", 'The light page keeps its view');
  const full = await ev("$('#notes a.full').href");
  await size(390, 844, true);
  await go(base + '#view=carpal_tunnel&side=R');
  await ok(() => {
    const d = $('#drawer').getBoundingClientRect(), r = anatomy.hud.rect();
    return d.width === innerWidth && r.bottom - r.top > 200 && document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#notes button')].every(b => b.offsetHeight >= 40);
  }, 'The light page on a phone');
  await shot('mobile-patient-link');
  await send('Emulation.clearDeviceMetricsOverride');
  await go(full);
  await ok("anatomy.state.sel.topic === 'sciatica' && anatomy.state.sel.side === 'R' && !document.body.classList.contains('light') && anatomy.meshes.length > 3000", 'The full atlas from a light page');
  layers();
  await go(base + '#view=unknown');
  await ok("$('#loading').textContent.includes('This link is not complete') && $('#loading a').href && !anatomy.meshes.length", 'A damaged link says so');
  assert.equal(layers(), 1, 'A damaged link should not load the atlas');
  console.log('Patient links passed');
}
