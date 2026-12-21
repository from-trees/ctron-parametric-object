# CTRON construction interchange v1

The normative serialized shapes are the Draft 7 JSON schemas under `schemas/v1/`. Resolve relative references against the containing schema. Keep unknown optional extension fields when passing an object through a reader. Readers must report an unsupported version before interpretation.

## Object and placement

A cabinet definition carries its own ID, inch envelope, reveal, section tree, and optional explicit part layout. Section weights divide their parent's available span proportionally. Stable section and part IDs bind downstream references across edits. A placed design object adds a placement transform, configuration, instance overrides and a snapshot of its referenced cabinet. The object's construction version, definition version, library revision and fabrication manifest version are independent. An unversioned legacy cabinet object can be marked construction version 1 while preserving its original fields and immutable source revision.

In explicit cabinet parts, X is the width axis, Y increases upward and Z increases from the front toward the back. Negative Z is valid for projecting fronts. Positions refer to part origins, dimensions to physical extents. Evaluate placement and assembly transforms before combining parts in a room. GLB assets use meters and their own declared mounting/orientation frame. Normalized mount anchors follow the host; inch offsets retain physical size. Keep the frame and stock dimensions recorded with machining operations.

## Construction and manufacturing

Profiles layer defaults, room settings, definition settings and explicit instance overrides. Retain unresolved selections. A physical assembly records stable source and component IDs, local frames, manufactured and purchased parts, cut stock, grain, joints and machining. Keep connection rules separate from individual fastener occurrences and preserve the link to both members. Functional hardware describes purchasing units, compatible dimensions, identified model nodes, mounting relationships and motion. Material choices describe substrate, finish and texture scale. Stock procurement, labor rates, markups and selling prices belong to the receiving workspace.

## Containers

A single cabinet definition can be exchanged as JSON. A complete design uses the `cabinitron-construction-design` JSON envelope, including workspace, design ID and immutable revision. For cross-workspace transfer, use the `cabinitron-construction-library` package.

A native library is a ZIP with stored members, a UTF-8 `library.json` manifest and binary files named `assets/<lowercase SHA-256>`. Limit archives to 32 MiB, 100 entries and 1,024 members. Validate bounds, digest, model metadata and the complete dependency graph, including nested purchasing references. Reject missing, duplicate, altered, unknown or unreferenced members. Entries identify the source and its revision when known. Use authorized destination assets or the included files. Remap workspace IDs and validate references before storing. Embedded geometry and selection snapshots stay immutable across subsequent catalog revisions. An import never supplies authority to read another workspace.

Compatibility diagnostics identify the affected path, a message, and an exact, unresolved or unsupported status. A reader that approximates or omits a feature must identify its limits. Viewers may explore geometry without claiming fabrication equivalence. Equivalent pricing inputs must reproduce the same price in a capable costing implementation. A destination with different rates applies those rates.

[Candidate 2.1 edge joinery](proposals/parametric-folds/README.md#candidate-21-edge-joinery) extends editable stock in generation 2. Published v1 is unchanged.

## Candidate extension for editable objects

[Part machining version 1](proposals/parametric-folds/machining.md) applies to the
standalone version 2 proposal only. Readers of released version 1 must reject
that document discriminator. Never flatten its operations into uncut parts.
