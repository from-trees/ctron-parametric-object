import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import Ajv from "ajv";
import { evaluate } from "../proposals/parametric-folds/evaluate.js";
import { contour } from "../proposals/parametric-folds/machining.js";
const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const path = "proposals/parametric-folds/";
const ajv = new Ajv({ strict: false });
ajv.addSchema(read("schemas/v1/types.json"));
ajv.addSchema(read("schemas/v1/cabinetDefinition.json"));
const validate = ajv.compile(read(path + "schema.json"));
const fixture = (name) => read(path + "machining/" + name + ".json");
for (const [name, n] of Object.entries({
  desktop: 2,
  organizer: 45,
  shelf: 2,
  irregular: 2,
  intersections: 5,
  perforated: 1152,
})) {
  test(name, () => {
    const doc = fixture(name);
    assert.ok(validate(doc), JSON.stringify(validate.errors));
    const { machining, cabinet } = evaluate(doc);
    assert.equal(cabinet.parts.length, 1);
    assert.equal(new Set(machining.map((c) => c.id)).size, n);
    assert.deepEqual(doc, fixture(name));
  });
}
test("invalid contour, budget, schema, reference, depth and identities fail", () => {
  for (const name of ["invalid-depth", "invalid-crossing"])
    assert.throws(() => evaluate(fixture(name)), /board/);
  const d = fixture("organizer"),
    f = d.machining.features[0];
  f.pattern.rows = 1e10;
  assert.throws(() => evaluate(d), /budget/);
  f.pattern.rows = 1;
  f.operation = "unknown";
  assert.equal(validate(d), false);
  f.operation = "bore";
  f.part = "missing";
  assert.throws(() => evaluate(d), /missing/);
  f.part = "board";
  d.machining.features.push(f);
  assert.throws(() => evaluate(d), /duplicate/);
});
test("mirroring follows resized edge and preserves references", () => {
  const d = fixture("desktop"),
    [a, b] = evaluate(d, { width: 100 }).machining;
  assert.equal(b.id, "monitor/0/0/u");
  assert.equal(b.u, 85);
  contour(a).forEach(([x, y], i) =>
    assert.deepEqual(
      contour(b)[i].map((v) => +v.toFixed(7)),
      [100 - x, y].map((v) => +v.toFixed(7)),
    ),
  );
  assert.throws(() => evaluate(d, { width: 20 }), /enclosed/);
  d.machining.features[0].suppressed = true;
  assert.deepEqual(evaluate(d).machining, []);
});
test("radial countersinks, parametric diameter and far edge offsets", () => {
  const d = fixture("organizer"),
    f = d.machining.features[0];
  Object.assign(f, {
    operation: "countersink",
    endDiameter: 0.1,
    fromMaxU: true,
    u: 36,
    v: 6,
    pattern: { type: "radial", count: 4, center: [10, 6], stepDegrees: 90 },
  });
  assert.ok(validate(d));
  const cuts = evaluate(d, {}, { peg: 0.375 }).machining;
  assert.equal(cuts[1].v, 8);
  assert.equal(cuts[2].shape.diameter, 0.375);
});

import {
  analyticContour,
  manufacturingIntent,
} from "../proposals/parametric-folds/machining.js";
test("preserves open traces, datums, separate faces and signed mirrored arcs", () => {
  for (const key of ["two-faces", "asymmetric", "monitor-routes"])
    assert.ok(validate(fixture(key)));
  const rows = evaluate(fixture("two-faces")).machining;
  assert.deepEqual(rows.map(manufacturingIntent), [
    "on-line",
    "guide",
    "inside",
    "on-line",
  ]);
  assert.deepEqual(
    rows.map((c) => c.face),
    ["max", "max", "max", "min"],
  );
  assert.deepEqual(analyticContour(rows[0]), [
    { key: "edge/start", start: [1, 4], end: [9, 5] },
  ]);
  assert.equal(analyticContour(rows[2])[0].sweep, 2 * Math.PI);
  const [a, b] = evaluate(fixture("monitor-routes")).machining.map(
    analyticContour,
  );
  assert.equal(a.filter((e) => e.center).length, 6);
  a.forEach((e, i) => {
    assert.equal(e.key, b[i].key);
    assert.ok(Math.abs(e.start[0] + b[i].start[0] - 103.9375) < 1e-9);
    if (e.center) assert.equal(e.sweep, -b[i].sweep);
  });
  assert.throws(() => evaluate(fixture("invalid-open-cut")), /open line/);
  const d = fixture("asymmetric");
  d.machining.features[1].depth = 1;
  assert.throws(() => evaluate(d), /depth/);
});
