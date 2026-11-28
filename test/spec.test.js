import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import Ajv from 'ajv';
import {unzipSync,strFromU8} from 'fflate';
const json = path => JSON.parse(readFileSync(path,'utf8'));
const ajv = new Ajv({strict:false});
const schemas = readdirSync('schemas/v1').map(name=>json('schemas/v1/'+name));
for(const schema of schemas) ajv.addSchema(schema);
function validate(name, value){
  const check=ajv.getSchema(schemas.find(s=>s.$id.endsWith('/'+name+'.json')).$id);
  assert.ok(check(value),JSON.stringify(check.errors));
}
test('all published references resolve offline',()=>{for(const s of schemas) assert.ok(ajv.getSchema(s.$id));});
test('identical cabinet survives all reference containers',()=>{
 const cabinet=json('examples/vanity.object.json'), design=json('examples/vanity.design.json');
 const files=unzipSync(readFileSync('examples/vanity.cabinitron.zip'));
 const manifest=JSON.parse(strFromU8(files['library.json']));
 validate('cabinetDefinition',cabinet);validate('designSnapshot',design);validate('package',manifest);
 const placed=design.study.elements.find(e=>e.customCabinet);validate('designObject',placed);
 assert.deepEqual(cabinet,placed.customCabinet.definition);assert.deepEqual(cabinet,manifest.entries[0].definition);
 assert.throws(()=>validate('package',{...manifest,version:2}));
});
