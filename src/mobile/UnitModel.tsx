import { useEffect, useRef } from 'react';
import {
  Box3,
  Color,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  NeutralToneMapping,
  PMREMGenerator,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
  type Object3D,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/* the unit in 3d (dec 14, anqi: "use the real blue blender render; tapping it explodes it so
   you see the components inside"). the model is anqi's v14 enclosure (enclosure/v14_render.glb,
   38 named parts), cut to public/device/unit-v14.gltf.json for the phone (a glTF with its buffer inline, since the artifact host serves json but not .glb): the screw step file's
   zero-size fragments dropped, the screws simplified, meshopt compressed. each node carries
   its line from enclosure/v14_parts_manifest.json in its extras (direction in the gltf frame,
   distance in meters, and its group, 0 the tub to 8 the boards, in reverse assembly order),
   so a tap moves each part out along it, group by group, and a second tap puts it back.
   this file is loaded only by the unit page, so the rest of the app never pays for three. */

export interface UnitSpot {
  /** the number in the parts list */
  n: number;
  /** the model's node names the number sits on (their middle) */
  parts: string[];
}

export interface UnitModelProps {
  src: string;
  open: boolean;
  spots: UnitSpot[];
  onToggle: () => void;
  onReady?: () => void;
  onFail?: () => void;
}

interface Part {
  node: Object3D;
  base: Vector3;
  dir: Vector3;
  dist: number;
  group: number;
}

// the colours of anqi's renders, not ui colours: the skin is r01's blue aluminium, the rim
// and strap bare aluminium, the printed case near white, the lidar and buttons dark grey
const BLUE_SKIN = 0xa9c3de; // brand-ok: render material, r01's blue aluminium skin
const ALU = 0xd9dce1; // brand-ok: render material, bare aluminium
const STEEL = 0xc4c7cc; // brand-ok: render material, stainless screws
const PRINT = 0xeceae4; // brand-ok: render material, the printed case
const DARK = 0x45484e; // brand-ok: render material, lidar, buttons, buzzers
const PCB = 0x2f7a4a; // brand-ok: render material, the boards, as in r02
const ANTENNA = 0x6a6d72; // brand-ok: render material, gps antenna

function materialFor(name: string, kind: string): MeshStandardMaterial {
  if (name === 'skin_band_wrap' || name === 'skin_cap_top') return new MeshStandardMaterial({ color: BLUE_SKIN, metalness: 0.55, roughness: 0.32 });
  if (kind === 'aluminum_brushed') return new MeshStandardMaterial({ color: ALU, metalness: 1, roughness: 0.28 });
  if (kind === 'stainless_steel') return new MeshStandardMaterial({ color: STEEL, metalness: 1, roughness: 0.25 });
  if (kind === 'print_offwhite') return new MeshStandardMaterial({ color: PRINT, metalness: 0, roughness: 0.62 });
  if (kind === 'matte_black') return new MeshStandardMaterial({ color: DARK, metalness: 0, roughness: 0.5 });
  if (kind === 'pcb_green') return new MeshStandardMaterial({ color: PCB, metalness: 0.1, roughness: 0.55 });
  return new MeshStandardMaterial({ color: ANTENNA, metalness: 0, roughness: 0.5 });
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** each group's own 0..1 inside the whole move: the outer parts go first, the boards last */
const GROUPS = 8;
const groupT = (t: number, g: number) => (g <= 0 ? 0 : Math.max(0, Math.min(1, (t - ((g - 1) / GROUPS) * 0.55) / 0.45)));

/** the start view: a little from above, the camera window to the front and right */
const TURN0 = -0.55;
const TILT = 0.42;

export default function UnitModel({ src, open, spots, onToggle, onReady, onFail }: UnitModelProps) {
  const box = useRef<HTMLDivElement>(null);
  const nums = useRef<SVGSVGElement>(null);
  const openRef = useRef(open);
  openRef.current = open;
  const cb = useRef({ onReady, onFail });
  cb.current = { onReady, onFail };

  useEffect(() => {
    const el = box.current;
    const svg = nums.current;
    if (!el || !svg) return;
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power', preserveDrawingBuffer: false });
    } catch {
      cb.current.onFail?.();
      return;
    }
    renderer.setClearColor(new Color(0x000000), 0); // brand-ok: a clear, see-through ground
    renderer.toneMapping = NeutralToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const canvas = renderer.domElement;
    canvas.className = 'cl-un3d__canvas';
    el.prepend(canvas);

    const scene = new Scene();
    const pmrem = new PMREMGenerator(renderer);
    const env = new RoomEnvironment();
    scene.environment = pmrem.fromScene(env, 0.04).texture;
    env.dispose();
    const camera = new PerspectiveCamera(26, 1, 0.01, 10);
    const turn = new Group();
    scene.add(turn);

    const parts: Part[] = [];
    const spotNodes: { n: number; nodes: Object3D[]; centers: Vector3[] }[] = [];
    const closedFit = { center: new Vector3(), radius: 0.1 };
    const openFit = { center: new Vector3(), radius: 0.1 };
    let ready = false;
    let disposed = false;
    let t = openRef.current ? 1 : 0;
    let angle = TURN0;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const size = () => {
      const w = el.clientWidth || 1;
      const h = el.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(el);

    const place = (k: number) => {
      for (const p of parts) p.node.position.copy(p.base).addScaledVector(p.dir, p.dist * ease(groupT(k, p.group)));
    };
    const fitOf = (k: number, into: { center: Vector3; radius: number }) => {
      place(k);
      turn.updateMatrixWorld(true);
      const b = new Box3().setFromObject(turn);
      b.getCenter(into.center);
      into.radius = b.getSize(new Vector3()).length() / 2;
    };

    new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .load(
        src,
        (gltf) => {
          if (disposed) return;
          const model = gltf.scene;
          const mats = new Map<string, MeshStandardMaterial>();
          model.traverse((o) => {
            const x = o.userData as { group?: number; dir?: number[]; dist?: number; material?: string };
            if (o instanceof Mesh) {
              const key = o.name === 'skin_band_wrap' || o.name === 'skin_cap_top' ? 'skin' : x.material || 'other';
              const parentKey = (o.parent?.userData as { material?: string })?.material;
              const k = key === 'other' && parentKey ? parentKey : key;
              if (!mats.has(k)) mats.set(k, materialFor(k === 'skin' ? 'skin_band_wrap' : o.name, k));
              const old = o.material;
              o.material = mats.get(k)!;
              (Array.isArray(old) ? old : [old]).forEach((m) => m.dispose());
            }
            if (typeof x.group === 'number' && x.dir && typeof x.dist === 'number') {
              parts.push({ node: o, base: o.position.clone(), dir: new Vector3(x.dir[0], x.dir[1], x.dir[2]), dist: x.dist, group: x.group });
            }
          });
          turn.add(model);
          // the model's middle, closed, at the turntable's axis
          turn.updateMatrixWorld(true);
          const c = new Box3().setFromObject(model).getCenter(new Vector3());
          model.position.sub(c);
          fitOf(1, openFit);
          fitOf(0, closedFit);
          place(t);
          for (const s of spots) {
            const nodes = s.parts.map((name) => model.getObjectByName(name)).filter(Boolean) as Object3D[];
            const centers = nodes.map((nd) => {
              // the part's middle in its own frame, so it follows the part as it moves
              nd.updateMatrixWorld(true);
              const wb = new Box3().setFromObject(nd).getCenter(new Vector3());
              return wb.applyMatrix4(new Matrix4().copy(nd.matrixWorld).invert());
            });
            if (nodes.length) spotNodes.push({ n: s.n, nodes, centers });
          }
          ready = true;
          cb.current.onReady?.();
        },
        undefined,
        () => cb.current.onFail?.(),
      );

    // the numbers, one svg text each, laid over the canvas
    const texts = new Map<number, SVGTextElement[]>();
    const textFor = (i: number, n: number) => {
      const l = texts.get(i) || [];
      if (!l.length) {
        const t1 = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        t1.setAttribute('class', 'cl-un3d__n');
        t1.setAttribute('text-anchor', 'middle');
        t1.textContent = String(n);
        svg.appendChild(t1);
        l.push(t1);
        texts.set(i, l);
      }
      return l[0];
    };

    let visible = true;
    const io = new IntersectionObserver((e) => (visible = !!e[0]?.isIntersecting));
    io.observe(el);

    let last = performance.now();
    let raf = 0;
    const v = new Vector3();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!ready || !visible || document.hidden) return;
      const want = openRef.current ? 1 : 0;
      t = still ? want : t + Math.sign(want - t) * Math.min(Math.abs(want - t), dt / 1.7);
      // closed it turns slowly; open, it comes round to the start view and holds there, so the
      // numbers can be read against the list
      if (want === 0 && t < 0.02) {
        if (!still) angle += dt * 0.32;
      } else {
        const d = Math.atan2(Math.sin(TURN0 - angle), Math.cos(TURN0 - angle));
        angle += d * Math.min(1, dt * 3);
      }
      turn.rotation.y = angle;
      place(t);
      // the camera backs off as the parts come apart
      const k = ease(t);
      const r = closedFit.radius + (openFit.radius - closedFit.radius) * k;
      const target = v.copy(closedFit.center).lerp(openFit.center, k);
      const dist = (r / Math.sin(((camera.fov / 2) * Math.PI) / 180)) * (camera.aspect < 1 ? 1 / camera.aspect : 1) * 0.92;
      camera.position.set(target.x, target.y + Math.sin(TILT) * dist, target.z + Math.cos(TILT) * dist);
      camera.lookAt(target);
      turn.updateMatrixWorld(true);
      renderer.render(scene, camera);
      // the numbers, once it is apart
      const w = el.clientWidth;
      const h = el.clientHeight;
      const show = t > 0.92;
      svg.classList.toggle('cl-un3d__nums--on', show);
      if (show) {
        const at = spotNodes.map((s) => {
          const p = new Vector3();
          s.nodes.forEach((nd, j) => p.add(s.centers[j].clone().applyMatrix4(nd.matrixWorld)));
          p.multiplyScalar(1 / s.nodes.length).project(camera);
          return { x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h };
        });
        // two parts can sit one inside the other (the lidar in the lid): numbers that would
        // touch are pushed apart, up and down, until each reads alone
        for (let k = 0; k < 12; k++)
          for (let i = 0; i < at.length; i++)
            for (let j = i + 1; j < at.length; j++) {
              const dx = at[j].x - at[i].x;
              const dy = at[j].y - at[i].y;
              if (Math.abs(dx) < 12 && Math.abs(dy) < 14) {
                const push = (14 - Math.abs(dy)) / 2 + 0.5;
                const s1 = dy >= 0 ? 1 : -1;
                at[i].y -= push * s1;
                at[j].y += push * s1;
              }
            }
        at.forEach((p, i) => {
          const el2 = textFor(i, spotNodes[i].n);
          el2.setAttribute('x', p.x.toFixed(1));
          el2.setAttribute('y', (p.y + 4).toFixed(1));
        });
      }
    };
    raf = requestAnimationFrame(frame);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      scene.traverse((o) => {
        if (o instanceof Mesh) {
          o.geometry.dispose();
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
        }
      });
      scene.environment?.dispose();
      pmrem.dispose();
      renderer.dispose();
      canvas.remove();
      svg.replaceChildren();
    };
  }, [src, spots]);

  return (
    <div
      ref={box}
      className="cl-un3d__stage"
      role="button"
      tabIndex={0}
      aria-pressed={open}
      aria-label={open ? 'the unit taken apart, numbered as in the parts list. tap to put it back together' : 'the unit, turning. tap to take it apart'}
      onClick={onToggle}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onToggle();
        }
      }}
    >
      <svg ref={nums} className="cl-un3d__nums" aria-hidden />
    </div>
  );
}
