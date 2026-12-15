import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Ajv from 'ajv';
import {evaluate} from '../proposals/parametric-folds/evaluate.js';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const path='proposals/parametric-folds/';
const ajv=new Ajv({strict:false});ajv.addSchema(read('schemas/v1/types.json'));ajv.addSchema(read('schemas/v1/cabinetDefinition.json'));
const validate=ajv.compile(read(path+'schema.json'));
const fixture=()=>read(path+'u-fold.json');
test('one blank produces three faces before and after edits',()=>{
 const doc=fixture();assert.ok(validate(doc),JSON.stringify(validate.errors));
 for(const [dims,params,len,stations] of [[{},{},49.5,[24,25.5]], [{width:3,depth:20},{return:1},45,[21,24]]]){
  const {blanks}=evaluate(doc,dims,params);assert.equal(blanks.length,1);const [b]=blanks;
  assert.equal(b.quantity,1);assert.equal(b.length,len);assert.deepEqual(b.faces.slice(0,2).map(f=>f.flatInterval[1]),stations);
  assert.ok(Math.abs(b.faces[2].end[0])<1e-8);assert.ok(Math.abs(b.faces[2].end[2]-(dims.width??1.5))<1e-8);
 }
 assert.deepEqual(doc,fixture());
});
test('derived bindings and blank frames use resized cabinet coordinates',()=>{
 const doc=fixture();doc.cabinet.parts=[{id:'rail',kind:'panel',x:0,y:0,z:0,width:1,height:1,depth:.75}];
 doc.bindings=[{part:'rail',field:'width',value:{subtract:[{scale:{factor:2,value:{ref:'param.leg'}}},1]}}];
 doc.foldedStock[0].frame={origin:[1,2,3],lengthAxis:[0,0,1],widthAxis:[0,1,0]};
 assert.ok(validate(doc));const result=evaluate(doc,{depth:8});
 assert.equal(result.cabinet.parts[0].width,15);assert.deepEqual(result.blanks[0].faces[0].end,[1,2,11]);
});
test('rejects invalid ranges, references, targets, curves and stations',()=>{
 for(const modify of [d=>d.parameters[1].derive={ref:'param.leg'},d=>d.foldedStock[0].length={ref:'missing'},d=>d.bindings.push({part:'missing',field:'x',value:1}),d=>d.foldedStock[0].folds.reverse(),d=>d.foldedStock[0].faces.pop(),d=>d.foldedStock[0].frame.widthAxis=[1,0,0],d=>d.foldedStock[0].folds[0].angleDegrees=0,d=>d.foldedStock[0].faces[1]='left']){
  const d=fixture();modify(d);assert.throws(()=>evaluate(d));
 }
 assert.throws(()=>evaluate(fixture(),{width:100}));assert.throws(()=>evaluate(fixture(),{},{return:-1}));
 const d=fixture();d.foldedStock[0].folds[0].operation='arbitrary-toolpath';assert.equal(validate(d),false);
});

const choiceFixture = () => {
  const doc = fixture();
  doc.parameters.push({
    id: 'ladderSide', label: 'Ladder opening', default: 'right',
    options: [{id: 'left', label: 'Left'}, {id: 'right', label: 'Right'}],
  });
  doc.cabinet.parts = [{id: 'guard', kind: 'panel', x: 0, y: 0, z: 0, width: 1, height: 1, depth: 0.75}];
  doc.bindings = [{
    part: 'guard', field: 'x',
    value: {choose: {parameter: 'ladderSide', cases: {left: {ref: 'cabinet.depth'}, right: 0}}},
  }];
  return doc;
};

test('selects a length by option ID and reevaluates its formula on resize', () => {
  const doc = choiceFixture();
  assert.ok(validate(doc), JSON.stringify(validate.errors));
  assert.equal(evaluate(doc).cabinet.parts[0].x, 0);
  assert.equal(evaluate(doc, {depth: 20}, {ladderSide: 'left'}).cabinet.parts[0].x, 20);
  assert.equal(evaluate(doc, {depth: 18}, {ladderSide: 'left'}).cabinet.parts[0].x, 18);
  assert.deepEqual(doc, choiceFixture());
});

