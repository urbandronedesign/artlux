// What copy/paste and "make a block" hand to applyEdits are nodes of a project, not typing: what a newer or an older
// version left in them (unknown fields, settings, inputs) must come along. The mark stays in memory, out of the
// contract: edits that went through JSON are judged like hand-written ones again.
export const copies = new WeakSet<object>();
