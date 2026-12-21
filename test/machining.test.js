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
