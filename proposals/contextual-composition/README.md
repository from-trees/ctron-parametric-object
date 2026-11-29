# Contextual cabinet composition

This proposal describes editable cabinet objects that can share styles, construction settings, and cabinet features. A cabinet travels with its design intent and can be evaluated with a different room or shop context. The same composition can be explored in a library workshop using an explicit preview context.

The [schema](schema.json) defines an opt-in companion document with an embedded v1 cabinet. The proposal version is independent of the cabinet version. Existing v1 packages and readers continue to use unchanged cabinet definitions. Incorporating the companion into a release or ZIP requires a separate compatibility decision. Exporting the embedded cabinet alone drops the composition and must report that loss.

## Recipes and bindings

A recipe holds one kind of reusable settings. Its reference consists of a stable ID and immutable revision. A binding identifies one feature and its target. For cabinet-wide features the target is `cabinet`. A drawer box targets a stable drawer opening section or an editable drawer part in the embedded definition. Later edits preserve surviving target IDs. A deleted or inapplicable target produces a diagnostic instead of silently attaching to another part.

Each binding has one selection.

- `inherit` takes the corresponding default from the supplied context.
- `use` pins a specific recipe revision.
- `omit` explicitly removes the feature. Omitting style or construction leaves the base cabinet fields in effect.
- `unresolved` preserves an import or authoring decision that still needs review. The reason is shown in the editor and travels with the object.

An absent binding leaves the embedded v1 behavior in effect. Each feature and target pair is unique. Each included recipe reference is unique. Resolved references must match both ID and revision, and the recipe kind must match the feature. A portable document includes the pinned records needed for its bindings and saved preview. The caller can pass destination records through its authorized catalog when it supplies a different room context. References supply identity only. Readers must never obtain network access or workspace permissions from their contents.

| Feature | Settings and behavior |
| --- | --- |
| Style | Apply a named set of overlay, reveal, independent door and drawer-front profiles, and role-based material choices. An editable front can regenerate from its opening or keep a verified finished footprint while changing its profile. Fixed imported geometry stays intact and reports inapplicable profile requests. |
| Construction | Reuse the existing v1 construction profile as a patch. Re-evaluate supported stock dimensions and construction details when a patch changes. Retain embedded cabinet profile overrides and expose the effective source of each setting. |
| Toe kick | Apply height, setback, and plinth policy relative to cabinet front and floor. A per-cabinet policy or a shared continuous policy produces the same local support envelope. A room-level consumer resolves continuous ownership over neighboring units. |
| Drawer box | Generate stock and joinery for an editable drawer target from its opening and the profile. A per-drawer recipe can supply through-dovetails or rabbets with side, bottom, groove, and rabbet dimensions. A joinery choice must drive both the physical parts and the manufacturing operations. |
| Wall fit | Fit eligible cabinet members around solid obstructions with clearance and optional lining. The recipe expresses how to fit. The context supplies the site shape. The drawer policy controls whether interference is reported for review or the drawer is refitted where its construction and hardware permit. |

## Front profiles and materials

A style can select independent profile revisions for doors and drawer fronts. Front profiles describe a slab or a frame-and-panel assembly with thickness, rail and stile widths, and a flat or glass panel. The profile determines geometry and the style chooses where to use it. A profile selected for a door does not implicitly change drawer fronts. Preserve unsupported profiled shapes as fixed geometry until they can be represented or explicitly reconstructed.

A style can also select material revisions for the carcass, doors, drawer fronts, drawer boxes, and plinth. Material records use the existing v1 definition, including substrate and finish. On a frame-and-panel front, the role material applies to the rail, stile, and panel unless there is a more specific part assignment or the profile requires a different infill, such as glass. Regenerated parts use the effective material for rendering, fabrication, and pricing. A style choice changes the applied material rather than simply tinting the viewport. The destination maps purchasing stock and rates. An unmapped required material remains unresolved.

A front target identifies the stable opening or part ID and its front role. Each target ID has at most one role and geometry treatment. An opening target applies to the fronts derived from that opening. A part target applies only to the identified front. Include profile and material revisions referenced by the styles in the portable composition document. Apply existing per-part material overrides above the role selection and display those overrides when a style is applied. Missing style fields leave the corresponding inherited or embedded setting in place.

- `from-opening` derives the front footprint from a verified opening using the effective overlay and reveal.
- `preserve-finished-extent` rebuilds construction within the verified finished width, height, and front plane. The selected profile supplies thickness. When the installation overlay changes, recompute the front from its linked opening if supported. Otherwise report the conflict.
- `fixed` keeps verified source geometry. A compatible material can still be applied.
- `unresolved` exposes a candidate for human review. A converter can use it when the source suggests a front role without proving the opening or footprint.

