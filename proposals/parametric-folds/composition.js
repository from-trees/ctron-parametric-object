// All coordinates are inches. The three axes are component right, up, and inward.
const dimensions = ['width', 'height', 'depth'];
const directions = {
  front: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  left: [[0, 0, -1], [0, 1, 0], [1, 0, 0]],
  back: [[-1, 0, 0], [0, 1, 0], [0, 0, -1]],
  right: [[0, 0, 1], [0, 1, 0], [-1, 0, 0]],
};
const tolerance = 1e-8;

function transform(origin, axes, distances) {
  return origin.map((coordinate, i) =>
    axes.reduce((sum, axis, j) => sum + axis[i] * distances[j], coordinate));
}

function bounds(start, end) {
  return [start.map((n, i) => Math.min(n, end[i])), start.map((n, i) => Math.max(n, end[i]))];
}

function checkSpace(box, limit, occupied, id) {
  const [min, max] = box;
  if (min.some((coordinate, i) => !Number.isFinite(coordinate) || !Number.isFinite(max[i]) ||
      coordinate < -tolerance || max[i] > limit[i] + tolerance)) {
    throw Error('Composition envelope outside its container: ' + id);
  }
  if (occupied.some(([otherMin, otherMax]) => min.every((coordinate, i) =>
    Math.min(max[i], otherMax[i]) - Math.max(coordinate, otherMin[i]) > tolerance))) {
    throw Error('Composition envelopes overlap: ' + id);
  }
  occupied.push(box);
}

function resolveSize(size, expr, fallback) {
  return Object.fromEntries(dimensions.map((axis, i) => {
    const value = Object.hasOwn(size, axis) ? expr(size[axis]) : fallback[i];
    if (!Number.isFinite(value) || value <= 0) throw Error('Composition size must be positive: ' + axis);
    return [axis, value];
  }));
}

function distinct(records, label) {
  const ids = new Set(records.map(record => record.id));
  if (ids.size !== records.length) throw Error('Duplicate ' + label + ' ID');
  return ids;
}

export function evaluateComposition(composition, cabinet, expr, overrides, evaluateComponent) {
  const {openings, components} = composition;
  distinct(openings, 'opening');
  distinct(components, 'component');
  const placedIds = distinct(openings.flatMap(opening => opening.placements), 'placement');
  for (const id of Object.keys(overrides)) {
    if (!placedIds.has(id)) throw Error('Unknown placement override: ' + id);
  }
  const definitions = new Map(components.map(component => [component.id, component]));
  const occupied = [];
  return openings.map(opening => {
    const {id, facing} = opening;
    const axes = directions[facing];
    const origin = opening.origin.map(e=>expr(e));
    const size = resolveSize(opening.size, expr);
    const extents = dimensions.map(axis => size[axis]);
    checkSpace(bounds(origin, transform(origin, axes, extents)), dimensions.map(axis => cabinet[axis]), occupied, id);
    const inside = [];
    const placements = opening.placements.map(placement => {
      const definition = definitions.get(placement.component);
      if (!definition) throw Error('Unknown opening component: ' + placement.component);
      const offset = placement.origin?.map(e=>expr(e)) ?? [0, 0, 0];
      const allocation = resolveSize(placement.size ?? {}, expr, extents.map((n, i) => n - offset[i]));
      checkSpace([offset, dimensions.map((axis, i) => offset[i] + allocation[axis])], extents, inside, placement.id);
      const parameters = Object.fromEntries(Object.entries(placement.parameters ?? {}).map(([key, value]) =>
        [key, typeof value === 'string' ? value : expr(value)]));
      const result = evaluateComponent(definition, allocation, {...parameters, ...overrides[placement.id]}, size);
      return {
        id: placement.id, component: placement.component,
        origin: transform(origin, axes, offset), axes, size: allocation,
        ...result,
      };
    });
    return {...(opening.label ? {label: opening.label} : {}), id, facing, origin, axes, size, placements};
  });
}

export function applySectionBindings(cabinet, bindings, expr) {
  if (!bindings.length) return;
  if (cabinet.parts !== undefined) throw Error('Section bindings require a section-based component');
  const sections = new Map();
  const visit = node => {
    if (node.type === 'section') {
      if (sections.has(node.id)) throw Error('Duplicate component section ID: ' + node.id);
      sections.set(node.id, node);
    } else {
      node.children.forEach(visit);
    }
  };
  visit(cabinet.root);
  const applicable = {
    drawerCount: ['drawers', 'drawer-stack'],
    doorCount: ['doors'],
    shelfCount: ['shelves', 'open-lower'],
    rodHeight: ['hanging'],
  };
  const seen = new Set();
  for (const {section, field, value} of bindings) {
    const target = sections.get(section);
    const key = section + '/' + field;
    if (seen.has(key)) throw Error('Duplicate section binding: ' + key);
    if (!target || !applicable[field].includes(target.sectionType)) {
      throw Error('Inapplicable section binding: ' + key);
    }
    seen.add(key);
    const number = expr(value);
    const min = field === 'shelfCount' ? 0 : 1;
    const max = field === 'doorCount' ? 2 : 100;
    const valid = field === 'rodHeight' ? number > 0 : Number.isInteger(number) && number >= min && number <= max;
    if (!valid) throw Error('Invalid section binding value: ' + key);
    target.properties = {...target.properties, [field]: number};
  }
}
