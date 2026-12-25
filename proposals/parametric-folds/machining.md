# Part machining version 1

This section is normative for the v2 construction proposal. Validate [schema.json](schema.json)
before evaluating. The optional root object has integer version 1 and an ordered features
array. Absence means no additional work. The root discriminator prevents old strict
readers from accepting a partially understood assembly. Reject unsupported versions,
operations, transforms or topology atomically with the source path, part, feature ID
and reason. A storage-only application may retain the complete document verbatim
with a visible unsupported state. It must block dependent fabrication and export.

## Datums and geometry

Each feature references a single explicit planar part by part ID. Eligible kinds are
panel, shelf, carcass, divider and fitted-stock excluding purchased hardware and leaves.
Use the fitted axis or declared thicknessAxis. In the ordered positive axes width,
depth, height (right, back, up), remove thickness to get U,V. Zero is the minimum
corner of the original local bounding box. Face min cuts toward increasing thickness
and max toward decreasing thickness. Both use the same U,V, including depth-normal
parts whose plane reverses handedness. All lengths are inches.

Apply the established length evaluator after envelope, part and outline bindings,
from the unchanged source on each edit. Resolve u,v from minimum edges unless the
respective fromMaxU or fromMaxV flag is true, then subtract the value from the
resolved part span. The anchor is the center of circles, rectangles and slots or
the local origin of a profile. Rotate the shape about this anchor by rotation
degrees counterclockwise in UV (default zero). Width runs along local U and height
along local V. Rectangle and slot use the same construction with optional tangent
corner radius (default zero, half the short side gives a capsule). Circle uses diameter.
A profile lists uniquely identified vertices in either winding. Close last to first
implicitly. Each radius replaces the vertex with the circular tangent arc on the
short turn between the two incident segments, trimming each by radius divided by
the tangent of half the smaller included angle. Concave turns reverse the sweep.
Reject crossing, repeated, reversing or zero-area contours and overlapping trims.
Straight intermediate points without fillets are allowed.

## Expansion and references

IDs are unique within the document's feature list. Changing a dimension, suppression
or array position must preserve the ID. A replacement with unrelated intent gets a
new ID. A pattern includes the seed. Use zero-based column i within row j. A linear
pattern translates by i times (du,dv), a grid by (i du,j dv), and a radial pattern
rotates the whole seed around the absolute UV center by i times stepDegrees.
Non-grid patterns have row zero. Missing patterns use i=j=0. Emit the base then
the optional reflection across the part midline normal to the named axis, including
the shape itself. Instance keys are featureID/i/j/base and featureID/i/j/u or
featureID/i/j/v. Scope these to the assembly occurrence and part. Suppression or
conditional part exclusion removes output only. Keep IDs reserved and orphan any
references until restored. Use the instance key plus face and analytic segment ID
for selection. Profile segments start at their vertex ID, fillets use that ID with
suffix /arc, rectangles start at the lower left and number corners 0 through 3
counterclockwise, and a circle uses rim. Never persist triangle indices.

## Removal and manufacturing

Through removes the entire interval. Numeric depth must be positive and leave stock
at the far face. Extrude the closed region along the inward normal. Bores and
counterbores require circles. Countersinks taper linearly to a smaller positive
endDiameter at depth. Describe any pilot as a separate bore. Other operation names
label process intent for prismatic removal. Grooves, dados and rabbets may cross
the exterior and are clipped to material. Other footprints must remain enclosed.
Closed regions may nest, coincide or overlap. Remove their regularized union, retain
each operation in source and expansion order even if redundant, and reject results
with nonmanifold boundaries, empty stock or disconnected residual pieces when
producing a single solid. Normalize output normals toward air, including cavities.
Keep original exterior joinery and transform into the installed frame after cutting.

Use double precision. The reference uses 1e-7 inch coincidence and 0.001 inch
maximum chord sag for sampling. Check analytic clearances or reject ambiguous
contacts within approximation uncertainty before manufacturing. Preserve analytic
curves and dimensions through exchange. A mesh is an approximation. Readers may
bound work by bytes, expression depth, sampling, intersection tests and expanded
geometry. Report exhausted budgets explicitly, never truncate a pattern. The reference
bounds aggregate contour work at eight million estimated comparisons and individual
profile intersection work at four million comparisons. These are evaluator budgets,
not format cardinalities.

Keep one purchased blank with its grain, finish, lamination and edge operations.
Report each instance with datum, face, geometry, depth and optional manufacturing
note, external reference and nonnegative labor minutes per instance. Omission means
unknown. Do not infer a zero rate or a toolpath. Shop verification, tool choice,
feeds, speeds and compensation belong to manufacturing preparation. Convert legacy
cuts only when ownership, identity and all semantics are preserved. Never emit a
legacy cut and its equivalent feature twice.

The [fixtures](machining/) are synthetic. Files beginning with invalid- must fail
semantic evaluation. The [tests](../../test/machining.test.js) specify expansion,
expression and rejection expectations. The reference evaluates analytic instances,
not final Boolean topology or machine instructions.

## Manufacturing intent and analytic exchange

The operation name and depth together declare intent. In addition to the
area operations above, engraving and centerline trace the nominal path
with a positive blind depth. The cutter-dependent kerf is unspecified.
Reference geometry requires zero depth, removes nothing and incurs no
machining time. These three operations may use a two-vertex profile for
one open straight segment. Its endpoints must be distinct, uniquely named
and unfilleted. Other profiles require at least three vertices and close
as above. These exceptions override the area and depth rules for solids.
Keep trace and reference records through interchange even when no material
volume is known. Do not substitute area removal for a trace.

The reference manufacturingIntent maps through removal to inside, blind
removal to pocket, countersink to taper, engraving and centerline to on-line,
reference to guide, and groove, dado or rabbet to edge-removal requiring
stock clipping checks. The physical perimeter is separate. Treat it as a
guide unless the operator explicitly requests an exterior profile. Never
apply implicit cutter offsets. Export each entry face separately, identifying
the face, datum, orientation, distances, depths, selected instance IDs and
any exclusions. Reject unsupported selections and conflicting paths before
emitting a manufacturing file. Older closed readers must reject unfamiliar
operations. No migration is required for existing closed area features.

analyticContour returns ordered absolute UV primitives. A line carries start,
end and edge/vertexId. A tangent circular arc adds center and signed sweep
in radians with key fillet/vertexId. A circle has key rim with equal start
and end and a full turn. Rectangle corner indices run from zero at minimum
local U,V in positive order before the feature transform. Reflection reverses
the signed sweep. The geometry does not include any room transform. Preserve
these primitives through manufacture, including the semicircular end of a
slot. No other splines are defined in this version. See machining/asymmetric.json,
machining/two-faces.json and machining/monitor-routes.json.
