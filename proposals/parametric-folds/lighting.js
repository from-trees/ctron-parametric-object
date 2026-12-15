// Resolve construction membership before stock and edge validation.
export function assemblyConditions(doc, cabinet, choices) {
  const matches = (condition) => {
    if (!condition) return true;
    const choice = choices.get(condition.parameter);
    if (!choice?.ids.includes(condition.option))
      throw Error("Unknown lighting choice or option: " + condition.parameter);
    return choice.selected === condition.option;
  };
  const conditions = [],
    excluded = new Set(),
    hidden = new Set(),
    seen = new Set();
  const claim = (id) => {
    if (seen.has(id)) throw Error("Duplicate lighting identity: " + id);
    seen.add(id);
  };
  for (const group of doc.lighting ?? []) {
    claim(group.id);
    const active = matches(group.when);
    for (const item of [
      ...group.emitters,
      ...(group.components ?? []),
      ...(group.channels ?? []),
    ]) {
      claim(item.id);
      matches(item.when);
      if (typeof item.enabled === "object") matches(item.enabled);
    }
    for (const [field, items, set] of [
      ["attachments", cabinet.partObjects, hidden],
      ["blanks", doc.foldedStock, excluded],
    ]) {
      for (const id of group[field] ?? []) {
        claim(field + "/" + id);
        if (!items?.some((item) => item.id === id))
          throw Error("Unknown " + field + " target " + id);
        if (!active) set.add(id);
      }
    }
    const panels = doc.foldedStock
      .filter((b) => group.blanks?.includes(b.id))
      .flatMap((b) => b.panelIds ?? []);
    if (group.parts?.length || panels.length) {
      if (!group.when) throw Error("Assembly parts require a condition");
      conditions.push({
        ...group.when,
        parts: [...(group.parts ?? []), ...panels],
      });
    }
  }
  if (hidden.size)
    cabinet.partObjects = cabinet.partObjects.filter((p) => !hidden.has(p.id));
  return { conditions, excluded, matches };
}

// A linked panel models a folded face with exact edges. It is never additional stock.
// Project onto the two developed axes and retain the outside-face datum.
export function projectPanels(ids, faces, cabinet, thickness) {
  if (ids.length !== faces.length)
    throw Error("Expected one panel per folded face");
  return ids.map((id, i) => {
    const p = cabinet.parts?.find((p) => p.id === id);
    const {
      origin,
      end,
      width,
      widthAxis,
      flatInterval: [start, stop],
    } = faces[i];
    const u = end.map((n, j) => (n - origin[j]) / (stop - start));
    const t = ["width", "height", "depth"].indexOf(p?.thicknessAxis);
    const size = [p?.width, p?.height, p?.depth],
      base = [p?.x, p?.y, p?.z];
    const close = (a, b) => Math.abs(a - b) < 1e-7;
    const fail = () => {
      throw Error("Folded face does not match panel " + id);
    };
    if (p?.kind !== "panel" || t < 0 || !close(size[t], thickness)) fail();
    for (const [j, n] of origin.entries()) {
      if (j === t) {
        if (
          !close(u[j], 0) ||
          !close(widthAxis[j], 0) ||
          (!close(n, base[j]) && !close(n, base[j] + size[j]))
        )
          fail();
      } else {
        const extent = u[j] * (stop - start) + widthAxis[j] * width;
        if (
          !close(Math.abs(extent), size[j]) ||
          !close(n + Math.min(0, extent), base[j]) ||
          !(close(Math.abs(u[j]), 1) || close(Math.abs(widthAxis[j]), 1))
        )
          fail();
      }
    }
    return { id, start, origin, u, v: widthAxis };
  });
}

