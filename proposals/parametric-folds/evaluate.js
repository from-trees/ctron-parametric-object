import {resolveMachining} from './machining.js';
import {resolveLighting, projectPanels, assemblyConditions} from './lighting.js';
import {resolveEdges} from "./edgeJoinery.js";
import {resizeStock, resolveStock, stockAxis, stockDiagnostic} from './stock.js';
import {applySectionBindings, evaluateComposition} from './composition.js';

// Conformance reference for the proposed contract. Input must first pass schema validation.
function finite(value) {
  if (!Number.isFinite(value)) throw Error('Expected a finite number');
  return value;
}
function positive(value) {
  if (finite(value) <= 0) throw Error('Expected positive length');
  return value;
}
function unique(items) {
  if (new Set(items).size !== items.length) throw Error('Duplicate identifier or binding');
}
function expressions(doc, overrides) {
  const values = new Map(), pending = new Set();
  unique(doc.parameters.map(p => p.id));
  const parameters = new Map(doc.parameters.map(p => ['param.' + p.id,p]));
  const choices = new Map();
  for (const p of doc.parameters) {
    if (!('options' in p)) continue;
    const ids = p.options.map(option => option.id);
    unique(ids);
    if (!ids.includes(p.default)) throw Error('Invalid choice default: '+p.id);
    const selected = Object.hasOwn(overrides,p.id) ? overrides[p.id] : p.default;
    if (!ids.includes(selected)) throw Error('Unknown option for choice: '+p.id);
    choices.set(p.id, {ids, selected});
  }
  for (const id of Object.keys(overrides)) {
    const p = parameters.get('param.' + id);
    if (!p || 'derive' in p) throw Error('Unknown or derived override');
  }
  function resolve(key) {
    if (values.has(key)) return values.get(key);
    const p = parameters.get(key);
    if (!p || pending.has(key)) throw Error('Unknown or cyclic reference: '+key);
    if ('options' in p) throw Error('Choice requires a choose expression: '+key);
    pending.add(key);
    let value;
    if ('derive' in p) value = expr(p.derive,p.unit);
    else {
      if (!(p.min <= p.default && p.default <= p.max)) throw Error('Invalid default range');
      value = finite(Object.hasOwn(overrides,p.id) ? overrides[p.id] : p.default);
      if (value < p.min || value > p.max) throw Error('Parameter outside range: '+p.id);
    }
    pending.delete(key); values.set(key,value); return value;
  }
  function expr(e, unit = 'inches') {
    const term = operand => expr(operand,unit);
    if (typeof e === 'number') return finite(e);
    if ('ref' in e) {
      const actual=parameters.get(e.ref)?.unit ?? 'inches';
      if (actual!==unit) throw Error(e.ref+' has units '+actual+', expected '+unit);
      return resolve(e.ref);
    }
    if ('add' in e) return finite(e.add.reduce((sum,x) => sum+term(x),0));
    if ('subtract' in e) return finite(term(e.subtract[0])-term(e.subtract[1]));
    if ('scale' in e) return finite(e.scale.factor*term(e.scale.value));
    if ('choose' in e) {
      const {parameter, cases} = e.choose;
      const choice = choices.get(parameter);
      if (!choice) throw Error('Unknown choice: '+parameter);
      if (Object.keys(cases).length !== choice.ids.length ||
          choice.ids.some(id => !Object.hasOwn(cases,id))) {
        throw Error('Choose cases must match options: '+parameter);
      }
      const resolved = new Map(choice.ids.map(id => [id,term(cases[id])]));
      return resolved.get(choice.selected);
    }
    throw Error('Unsupported expression');
  }
  return {values,parameters,choices,resolve,expr};
}

function readLimits(doc, expr) {
  return Object.fromEntries(Object.entries(doc.dimensionLimits ?? {}).map(([field, limits]) => {
    const min = positive(expr(limits.min));
    const max = positive(expr(limits.max));
    if (min > max) throw Error('Cabinet dimension limits are reversed: '+field);
    return [field,{min,max}];
  }));
}

export function derivedValues(doc, envelope, overrides) {
  const {expr}=evaluateObject(doc, envelope, overrides);
  return new Map(doc.parameters.filter(p=>'derive' in p).map(p=>[p.id,expr({ref:'param.'+p.id},p.unit)]));
}

export function resolveDimensionLimits(doc, overrides = {}) {
  return readLimits(doc,expressions(doc,overrides).expr);
}

export function evaluate(doc, envelope = {}, overrides = {}, placementOverrides = {}) {
  const result = evaluateObject(doc, envelope, overrides);
  if (doc.composition) {
    result.composition = evaluateComposition(doc.composition, result.cabinet, result.expr, placementOverrides,
      (component, allocation, overrides, opening) => {
        const child = evaluateObject({format: doc.format, version: doc.version, parameters: [], bindings: [], foldedStock: [], ...component}, allocation, overrides, opening);
        applySectionBindings(child.cabinet, component.sectionBindings ?? [], child.expr);
        return {cabinet: child.cabinet, blanks: child.blanks};
      });
  } else if (Object.keys(placementOverrides).length) {
    throw Error('Unknown placement override');
  }
  const {expr, ...output} = result;
  return output;
}

