import {edgeSchema} from "./edgeJoinery.js";
import {fittedStockTypes} from '../fitted-stock/types.js';

// Keep published v1 immutable. Only copy the two nodes extended by this proposal.
export function assemblyDefinitions(types, stock) {
  const {definitions} = fittedStockTypes(types, stock);
  const cabinet = definitions[definitions.CustomUnitDefinition.$ref.split('/').pop()];
  const part = definitions.CabinetPart;
  part.allOf.at(-1).then.allOf = ['width', 'depth', 'height'].map(axis => ({
    if: {properties: {fittedStock: {properties: {axis: {const: axis}}}}},
    then: {properties: {thicknessAxis: {const: axis}}},
  }));
  const external = value => JSON.parse(JSON.stringify(value, (key, ref) =>
    key === '$ref' && ref.startsWith('#') ? types.$id + ref : ref));
  const assembly = external(cabinet);
  assembly.properties.edgeJoinery = edgeSchema;
  assembly.properties.parts.items = {$ref:'#/definitions/physicalPart'};
  assembly.properties.reveal.minimum = 0;
  assembly.required = assembly.required.filter(key => key !== 'reveal');
  assembly.anyOf = [{required:['reveal']}, {
    required:['parts'],
    properties:{parts:{minItems:1,items:{not:{anyOf:[
      {properties:{kind:{enum:['door','drawer','dummy-panel']}}},
      {properties:{fittedStock:{required:['leaf']}},required:['fittedStock']}
    ]}}}}
  }];
  return {assembly, physicalPart: external(part)};
}