export function resolveLighting(doc, cabinet, cuts, { matches }, expr) {
  const positive = (n, name) => {
    if (!Number.isFinite(n) || n <= 0) throw Error("Expected positive " + name);
    return n;
  };
  const vector = (v, unit) => ({
    x: expr(v.x, unit),
    y: expr(v.y, unit),
    z: expr(v.z, unit),
  });
  const owned = new Set();
  for (const id of doc.foldedStock.flatMap((b) => b.panelIds ?? [])) {
    if (owned.has(id)) throw Error("Duplicate folded panel " + id);
    owned.add(id);
  }
  for (const rule of doc.clearances ?? []) {
    if (!matches(rule.when)) continue;
    const min = expr(rule.minimum);
    if (min < 0 || expr(rule.available) < min)
      throw Error("Insufficient clearance: " + rule.name);
  }
  if (!doc.lighting) return;
  const emitters = [],
    components = [],
    channels = [],
    assemblies = [];
  for (const group of doc.lighting) {
    if (!matches(group.when)) continue;
    assemblies.push({
      id: group.id,
      ...(group.assemblyMinutes !== undefined && {
        assemblyMinutes: group.assemblyMinutes,
      }),
    });
    for (const e of group.emitters) {
      if (!matches(e.when)) continue;
      const shape =
        e.type === "linear"
          ? { length: positive(expr(e.length), "length") }
          : e.type === "area"
            ? {
                width: positive(expr(e.width), "area width"),
                height: positive(expr(e.height), "area height"),
              }
            : {};
      const lumens =
        e.lumensPerInch === undefined
          ? expr(e.lumens, "lumens")
          : expr(e.lumensPerInch, "lumens/inch") * shape.length;
      if (!Number.isFinite(lumens) || lumens < 0) throw Error("Invalid lumens");
      emitters.push({
        id: e.id,
        type: e.type,
        ...shape,
        position: vector(e.position),
        rotation: vector(e.rotation, "degrees"),
        enabled:
          typeof e.enabled === "boolean" ? e.enabled : matches(e.enabled),
        lumens,
        temperatureKelvin: positive(
          expr(e.temperatureKelvin, "kelvin"),
          "kelvin",
        ),
      });
    }
    for (const c of group.components ?? []) {
      if (!matches(c.when)) continue;
      const quantity = positive(
        expr(c.quantity, c.unit === "each" ? "count" : "inches"),
        "component quantity",
      );
      if (c.unit === "each" && !Number.isSafeInteger(quantity))
        throw Error("Expected whole component count");
      const boxes = (c.boxes ?? []).map((b) => {
        const size = vector(b.size);
        for (const v of Object.values(size)) positive(v, "fixture dimension");
        return { origin: vector(b.origin), size };
      });
      components.push({
        id: c.id,
        name: c.name,
        unit: c.unit,
        quantity,
        boxes,
        ...(c.catalogObjectId && { catalogObjectId: c.catalogObjectId }),
      });
    }
    for (const c of group.channels ?? []) {
      if (!matches(c.when)) continue;
      const p = cabinet.parts?.find((p) => p.id === c.part);
      if (
        p?.kind !== "panel" ||
        p.thicknessAxis !== "height" ||
        p.shape ||
        p.edges ||
        p.outline ||
        cabinet.curve ||
        cabinet.profile
      )
        throw Error(
          "Channel requires a rectangular horizontal panel: " + c.part,
        );
      const x = expr(c.x),
        z = expr(c.z),
        length = positive(expr(c.length), "channel length"),
        width = positive(expr(c.width), "channel width"),
        depth = positive(expr(c.depth), "channel depth");
      if (
        depth >= p.height ||
        x <= 0 ||
        z <= 0 ||
        x + length >= p.width ||
        z + width >= p.depth
      )
        throw Error(
          "Channel exceeds available thickness or panel boundary: " + c.id,
        );
      for (const edge of cuts.filter((e) => e.part === c.part)) {
        const margin =
          edge.axis === 0
            ? edge.end === "min"
              ? x
              : p.width - x - length
            : edge.end === "min"
              ? z
              : p.depth - z - width;
        if (margin <= edge.setback || edge.rotateDegrees)
          throw Error(
            "Channel needs clearance from miter or rotated edge: " + c.id,
          );
      }
      if (
        channels.some(
          (a) =>
            a.part === p.id &&
            a.x < x + length &&
            x < a.x + a.length &&
            a.z < z + width &&
            z < a.z + a.width,
        )
      )
        throw Error("Overlapping channels");
      const channel = {
        id: c.id,
        part: p.id,
        x,
        z,
        length,
        width,
        depth,
        ...(c.machiningMinutes !== undefined && {
          machiningMinutes: c.machiningMinutes,
        }),
      };
      if (c.wireExit) {
        const a = expr(c.wireExit.x),
          b = expr(c.wireExit.z),
          size = positive(expr(c.wireExit.size), "wire opening");
        if (a <= x || b <= z || a + size >= x + length || b + size >= z + width)
          throw Error("Wire opening must lie inside channel");
        channel.wireExit = { x: a, z: b, size };
      }
      channels.push(channel);
    }
  }
  return { frame: "cabinet", assemblies, emitters, components, channels };
}
