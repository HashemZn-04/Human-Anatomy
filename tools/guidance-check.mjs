import assert from 'node:assert/strict';
import coverage from '../models/coverage.json' with { type: 'json' };

// Run against the viewer's loaded catalogue, including groups without a mesh of their own.
async function inspectGuidance() {
  const app = window.anatomy;
  const { resolveGuidance } = await import(new URL('js/data.js', document.baseURI).href);
  const ids = app.presentIdSet();
  const direct = new Set(app.meshes.map(m => m.userData.id));
  const tiers = { direct: 0, parent: 0, regional: 0 };
  const text = value => typeof value === 'string' && value.trim().length > 0;
  const check = (ok, id, detail) => {
    if (!ok) throw new Error(id + ' · ' + detail);
  };
  const resolve = selection => {
    const types = new Set(app.meshesOf(selection).map(m => m.userData.tissue).filter(Boolean));
    return resolveGuidance(selection.id, [...types]);
  };
  const fields = ['training', 'maintenance', 'resolution', 'redFlags'];
  for (const id of ids) {
    const guide = resolve({id});
    check(text(guide?.summary), id, 'missing explanation');
    check(Object.hasOwn(tiers, guide.tier), id, 'unknown guidance tier');
    tiers[guide.tier]++;
    if (guide.tier === 'parent') {
      check(app.DATA[guide.inheritedFrom] && text(guide.context), id, 'missing parent attribution');
    }
    for (const field of fields) {
      const items = guide[field];
      if (field === 'training' && items == null) continue;
      check(Array.isArray(items) && items.every(text) && (field === 'training' || items.length), id, field);
    }
    check(guide.sources?.length && guide.sources.every(s =>
      text(s.label || s.title) && new URL(s.url).protocol === 'https:'), id, 'missing or invalid source');
  }

  // Select real structures through the same path as search. The inspector updates
  // synchronously, so there is no need to wait for a camera animation per sample.
  const samples = [
    'biceps_brachii', 'biceps_brachii_long_head_tendon_surface',
    'a2_pulley_of_fingers_of_hand', 'a1_pulley_of_fingers_of_hand', 'intercostal_nerve_7', 'anterior_cruciate_ligament',
    'femur', 'heart', 'liver', 'brachial_artery', 'skin',
  ];
  const get = id => document.getElementById(id);
  const notes = get('notes');
  const snapshot = () => JSON.stringify([
    Object.values(app.LAYERS).map(l => [l.on, l.opacity, l.peel]),
    [...app.state.excluded].sort(), app.state.solo, app.clip.on, app.state.hidden.size,
  ]);
  const initial = snapshot();
  try {
    for (const id of samples) {
      check(app.goTo(id) && app.state.sel?.id === id, id, 'selection failed');
      check(!get('drawer').inert && !get('selection').hidden &&
        get('d-name').textContent === app.DATA[id].name, id, 'inspector did not open for this selection');
      const guide = resolve(app.state.sel);
      const summary = notes.querySelector('[data-tier]');
      check(summary?.dataset.tier === guide.tier && summary.textContent === guide.summary, id, 'wrong explanation');
      if (guide.context) check(notes.textContent.includes(guide.context), id, 'missing guidance context');
      for (const field of fields) {
        const section = notes.querySelector('[data-topic="' + field + '"]');
        const expected = guide[field] || [];
        const actual = section ? [...section.querySelectorAll('li')].map(li => li.textContent) : [];
        check(!!section === !!expected.length && expected.length === actual.length &&
          expected.every((item, i) => actual[i] === item), id, 'wrong inspector section for ' + field);
      }
      const links = [...notes.querySelectorAll('[data-topic="references"] a')];
      check(links.length === guide.sources.length && links.every((a, i) =>
        a.href === new URL(guide.sources[i].url).href && text(a.textContent)), id, 'wrong reference links');
      check(/learning only/i.test(notes.querySelector('.disclaimer')?.textContent), id, 'missing educational disclaimer');
      if (id === 'biceps_brachii') check(guide.training?.length && guide.tier === 'direct', id, 'muscle training');
      if (id.endsWith('_tendon_surface')) {
        check(guide.inheritedFrom === 'biceps_brachii_long_head' && /tend/i.test(guide.summary), id, 'attachment context');
      }
      if (id === 'intercostal_nerve_7') check(/\bT7\b/.test(guide.summary), id, 'missing level');
      if (id === 'a2_pulley_of_fingers_of_hand') check(/finger/i.test(guide.summary), id, 'missing finger anatomy');
    }
  } finally {
    document.querySelector('[data-study="combined"]').click();
    app.finishTween();
  }
  check(!app.state.sel && !app.state.isolated && snapshot() === initial, 'Combined', 'state was not restored');
  return {selections: direct.size, groups: ids.size - direct.size, tiers, inspected: samples.length};
}

export default async function guidance(ev) {
  const result = await ev('(' + inspectGuidance.toString() + ')()');
  assert.equal(result.selections, coverage.namedTargets);
  assert.equal(result.groups, coverage.selectableWithGroups - coverage.namedTargets);
  for (const [tier, count] of Object.entries(result.tiers)) assert.ok(count > 0, 'Unexercised tier ' + tier);
  console.log('Inspector guidance passed', result);
}
