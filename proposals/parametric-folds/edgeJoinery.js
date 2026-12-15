// Candidate v2.1. Resolve after bindings, before tessellation. Axis order X,Z,Y.
const dimensions = ['width','depth','height'];
const origins = ['x','z','y'];
const epsilon = 1e-7;
const kinds = ['butt','miter'];
const ends = ['min','max'];
const endpoint = {type:'string',minLength:1};
export const edgeSchema = {
  type:'object', additionalProperties:false, required:['joints'],
  properties:{
    defaultType:{enum:kinds},
    solidStock:{type:'array',uniqueItems:true,items:endpoint},
    joints:{type:'array',items:{
      type:'object',additionalProperties:false,required:['a','b','edgeA','edgeB'],
      properties:{
        a:endpoint,b:endpoint,edgeA:{enum:ends},edgeB:{enum:ends},type:{enum:kinds},
        includedDegrees:{type:'number',exclusiveMinimum:0,exclusiveMaximum:180},
        bevelDegrees:{type:'number',minimum:0,exclusiveMaximum:90}
      }
    }}
  }
};

export function resolveEdges(unit) {
  const config = unit.edgeJoinery;
  if (config === undefined) return [];
  const parts = new Map((unit.parts ?? []).map(p=>[p.id,p]));
  const cuts = [];
  const used = new Set();
  const rotated = new Set();
  if (!config || !Array.isArray(config.joints) ||
      Object.keys(config).some(k=>!(Object.hasOwn(edgeSchema.properties,k))) ||
      (config.defaultType!==undefined && !kinds.includes(config.defaultType)) ||
      !Array.isArray(config.solidStock ?? []) || config.solidStock===null ||
      new Set(config.solidStock).size !== (config.solidStock?.length ?? 0) ||
      parts.size !== unit.parts?.length) throw Error('Invalid edgeJoinery or duplicate stock IDs');
  function stock(id) {
    const p=parts.get(id);
    const axis=dimensions.indexOf(p?.thicknessAxis ?? p?.fittedStock?.axis);
    if(!p || typeof id!=='string' || !id || axis<0 || !['panel','fitted-stock'].includes(p.kind) ||
       p.fittedStock?.stockType==='hardware' || p.fittedStock?.leaf || p.edges || p.outline ||
       p.shape || unit.curve || unit.profile)
      throw Error('Expected straight panel with explicit thickness axis: '+id);
    return {id,axis,size:dimensions.map(k=>p[k]),origin:origins.map(k=>p[k])};
  }
  config.solidStock?.forEach(stock);
  for (const j of config.joints) {
    const fail = reason => {throw Error('edgeJoinery '+j.a+' / '+j.b+': '+reason)};
    const type=j.type ?? config.defaultType ?? 'butt';
    const angle=j.includedDegrees ?? 90;
    if(Object.keys(j).some(k=>!Object.hasOwn(edgeSchema.properties.joints.items.properties,k)) ||
       !kinds.includes(type) || j.type===null || !ends.includes(j.edgeA) || !ends.includes(j.edgeB) ||
       j.includedDegrees===null || !Number.isFinite(angle) || angle<=0 || angle>=180 ||
       (type==='butt' && (angle!==90 || j.bevelDegrees!==undefined))) fail('invalid joint or angle');
    const a=stock(j.a), b=stock(j.b);
    if(a.axis===b.axis) fail('thickness axes must differ');
    const seam=3-a.axis-b.axis;
    if(Math.abs(a.origin[seam]-b.origin[seam])>epsilon ||
       Math.abs(a.size[seam]-b.size[seam])>epsilon) fail('match both long-point edge spans');
    if(rotated.has(a.id)||rotated.has(b.id) || (angle!==90 && cuts.some(c=>c.part===b.id)))
      fail('rotated return B must have one joint');
    if(angle!==90) rotated.add(b.id);
    const radians=angle*Math.PI/180;
    for(const [p,q,end,outer] of [[a,b,j.edgeA,j.edgeB],[b,a,j.edgeB,j.edgeA]]) {
      const axis=q.axis, thickness=p.size[p.axis], other=q.size[axis];
      const key=JSON.stringify([p.id,axis,end]);
      if(used.has(key)) fail('edge already used on '+p.id);
      used.add(key);
      const delta=p.origin[axis]-q.origin[axis]+(end==='max'?p.size[axis]-other:0);
      if(Math.abs(delta)>epsilon) fail('align outside long points on '+dimensions[axis]);
      // Intersect the two offset inner faces in the seam-normal section.
      const setback=type==='butt' ? (p===b?other:0) :
        (other+thickness*Math.cos(radians))/Math.sin(radians);
      const degrees=Math.atan2(setback,thickness)*180/Math.PI;
      if(!Number.isFinite(setback)||setback < -epsilon ||
         setback+cuts.filter(c=>c.part===p.id&&c.axis===axis).reduce((n,c)=>n+c.setback,0)>=p.size[axis]-epsilon)
        fail('bevel consumes stock or projects beyond the blank');
      if(p===a && j.bevelDegrees!==undefined && (!Number.isFinite(j.bevelDegrees) ||
          j.bevelDegrees<0 || j.bevelDegrees>=90 || Math.abs(degrees-j.bevelDegrees)>epsilon))
        fail('A bevel must be '+degrees+' degrees from square');
      cuts.push({part:p.id,mate:q.id,type,axis,end,outer,thicknessAxis:p.axis,
        setback:Math.max(0,setback),bevelDegrees:Math.max(0,degrees),rotateDegrees:p===b?90-angle:0});
    }
  }
  // At a common vertex, a through cut wins the overlap and a miter
  // partitions it. Cyclic precedence or one isolated butt leaves a void.
  const neighbors = new Map();
  for (const cut of cuts) {
    if (!neighbors.has(cut.part)) neighbors.set(cut.part,new Map());
    neighbors.get(cut.part).set(cut.mate,cut);
  }
  for (const [id, edges] of neighbors) {
    for (const [b,ab] of edges) for (const c of edges.keys()) {
      if (!(id < b && b < c)) continue;
      const bc = neighbors.get(b).get(c);
      if (!bc) continue;
      const corner = [ab,bc,neighbors.get(c).get(id)];
      const butt = corner.filter(edge=>edge.type==='butt');
      if (butt.length && (butt.every(edge=>edge.setback===0) ||
          butt.every(edge=>edge.setback>0)))
        throw Error('edgeJoinery '+[id,b,c].join(' / ')+
          ': use three miters or butt one panel consistently against both others');
    }
  }
  for(const c of cuts) {
    const p=parts.get(c.part);
    const ring=p.fittedStock?.outline;
    if(!ring) continue;
    const index=c.axis>c.thicknessAxis?c.axis-1:c.axis;
    const distances=ring.map(v=>c.end==='min'?v[index]:p[dimensions[c.axis]]-v[index]);
    const edge=distances.flatMap((v,i)=>Math.abs(v)<epsilon?[i]:[]);
    if(edge.length!==2 || ![1,ring.length-1].includes(Math.abs(edge[0]-edge[1])) ||
       Math.abs(Math.abs(ring[edge[0]][1-index]-ring[edge[1]][1-index])-
         p[dimensions[3-c.axis-c.thicknessAxis]])>epsilon ||
       distances.some(v=>v>epsilon && v<=c.setback+epsilon) ||
       edge.some(i=>[1,ring.length-1].some(d=>{
         const k=(i+d)%ring.length;
         return distances[k]>epsilon && Math.abs(ring[i][1-index]-ring[k][1-index])>epsilon;
       }))) throw Error(c.part+': keep notches clear of straight bevel edges');
  }
  return cuts;
}
