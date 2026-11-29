// Apply the proposal to an in-memory copy of the pinned v1 type definitions.
export function fittedStockTypes(types, stockSchema) {
  const extended = structuredClone(types);
  const panel = extended.definitions.CabinetPart;
  const base = panel.allOf.find(member => member.properties?.kind);
  base.properties.kind.enum.push('fitted-stock');
  base.properties.fittedStock = stockSchema;
  panel.allOf.push({
    if: {properties: {kind: {const: 'fitted-stock'}}, required: ['kind']},
    then: {required: ['fittedStock']},
    else: {not: {required: ['fittedStock']}},
  });
  return extended;
}
