# Finished front dimensions

A cabinet door, drawer front or fixed front may declare `frontSizing` as `full-overlay`, `partial-overlay` or `inset`. Its stored box is the finished front for that installation. When the active overlay matches, the reader uses those dimensions and coordinates directly. It can still derive opening clearances and fit hardware from the surrounding cabinet. For a different overlay, the reader uses its normal front-fitting rules.

This optional field allows a cabinet editor to preserve an existing installed front when it becomes independently editable. An absent field retains the existing opening and overlay behavior.
