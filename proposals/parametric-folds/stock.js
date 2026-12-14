const dimensions = ["width", "depth", "height"];
const origins = ["x", "z", "y"];
const plane = (stock) =>
  dimensions.map((_, i) => i).filter((i) => dimensions[i] !== stock.axis);
const fraction = (n) => Number.isFinite(n) && n >= 0 && n <= 1;
const turn = (a, b, c) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

function validResizeBounds(bounds) {
  return !!bounds && [bounds.start, bounds.end].every(
    (v) => Array.isArray(v) && v.length === 3 && Array.from(v).every(fraction),
  );
}

export function validFittedStock(part) {
  const s = part.fittedStock;
  if (
    !s ||
    !dimensions.includes(s.axis) ||
    !validResizeBounds(s) ||
    (s.stockType !== undefined &&
      !["sheet", "hardware"].includes(s.stockType)) ||
    (s.leaf !== undefined &&
      (!s.leaf ||
        s.axis === "height" ||
        !["left", "right"].includes(s.leaf.hingeSide) ||
        (s.leaf.sourceHinge !== undefined &&
          (typeof s.leaf.sourceHinge !== "string" ||
            s.leaf.sourceHinge.length > 200)))) ||
    !Array.isArray(s.outline) ||
    s.outline.length < 3 ||
    s.outline.length > 128
  )
    return false;
  const axis = dimensions.indexOf(s.axis);
  if (s.start[axis] !== s.end[axis]) return false;
  const [u, v] = plane(s),
    ring = s.outline,
    tol = 1e-6;
  if (
    !ring.every(
      (p) =>
        Array.isArray(p) &&
        p.length === 4 &&
        p.every(Number.isFinite) &&
        fraction(p[2]) &&
        fraction(p[3]) &&
        p[0] >= -tol &&
        p[0] <= part[dimensions[u]] + tol &&
        p[1] >= -tol &&
        p[1] <= part[dimensions[v]] + tol,
    )
  )
    return false;
  for (const [index, axis] of [
    [0, u],
    [1, v],
  ]) {
    const values = ring.map((p) => p[index]);
    if (
      Math.abs(Math.min(...values)) > tol ||
      Math.abs(Math.max(...values) - part[dimensions[axis]]) > tol
    )
      return false;
  }
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      b = ring[(i + 1) % ring.length];
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-8) return false;
    area += a[0] * b[1] - b[0] * a[1];
    for (let j = i + 2; j < ring.length; j++) {
      if (i === 0 && j === ring.length - 1) continue;
      const c = ring[j],
        d = ring[(j + 1) % ring.length];
      if (
        [0, 1].some(
          (k) =>
            Math.max(a[k], b[k]) < Math.min(c[k], d[k]) - 1e-9 ||
            Math.max(c[k], d[k]) < Math.min(a[k], b[k]) - 1e-9,
        )
      )
        continue;
      if (
        turn(a, b, c) * turn(a, b, d) <= 0 &&
        turn(c, d, a) * turn(c, d, b) <= 0
      )
        return false;
    }
  }
  return Math.abs(area) > 1e-8;
}

// Rebase only fraction-driven geometry. Explicit expressions replace individual
// fields later, so an envelope change never adds a second offset to a binding.
export function resizeStock(part, from, to) {
  const stock = part.fittedStock;
  const delta = dimensions.map(key => to[key] - from[key]);
  dimensions.forEach((key, i) => {
    part[origins[i]] += stock.start[i] * delta[i];
    part[key] += (stock.end[i] - stock.start[i]) * delta[i];
  });
  const [u, v] = plane(stock);
  stock.outline = stock.outline.map(([x,y,a,b]) => [
    x + (a-stock.start[u])*delta[u], y + (b-stock.start[v])*delta[v], a,b,
  ]);
}

export function resolveStock(doc, cabinet, parts, expr) {
  const seen = new Set();
  for (const {part,vertex,coordinate,value} of doc.outlineBindings ?? []) {
    const key = part + '.outline[' + vertex + '].' + coordinate;
    const point = parts.get(part)?.fittedStock?.outline[vertex];
    if (!point || seen.has(key)) throw Error('Unknown or duplicate target: ' + key);
    seen.add(key);
    try {
      point[coordinate === 'u' ? 0 : 1] = expr(value);
    } catch (error) {
      throw Error(key + ': ' + error.message);
    }
  }
  let index = 0;
  for (const part of parts.values()) {
    const error = stockError(part, '/cabinet/parts/' + index++);
    if (error) throw Error(error);
    if (part.kind !== 'fitted-stock') continue;
    if (!dimensions.every(key => Number.isFinite(part[key]) && part[key] > 0) ||
        !origins.every(key => Number.isFinite(part[key])) || !validFittedStock(part))
      throw Error(part.id + ': fittedStock needs positive stock and a simple outline spanning its box');
  }
  if (cabinet.reveal === undefined) {
    if (!cabinet.parts?.length || cabinet.parts.some(p =>
      ['door','drawer','dummy-panel'].includes(p.kind) || p.fittedStock?.leaf))
      throw Error('reveal is required for sections and fronts');
    // Numeric clearance for layout arithmetic only. Omission stays in the source.
    cabinet.reveal = 0;
  } else if (!Number.isFinite(cabinet.reveal) || cabinet.reveal < 0)
    throw Error('reveal must be finite and nonnegative');
}

// Stock thickness is a physical dimension, independent of purchasing category.
export function stockAxis(part) {
  return part.kind === 'fitted-stock' ? part.fittedStock?.axis : part.thicknessAxis;
}

export function stockDiagnostic(part, path, constraint) {
  const axis = stockAxis(part);
  const value = dimensions.includes(axis) ? part[axis] : undefined;
  return path + ' ' + part.id + ' (' + (part.name || 'unnamed') + ', ' + part.kind +
    '), declared thicknessAxis ' + (part.thicknessAxis ?? 'omitted') +
    ', resolved axis ' + (axis ?? 'unknown') + ', thickness ' +
    (value === undefined ? 'unknown' : value + ' in') + '. ' + constraint;
}

export function stockError(part, path) {
  const axis = stockAxis(part);
  if (part.kind !== 'fitted-stock' && part.thicknessAxis === undefined) return;
  if (!dimensions.includes(axis))
    return stockDiagnostic(part, path, 'Stock axis must be width, depth or height.');
  if (part.thicknessAxis !== undefined && part.thicknessAxis !== axis)
    return stockDiagnostic(part, path, 'thicknessAxis must match fittedStock.axis.');
  if (!Number.isFinite(part[axis]) || part[axis] <= 0)
    return stockDiagnostic(part, path, 'Stock thickness must be finite and positive.');
}
