import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import Ajv from 'ajv';
import {evaluate} from '../proposals/parametric-folds/evaluate.js';

const read = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'));
const fixture = () => read('proposals/parametric-folds/opening-composition.json');
const ajv = new Ajv({strict: false});
for (const file of ['types.json', 'cabinetDefinition.json']) ajv.addSchema(read('schemas/v1/' + file));
const validate = ajv.compile(read('proposals/parametric-folds/schema.json'));

test('evaluates reusable components independently and retains empty openings', () => {
  const doc = fixture();
  assert.ok(validate(doc), JSON.stringify(validate.errors));
  const {composition: [front, rear]} = evaluate(doc, {width: 64}, {storageDepth: 10});
  assert.deepEqual(front.size, {width: 58, height: 18, depth: 10});
  assert.deepEqual(rear.placements, []);
  const [left, right] = front.placements;
  assert.deepEqual(left.origin, [3, 0, 0]);
  assert.deepEqual(right.origin, [33, 0, 0]);
  assert.equal(left.cabinet.width, 24);
  assert.equal(right.cabinet.width, 28);
  assert.equal(right.cabinet.depth, 10);
  assert.equal(left.cabinet.root.properties.drawerCount, 2);
  assert.equal(right.cabinet.root.properties.drawerCount, 3);
  assert.equal(right.cabinet.constructionProfile.drawerSlide, 'unresolved');
  const edited = evaluate(doc, {}, {}, {'left-drawers': {layout: 'three'}, 'right-drawers': {layout:'two'}});
  assert.deepEqual(edited.composition[0].placements.map(p => p.cabinet.root.properties.drawerCount), [3, 2]);
  assert.deepEqual(doc, fixture());
});

test('rotates about the specified host corner for every cardinal facing', () => {
  for (const [facing, origin, expected, inward] of [
    ['front', [0, 0, 0], [2, 1, 3], [0, 0, 1]],
    ['back', [60, 0, 30], [58, 1, 27], [0, 0, -1]],
    ['left', [0, 0, 30], [3, 1, 28], [1, 0, 0]],
    ['right', [60, 0, 0], [57, 1, 2], [-1, 0, 0]],
  ]) {
    const doc = fixture();
    const opening = doc.composition.openings[0];
    Object.assign(opening, {facing, origin, size: {width: 24, height: 18, depth: 8}});
    opening.placements = [{id:'item', component:'drawers', origin:[2, 1, 3]}];
    doc.composition.openings = [opening];
    const [item] = evaluate(doc).composition[0].placements;
    assert.deepEqual(item.origin, expected);
    assert.deepEqual(item.axes[2], inward);
  }
});

test('can configure explicit stock with opening and component-local dimensions', () => {
  const doc = fixture();
  const component = doc.composition.components[0];
  delete component.sectionBindings;
  component.parameters = [{id:'thickness', min:0.5, max:1, default:0.75}];
  component.cabinet.parts = [{id:'shelf',kind:'shelf',x:0,y:0,z:0,width:24,height:0.75,depth:8}];
  component.bindings = [
    {part:'shelf',field:'width',value:{ref:'cabinet.width'}},
    {part:'shelf',field:'depth',value:{ref:'opening.depth'}},
    {part:'shelf',field:'height',value:{ref:'param.thickness'}},
  ];
  doc.composition.openings[0].placements[1].parameters = {thickness:1};
  assert.ok(validate(doc), JSON.stringify(validate.errors));
  const [first, second] = evaluate(doc, {width:64}, {storageDepth:10}).composition[0].placements;
  assert.equal(first.cabinet.parts[0].height, 0.75);
  assert.deepEqual(second.cabinet.parts[0], {id:'shelf',kind:'shelf',x:0,y:0,z:0,width:28,height:1,depth:10});
});

test('rejects invalid opening and placement intent', () => {
  for (const [change, error] of [
    [doc => doc.composition.openings[1].origin = [25, 0, 8], /overlap/],
    [doc => doc.composition.openings[0].origin = [-1, 0, 0], /outside/],
    [doc => doc.composition.openings[0].size.height = 0, /positive/],
    [doc => doc.composition.openings[0].placements[1].origin = [23, 0, 0], /overlap/],
    [doc => doc.composition.openings[0].placements[0].size.width = 55, /outside/],
    [doc => doc.composition.openings[0].placements[0].component = 'missing', /Unknown opening component/],
    [doc => doc.composition.openings[0].placements[0].id = 'right-drawers', /Duplicate placement/],
    [doc => doc.composition.openings[1].id = 'front', /Duplicate opening/],
    [doc => doc.composition.components.push(doc.composition.components[0]), /Duplicate component/],
    [doc => doc.composition.components[0].sectionBindings[0].value = 2.5, /Invalid section/],
    [doc => doc.composition.components[0].sectionBindings[0].section = 'missing', /Inapplicable section/],
    [doc => doc.composition.components[0].sectionBindings[0].value = {ref:'param.storageDepth'}, /Unknown or cyclic/],
  ]) {
    const doc = fixture();
    change(doc);
    assert.throws(() => evaluate(doc), error);
  }
  assert.throws(() => evaluate(fixture(), {}, {}, {missing:{}}), /Unknown placement/);
  assert.throws(() => evaluate(fixture(), {}, {}, {'left-drawers':{layout:'unknown'}}), /Unknown option/);
});

test('rejects unsupported schema shapes, including recursive composition', () => {
  const doc = fixture();
  doc.composition.openings[0].facing = 'diagonal';
  assert.equal(validate(doc), false);
  const recursive = fixture();
  recursive.composition.components[0].composition = {openings:[],components:[]};
  assert.equal(validate(recursive), false);
});
