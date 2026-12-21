# Proposal: editable lengths and parallel folds

This is a candidate version 2 object contract for review. Version 1 remains the released interchange format. This standalone object has its own discriminator and version. A reader must support both before consuming the object. Embedding it inside a v1 library entry, discarding the fold, or charging once per face would lose construction intent.

## Lengths and editing

The schema extends the immutable v1 cabinet definition with named length parameters, optional cabinet dimension limits, part bindings and folded blanks. Dimensions and parameter values are inches. Formula operands are JSON data. Valid references are cabinet.width, cabinet.height, cabinet.depth and param.ID. References to derived parameters may appear in any order. Addition and subtraction take lengths; scale multiplies a length by a dimensionless scalar. Evaluating an unknown reference, cycle, nonfinite result, duplicate identifier, invalid default, out-of-range override or nonpositive physical dimension fails the entire evaluation.

Evaluate from the original snapshot on each edit. Apply requested envelope dimensions and independent parameter values, resolve all derived values, then write each bound field once to its named explicit cabinet part. Unbound explicit part fields keep their authored values. The caller evaluates ordinary section trees with their native weighted layout. A fixed cabinet axis uses equal positive minimum and maximum. Parameter bounds are inclusive. A length parameter can include an optional display label. An interpreter must validate both the JSON schema and the semantic constraints. Failure leaves the previous accepted object intact.

### Formula-driven dimension limits

Dimension limit endpoints can use a length expression. Resolve them before sizing the cabinet. Their formulas can use user parameters and derived parameters that depend on those parameters. They cannot reference cabinet dimensions, directly or through another parameter. Both endpoints must be positive, with the minimum no greater than the maximum. Equal endpoints fix an axis.

For a formula-driven axis, constrain the authored envelope value to the current range when the caller leaves that axis unspecified. An explicit envelope override outside the range fails evaluation. A pair of numeric endpoints continues to require the authored envelope and any override to be within its range. Editors can resolve the range independently to present the active limits and can fit a previous value to the new range when a parameter changes. A reader whose schema predates formula-driven limits rejects documents using them.

## Choice parameters

A choice parameter declares a stable `id`, a display `label`, two or more ordered `options` with unique IDs and display labels, and a `default` equal to one of those IDs. Editors should offer these labels as a discrete selection. Overrides and saved defaults use option IDs. Reject unknown IDs and numeric overrides. Labels can change without breaking saved selections.

A length expression can select among alternatives. The `parameter` names a choice by its unprefixed ID. `cases` must have exactly one length expression for every option, keyed by option ID. Evaluate all cases for semantic validity, including reference and cycle checks, then use the selected case's length. A choice ID cannot be read as a numeric `param.ID` reference. The same choice can drive multiple bindings.

```json
{
  "choose": {
    "parameter": "ladderSide",
    "cases": {"left": 14, "right": 0}
  }
}
```

With a choice named `ladderSide`, this expression offsets a guard 14 inches from the left edge for left ladder access. The right-access option places the guard at the left edge. A reader that predates choice support rejects documents using it under the strict V2 schema. Existing V2 objects remain valid.

## Conditional parts

The optional top-level `partConditions` array controls which explicit parts appear in the evaluated cabinet. Each entry has a choice `parameter` ID, its required `option` ID, and a nonempty `parts` array of explicit part IDs. Each listed part is present only when that option is selected. An unlisted part is always present. A part may occur in at most one condition.

```json
{
  "partConditions": [
    {"parameter": "frontGuard", "option": "on", "parts": ["front-top", "front-bottom"]}
  ]
}
```

Validate all source parts and their bindings before filtering. Conditions must refer to known choices, options and explicit parts. The evaluated cabinet keeps the source order of the included parts. Omitted parts contribute no evaluated geometry or fabrication components. Preserve all source parts, bindings, and conditions in editable exports so omitted parts can be restored with the selector. Conditions do not apply to sections, folded stock, or attached objects. A reader whose schema predates this field rejects it.

## Defined openings and configurable components

An optional top-level `composition` has an `openings` array and a `components` array. An opening reserves an editable volume for standard cabinet construction. It contributes no fabricated stock on its own. An empty `placements` array keeps that opening available for future parts.

### Opening frame

Each opening has an `id`, an optional display `label`, a `facing`, an `origin` in the host cabinet frame, a `size` in its own frame, and a `placements` array. Origin is the lower-left corner when viewed from the opening's access side. Size is the clear width, height, and inward depth. The local axes are right across the opening, up, and inward, in that order.

| Facing | Local right | Local up | Local inward |
| --- | --- | --- | --- |
| `front` | +X | +Y | +Z |
| `left` | −Z | +Y | +X |
| `back` | −X | +Y | −Z |
| `right` | +Z | +Y | −X |

