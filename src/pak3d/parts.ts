import type * as THREE from 'three';

/**
 * Layers of the shared Pak model (src/pak3d/pakModel.ts, generated: component ids are stable).
 * The sprite renderer draws one layer at a time; the 404 page shows the head without accessories.
 *   base     shell, rim, visor, cap, ports (everything not listed below)
 *   antenna  rod + bead (its own sprite, so it can still spring)
 *   bytes    the cap's three LED bytes (live 2D overlays in the story)
 *   eyes     the LED eyes (live 2D overlays in the story)
 *   glasses  the client's glasses
 *   headset  the Section 3 headset
 */
export type PakLayer = 'base' | 'antenna' | 'bytes' | 'eyes' | 'glasses' | 'headset';

export function layerOf(componentId: string): PakLayer {
  if (componentId.startsWith('glasses-')) return 'glasses';
  if (componentId.startsWith('headset-')) return 'headset';
  if (componentId.startsWith('antenna-')) return 'antenna';
  if (componentId.startsWith('byte-')) return 'bytes';
  if (componentId.startsWith('eye-')) return 'eyes';
  return 'base';
}

/** Component nodes of a generated model, by component id. */
export function pakNodes(model: THREE.Object3D): Record<string, THREE.Object3D | undefined> {
  const runtime = model.userData.sculptRuntime as { nodes?: Record<string, THREE.Object3D> } | undefined;
  return runtime?.nodes ?? {};
}

/** Each mesh with the layer of the component it belongs to (the nearest component ancestor). */
export function pakMeshes(model: THREE.Object3D): { mesh: THREE.Mesh; layer: PakLayer }[] {
  const owner = new Map<THREE.Object3D, string>();
  for (const [id, node] of Object.entries(pakNodes(model))) if (node) owner.set(node, id);
  const out: { mesh: THREE.Mesh; layer: PakLayer }[] = [];
  model.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh) return;
    let n: THREE.Object3D | null = o;
    while (n && !owner.has(n)) n = n.parent;
    out.push({ mesh: o as THREE.Mesh, layer: layerOf((n && owner.get(n)) ?? '') });
  });
  return out;
}

/** Bounds of the visible meshes only (Box3.setFromObject also counts hidden ones). */
export function visibleBox(model: THREE.Object3D, box: THREE.Box3): THREE.Box3 {
  box.makeEmpty();
  model.updateWorldMatrix(true, true);
  for (const { mesh } of pakMeshes(model)) if (mesh.visible) box.expandByObject(mesh);
  return box;
}

/** Shows only the meshes of `layers` (the 404 page: no accessories). */
export function showPakLayers(model: THREE.Object3D, layers: readonly PakLayer[]): void {
  for (const { mesh, layer } of pakMeshes(model)) mesh.visible = layers.includes(layer);
}
