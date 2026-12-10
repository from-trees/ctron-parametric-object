# Proposal: editable lengths and parallel folds

This is a candidate version 2 object contract for review. Version 1 remains the released interchange format. This standalone object has its own discriminator and version. A reader must support both before consuming the object. Embedding it inside a v1 library entry, discarding the fold, or charging once per face would lose construction intent.

## Lengths and editing

The schema composes the immutable v1 cabinet definition with named length parameters, optional cabinet dimension limits, part bindings and folded blanks. Dimensions and parameter values are inches. Formula operands are JSON data. Valid references are cabinet.width, cabinet.height, cabinet.depth and param.ID. References to derived parameters may appear in any order. Addition and subtraction take lengths; scale multiplies a length by a dimensionless scalar. Evaluating an unknown reference, cycle, nonfinite result, duplicate identifier, invalid default, out-of-range override or nonpositive physical dimension fails the entire evaluation.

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

## From a flat blank to installed faces

Each foldedStock entry contributes **one fabricated stock blank** with the resolved length, width, thickness and material key. Its faces are derived surfaces of that blank. They do not add sheets or separate purchased panels. Blank, face, fold and explicit part IDs must be distinct. The fold list is ordered by strictly increasing distance from the length origin. Stations must lie inside the blank. Each interval identifies exactly one finished face. All fold axes are parallel to the blank width axis.

The frame locates the first face's reference surface in cabinet coordinates. Its unit length and width axes must be perpendicular within 1e-9. Their cross product defines positive normal. The first interval advances along the length axis. At each fold add its signed angle to the running heading; a positive 90° turn sends the next segment toward positive normal. Width axes remain parallel. Each face extends from its start line by its interval length and across the full width. Angles must be nonzero and strictly between −180° and 180°.

Distances are the author's developed reference-surface measurements. The contract does not infer bend deductions, hinge allowance, groove depth, a cutter or a safe CNC process from the angle and thickness. The fold operation explicitly requires a shop machining specification. A production exporter must keep it unresolved until supplied. Compound or intersecting folds, curved bends, sourced toolpaths and CNC generation are outside this proposal.

## Executable reference

The U-shaped example uses two 24-inch returns and a 1.5-inch face, cut from a 49.5 × 34.5-inch blank. Its fold stations are 24 and 25.5 inches. Those dimensions and stations were cross-checked against the published Cadmate Miter Fold base product. The frame, example stock, angle convention, width limits and named return adjustment are authored reference inputs. The example does not certify a tool setup. [Source library](https://cadmate.helpjuice.com/en_AU/products-cabinets/miter-fold-library-instructions)

Run npm ci and npm test at the repository root. The tests exercise changed cabinet widths, depths and parameter values, part bindings, fold order, stock quantity, frame transformations and invalid inputs. The reference evaluates the extension; it is not a complete cabinet renderer.
