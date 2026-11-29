# Fitted stock in editable cabinet definitions

A part with kind `fitted-stock` requires a `fittedStock` member conforming to [the schema](schema.json). A capable reader preserves the solid, its part ID, and its resize behavior. The distinct part kind prevents legacy readers from silently treating an unfamiliar outline as a rectangular panel. Optional `stockType` distinguishes sheet stock (default) from purchased hardware represented by its installation envelope. Readers without support must flag the assembly before fabricating.

The part's bounding box is in cabinet inches. For a change in the cabinet width, depth and height, multiply each change by the corresponding fraction in `start` or `end` to move that boundary of the box. Fractions are ordered **width, depth, height**. Identical fractions on an axis preserve the stock dimension. A fraction of one half can bind two neighboring fronts to the same moving division.

The local stock outline is a simple perimeter without holes. Extrude it through the full box on `axis`. The two remaining axes are taken in width, depth, height order. Each vertex is [u, v, first-axis fraction, second-axis fraction]. Coordinates start at the box minimum in inches. Fractions describe the movement of each vertex in cabinet coordinates. Subtract the box start fraction before applying that movement in local coordinates. For example, on a horizontal bottom a vertex at [10, 12, 1, 1] follows width and depth changes while a vertex at [0, 0, 0, 0] stays fixed in the cabinet. Reject nonpositive extents, self-crossing perimeters and points outside the resulting box. A resize that collapses a return or makes a front cross its neighbor is outside the supported range.

This describes the closed installed geometry. Source hinge and rail selections, edge treatments and machining require separate evidence. A projected supplier profile envelope must be identified as such.

An optional `leaf` identifies a vertical closed door and its hinge side as viewed on its own cabinet face. Its optional `sourceHinge` is a supplier label for reconciliation. This record carries no motion or drilling contract.

A cabinet with `envelopeDatum: "installed"` declares that its dimensions and part placements already include support clearance and front projection. Placement uses the declared envelope even when stock stops short of its boundary. Readers retain this datum through resizing and edits, and omit automatic additions for a second toe space or face frame. An omitted datum retains the host's usual composition convention.
