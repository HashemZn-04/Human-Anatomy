// Routes from the brain, spinal levels, everyday questions and the links between the brain and the body.
import assert from 'node:assert/strict';

export default async function verify(ev, shot, send, delay, layers) {
  const ok = async (test, message) => assert.ok(await ev(typeof test === 'function' ? `(${test})()` : test), message || String(test));
  const size = (width, height, mobile = false) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor:1, mobile });
  const base = (await ev('location.href')).split('?')[0];
  const go = async address => {
    await ev('window.anatomy = null; 0').catch(() => {});
    await send('Page.navigate', { url:'about:blank' });
    await send('Page.navigate', { url:address });
    for (let i = 0; i < 150 && !await ev('!!window.anatomy').catch(() => false); i++) await delay(100);
    await ev('window.$ = s => document.querySelector(s); window.$$ = s => [...document.querySelectorAll(s)]; 0');
  };
  const search = text => ev(`(async () => { const s = $('#search'); s.value = ${JSON.stringify(text)}; s.dispatchEvent(new Event('input', { bubbles:true })); $('#parts [role=option]').click();
    await new Promise(r => setTimeout(r, 300)); anatomy.finishTween(); return anatomy.state.sel?.topic ?? anatomy.state.sel?.id; })()`);
  await ev('window.$ = s => document.querySelector(s); window.$$ = s => [...document.querySelectorAll(s)]; window.line = () => anatomy.scene.children.filter(o => o.name === "Schematic route"); 0');

  const press = async selector => {
    const [x, y] = await ev(`(() => { const e = $('${selector}'); e.scrollIntoView({ block:'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button:'left', clickCount:1 });
    await delay(300); await ev('anatomy.finishTween(); 0');
  };
  // Two presses from the muscle. The code for it loads only now, and a choice made while it loads wins.
  await ok("!performance.getEntriesByType('resource').some(r => /route/.test(r.name))", 'Routes load on first use');
  await ok("(async () => { const late = anatomy.showTopic('route:soleus'); anatomy.goTo('femur', 'L'); await late; return anatomy.state.sel.id === 'femur'; })()", 'A late route never replaces a newer choice');
  await ev("anatomy.goTo('biceps_brachii', 'R'); $('[data-problem=\"route:biceps_brachii\"]').click(); 0");
  for (let i = 0; i < 40 && !await ev("anatomy.state.sel?.topic === 'route:biceps_brachii'"); i++) await delay(50);
  await ev('anatomy.finishTween(); 0');
  await ok(() => {
    const on = (id, side) => anatomy.meshesOf({ id, side }).every(m => m.visible && m.material.opacity > .4), off = (id, side) => anatomy.meshesOf({ id, side }).every(m => !m.visible);
    const [guide] = line(), p = guide.geometry.attributes.position, n = p.count - 1;
    return line().length === 1 && guide.visible && p.getX(0) > 0 && $$('[data-step]').length === 5 && $('#d-badges').textContent.includes('schematic') && $('#notes').textContent.includes('dashed line is a guide')
      && on('precentral_gyrus', 'L') && off('precentral_gyrus', 'R') && on('biceps_brachii', 'R') && off('biceps_brachii', 'L') && off('radial_nerve', 'R')
      && Array.from({ length:p.count }, (_, i) => p.getX(i)).some(x => x < -.004) && n > 100;
  }, 'The route from the left side of the brain to the right biceps');
  await shot('route');
  // One step at a time stands out, and any other camera button ends it.
  for (let i = 0; i < 5; i++) {
    await ev(`$('[data-step="${i}"] summary').click(); anatomy.finishTween(); 0`);
    await ok(`(() => { const open = $$('[data-step][open]'), t = anatomy.topics.get('route:biceps_brachii'), ids = t.steps[${i}].ids.map(anatomy.plainId);
      return open.length === 1 && open[0].dataset.step === '${i}' && $$('[data-angle][aria-pressed=true]').length === 1 && anatomy.pickables.length > 0 && anatomy.pickables.every(m => [m.userData.id, ...ids].some(id => ids.includes(id)) && m.material.opacity === 1); })()`, 'Step ' + i);
    if (i === 2) await shot('route-step');
  }
  // An open step stays open from another angle, on the other side and after a visit to Brain. Paper keeps the dashed line.
  const step = "$$('[data-step][open]').map(d => d.dataset.step).join()";
  await ev("$('[data-step=\"1\"] summary').click(); $('[data-angle=\"1\"]').click(); $('#d-side [data-side=L]').click(); $('#d-side [data-side=R]').click(); anatomy.finishTween(); 0");
  await ev("anatomy.setMode('brain').then(() => anatomy.setMode('body')).then(() => { anatomy.finishTween(); return 0; })");
  await ok(step + " === '1' && $('[data-angle=\"1\"]').getAttribute('aria-pressed') === 'true' && anatomy.pickables.length < 20", 'The open step is remembered');
  const amber = await ev(`(() => { const c = anatomy.picture(true), { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height); let n = 0;
    for (let i = 0; i < data.length; i += 4) if (Math.abs(data[i] - 239) < 6 && Math.abs(data[i + 1] - 173) < 6 && Math.abs(data[i + 2] - 71) < 6) n++; return n; })()`);
  assert.ok(amber > 200, 'The dashed line on paper: ' + amber);
  // A redraw keeps the step: from one of its parts by a stray click or Hide, and with reconstructions switched. Show all still shows all.
  const lit = 'anatomy.pickables.length', only = await ev(lit);
  await ev("$('[data-part=pons]').click(); anatomy.backToView(anatomy.state.sel.within); anatomy.finishTween(); 0"); assert.equal(await ev(lit), only, 'A stray click keeps the step');
  await ev("$('#schematics').click(); $('#schematics').click(); 0"); assert.equal(await ev(lit), only, 'Switching reconstructions keeps the step');
  await ev("$('#d-isolate').click(); anatomy.finishTween(); 0");
  await ok("!anatomy.state.isolated && $('#d-isolate').textContent === 'Isolate' && anatomy.pickables.length > 1000", 'Show all with a step open');
  await ev("$('[data-step=\"2\"] summary').click(); anatomy.finishTween(); 0");
  await ok("anatomy.state.isolated && line().length === 1 && $('#d-isolate').textContent === 'Show all'", 'A step after Show all');
  await ev("$('[data-step=\"2\"] summary').click(); $('[data-angle=\"0\"]').click(); anatomy.finishTween(); 0");
  await ok("!$$('[data-step][open]').length && $('[data-angle=\"0\"]').getAttribute('aria-pressed') === 'true' && anatomy.meshesOf({ id:'biceps_brachii', side:'R' })[0].material.opacity === .48", 'The whole route again');
  // A part from the brain end keeps its own side, and turning it turns the route.
  await ev("$('[data-step=\"0\"] summary').click(); $('[data-part=\"~precentral_gyrus\"]').click(); anatomy.finishTween(); 0");
  await ok("anatomy.state.sel.id === 'precentral_gyrus' && anatomy.state.sel.side === 'L' && anatomy.state.sel.within.side === 'R' && line().length === 1", 'A part of the route');
  await ev("$('#d-side [data-side=R]').click(); 0");
  await ok("anatomy.state.sel.side === 'R' && anatomy.state.sel.within.side === 'L'", 'Turning the brain end');
  await ev("$('#d-path [data-problem]').click(); $('#d-side [data-side=both]').click(); anatomy.finishTween(); 0");
  await ok("anatomy.state.sel.topic === 'route:biceps_brachii' && !anatomy.state.sel.side && line().length === 1", 'Both sides');
  // The line is a reconstruction, so the schematic switch removes it. It never outlives the route.
  await ev("$('#schematics').click(); 0");
  await ok("!line().length", 'Schematics off');
  await ev("$('#schematics').click(); $('#d-side [data-side=L]').click(); anatomy.finishTween(); 0");
  const link = await ev('anatomy.link()');
  assert.equal(link, base + '?topic=route:biceps_brachii&side=L');
  await ev("$('#d-close').click(); 0");
  await ok("!line().length && !anatomy.state.sel", 'Closing the route');
  const sweep = await ev(`(async () => {
    const ids = Object.values(anatomy.DATA).filter(d => d.layer === 2).map(d => d.id), bad = [], start = performance.now();
    let drawn = 0;
    for (const id of ids) {
      if (!await anatomy.showTopic('route:' + id, drawn % 2 ? 'L' : 'R')) continue;
      drawn++;
      const [guide, extra] = line();
      if (!guide || extra || !guide.geometry.attributes.position.array.every(Number.isFinite) || $('#notes').textContent.includes('undefined') || /\\{|PLACEHOLDER/.test($('#notes').textContent)) bad.push(id);
    }
    anatomy.select(null);
    await new Promise(r => setTimeout(r, 200));
    const held = anatomy.renderer.info.memory.geometries;
    for (let i = 0; i < 12; i++) { await anatomy.showTopic('route:soleus', i % 2 ? 'L' : 'R'); anatomy.finishTween(); await new Promise(requestAnimationFrame); }
    anatomy.select(null); anatomy.refresh();
    await new Promise(r => setTimeout(r, 200));
    return { drawn, bad, each:+((performance.now() - start) / (drawn + 12)).toFixed(1), leaked:anatomy.renderer.info.memory.geometries - held };
  })()`);
  console.log('Routes', sweep);
  assert.ok(sweep.drawn >= 80 && !sweep.bad.length && sweep.leaked <= 0, 'Every limb muscle has a clean route');
  await ok("anatomy.showTopic('route:masseter') instanceof Promise && !$('[data-problem=\"route:masseter\"]')");
  assert.equal(await ev("anatomy.showTopic('route:masseter').then(Boolean)"), false, 'No route for a head muscle');

  // Spinal levels: one way only, from the level to its muscles.
  for (const [text, id] of [['c6', 'level:c6'], ['L5', 'level:l5'], ['S1', 'level:s1'], ['c6 nerve root', 'level:c6'], ['vertebra l5', 'vertebra_l5'], ['parietal lobe', 'parietal_lobe']]) assert.equal(await search(text), id, 'Search for ' + text);
  assert.ok((await ev("(s => { s.value = 'l5'; s.dispatchEvent(new Event('input', { bubbles:true })); const t = $('#parts').textContent; s.value = ''; s.dispatchEvent(new Event('input', { bubbles:true })); return t; })($('#search'))")).includes('Vertebra'), 'The L5 vertebra stays in the list');
  for (const level of ['c5', 'c6', 'c7', 'c8', 't1', 'l2', 'l3', 'l4', 'l5', 's1', 's2'])
    assert.ok(await ev(`anatomy.showTopic('level:${level}', 'R')?.then?.(Boolean) ?? true`) && await ev(`$$('#notes [data-part] small').length > 4 && $$('#notes [data-part] small').every(s => /[CTLS]\\d/.test(s.textContent)) && !$('#notes [data-topic=training]') && /more than one level/.test($('#notes').textContent)`), 'Level ' + level);
  await ev("anatomy.showTopic('level:c6', 'R'); 0"); await delay(200); await ev('anatomy.finishTween(); 0');
  await ok("['biceps_brachii', 'extensor_carpi_radialis_longus'].every(id => $(`[data-part=${id}]`)) && !$('[data-part=gluteus_maximus]')", 'C6 muscles');
  await shot('level');
  // The caution comes before the list, gaps are named, and the printed page carries the whole list.
  await ev("window.print = () => {}; anatomy.showTopic('level:l5', 'L'); $('#share-print').disabled = false; $('#share-print').click(); 0"); await delay(300);
  await ok("/^Nerve fibres[^]*vary between people[^]*Cauda equina/.test($('#notes').textContent) && $('#notes').textContent.includes('The small muscles of the foot are not listed')", 'Cautions on a level page');
  await ok("$$('#notes [data-part] small').length > 15 && $$('#notes [data-part]').every(b => !b.querySelector('small') || $('#handout').textContent.includes(b.querySelector('span').firstChild.textContent.trim()))", 'The printed list of a level');
  for (const [text, id] of [['knee extension', /quadriceps|rectus_femoris|vastus/], ['extend the knee', /quadriceps|rectus_femoris|vastus/], ['knee flexion', /hamstrings|biceps_femoris/], ['bending my left knee', /hamstrings|biceps_femoris/], ['trunk flexion', /rectus_abdominis/], ['plantar flexion', /leg|gastrocnemius|soleus/], ['shoulder abduction', /deltoid/],
    ['heart racing', /racing_heart/], ['upset stomach', /stress_stomach/], ['chronic pain', /how_pain_works/], ['drop foot', /sciatic|fibular/]]) assert.match(await search(text), id, 'Search for ' + text);

  // Everyday questions: real answers with their sources, warning signs and no exercises.
  const questions = await ev("[...anatomy.topics.values()].filter(t => t.kind === 'question').map(t => t.id)");
  assert.ok(questions.length >= 4 && questions.includes('how_pain_works'), 'Everyday questions');
  assert.equal(await ev("$$('#questions button').length"), questions.length);
  for (const id of questions) {
    await ev(`anatomy.showTopic('${id}'); anatomy.finishTween(); 0`);
    await ok(() => {
      const text = $('#notes').textContent, t = anatomy.topics.get(anatomy.state.sel.topic);
      return $$('[data-step]').length === t.steps.length && /See a GP if/.test(text) && /Not yet reviewed by a clinician/.test(text) && /Still debated/.test(text) && !$('#notes [data-topic=training]')
        && $$('[data-topic=references] a').length === t.sources.length && !line().length && t.show.every(id => anatomy.viewMeshes([id], anatomy.state.sel.side).some(m => m.visible));
    }, id);
    for (let i = await ev("$$('[data-step]').length"); i--;) {
      await ev(`$('[data-step="${i}"] summary').click(); anatomy.finishTween(); 0`);
      await ok('anatomy.pickables.length > 0 && anatomy.renderer.getContext().getError() === 0', id + ' step ' + i);
    }
    if (id === 'how_pain_works') { await ev("$('[data-angle=\"0\"]').click(); anatomy.finishTween(); 0"); await shot('question'); }
  }
  await ev("anatomy.goTo('biceps_brachii', 'R'); $('[data-topic=training] [data-problem]').click(); 0");
  await ok("anatomy.topics.get(anatomy.state.sel.topic).kind === 'question' && $('#d-path [data-go=biceps_brachii]')", 'From training to the nervous system, with a way back');
  for (const [organ, id] of [['heart', 'racing_heart'], ['stomach', 'stress_stomach']]) {
    await ev(`anatomy.goTo('${organ}'); 0`);
    await ok(`$('#notes [data-problem=${id}]') && /ympathetic/.test($('#notes').textContent)`, organ + ' leads to its question');
  }
  await ev("anatomy.goTo('hamstrings', 'R'); 0");
  await ok("/choose a single muscle/.test($('#notes').textContent)", 'A group says where its routes are');

  // The browser's Back and Forward step through what the reader opened, across both modes.
  const at = "(anatomy.brain ? 'brain ' : '') + (anatomy.state.sel?.topic ?? anatomy.state.sel?.id)";
  const travel = async (by, expected) => { await ev(`history.go(${by}); 0`); for (let i = 0; i < 30 && await ev(at) !== expected; i++) await delay(100); assert.equal(await ev(at), expected, 'history.go(' + by + ')'); };
  await ev("anatomy.goTo('biceps_brachii', 'R'); 0"); await press('[data-problem="route:biceps_brachii"]'); await press('[data-step="1"] summary'); await press('[data-part="pons"]');
  await press('#open-panel'); await press('[data-mode=brain]'); await delay(300); await press('#brain-starts button');
  await travel(-3, 'route:biceps_brachii'); await ok(step + " === '1'", 'Back opens the same step'); await travel(-1, 'biceps_brachii'); await travel(2, 'pons'); await travel(-2, 'biceps_brachii');
  // A pair comes back isolated, a structure out of sight comes back into sight, and a link out of Brain goes back to Brain.
  await press('[data-pair=musculocutaneous_nerve]'); await press('[data-problem="route:biceps_brachii"]'); await travel(-1, 'biceps_brachii');
  await ok("anatomy.state.sel.partner && anatomy.state.isolated && $('#d-isolate').textContent === 'Show all'", 'Back to a pair');
  await ev("anatomy.LAYERS[2].on = false; anatomy.refresh(); 0"); await travel(-1, 'biceps_brachii');
  await ok("!anatomy.state.sel.partner && anatomy.meshesOf({ id:'biceps_brachii', side:'R' }).some(m => m.visible)", 'Back shows the structure again');
  await press('#open-panel'); await press('[data-mode=brain]'); await delay(300); await press('#brain-starts button');
  const region = await ev(at); await press('[data-bridge="route:biceps_brachii"]');
  assert.equal(await ev(at), 'route:biceps_brachii'); await ok("$('#d-path').textContent === 'Muscles and nerves'", 'No false trail'); await travel(-1, region);
  await ev("anatomy.setMode('body').then(() => 0)");

  // The header of the inspector names the structure once its title has scrolled away.
  await ev("anatomy.goTo('biceps_brachii', 'R'); 0"); for (let i = 0; i < 30 && await ev("$('#d-title').textContent !== 'Inspector'"); i++) await delay(100);
  await ok("$('#d-title').textContent === 'Inspector'");
  await ev("$('#selection').scrollTop = 900; 0"); await delay(300);
  await ok("$('#d-title').textContent === $('#d-name').textContent && $('#drawer .rail-head').scrollWidth <= $('#drawer').offsetWidth", 'The name in the header');

  // An open route is as still as any other view.
  await ev("anatomy.showTopic('route:biceps_brachii', 'R'); anatomy.finishTween(); 0"); await delay(900);
  const frames = await ev('anatomy.frame.count'); await delay(1000);
  assert.equal(await ev('anatomy.frame.count'), frames, 'Idle redraws in a route');

  // Brain mode puts the route away. Hubs, everyday starts and the way back to the body.
  await ev("anatomy.setMode('brain', 'networks', 'language').then(() => { anatomy.finishTween(); return 0; })");
  await ok(() => {
    const b = anatomy.brain, hubs = $$('[data-hub]');
    hubs[0].click();
    const lit = [...b.members.keys()].filter(m => b.inHub(m));
    return !line().length && hubs.length === b.data.networks.language.hubs.length && hubs[0].getAttribute('aria-pressed') === 'true' && hubs[0].querySelector('small').checkVisibility() && !hubs[1].querySelector('small').checkVisibility() && /Call 999/.test($('#notes .disclaimer').textContent) && lit.length > 0 && lit.every(m => m.userData.side === 'L')
      && [...b.members.keys()].every(m => m.userData.side === 'L') && $('#notes .lead').textContent.length > 20;
  }, 'The language network leads on the left');
  await shot('language');
  await ev("anatomy.setNetwork('triple'); anatomy.finishTween(); 0");
  await ok("$('#notes .key').textContent.length > 20 && anatomy.brain.arcs.children.some(m => m.userData.network === 'triple')", 'The key to the white curves');
  await ok(() => {
    const dots = anatomy.brain.arcs.children.find(o => o.renderOrder === 103);
    dots.userData.pick = dots.userData.picks[0];
    anatomy.select(dots);
    return anatomy.brain.network === dots.userData.picks[0][0] && $$('[data-hub][aria-pressed=true]').length === 1;
  }, 'Pressing a dot names its hub');
  await ev("anatomy.setBrainView('anatomy'); 0");
  await ok("$$('#brain-starts button').length >= 6 && $$('#brain-starts button').every(b => anatomy.brain.system(b.dataset.go) || anatomy.brain.profile(b.dataset.go))", 'Everyday starts');
  const bridges = await ev('anatomy.brain.data.bridges');
  for (const { from, to } of bridges) {
    await ev(`(async () => { await anatomy.setMode('brain'); anatomy.goTo('${from}'); $$('[data-bridge]').find(b => b.dataset.bridge === '${to}').click(); return 0; })()`);
    for (let i = 0; i < 40 && await ev('!!anatomy.brain || !anatomy.state.sel?.topic'); i++) await delay(50);
    await ok(`!anatomy.brain && anatomy.state.sel.topic === '${to}' && anatomy.state.isolated`, from + ' to ' + to);
  }

  // A phone: steps and hubs are easy to press, and nothing is wider than the screen.
  await size(390, 844, true); await delay(300);
  await ev("anatomy.showTopic('route:tibialis_anterior', 'L')?.then?.(() => 0) ?? 0"); await delay(300); await ev('anatomy.finishTween(); 0');
  await ok("$$('.steps summary').every(s => s.offsetHeight >= 40) && document.documentElement.scrollWidth <= innerWidth && anatomy.hud.rect().bottom - anatomy.hud.rect().top > 200", 'A route on a phone');
  await shot('mobile-route');
  const near = await ev('anatomy.controls.getDistance()');
  await ev("$('#collapse-drawer').click(); 0"); await delay(300);
  await ok(`anatomy.controls.getDistance() < ${near} * .8 && $('#drawer').inert`, 'The view fills the free screen');
  await ev("$('#btn-reset').click(); anatomy.finishTween(); 0");
  await ok("$('#drawer').inert && anatomy.state.sel.topic === 'route:tibialis_anterior'", 'Reset leaves the sheet closed');
  await ev("anatomy.select(null); anatomy.resetCamera(); anatomy.finishTween(); 0"); await delay(300);
  await ok("$('#mobile-questions').checkVisibility() && $('#mobile-questions').getBoundingClientRect().bottom <= $('#camera-tools').getBoundingClientRect().top", 'Questions on the opening screen');
  await ev("$('#mobile-questions').click(); 0"); await delay(400);
  await ok("!$('#mobile-questions').checkVisibility() && $('#everyday button').getBoundingClientRect().bottom < innerHeight", 'One press to the questions');
  await ev("$('#mobile-layers').click(); $('[data-mode=brain]').click(); 0"); await delay(600);
  await ok("anatomy.brain && $('#panel-details').open && $('#brain-starts button').checkVisibility()", 'Brain opens with its everyday words');
  await ev("$('[data-brain-view=networks]').click(); 0"); await delay(400);
  await ok("$('#panel-details').open && $('[data-network=language]').checkVisibility()", 'The list of networks stays open');
  await ev("anatomy.setMode('body').then(() => 0)");
  await send('Emulation.clearDeviceMetricsOverride');

  // The address of a route, and the light page of a question.
  await go(link);
  await ok("anatomy.state.sel.topic === 'route:biceps_brachii' && anatomy.state.sel.side === 'L' && anatomy.state.isolated", 'A link to a route');
  layers();
  await go(base + '#view=how_pain_works');
  await ok("document.body.classList.contains('light') && $$('[data-step]').length > 2 && !$$('[data-part]').some(e => e.checkVisibility()) && /pain is real/i.test($('#notes').textContent)", 'The light page of a question');
  assert.equal(layers(), 1, 'A light page loads one model file');
  console.log('Routes, spinal levels, questions, hubs and bridges passed');
}