test('rejects invalid choices, overrides, and missing or invalid cases', () => {
  for (const value of ['middle', 'Left', 1]) {
    assert.throws(() => evaluate(choiceFixture(), {}, {ladderSide: value}), /Unknown option/);
  }
  for (const [modify, error] of [
    [d => d.parameters.at(-1).default = 'middle', /Invalid choice default/],
    [d => d.parameters.at(-1).options[1].id = 'left', /Duplicate/],
    [d => d.bindings[0].value.choose.parameter = 'return', /Unknown choice/],
    [d => delete d.bindings[0].value.choose.cases.left, /cases must match/],
    [d => d.bindings[0].value.choose.cases.middle = 0, /cases must match/],
    [d => d.bindings[0].value.choose.cases.left = {ref: 'absent'}, /Unknown or cyclic/],
    [d => d.bindings[0].value = {ref: 'param.ladderSide'}, /requires a choose/],
  ]) {
    const doc = choiceFixture();
    modify(doc);
    assert.throws(() => evaluate(doc), error);
  }
});

test('conditions omit explicit parts and restore them without changing the source', () => {
  const doc = choiceFixture();
  doc.partConditions = [{parameter: 'ladderSide', option: 'left', parts: ['guard']}];
  assert.ok(validate(doc), JSON.stringify(validate.errors));
  assert.deepEqual(evaluate(doc).cabinet.parts, []);
  assert.equal(evaluate(doc, {depth: 20}, {ladderSide: 'left'}).cabinet.parts[0].x, 20);
  assert.equal(doc.cabinet.parts.length, 1);
  for (const [condition, error] of [
    [{parameter: 'unknown', option: 'left', parts: ['guard']}, /declared choice/],
    [{parameter: 'ladderSide', option: 'unknown', parts: ['guard']}, /declared choice/],
    [{parameter: 'ladderSide', option: 'left', parts: ['absent']}, /Unknown conditional part/],
  ]) {
    const invalid = {...doc, partConditions: [condition]};
    assert.throws(() => evaluate(invalid), error);
  }
  assert.throws(() => evaluate({...doc, partConditions: [...doc.partConditions, ...doc.partConditions]}), /Duplicate/);
});

test('evaluates choice-driven bounds before the envelope and rejects explicit overflow and circular bounds', () => {
  const doc = choiceFixture();
  doc.dimensionLimits.depth = {
    min: {choose: {parameter:'ladderSide', cases:{left:28,right:20}}},
    max: {choose: {parameter:'ladderSide', cases:{left:34,right:26}}},
  };
  assert.ok(validate(doc), JSON.stringify(validate.errors));
  assert.equal(evaluate(doc, {}, {ladderSide:'left'}).cabinet.depth, 28);
  assert.equal(evaluate(doc, {depth:30}, {ladderSide:'left'}).cabinet.parts[0].x, 30);
  assert.throws(() => evaluate(doc, {depth:35}, {ladderSide:'left'}), /outside range/);
  doc.dimensionLimits.depth.min = {ref:'cabinet.depth'};
  assert.throws(() => evaluate(doc), /Unknown or cyclic reference/);
});

