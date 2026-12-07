import * as THREE from 'three';
import {
  configurePak20MascotHeadRenderer,
  createPak20MascotHeadEnvironment,
  createPak20MascotHeadLookDevLights,
  createPak20MascotHeadModel,
} from './pakModel';
import { pakMeshes, pakNodes, type PakLayer } from './parts';

/*
 * Build-time renderer for Pak's sprites (driven by scripts/pak-sprites.mjs through tools/pak-render.html;
 * never imported by the site). Orthographic, so a model point maps exactly onto PakHead's SVG units
 * (1 head unit = 110 SVG units, origin = head centre, SVG y down): the live LED overlays line up.
 * The head turns (yaw) about the middle of its depth.
 */
const U = 110;
/** The sprite frame in PakHead's SVG units: room for the antenna, the headset and a ±30° turn. */
export const FRAME = { x0: -80, y0: -86, w: 160, h: 140 } as const;
/** The shell's depth runs z 0..0.62 (front face at 0.62): the turn axis sits in the middle. */
const MID_Z = 0.31;
/** Front of the visor glass (the plane the LED face sits on) and of the cap (the LED bytes). */
const VISOR_Z = 0.64;

export interface RenderRequest {
  /** Layers drawn in colour. */
  layers: PakLayer[];
  /** Layers drawn into depth only (they hide what is behind them, invisible themselves). */
  mask?: PakLayer[];
  yaw: number;
  /** Pixels per SVG unit. */
  scale: number;
  /** Components left out (ids containing any of these), e.g. the visor glare for Pak TV. */
  hide?: string[];
}

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
configurePak20MascotHeadRenderer(renderer);
renderer.setClearColor(0x000000, 0);
renderer.setPixelRatio(1);
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
scene.environment = createPak20MascotHeadEnvironment(renderer);
scene.add(createPak20MascotHeadLookDevLights('neutral'));
// Neon city rim (STORY.md): a white-hot rim from behind, tinted cyan on one side and pink on the other.
const rimCyan = new THREE.DirectionalLight(0xb3faff, 1.6);
rimCyan.position.set(-3, 2.5, -3);
const rimPink = new THREE.DirectionalLight(0xffb3d4, 0.9);
rimPink.position.set(3, 1.5, -3);
scene.add(rimCyan, rimPink);

const model = createPak20MascotHeadModel({ castShadow: false, receiveShadow: false });
const turn = new THREE.Group();
model.position.z = -MID_Z;
turn.add(model);
scene.add(turn);
const meshes = pakMeshes(model);
const original = new Map(meshes.map(({ mesh }) => [mesh, mesh.material]));
const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false });

const camera = new THREE.OrthographicCamera(
  FRAME.x0 / U,
  (FRAME.x0 + FRAME.w) / U,
  -FRAME.y0 / U,
  -(FRAME.y0 + FRAME.h) / U,
  0.01,
  20,
);
camera.position.set(0, 0, 5);
camera.lookAt(0, 0, 0);

function setYaw(deg: number) {
  turn.rotation.y = (deg * Math.PI) / 180;
  turn.updateMatrixWorld(true);
}

/** Renders one request and returns a PNG data URL (transparent background). */
function render({ layers, mask = [], yaw, scale, hide = [] }: RenderRequest): string {
  renderer.setSize(Math.round(FRAME.w * scale), Math.round(FRAME.h * scale), false);
  setYaw(yaw);
  for (const { mesh, layer } of meshes) {
    const drawn = layers.includes(layer);
    const masked = !drawn && mask.includes(layer);
    mesh.visible = drawn || masked;
    mesh.material = masked ? depthOnly : (original.get(mesh) as THREE.Material);
    // Depth masks draw first so they hide what is behind them.
    mesh.renderOrder = masked ? -1 : 0;
  }
  const hidden: THREE.Object3D[] = [];
  for (const [id, node] of Object.entries(pakNodes(model)))
    if (node && node.visible && hide.some((h) => id.includes(h))) {
      node.visible = false;
      hidden.push(node);
    }
  renderer.render(scene, camera);
  for (const node of hidden) node.visible = true;
  return renderer.domElement.toDataURL('image/png');
}

/** A model point (head units, before the turn) projected to PakHead SVG units at `yaw`. */
function project(p: THREE.Vector3, yaw: number): [number, number] {
  setYaw(yaw);
  const w = p
    .clone()
    .add(new THREE.Vector3(0, 0, -MID_Z))
    .applyMatrix4(turn.matrixWorld);
  return [w.x * U, -w.y * U];
}

/** Per-yaw placement of the live 2D layers (SVG units). */
function measure(yaw: number) {
  // The LED face plane: an affine map from the front-view face to the turned one.
  const o = project(new THREE.Vector3(0, 0, VISOR_Z), yaw);
  const ex = project(new THREE.Vector3(1 / U, 0, VISOR_Z), yaw);
  const ey = project(new THREE.Vector3(0, -1 / U, VISOR_Z), yaw);
  const face = [ex[0] - o[0], ex[1] - o[1], ey[0] - o[0], ey[1] - o[1], o[0], o[1]];
  const nodes = pakNodes(model);
  // Back to model space (the model sits at z = −MID_Z inside the turn group).
  const toModel = (v: THREE.Vector3) => v.add(new THREE.Vector3(0, 0, MID_Z));
  /** A node's pivot (where it hinges: the antenna socket). */
  const pivotOf = (id: string) => {
    const n = nodes[id];
    if (!n) return null;
    setYaw(0);
    return toModel(n.getWorldPosition(new THREE.Vector3()));
  };
  /** The middle of a node's geometry (shapes placed by their outline sit on an origin pivot). */
  const centreOf = (id: string) => {
    const n = nodes[id];
    if (!n) return null;
    setYaw(0);
    return toModel(new THREE.Box3().setFromObject(n).getCenter(new THREE.Vector3()));
  };
  // The LED bytes sit on the cap: each byte's own position, turned.
  const bytes = ['byte-cyan', 'byte-pink', 'byte-lime'].map((id) => {
    const v = centreOf(id);
    return v ? project(v, yaw) : null;
  });
  const socket = pivotOf('antenna-rod');
  const antenna = socket ? project(socket, yaw) : null;
  return { yaw, face, bytes, antenna };
}

/**
 * Pak TV (the image viewer on his face): where the screen and the buttons sit on the front render,
 * in SVG units (head centre = origin). The visor glass box, the two side ports, and the cap's top
 * right corner (the power button sits there).
 */
function measureTv() {
  setYaw(0);
  const nodes = pakNodes(model);
  const box = (id: string) => {
    const n = nodes[id];
    if (!n) return null;
    const b = new THREE.Box3().setFromObject(n);
    // Model space (y up) → SVG units (y down).
    return { x: b.min.x * U, y: -b.max.y * U, w: (b.max.x - b.min.x) * U, h: (b.max.y - b.min.y) * U };
  };
  return {
    visor: box('visor-glass') ?? box('visor'),
    portLeft: box('port-left'),
    portRight: box('port-right'),
    cap: box('cap'),
    shell: box('shell'),
  };
}

declare global {
  interface Window {
    pakRender: typeof render;
    pakMeasure: typeof measure;
    pakTv: typeof measureTv;
    pakFrame: typeof FRAME;
    __ready: boolean;
  }
}
window.pakRender = render;
window.pakMeasure = measure;
window.pakTv = measureTv;
window.pakFrame = FRAME;
window.__ready = true;
