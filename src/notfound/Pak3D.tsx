import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { LostPak2D } from './LostPak2D';
import {
  configurePak20MascotHeadRenderer,
  createPak20MascotHeadEnvironment,
  createPak20MascotHeadLookDevLights,
  createPak20MascotHeadModel,
  framePak20MascotHeadCamera,
} from '../pak3d/pakModel';
import { showPakLayers, visibleBox } from '../pak3d/parts';

/*
 * The 404 page's lost packet: Pak 2.0 in 3D (src/pak3d/pakModel.ts, the shared procedural factory built
 * from the 2D head through the img2threejs reconstruction passes). It floats on the grid ground,
 * turns toward the pointer, its LED eyes follow it, the antenna lags behind every turn, and a click
 * makes it hop. Lazy chunk (three.js only ever loads on this page).
 *
 * Cost: one small canvas, DPR <= 1.5, renders only while visible and the tab is shown; under reduced
 * motion a single still frame. No WebGL (or a software rasterizer): the 2D head instead.
 */
const MAX_DPR = 1.5;
const YAW = 0.55;
const PITCH = 0.32;
const GAZE = { x: 0.03, y: 0.022 };

function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    // `?3d` forces it on a software rasterizer (headless test browsers); visitors never need it.
    const force = new URLSearchParams(window.location.search).has('3d');
    return !!c.getContext('webgl2', { failIfMajorPerformanceCaveat: !force });
  } catch {
    return false;
  }
}

interface Spring {
  x: number;
  v: number;
}
const step = (s: Spring, target: number, k: number, zeta: number, dt: number) => {
  s.v += (k * (target - s.x) - 2 * zeta * Math.sqrt(k) * s.v) * dt;
  s.x += s.v * dt;
};

export default function Pak3D() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [supported] = useState(webglAvailable);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !supported) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'low-power',
    });
    renderer.setPixelRatio(Math.min(MAX_DPR, window.devicePixelRatio || 1));
    configurePak20MascotHeadRenderer(renderer);
    const scene = new THREE.Scene();
    scene.environment = createPak20MascotHeadEnvironment(renderer);
    scene.add(createPak20MascotHeadLookDevLights('neutral'));

    // Centre the head on its own bounding box so it turns about its middle.
    const model = createPak20MascotHeadModel({ castShadow: false, receiveShadow: false });
    // The shared model carries the role accessories too; the lost packet wears none.
    showPakLayers(model, ['base', 'antenna', 'bytes', 'eyes']);
    const box = visibleBox(model, new THREE.Box3());
    const centre = box.getCenter(new THREE.Vector3());
    model.position.sub(centre);
    const pivot = new THREE.Group();
    pivot.add(model);
    scene.add(pivot);

    const nodes = (model.userData.sculptRuntime?.nodes ?? {}) as Record<string, THREE.Object3D | undefined>;
    const eyes = [nodes['eye-left'], nodes['eye-right']].filter((n): n is THREE.Object3D => !!n);
    const eyeBase = eyes.map((e) => e.position.clone());
    const antenna = nodes['antenna-rod'];

    const camera = new THREE.PerspectiveCamera(28, 1, 0.01, 100);
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = canvas;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // Frame the visible head only (the generated framing would count the hidden accessories).
      const frame = new THREE.Box3Helper(visibleBox(pivot, new THREE.Box3()));
      frame.updateMatrixWorld(true);
      framePak20MascotHeadCamera(camera, frame, { margin: 1.5 });
      frame.dispose();
    };
    resize();

    // Pointer: normalized [-1, 1] across the window; the head and eyes follow with springs.
    const target = { x: 0.25, y: -0.1 };
    const onMove = (e: PointerEvent) => {
      target.x = Math.max(-1, Math.min(1, (e.clientX / window.innerWidth) * 2 - 1));
      target.y = Math.max(-1, Math.min(1, (e.clientY / window.innerHeight) * 2 - 1));
    };
    const yaw: Spring = { x: 0, v: 0 };
    const pitch: Spring = { x: 0, v: 0 };
    const gx: Spring = { x: 0, v: 0 };
    const gy: Spring = { x: 0, v: 0 };
    const wobble: Spring = { x: 0, v: 0 };
    const hop: Spring = { x: 0, v: 0 };
    const onClick = () => {
      hop.v += 2.6;
    };

    let raf = 0;
    let last = performance.now();
    let visible = true;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(1 / 30, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      const prevYaw = yaw.x;
      step(yaw, target.x * YAW, 60, 0.55, dt);
      step(pitch, target.y * PITCH, 60, 0.55, dt);
      step(gx, target.x * GAZE.x, 140, 0.7, dt);
      step(gy, -target.y * GAZE.y, 140, 0.7, dt);
      // The antenna lags behind the head's turn, then springs back (follow-through).
      step(wobble, -((yaw.x - prevYaw) / Math.max(dt, 1e-3)) * 0.08, 90, 0.3, dt);
      step(hop, 0, 70, 0.35, dt);
      pivot.rotation.set(pitch.x + Math.sin(t * 0.9) * 0.025, yaw.x, Math.sin(t * 0.7) * 0.03);
      pivot.position.y = Math.sin(t * 1.4) * 0.03 + hop.x * 0.06;
      eyes.forEach((e, i) => {
        const b = eyeBase[i];
        if (b) e.position.set(b.x + gx.x, b.y + gy.x, b.z);
      });
      if (antenna) antenna.rotation.z = Math.max(-0.5, Math.min(0.5, wobble.x));
      renderer.render(scene, camera);
    };
    const play = () => {
      if (raf || reduced || !visible || document.hidden) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    const pause = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    const io = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting;
      if (visible) play();
      else pause();
    });
    io.observe(canvas);
    const ro = new ResizeObserver(() => {
      resize();
      if (reduced) renderer.render(scene, camera);
    });
    ro.observe(canvas);
    const onVisibility = () => (document.hidden ? pause() : play());
    document.addEventListener('visibilitychange', onVisibility);
    if (reduced) renderer.render(scene, camera);
    else {
      window.addEventListener('pointermove', onMove, { passive: true });
      canvas.addEventListener('click', onClick);
      play();
    }

    return () => {
      pause();
      io.disconnect();
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('click', onClick);
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
        }
      });
      scene.environment?.dispose();
      renderer.dispose();
    };
  }, [supported]);

  if (!supported) return <LostPak2D />;
  return <canvas ref={ref} className="size-full touch-manipulation" aria-hidden="true" />;
}