import {assemblyDefinitions} from '../proposals/parametric-folds/assembly-schema.js';
const table = () => read(path+'dining-table.ctron.json');
test('v2 extensions match the fitted stock proposal without editing v1', () => {
  const expected = assemblyDefinitions(read('schemas/v1/types.json'),read('proposals/fitted-stock/schema.json'));
  const {assembly,physicalPart} = read(path+'schema.json').definitions;
  assert.deepEqual({assembly,physicalPart},expected);
  const doc = table();
  assert.ok(validate(doc));
  assert.equal(validate.schema.properties.cabinet.$ref,'#/definitions/assembly');
  assert.equal(ajv.getSchema(read('schemas/v1/cabinetDefinition.json').$id)(doc.cabinet),false);
  doc.cabinet.reveal = 0;
  assert.ok(validate(doc));
  doc.cabinet.reveal = -1;
  assert.ok(!validate(doc));
  delete doc.cabinet.reveal;
  doc.cabinet.parts[0].kind = 'door';
  assert.ok(!validate(doc));
});
test('physical sides and stretchers stay coincident through independent edits', () => {
  const doc = table();
  for (const [envelope,params] of [[{},{}],
    [{width:40,height:26,depth:36},{pedestalWidth:26,pedestalDepth:16,stretcherWidth:3.5,stretcherHeight:3}],
    [{width:96,height:40,depth:60},{pedestalWidth:16,pedestalDepth:26,topStock:1,panelStock:1}]]) {
    const {cabinet:c} = evaluate(doc,envelope,params);
    assert.equal(c.parts.length,27);
    const [top] = c.parts;
    for (const side of c.parts.slice(7,9)) {
      assert.equal(side.y+side.height,top.y);
      const ring = side.fittedStock.outline;
      c.parts.slice(-2).forEach((beam,i) => {
        const u = beam.z-side.z, v = beam.y-side.y;
        const start = i ? 3 : 7;
        const notch = ring.slice(start,start+4).map(p=>p.slice(0,2));
        const expected = [[u+beam.depth,side.height],[u+beam.depth,v],[u,v],[u,side.height]];
        notch.flat().forEach((n,j)=>assert.ok(Math.abs(n-expected.flat()[j])<1e-8));
        assert.equal(beam.y+beam.height,top.y);
        assert.equal(beam.width,c.width-8);
      });
    }
  }
  assert.deepEqual(doc,table());
});
test('reject invalid outlines, targets and expressions atomically',()=>{
  for (const change of [
    d=>d.outlineBindings.push(d.outlineBindings[0]),
    d=>d.outlineBindings[0].vertex=100,
    d=>d.outlineBindings[0].value={ref:'param.missing'},
    d=>d.outlineBindings[0].value=200,
    d=>d.cabinet.reveal=Infinity,
    d=>d.cabinet.parts[7].fittedStock.start[0]=1,
    d=>d.cabinet.parts[7].fittedStock.outline[0][0]=18,
  ]) {
    const doc=table();change(doc);assert.throws(()=>evaluate(doc));
  }
});

test('all table boards keep explicit axes and fitted stock rejects contradictory axes', () => {
  const doc = table();
  assert.ok(validate(doc));
  const {parts} = evaluate(doc, {width:60,height:32}).cabinet;
  assert.equal(parts.length,27);
  parts.forEach((part,i) => {
    assert.ok(part.thicknessAxis);
    assert.equal(part.thicknessAxis,doc.cabinet.parts[i].thicknessAxis);
    assert.equal(part[part.thicknessAxis],doc.cabinet.parts[i][part.thicknessAxis]);
  });
  doc.cabinet.parts[7].thicknessAxis = 'height';
  assert.ok(!validate(doc));
  assert.throws(()=>evaluate(doc), /parts\/7.*pedestal-left.*height.*width.*0.75.*match/);
  delete doc.cabinet.parts[7].thicknessAxis;
  assert.ok(validate(doc));
  doc.bindings.find(b=>b.part==='pedestal-left' && b.field==='width').value=0;
  assert.throws(()=>evaluate(doc), /pedestal-left.*width.*0 in.*positive/);
});

import {resolveEdges} from '../proposals/parametric-folds/edgeJoinery.js';
test('miter table resolves independently joined top and pedestal after resizing',()=>{
 const doc=read(path+'miter-table.ctron.json');
 assert.ok(validate(doc),JSON.stringify(validate.errors));
 for(const params of [{},{panelStock:1,topStock:.625,pedestalWidth:21}]){
  const {cabinet}=evaluate(doc,{},params);
  const cuts=resolveEdges(cabinet);
  assert.equal(cuts.length,24);
  for(const c of cuts)assert.ok(Math.abs(c.bevelDegrees-45)<1e-7);
  for(const p of cabinet.parts.filter(p=>p.id.startsWith('pedestal-')))
    assert.equal(p.y+p.height,cabinet.parts[0].y);
 }
 assert.deepEqual(resolveEdges(evaluate(table()).cabinet),[]);
});
test('waterfall, unequal stock, explicit angle, butt override and invalid joints',()=>{
 const d=read(path+'miter-table.ctron.json');
 const j=d.cabinet.edgeJoinery.joints[0];
 d.cabinet.edgeJoinery.joints=[j];
 const u=evaluate(d).cabinet;
 u.parts[1].depth=.5;
 const cuts=resolveEdges(u);
 assert.ok(Math.abs(cuts[0].setback-.5)<1e-7);
 assert.ok(Math.abs(cuts[0].bevelDegrees+cuts[1].bevelDegrees-90)<1e-7);
 u.parts[1].depth=.75;
 const joint=u.edgeJoinery.joints[0];
 Object.assign(joint,{includedDegrees:120,bevelDegrees:30});
 assert.ok(Math.abs(resolveEdges(u)[1].bevelDegrees-30)<1e-7);
 joint.bevelDegrees=45;
 assert.throws(()=>resolveEdges(u),/bevel/);
 delete joint.includedDegrees;delete joint.bevelDegrees;
 joint.type='butt';
 assert.deepEqual(resolveEdges(u).map(c=>c.setback),[0,.75]);
 u.edgeJoinery.joints.push(joint);
 assert.throws(()=>resolveEdges(u),/already used/);
 j.type='rabbet';assert.equal(validate(d),false);
});

