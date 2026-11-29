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
