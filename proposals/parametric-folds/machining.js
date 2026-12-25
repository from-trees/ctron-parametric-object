// All coordinates are part-local inches. Keep analytic geometry in the instances.
// Only the polygon returned by contour() is tolerance dependent.
const axes = ["width", "depth", "height"];
const eps = 1e-7;
const cross = ([x, y], [u, v]) => x * v - y * u;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const dist = (a, b) => Math.hypot(...sub(a, b));
function requireValid(ok, reason) {
  if (!ok) throw Error(reason);
}
function inside(p, ring) {
  let result = false;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      b = ring[(i + 1) % ring.length];
    if (
      a[1] > p[1] !== b[1] > p[1] &&
      p[0] < a[0] + ((p[1] - a[1]) * (b[0] - a[0])) / (b[1] - a[1])
    )
      result = !result;
  }
  return result;
}
function touches(a, b, c, d) {
  const near = (p, q, r) => {
    const v = sub(r, q),
      w = sub(p, q),
      t = Math.max(
        0,
        Math.min(1, (v[0] * w[0] + v[1] * w[1]) / (v[0] ** 2 + v[1] ** 2)),
      );
    return Math.hypot(w[0] - v[0] * t, w[1] - v[1] * t) <= eps;
  };
  const straddles = (a, b, c, d) =>
    cross(sub(b, a), sub(c, a)) * cross(sub(b, a), sub(d, a)) < 0;
  return (
    (straddles(a, b, c, d) && straddles(c, d, a, b)) ||
    near(a, c, d) ||
    near(b, c, d) ||
    near(c, a, b) ||
    near(d, a, b)
  );
}
function simple(points) {
  const n = points.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const a = points[i],
      b = points[(i + 1) % n],
      c = points[(i + 2) % n];
    requireValid(
      a.every(Number.isFinite) && dist(a, b) > eps,
      "degenerate edge",
    );
    requireValid(
      dist(a, b) + dist(b, c) - dist(a, c) < eps ||
        Math.abs(cross(sub(b, a), sub(c, b))) > 1e-12,
      "reversed edge",
    );
    area += cross(a, b);
    for (let j = i + 2; j < n; j++)
      if (!(i === 0 && j === n - 1))
        requireValid(
          !touches(a, b, points[j], points[(j + 1) % n]),
          "self-intersection",
        );
  }
  requireValid(Math.abs(area) > eps * eps, "zero area");
}
const rotate = ([x, y], deg) => {
  const a = (deg * Math.PI) / 180;
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
};
function segments(r, angle, tolerance) {
  const n = Math.ceil(
    Math.abs(angle) /
      Math.min(Math.PI / 12, 2 * Math.acos(Math.max(-1, 1 - tolerance / r))),
  );
  requireValid(n > 0 && n <= 65536, "arc sampling budget exceeded");
  return n;
}
function outline(shape, tolerance, edges) {
  if (shape.type === "profile" && shape.vertices.length === 2) {
    const [a, b] = shape.vertices;
    requireValid(
      a.id !== b.id &&
        !a.radius &&
        !b.radius &&
        Math.hypot(a.x - b.x, a.y - b.y) > eps,
      "invalid open line",
    );
    const start = [a.x, a.y],
      end = [b.x, b.y];
    edges?.push({ key: "edge/" + a.id, start, end });
    return [start, end];
  }
  if (shape.type === "circle") {
    const r = shape.diameter / 2;
    requireValid(r > eps, "invalid diameter");
    edges?.push({
      key: "rim",
      center: [0, 0],
      start: [r, 0],
      end: [r, 0],
      sweep: 2 * Math.PI,
    });
    const n = 4 * segments(r, Math.PI / 2, tolerance);
    return Array.from({ length: n }, (_, i) => rotate([r, 0], (360 * i) / n));
  }
  let vertices = shape.vertices;
  if (shape.type !== "profile") {
    const { width: w, height: h, radius: r = 0 } = shape;
    requireValid(
      w > eps && h > eps && r >= 0 && 2 * r <= Math.min(w, h),
      "invalid rectangle or slot",
    );
    vertices = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([x, y], i) => ({
      id: String(i),
      x: (x * w) / 2,
      y: (y * h) / 2,
      radius: r,
    }));
  }
  const points = vertices.map(({ x, y }) => [x, y]),
    n = points.length;
  requireValid(n * n <= 4e6, "profile intersection budget exceeded");
  requireValid(
    new Set(vertices.map((v) => v.id)).size === n,
    "duplicate vertex",
  );
  simple(points);
  let samples = 0;
  const corners = points.map((p, i) => {
    const radius = vertices[i].radius ?? 0;
    requireValid(radius >= 0, "negative fillet");
    if (!radius) return { trim: 0, arc: [p] };
    const unit = (q) => sub(q, p).map((t) => t / dist(q, p));
    const a = unit(points[(i + n - 1) % n]),
      b = unit(points[(i + 1) % n]);
    const theta = Math.atan2(Math.abs(cross(a, b)), a[0] * b[0] + a[1] * b[1]);
    requireValid(theta > eps && theta < Math.PI - eps, "invalid fillet angle");
    const trim = radius / Math.tan(theta / 2),
      sweep = -Math.sign(cross(a, b)) * (Math.PI - theta);
    const center = p.map(
      (x, k) => x + ((a[k] + b[k]) * radius) / Math.sin(theta),
    );
    const start = p.map((x, k) => x + a[k] * trim - center[k]);
    const steps = segments(radius, sweep, tolerance);
    requireValid(
      (samples += steps + 1) ** 2 <= 4e6,
      "fillet sampling budget exceeded",
    );
    return {
      trim,
      center,
      sweep,
      arc: Array.from({ length: steps + 1 }, (_, j) =>
        rotate(start, (((sweep * 180) / Math.PI) * j) / steps).map(
          (x, k) => x + center[k],
        ),
      ),
    };
  });
  const ring = [];
  corners.forEach(({ trim, arc }, i) => {
    const j = (i + 1) % n;
    requireValid(
      trim + corners[j].trim <= dist(points[i], points[j]) + eps,
      "fillets overlap",
    );
    if (edges) {
      const { center, sweep } = corners[i];
      if (center)
        edges.push({
          key: "fillet/" + vertices[i].id,
          start: arc[0],
          end: arc.at(-1),
          center,
          sweep,
        });
      const start = arc.at(-1),
        end = corners[j].arc[0];
      if (dist(start, end) > eps)
        edges.push({ key: "edge/" + vertices[i].id, start, end });
    }
    for (const p of arc)
      if (!ring.length || dist(p, ring.at(-1)) > eps) ring.push(p);
  });
  if (dist(ring[0], ring.at(-1)) <= eps) ring.pop();
  requireValid(ring.length ** 2 <= 4e6, "fillet intersection budget exceeded");
  simple(ring);
  return ring;
}
export function contour(instance, tolerance = 0.001) {
  const { shape, rotation, flipU, flipV, u, v } = instance;
  return outline(shape, tolerance).map((p) => {
    const [x, y] = rotate(p, rotation);
    return [u + (flipU ? -x : x), v + (flipV ? -y : y)];
  });
}
// Preserve exact circular primitives before sampling. Angles are signed in UV.
export function analyticContour(instance) {
  const edges = [];
  outline(instance.shape, 0.001, edges);
  const transform = (p) => {
    const [x, y] = rotate(p, instance.rotation);
    return [
      instance.u + (instance.flipU ? -x : x),
      instance.v + (instance.flipV ? -y : y),
    ];
  };
  return edges.map(({ key, start, end, center, sweep }) => ({
    key,
    start: transform(start),
    end: transform(end),
    ...(center && {
      center: transform(center),
      sweep: instance.flipU !== instance.flipV ? -sweep : sweep,
    }),
  }));
}
export function manufacturingIntent(instance) {
  if (instance.operation === "reference") return "guide";
  if (["engraving", "centerline"].includes(instance.operation))
    return "on-line";
  if (instance.operation === "countersink") return "taper";
  if (["groove", "dado", "rabbet"].includes(instance.operation))
    return "edge-removal";
  return instance.through ? "inside" : "pocket";
}
export function resolveMachining(spec, parts, expr = (x) => x) {
  if (spec === undefined) return [];
  requireValid(spec?.version === 1, "unsupported machining version");
  const ids = new Set(),
    result = [];
  let budget = 8e6;
  for (const [index, f] of spec.features.entries()) {
    try {
      const part = parts.get(f.part);
      requireValid(
        part &&
          ["panel", "shelf", "carcass", "divider", "fitted-stock"].includes(
            part.kind,
          ) &&
          !part.fittedStock?.leaf &&
          part.fittedStock?.stockType !== "hardware",
        "requires planar stock",
      );
      requireValid(!ids.has(f.id), "duplicate feature");
      ids.add(f.id);
      const axis = part.fittedStock?.axis ?? part.thicknessAxis;
      requireValid(axes.includes(axis), "missing thickness axis");
      const [w, h] = axes.filter((k) => k !== axis).map((k) => part[k]),
        t = part[axis];
      const outer = part.fittedStock?.outline ?? [
        [0, 0],
        [w, 0],
        [w, h],
        [0, h],
      ];
      const read = (x) => {
        const v = expr(x);
        requireValid(Number.isFinite(v), "nonfinite dimension");
        return v;
      };
      const depth = f.depth === "through" ? t : read(f.depth);
      requireValid(
        f.operation === "reference"
          ? depth === 0
          : depth > eps &&
              (f.depth === "through" || depth < t - eps) &&
              (!["engraving", "centerline"].includes(f.operation) ||
                f.depth !== "through"),
        "invalid cutting depth",
      );
      const s = f.shape;
      const shape =
        s.type === "circle"
          ? { type: s.type, diameter: read(s.diameter) }
          : s.type === "profile"
            ? {
                type: s.type,
                vertices: s.vertices.map((p) => ({
                  ...p,
                  x: read(p.x),
                  y: read(p.y),
                  radius: read(p.radius ?? 0),
                })),
              }
            : {
                type: s.type,
                width: read(s.width),
                height: read(s.height),
                radius: read(s.radius ?? 0),
              };
      const endDiameter =
        f.endDiameter === undefined ? undefined : read(f.endDiameter);
      if (["bore", "counterbore", "countersink"].includes(f.operation))
        requireValid(shape.type === "circle", "requires circle");
      requireValid(
        f.operation === "countersink"
          ? endDiameter > eps && endDiameter < shape.diameter
          : endDiameter === undefined,
        "invalid end diameter",
      );
      const p = f.pattern,
        rows = p?.rows ?? 1,
        columns = p?.columns ?? p?.count ?? 1,
        center = p?.center?.map(read);
      const du = read(p?.du ?? 0),
        dv = read(p?.dv ?? 0);
      const x = read(f.u),
        y = read(f.v),
        u = f.fromMaxU ? w - x : x,
        v = f.fromMaxV ? h - y : y;
      requireValid(
        (budget -= (shape.vertices?.length ?? 0) ** 2) >= 0,
        "profile budget exceeded",
      );
      if (shape.vertices?.length === 2)
        requireValid(
          ["engraving", "centerline", "reference"].includes(f.operation),
          "open line requires tracing or reference intent",
        );
      const sample = outline(shape, 0.001);
      if (shape.type !== "circle") budget -= sample.length ** 2;
      const cost =
        rows *
        columns *
        (f.mirror ? 2 : 1) *
        sample.length *
        (1 + outer.length);
      requireValid(
        Number.isSafeInteger(cost) && (budget -= cost) >= 0,
        "machining complexity budget exceeded",
      );
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < columns; i++) {
          const angle = (p?.stepDegrees ?? 0) * i;
          const [a, b] = center
            ? rotate(sub([u, v], center), angle).map((x, k) => x + center[k])
            : [u + i * du, v + (p?.type === "grid" ? j : i) * dv];
          for (const side of f.mirror ? ["base", f.mirror] : ["base"]) {
            const flipU = side === "u",
              flipV = side === "v";
            const instance = {
              id: f.id + "/" + i + "/" + j + "/" + side,
              feature: f.id,
              part: f.part,
              face: f.face,
              operation: f.operation,
              axis,
              shape,
              u: flipU ? w - a : a,
              v: flipV ? h - b : b,
              rotation: (f.rotation ?? 0) + angle,
              flipU,
              flipV,
              depth,
              through: f.depth === "through",
              ...(endDiameter !== undefined && { endDiameter }),
              ...(f.manufacturing && { manufacturing: f.manufacturing }),
            };
            if (f.suppressed) continue;
            const ring = sample.map((pt) => {
              const [x, y] = rotate(pt, instance.rotation);
              return [
                instance.u + (flipU ? -x : x),
                instance.v + (flipV ? -y : y),
              ];
            });
            requireValid(
              ring.every((pt) => pt.every(Number.isFinite)),
              "invalid transform",
            );
            if (["rabbet", "dado", "groove"].includes(f.operation)) {
              requireValid(
                ring.some((q) => inside(q, outer)) ||
                  outer.some((q) => inside(q, ring)) ||
                  ring.some((q, k) =>
                    outer.some((r, l) =>
                      touches(
                        q,
                        ring[(k + 1) % ring.length],
                        r,
                        outer[(l + 1) % outer.length],
                      ),
                    ),
                  ),
                "cut misses stock",
              );
            } else {
              requireValid(
                inside(ring[0], outer) &&
                  !ring.some((q, k) =>
                    outer.some((r, l) =>
                      touches(
                        q,
                        ring[(k + 1) % ring.length],
                        r,
                        outer[(l + 1) % outer.length],
                      ),
                    ),
                  ),
                "expected enclosed contour",
              );
            }
            result.push(instance);
          }
        }
    } catch (error) {
      throw Error(
        "/machining/features/" +
          index +
          " " +
          f.part +
          " " +
          f.id +
          ": " +
          error.message,
      );
    }
  }
  return result;
}
