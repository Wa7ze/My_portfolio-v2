/**
 * An element's document y from layout alone, ignoring CSS transforms on it and its ancestors.
 *
 * Section positions feed the story's scroll map and the scroll spy. getBoundingClientRect includes
 * transforms, such as the intro's 24px slide-in on `[data-intro-hide]`: positions read through it
 * while the content sits lower go stale once it settles, and a transform triggers no re-measure.
 * Offsets are whole pixels.
 */
export function layoutTop(el: Element): number {
  let y = 0;
  for (let n = el as HTMLElement | null; n;) {
    y += n.offsetTop;
    const parent = n.offsetParent as HTMLElement | null;
    // Against <body> (or no offset parent), offsetTop is already from the document origin.
    if (!parent || parent === document.body) break;
    y += parent.clientTop;
    n = parent;
  }
  return y;
}

/** The element's layout bottom in document y (see layoutTop). */
export function layoutBottom(el: Element): number {
  return layoutTop(el) + (el as HTMLElement).offsetHeight;
}