Changing a profile keeps the front target, hinge side, and drawer opening identity. Recompute clearances and hardware fit when thickness or geometry changes. When upgrading a fitted stock or imported slab front, a person links it to an opening or confirms its finished footprint before enabling style-driven geometry. Replace the original evaluated front once. Keep its source in the draft for provenance and comparison.

## Evaluation and placement

1. Keep the stock definition, recipe intent, and placed overrides as separate inputs. Start with product defaults. Resolve inherited selections from the supplied context, apply pinned selections, then apply explicit placed choices. Missing fields in a construction patch inherit through product, room, embedded definition, and instance layers in that order. Explicit drawer fields override the effective construction profile for that target.
2. Resolve style, construction, and support datums before generating editable openings and stock. Use the definition's inch frame with X right, Y up, and Z toward the back. For `body-only`, body Y = 0 is the bottom of the cabinet box. An applied toe kick reserves space under it and support consumes that space exactly once. The installed placement adds its height below the body. For `installed-includes-support`, the geometry already includes that height. A second generated toe kick is incompatible until a person separates the support geometry or omits the feature. An unresolved datum requires human review and must not generate support.
3. Use the supplied obstruction set in that cabinet-local body frame. A room-aware caller transforms surveyed room solids by the inverse of the evaluated body placement, after accounting for support height. Obstructions use inch vertices with outward-wound, closed, planar faces. Each has a stable instance ID and an immutable source reference. Face indexes must exist, faces must have nonzero area, and geometry must be a valid solid. Polygons and sloped wall faces stay in physical coordinates. Resizing the cabinet does not scale a surveyed wall. A new placement or room revision supplies newly transformed obstructions.
4. Apply the wall fit to eligible carcass and interior geometry. Generate lining where requested and retain stable member and operation references. Re-evaluate an affected drawer against the usable opening and selected hardware. Clearance conflicts or unsupported refitting produce an unresolved diagnostic. A missing obstruction set means the wall condition is unknown. An explicit empty set means the placement was checked and has no obstructions.
5. Keep the fitted output as a derived snapshot. Pricing, machining, fabrication, and rendering for that evaluation consume the same resolved parts and report the same unresolved selections. Re-evaluation uses the original intent and inputs, so resizing twice does not trim an already trimmed cabinet. Saved fabrication revisions retain the recipes and room inputs used to create them.

For standalone editing, use the embedded `previewContext` if supplied. A room evaluation supplies its own context. Preview context records remain useful for reproducing the authoring view and cannot become implicit job choices. A missing context, unresolved selection, invalid recipe, bad datum, or unsupported geometry can still allow a draft preview with a path-specific diagnostic. A consumer must exclude the affected feature from fabrication approval and describe any approximation.

## Import and manual refinement

A converter can populate openings or transfer explicit geometry and mark ambiguous assignments unresolved. An imported drawer front and box silhouette do not establish the source joinery. A notch in imported geometry alone does not establish which portion was a reusable room-fitting rule. A placed object with an inherited feature may be resolved differently in separate rooms while retaining the same library definition.

In library management, opening a cabinet should expose the same geometry editor used in a room. The library editor needs an explicit preview context, a way to choose or inherit a recipe for each feature, and the ability to bind a feature to an editable opening or part. In particular, it needs separate door and drawer-front profile controls, material choices by role, and a way to confirm an imported front footprint or link it to an opening. Show the active source of a setting, the affected geometry, and unresolved assignments together. Saving creates a new library draft or revision under the existing lifecycle. Applying an edited library cabinet to a room design is an explicit action. Existing saved room snapshots remain reproducible.

A room placement should expose the same bindings and support explicit instance overrides without modifying the library definition. The standalone editor may load a wall specimen for preview, and the room editor supplies its measured walls and openings.

## Reference cases

- [Contextual drawer base](examples/drawer-base.json) shares an inset oak style, framed construction, and a continuous toe kick from a preview context. It can also use the painted style to swap its door from shaker to slab and its drawer front from slab to shaker while updating the front materials. It pins the drawer's rabbet recipe and previews a surveyed wall return. The 30½-inch body plus 4 inches of support gives a 34½-inch installed height. Removing the preview obstruction allows an untrimmed evaluation. A shorter back or drawer at the wall does not become permanent stock intent.
- [Imported draft](examples/imported-draft.json) keeps the opening but exposes feature assignments for human review. Assigning front profiles and materials, a joinery recipe, or a preview wall should be possible without reimporting.
- Resolver conformance should swap the door and drawer-front profiles independently on the same library body and compare both inherited and explicit material changes. It should also evaluate two support settings, verify a fixed installed-height case avoids a second toe kick, switch the same drawer opening between joinery recipes, and evaluate wall fit including a rotated cabinet and a sloped wall. Compare closed stock, machining and interference diagnostics after resizing and returning to the original dimensions.

The schema checks document shape. The semantic checks above require a capable geometry or construction evaluator. This proposal does not define a new production reader.