test('three-way seams require consistent butt priority and full fitted spans',()=>{
 const d=read(path+'miter-table.ctron.json');
 const edges=d.cabinet.edgeJoinery.joints;
 edges[0].type='butt';
 assert.throws(()=>evaluate(d),/three miters/);
 for(const edge of edges)if(edge.a==='tabletop')edge.type='butt';
 assert.equal(resolveEdges(evaluate(d).cabinet).filter(c=>c.type==='butt').length,8);
 const u=evaluate(d).cabinet;
 const left=u.parts.find(p=>p.id==='pedestal-left');
 left.fittedStock.outline[0][1]=.25;
 left.fittedStock.outline[1][1]=.25;
 assert.throws(()=>resolveEdges(u),/notches/);
});

const shelf=()=>read(path+'coffee-shelf.ctron.json');
test('coffee shelf maintains purchased lengths, clearance, density and a single wrap',()=>{
 const d=shelf();assert.ok(validate(d),JSON.stringify(validate.errors));
 for(const width of [36,48,72,90]){
   const size={width};
   if(width<90) assert.throws(()=>evaluate(d,size),/clearance/);
   const off=evaluate(d,size,{power:'off'}).lighting;
   assert.deepEqual([...off.channels,...off.components,...off.emitters],[]);
   const {lighting,blanks}=evaluate(d,size,{mode:'strip',density:12});
   assert.equal(blanks.length,1);assert.equal(blanks[0].panels.length,3);
   assert.equal(lighting.channels[0].length,width-2);
   assert.equal(lighting.emitters[0].lumens,(width-2.5)*12);
 }
 const r=evaluate(d,{},{brace:'on',driver:'on'});
 assert.equal(r.cabinet.parts.length,6);
 assert.equal(r.lighting.components.at(-1).id,'supply');
 assert.deepEqual(r.lighting.emitters.map(e=>[e.position.x,e.length,e.lumens,e.temperatureKelvin]),[21,45,69].map(x=>[x,24,250,4500]));
 assert.deepEqual(d,shelf());
 for(const p of [{stock:.75},{stock:.25},{setback:.75},{clearance:10},{channelDepth:.625}])assert.throws(()=>evaluate(d,{},p));
});
test('typed expressions, flags, rectangular areas, points, conditional stock and membership',()=>{
 const d=shelf(), group=d.lighting[0];
 const {length,when,...base}=group.emitters[0];
 d.parameters.push({id:'tilt',unit:'degrees',min:-180,max:180,default:-90});
 group.emitters=[{...base,type:'area',shape:'rectangle',width:length,height:1,rotation:{...base.rotation,x:{ref:'param.tilt'}},enabled:when},{...base,type:'point',id:'dot'}];
 d.foldedStock.push(fixture().foldedStock[0]);
 d.foldedStock[1].id='aux';
 d.foldedStock[1].faces=['a','b','c'];
 d.foldedStock[1].length=10;d.foldedStock[1].folds.forEach((f,i)=>f.at=i+1);
 d.foldedStock[1].frame.origin=[0,0,0];
 group.blanks=['aux'];
 assert.ok(validate(d),JSON.stringify(validate.errors));
 assert.equal(evaluate(d,{},{power:'off'}).blanks.length,1);
 const [area,point]=evaluate(d,{},{mode:'strip',tilt:30}).lighting.emitters;
 assert.equal(area.enabled,false);assert.equal(area.rotation.x,30);assert.equal(point.type,'point');
 for(const value of [-1,{ref:'param.stock'},{ref:'param.kelvin'}]){
  group.emitters[0].lumens=value;assert.throws(()=>evaluate(d),/lumens/);
 }
 group.emitters[0].shape='circle';assert.equal(validate(d),false);
});
