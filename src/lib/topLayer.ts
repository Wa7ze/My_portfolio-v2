/**
 * The custom cursor and its click pings live in the browser's top layer (`popover="manual"`), so they
 * stay above everything: every z-index, and modal dialogs, which the browser also puts in the top
 * layer. Top-layer elements stack in the order they were shown, so after opening a modal call
 * `raiseTopLayers()` to put the cursor back above it. Both layers are `pointer-events: none`.
 */
const layers = new Set<HTMLElement>();

function show(el: HTMLElement) {
  try {
    if (el.matches(':popover-open')) el.hidePopover();
    el.showPopover();
  } catch {
    // No Popover API (old browsers): the z-index scale still applies.
  }
}

/** Puts `el` (which carries `popover="manual"`) in the top layer; returns the undo. */
export function topLayer(el: HTMLElement | null): () => void {
  if (!el || typeof el.showPopover !== 'function') return () => {};
  layers.add(el);
  show(el);
  return () => {
    layers.delete(el);
    if (el.matches(':popover-open')) el.hidePopover();
  };
}

/** Re-stacks the cursor layers above anything shown since (call right after `showModal()`). */
export function raiseTopLayers(): void {
  layers.forEach(show);
}