Resolve opening origins and sizes after sizing and evaluating the host. They use the host's existing length expressions, including `cabinet.width` and `param.ID`. All sizes must be positive and the rotated nominal volume must fit inside the host envelope. Opening volumes may touch at a boundary. They may not overlap. Define separate openings on different sides when their volumes fit. The reference checks the rectangular allocations within 1e-8 inch. Consumers that check actual stock, front projection, or access should evaluate those clearances separately against the installed construction. An opening definition does not cut a hole or infer new panels.

### Reusable component definitions

A record in `components` has a stable `id`, an optional display `label`, and a v1 `cabinet` definition. This uses the ordinary section and part model. A drawer array, door, dummy panel, shelf, divider, or multi-part assembly needs no host-specific part kind.

A component can declare its own `parameters`, `bindings`, `partConditions`, `dimensionLimits`, and `foldedStock`, with the same rules as the parent V2 document. Its `cabinet.width`, `cabinet.height`, and `cabinet.depth` refer to its allocation, while `opening.width`, `opening.height`, and `opening.depth` refer to the entire containing opening. Component parameters have their own scope. They cannot read host `param.ID` references directly. Opening dimensions are available to derived parameters, part and section bindings, and fold expressions after the component envelope is resolved. Dimension limits still resolve without cabinet or opening dimensions.

An optional `sectionBindings` array makes standard section settings editable. Each record targets one section ID and one property, and supplies a length-expression value. Count properties use the numeric result as a count. Each section/property pair must be unique and refer to an applicable section. This binding is for a section-based cabinet and is incompatible with an explicit `parts` array.

| Property | Section type | Evaluated value |
| --- | --- | --- |
| `drawerCount` | `drawers`, `drawer-stack` | Integer 1–100 |
| `doorCount` | `doors` | Integer 1–2 |
| `shelfCount` | `shelves`, `open-lower` | Integer 0–100 |
| `rodHeight` | `hanging` | Positive inch height |

The existing v1 rules still govern layout, construction settings, and unresolved hardware. Generating stock and machining for an ordinary typed component remains the responsibility of a capable construction evaluator. A folded blank declared by a component contributes one blank per evaluated instance. Reusing the same component in another opening creates another physical instance.

### Component placements and evaluation

Each placement has a document-unique `id` and a `component` ID that resolves inside the document. An optional opening-local `origin` defaults to `[0, 0, 0]`. Optional `size` fields default individually to the space remaining along that axis after the origin. These dimensions use the host's length expressions. The allocated volume must stay inside the opening. Placements in an opening may touch but must not overlap.

Optional placement `parameters` map component parameter IDs to host length expressions or literal component option IDs. Component defaults apply first, followed by authored placement parameters, then any caller-supplied overrides for that placement. The reference accepts those as the fourth argument to `evaluate`, keyed by placement ID, with resolved numeric values or option IDs. Unknown placements, unknown parameters, derived overrides and invalid values fail evaluation. Definitions are embedded. IDs never grant access to a catalog or trigger a network lookup. Opening IDs and component definition IDs each have their own unique namespace. Namespace resolved part, section and stock identities by placement ID when combining evaluated results.

The evaluator resolves the host, computes opening frames, allocates each placement, then evaluates the referenced component in its local environment. A placement returns its origin and basis in host coordinates, its size, and its local `cabinet` and `blanks`. Apply the frame once when combining with the host. Preserve definitions and authored placements for editable exports. A failed fit or invalid binding leaves the previous accepted result intact. The reference validates component semantics in a placement context, where its allocation is known.

This proposal supports one level of defined openings. A composed component cannot declare further composition. Documents without `composition` retain existing V2 behavior. Readers whose schema predates this field reject it. A reader must support the proposal before importing it as portable composition. An application-native snapshot needs an explicit export mapping to this contract.

The [opening composition example](opening-composition.json) places one reusable drawer component twice, with separate drawer counts, and keeps a rear opening empty. Updating the host width changes the remaining-space allocation for the right placement. Changing its layout does not change the left placement.

## From a flat blank to installed faces

Each foldedStock entry contributes **one fabricated stock blank** with the resolved length, width, thickness and material key. Its faces are derived surfaces of that blank. They do not add sheets or separate purchased panels. Blank, face, fold and explicit part IDs must be distinct. The fold list is ordered by strictly increasing distance from the length origin. Stations must lie inside the blank. Each interval identifies exactly one finished face. All fold axes are parallel to the blank width axis.

The frame locates the first face's reference surface in cabinet coordinates. Its unit length and width axes must be perpendicular within 1e-9. Their cross product defines positive normal. The first interval advances along the length axis. At each fold add its signed angle to the running heading; a positive 90° turn sends the next segment toward positive normal. Width axes remain parallel. Each face extends from its start line by its interval length and across the full width. Angles must be nonzero and strictly between −180° and 180°.