function evaluateObject(doc, envelope, overrides, opening) {
  if (doc.format !== 'ctron-parametric-construction' || doc.version !== 2) throw Error('Unsupported contract');
  const cabinet = structuredClone(doc.cabinet);
  const {values,parameters,choices,resolve,expr} = expressions(doc,overrides);
  const limits = readLimits(doc,expr);
  for (const field of ['width','height','depth']) {
    const authored = positive(cabinet[field]);
    const range = limits[field];
    const declared = doc.dimensionLimits?.[field];
    const formula = declared && (typeof declared.min !== 'number' || typeof declared.max !== 'number');
    const fallback = formula ? Math.min(range.max,Math.max(range.min,authored)) : authored;
    cabinet[field] = positive(Object.hasOwn(envelope,field) ? envelope[field] : fallback);
    if (range && [fallback,cabinet[field]].some(value => value < range.min || value > range.max)) {
      throw Error('Cabinet dimension outside range: '+field);
    }
    values.set('cabinet.' + field,cabinet[field]);
  }
  for (const field of Object.keys(envelope)) if (!values.has('cabinet.' + field)) throw Error('Unknown dimension');
  for (const [axis, size] of Object.entries(opening ?? {})) values.set('opening.' + axis, size);
  for (const [key, p] of parameters) if (!('options' in p)) resolve(key);
  const parts = new Map((cabinet.parts ?? []).map(p => [p.id,p]));
  unique((cabinet.parts ?? []).map(p => p.id));
  for (const part of parts.values()) {
    if (part.kind === 'fitted-stock') resizeStock(part, doc.cabinet, cabinet);
  }
  unique(doc.bindings.map(b => b.part + '/' + b.field));
  for (const b of doc.bindings) {
    if (!parts.has(b.part)) throw Error('Unknown bound part: '+b.part);
    const part = parts.get(b.part);
    try {
      part[b.field] = expr(b.value);
      if (['width','height','depth'].includes(b.field)) positive(part[b.field]);
    } catch (error) {
      const path = '/cabinet/parts/' + cabinet.parts.indexOf(part) + '/' + b.field;
      const reason = '/bindings/' + doc.bindings.indexOf(b) + '/value ' + error.message;
      if (b.field === stockAxis(part)) throw Error(stockDiagnostic(part, path, reason));
      throw Error(path + ' ' + part.id + ' ' + reason);
    }
  }
  unique([...parts.keys(),...doc.foldedStock.flatMap(b=>[b.id,...b.faces,...b.folds.map(f=>f.id)])]);
  const groups=assemblyConditions(doc,cabinet,choices);
  const conditions = [...doc.partConditions ?? [], ...groups.conditions];
  unique(conditions.flatMap(condition => condition.parts));
  const excluded = new Set();
  for (const condition of conditions) {
    const choice = choices.get(condition.parameter);
    if (!choice || !choice.ids.includes(condition.option)) {
      throw Error('Part condition requires a declared choice and option: '+condition.parameter);
    }
    for (const id of condition.parts) {
      if (!parts.has(id)) throw Error('Unknown conditional part: '+id);
      if (choice.selected !== condition.option) excluded.add(id);
    }
  }
  if (cabinet.parts && excluded.size) {
    cabinet.parts = cabinet.parts.filter(part => !excluded.has(part.id));
  }
  if (doc.lighting && excluded.size && cabinet.edgeJoinery) {
    const joins=cabinet.edgeJoinery;
    joins.joints=joins.joints.filter(j=>!excluded.has(j.a)&&!excluded.has(j.b));
    if (joins.solidStock) joins.solidStock=joins.solidStock.filter(id=>!excluded.has(id));
  }
  resolveStock(doc, cabinet, parts, expr);
  const cuts=resolveEdges(cabinet);
  const blanks = doc.foldedStock.filter(b=>!groups.excluded.has(b.id)).map(b => {
    const length=positive(expr(b.length)),width=positive(expr(b.width)),thickness=positive(expr(b.thickness));
    if (b.faces.length !== b.folds.length+1) throw Error('Expected one face per interval');
    const {lengthAxis:u,widthAxis:v}=b.frame, origin=b.frame.origin.map(e=>expr(e));
    const dot=(a,b)=>a.reduce((sum,value,i)=>sum+value*b[i],0);
    if(Math.abs(dot(u,u)-1)>1e-9 || Math.abs(dot(v,v)-1)>1e-9 || Math.abs(dot(u,v))>1e-9) throw Error('Invalid blank frame');
    const normal=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const position=(x,z)=>origin.map((o,i)=>finite(o+x*u[i]+z*normal[i]));
    let start=0,x=0,z=0,heading=0;
    const faces=b.faces.map((id,i)=>{
      const fold=b.folds[i],end=fold?expr(fold.at):length;
      if (!(end>start && end<=length) || (fold && (end===length || fold.angleDegrees===0))) throw Error('Invalid fold station or turn');
      const faceOrigin=position(x,z),dx=Math.cos(heading),dz=Math.sin(heading);
      x+=(end-start)*dx; z+=(end-start)*dz;
      const face={id,flatInterval:[start,end],origin:faceOrigin,end:position(x,z),width,widthAxis:v};
      if (fold) heading+=fold.angleDegrees*Math.PI/180;
      start=end;
      return face;
    });
    const panels=b.panelIds && projectPanels(b.panelIds,faces,cabinet,thickness);
    return {...(panels && {panels}),id:b.id, materialKey:b.materialKey,length,width,thickness,quantity:1,faces};
  });
  const lighting=resolveLighting(doc,cabinet,cuts,groups,expr);
  const machining=resolveMachining(doc.machining,parts,expr).filter(c=>!excluded.has(c.part));
  return {cabinet,blanks,...(doc.machining && {machining}),expr,...(lighting && {lighting})};
}
