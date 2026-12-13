# CTRON Parametric Object

From Trees maintains the canonical exchange format for editable construction objects here. Cabinet authoring tools, manufacturing tools, converters and viewers are independent consumers.

**[Version 1 specification](SPECIFICATION.md)** · [JSON Schemas](schemas/v1/) · [Reference objects](examples/) · [3D viewer](https://from-trees.github.io/ctron-viewer/)

## Changing the format

1. Propose the contract change here first. Include its units, coordinate frame, identity rules, migration strategy and a synthetic reference object.
2. Update the machine-readable schema, semantics and conformance checks together. Describe compatibility with existing producers and readers.
3. After review, publish an immutable version tag. Consumers, including Cabinitron, pin a published version or exact commit and run their own compatibility checks. Implementation-specific preview behavior does not redefine the exchange format.

Version 1 starts with the interchange contract implemented for Cabinitron Phase 11. Patch releases clarify existing semantics. Backward-compatible additions use minor releases. Breaking changes require a new major version and migration guidance. The version in the native file identifies its contract generation.

## Converter repositories

Publish each source-format adapter as a separate public repository under `from-trees`, named `ctron-<source>-converter`. The Phase 12 Mozaik adapter uses the project name [ctron-mozaik-converter](https://github.com/from-trees/ctron-mozaik-converter). A converter declares the input versions and pinned CTRON specification, supplies redistributable fixtures, and reports unsupported or unresolved features with paths. Changes a converter needs in the common format start here.

## Run the checks

With Node 22 or newer, run `npm ci` and `npm test`. The suite compiles every public schema and compares the same synthetic cabinet across its object, design snapshot and library representations.

## Proposals

[Editable lengths and parallel folded stock](proposals/parametric-folds/README.md) defines a candidate contract, machine-readable schema, and executable examples for resizing, defined openings, and configurable components for review.

[Editable profiled stock](proposals/fitted-stock/README.md) describes panel outlines and cabinet resize bindings.

[Contextual cabinet composition](proposals/contextual-composition/README.md) proposes shared style and construction recipes, toe kicks, drawer joinery, wall fitting, and library editing with an explicit preview context.