Distances are the author's developed reference-surface measurements. The contract does not infer bend deductions, hinge allowance, groove depth, a cutter or a safe CNC process from the angle and thickness. The fold operation explicitly requires a shop machining specification. A production exporter must keep it unresolved until supplied. Compound or intersecting folds, curved bends, sourced toolpaths and CNC generation are outside this proposal.

## Executable reference

The U-shaped example uses two 24-inch returns and a 1.5-inch face, cut from a 49.5 × 34.5-inch blank. Its fold stations are 24 and 25.5 inches. Those dimensions and stations were cross-checked against the published Cadmate Miter Fold base product. The frame, example stock, angle convention, width limits and named return adjustment are authored reference inputs. The example does not certify a tool setup. [Source library](https://cadmate.helpjuice.com/en_AU/products-cabinets/miter-fold-library-instructions)

Run npm ci and npm test at the repository root. The tests exercise changed cabinet widths, depths and parameter values, part bindings, fold order, stock quantity, frame transformations and invalid inputs. The reference evaluates the extension; it is not a complete cabinet renderer.

## Standalone assemblies (additive v2 candidate revision)

The top-level cabinet uses the assembly and physicalPart definitions in schema.json.
They extend the frozen v1 nodes with the [fitted stock contract](../fitted-stock/README.md).
Do not change v1 readers or wrap these objects in a v1 entry. Readers lacking this
revision must reject fitted-stock, outlineBindings or an absent reveal before
layout or fabrication. Check support explicitly when exchanging with older v2
readers. Existing numeric reveals, section trees and bindings need no migration.

Reveal is finite, nonnegative clearance in inches. Zero is explicit contact.
Only a nonempty explicit layout without doors, drawers, dummy fronts or fitted
leaves may omit it, including after conditional filtering. Omission means
inapplicable. Never inherit a gap for it. Keep omission in the source even when
layout uses numeric zero. Existing profile inheritance elsewhere is unchanged.
Installed explicit assemblies without fronts use actual stock boundaries. Do
not infer cabinet joinery, toe space or front allowances from box adjacency.

For each evaluation clone the authored source. Apply fitted-stock fractions to
the authored box and local vertices using the resolved envelope delta once.
The extrusion start and end fractions must match. Then replace explicitly bound
box fields and finally replace each bound local coordinate. An outlineBindings
entry targets one fitted part ID, zero-based vertex and coordinate u or v in
the fitted plane, using the same value expression in inches as a part binding.
Only unbound coordinates follow fractions. Reject duplicate or missing targets,
nonpositive extents, crossing or collapsed edges, and outlines not spanning
their box. Validate even inactive stock. When changing authored envelope defaults
on export, rebase fraction-driven stock from the previous defaults once, keeping
all bindings. Never use previously evaluated parts as the next edit source.

[Dining table](dining-table.ctron.json) uses inches and 27 separate boards.
The stretchers are centered at 30% and 70% of pedestal depth. Plinth height
equals panel stock, the plinth supports the posts, and upper rails land below
the stretchers. Edge strips are 1.5 inches wide. Panel corners and the intended
45-degree tabletop buildup use square butt approximations. The fabrication
operation named miter does not author an arbitrary bevel on a CabinetPart.
A future separate proposal could bind a signed bevel angle and reference face
to a stable perimeter edge, with intersection and blank allowance rules.
Do not infer saw settings or structural suitability from the fixture.

### Physical thickness

For fitted stock, the extrusion axis is the thickness axis. The optional
thicknessAxis must agree with fittedStock.axis. For other stock an explicit
thicknessAxis selects the corresponding box dimension even on square stock or
where that dimension is longer than another. Evaluate thickness after bindings,
in inches, from the same source as the outline. It must be finite and positive.
A binding on that field may vary thickness. Preserve declarations on export.
Do not infer sheet versus solid purchasing rules from thickness. Manufacturing
limits and stock availability are separate checks. This clarification requires
no migration except to reconcile contradictory declarations at the source.

## Candidate 2.1 edge joinery

See [miter table](miter-table.ctron.json) and [reference resolver](edgeJoinery.js).
The file generation remains 2. Older readers must reject unsupported edgeJoinery
before fabrication. Omission preserves authored stock and legacy butt construction.
Review and tag the additive minor revision before updating consumer pins.

cabinet.edgeJoinery.joints pairs active part IDs a and b. Each has a declared
thicknessAxis (or fitted extrusion). In cabinet X,Z,Y inches, edgeA selects
the min or max limit of A along B's thickness axis, edgeB conversely.
Their intersection is the outside seam. Both blanks extend to this seam
with identical spans along the remaining axis. Either sign is supported,
including returns into a recess. Each physical edge has one owner pair.
solidStock lists hardwood members, otherwise retain existing stock semantics.
A pair's type overrides defaultType (butt if omitted). Butt keeps A through
and shortens B by A's thickness. Miter removes wedges from both blanks.
Use separate type-specific fields for future operations. Unknown types fail.

Resolve lengths and fitted outlines first. For includedDegrees C (default 90,
strictly between 0 and 180), A's inside setback is
(tB + tA cos C) / sin C, and vice versa. The cut plane contains the seam
and the intersection of the two inside faces. bevelDegrees optionally
constrains A's angle from a square cut, atan(setback / tA) in degrees,
within 1e-7. For an angled return author B in its square rest position.
In B's local inward edge and thickness coordinates rotate around the seam
by 90 minus C degrees, positive from edge distance toward thickness depth.
B then has no other joints. Envelope clearance for the rotated return
is the author's responsibility. Negative setbacks, exhausted stock, duplicate
edges, mismatched spans, curved panels and notches crossing the bevel strip
are invalid. Keep fitted edges straight with perpendicular adjacent segments.
Use outside blank dimensions for purchasing and preserve independent grain.

At a three-panel corner, use three miters, or give one panel the
same butt priority against both neighbors (through both or stopped by
both). A single butt with two miters, or a cycle of through cuts, leaves
unfilled material at the inner corner. To combine mitered verticals with a
square cap, make the cap A in every cap pair. A fitted seam must run the
entire length of the blank along the shared axis.

## Candidate 2.2 — integrated lighting

Standalone version 2 gains optional lighting, clearances, typed parameters and folded panel links. V1 stays immutable. Earlier sources require no migration. Reject unsupported fields instead of flattening an illuminated assembly. Preserve source and overrides separately and resolve afresh after fitting. The executable example is [coffee-shelf.ctron.json](coffee-shelf.ctron.json).

The same numeric grammar applies throughout. A literal inherits its consuming unit. References must match that unit, including across derived parameters and every choose branch. Untagged values and cabinet dimensions are inches. Degrees, lumens, kelvin and lumens/inch are distinct. Multiplication of density by resolved linear length happens once at the emitter. Counts are positive integers. All numbers must be finite.

Each lighting assembly, emitter, channel and component has a stable ID unique across lighting in the document. Scope copies by instance. A when condition matches one declared choice option. Assembly membership gates all children and referenced part, part-object attachment and blank IDs, including linked panels. Omit joints incident on excluded panels. Conditions on individual children apply within that gate. Enabled can be a boolean or choice condition and gates light only. Clearances compare available length against an inclusive nonnegative minimum.

The cabinet frame starts at left bottom front, +X right, +Y up, +Z toward the back. Positions are inches. XYZ Euler degrees rotate fixture axes in the right-handed display frame (+Z toward viewer, negate cabinet Z offsets). Rectangles span XY and linear sources span X, centered, facing −Z before rotation. Points are isotropic. Lengths and kelvin must be positive, flux nonnegative. Transform the local pose through the parent once. Only components are purchases. Each counts units, inch measures cut length. Optional boxes give minimum corners and extents in cabinet space. Catalog IDs identify purchases in the consuming business. Optional assemblyMinutes and machiningMinutes are explicit work estimates. Missing time, rate or product mappings are unresolved.

Channels remove a rectangular volume from the lower face of straight horizontal panels. X and Z measure from the panel minimum corner. Length runs along X, width along Z, depth into +Y. Keep the full footprint strictly inside the stock and clear of every edge setback. Reject rotated returns, intersecting channels and through-depth grooves. A square wireExit within the groove continues through the remaining skin to the cavity. Its X and Z also measure from the panel corner. These are finished voids, without tooling instructions.

Optional panelIds correspond in order to outside faces of a folded blank. Linked panels provide the installed geometry and edge joinery. Their outside spans and thickness must match. Purchase only the developed blank. Project operations by dotting the offset from face origin with its length and width axes and adding the flat interval start to length. Preserve the machining side.

The open-back example wraps the underside, front and top in one 25½ × 90 × ½ inch blank with two miter folds, separate mitered ends and optional internal cleat. Grain runs along shelf width. The 1½ inch body leaves a ½ inch cavity. The ⅝ × ¼ inch recess retains ¼ inch of skin except at the concealed exit. Allow ¼ inch per end cap beyond the LED run. Minimum end clearance applies to the recess. Fixed modules stay 24 inches each. A continuous strip fills the usable span. The emitter plane sits 0.001 inch below the flush diffuser to avoid self-occlusion. Wire length covers the modeled path to the open back only. Verify extrusion, leads, driver, mounting, strength, fold allowance and tooling with the shop before manufacture.

## Part machining, candidate 2.3

The optional root member `machining` follows the [normative machining contract](machining.md).
Its presence requires a version-aware reader even if all cuts are suppressed.
