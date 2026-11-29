import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import Ajv from 'ajv';

const read = path => JSON.parse(readFileSync(path, 'utf8'));
const proposal = 'proposals/contextual-composition/';
const ajv = new Ajv({ strict: false });
for (const file of readdirSync('schemas/v1')) {
  ajv.addSchema(read('schemas/v1/' + file));
}
const valid = ajv.compile(read(proposal + 'schema.json'));
const reference = () => read(proposal + 'examples/drawer-base.json');

test('validates the contextual drawer base and unresolved imported draft', () => {
  const contextual = reference();
  const imported = read(proposal + 'examples/imported-draft.json');
  for (const doc of [contextual, imported]) {
    assert.ok(valid(doc), JSON.stringify(valid.errors));
  }
  const recipes = new Map(contextual.recipes.map(entry => [
    JSON.stringify(entry.ref), entry,
  ]));
  for (const binding of contextual.bindings) {
    const ref = binding.selection.recipe ?? contextual.previewContext.defaults[binding.kind];
    assert.equal(recipes.get(JSON.stringify(ref))?.kind, binding.kind);
  }
  const support = contextual.recipes.find(recipe => recipe.kind === 'toe-kick');
  assert.equal(contextual.cabinet.height + support.values.height, 34.5);
  assert.equal(contextual.bindings.find(binding => binding.kind === 'drawer-box').target,
    contextual.cabinet.root.children[1].id);
  assert.ok(imported.bindings.every(binding => binding.selection.mode === 'unresolved'));
  assert.equal(imported.previewContext, undefined);
  assert.equal(imported.supportDatum, 'unresolved');
  assert.ok(imported.frontTargets.every(target => target.geometry === 'unresolved'));
});

test('rejects ambiguous selection, unpinned recipes and invalid feature settings', () => {
  for (const modify of [
    doc => { doc.bindings[0].selection.recipe = doc.recipes[0].ref; },
    doc => { doc.recipes[0].values.frontProfiles.door = 'shaker'; },
    doc => { delete doc.recipes[0].values.materials.door.revision; },
    doc => { doc.frontTargets[0].geometry = 'unverified-geometry'; },
    doc => { delete doc.frontProfiles[0].shape.railWidth; },
    doc => { delete doc.bindings[3].selection.recipe.revision; },
    doc => { doc.bindings[4].target = 'top-drawer'; },
    doc => { delete doc.recipes.find(recipe => recipe.kind === 'wall-fit').values.liningThickness; },
    doc => { doc.recipes.find(recipe => recipe.kind === 'toe-kick').values.setback = -1; },
    doc => { doc.previewContext.obstructions[0].geometry.vertices[0] = [27, 0]; },
    doc => { doc.recipes.find(recipe => recipe.kind === 'drawer-box').values.joinery = 'unknown'; },
  ]) {
    const doc = reference();
    modify(doc);
    assert.equal(valid(doc), false);
  }
});

test('two styles switch independent front profiles and material definitions', () => {
  const doc = reference();
  const find = (entries, ref) => entries.find(e =>
    e.ref.id === ref.id && e.ref.revision === ref.revision);
  const readStyle = ref => {
    const { values } = find(doc.recipes, ref);
    return doc.frontTargets.map(({ role }) => ({
      profile: find(doc.frontProfiles, values.frontProfiles[role]).shape.type,
      material: find(doc.materials, values.materials[role]).definition.substrate.type,
    }));
  };
  assert.deepEqual(readStyle(doc.previewContext.defaults.style), [
    { profile: 'frame-and-panel', material: 'solid-wood' },
    { profile: 'slab', material: 'solid-wood' },
  ]);
  const painted = doc.recipes.find(recipe => recipe.ref.id === 'shop:painted').ref;
  doc.bindings[0].selection = { mode: 'use', recipe: painted };
  assert.ok(valid(doc), JSON.stringify(valid.errors));
  assert.deepEqual(readStyle(painted), [
    { profile: 'slab', material: 'mdf' },
    { profile: 'frame-and-panel', material: 'mdf' },
  ]);
});
