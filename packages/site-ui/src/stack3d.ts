import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/** The same scene the still picture was made from, so the one can take the place of the other. */

type Surface = 'screen' | 'pipes' | 'ring' | 'discs' | 'plain';
export type Layer = { colour: string; surface: string };
export type StackOptions = {
  canvas: HTMLCanvasElement;
  layers: Layer[];
  /** How far it turns toward the mouse, in degrees. */
  turn: number;
  open: 'wide' | 'normal' | 'small';
  /** The colours of another theme. */
  palette?: Record<string, string>;
};

const colours: Record<string, string> = {
  paper: '#fbfaf4',
  white: '#fbfaf4',
  mist: '#e6ecdd',
  'sage-light': '#dde5d1',
  sage: '#b4c4a4',
  moss: '#6f8f6a',
  forest: '#1f4431',
  stone: '#ddd3bf',
  pollen: '#e9c25a',
};
const thick = 0.46;
const size = 4.2;
const gaps = { wide: 1.45, normal: 1.1, small: 0.75 };

/** A flat shape with two round corners and two sharp ones, like every card on the website. */
function leaf(w: number, d: number, round: number, sharp: number) {
  const s = new T.Shape();
  const a = w / 2;
  const b = d / 2;
  s.moveTo(-a + round, -b);
  s.lineTo(a - sharp, -b);
  s.quadraticCurveTo(a, -b, a, -b + sharp);
  s.lineTo(a, b - round);
  s.absarc(a - round, b - round, round, 0, Math.PI / 2);
  s.lineTo(-a + sharp, b);
  s.quadraticCurveTo(-a, b, -a, b - sharp);
  s.lineTo(-a, -b + round);
  s.absarc(-a + round, -b + round, round, Math.PI, 1.5 * Math.PI);
  return s;
}

export function startStack({ canvas, layers, turn, open, palette }: StackOptions) {
  const tone = (name: string) => palette?.[name] || colours[name] || '#dde5d1';
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setClearColor(0, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.NeutralToneMapping;

  const scene = new T.Scene();
  const light = new T.PMREMGenerator(renderer);
  scene.environment = light.fromScene(new RoomEnvironment(), 0.06).texture;
  scene.environmentIntensity = 0.42;
  light.dispose();
  const group = new T.Group();
  scene.add(group);

  const paint = (color: string, more: T.MeshPhysicalMaterialParameters = {}) =>
    new T.MeshPhysicalMaterial({
      color,
      roughness: 0.55,
      clearcoat: 0.25,
      clearcoatRoughness: 0.5,
      ...more,
    });
  const white = paint(tone('paper'));
  const pale = paint(tone('mist'));
  const sage = paint(tone('sage'));
  const moss = paint(tone('moss'), { roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2 });
  const forest = paint(tone('forest'), { roughness: 0.42 });
  const pollen = paint(tone('pollen'));
  const stone = paint(tone('stone'), { roughness: 0.85, clearcoat: 0 });
  const known: Record<string, T.Material> = { paper: white, white, sage, moss, forest, stone };

  const add = (to: T.Object3D, shape: T.BufferGeometry, material: T.Material) => {
    const mesh = new T.Mesh(shape, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    to.add(mesh);
    return mesh;
  };
  const slab = (
    to: T.Object3D,
    [w, d, h]: [number, number, number],
    [round, sharp]: [number, number],
    material: T.Material,
    [x, y, z]: [number, number, number] = [0, 0, 0],
    edge = 0.05,
  ) => {
    const shape = new T.ExtrudeGeometry(leaf(w - 2 * edge, d - 2 * edge, round, sharp), {
      depth: h - 2 * edge,
      bevelSize: edge,
      bevelThickness: edge,
      bevelSegments: 5,
      curveSegments: 32,
    });
    shape.rotateX(-Math.PI / 2);
    shape.translate(0, edge, 0);
    add(to, shape, material).position.set(x, y, z);
  };
  const ball = (to: T.Object3D, x: number, z: number, r: number, material: T.Material) =>
    add(to, new T.SphereGeometry(r, 40, 28), material).position.set(x, thick + r * 0.55, z);

  const surfaces: Record<Surface, (to: T.Object3D) => void> = {
    screen(to) {
      const part = (
        w: number,
        d: number,
        h: number,
        r: number,
        q: number,
        m: T.Material,
        x: number,
        z: number,
      ) => slab(to, [w, d, h], [r, q], m, [x, thick - 0.01, z], 0.03);
      part(3.3, 0.34, 0.1, 0.12, 0.12, pale, 0, -1.55);
      part(1.65, 1.5, 0.16, 0.5, 0.1, sage, -0.82, -0.45);
      part(1.45, 0.3, 0.1, 0.1, 0.1, forest, 0.92, -1);
      part(1.45, 0.16, 0.07, 0.06, 0.06, pale, 0.92, -0.62);
      part(1.1, 0.16, 0.07, 0.06, 0.06, pale, 0.75, -0.36);
      part(0.8, 0.32, 0.16, 0.14, 0.14, pollen, 0.6, 0.1);
      for (const [i, m] of [pale, moss, pale].entries()) {
        part(1, 0.95, 0.12, 0.3, 0.08, m, -1.12 + i * 1.12, 1.12);
      }
    },
    pipes(to) {
      const pipe = (x: number, z: number, u: number, v: number, material: T.Material) => {
        const points = [
          [x, z],
          [-0.6, z],
          [0.4, v],
          [u, v],
        ].map(([px = 0, pz = 0]) => new T.Vector3(px, thick + 0.06, pz));
        const line = new T.CatmullRomCurve3(points, false, 'catmullrom', 0.35);
        add(to, new T.TubeGeometry(line, 80, 0.075, 14), material);
      };
      pipe(-1.4, -1.1, 1.3, -0.2, forest);
      pipe(-1.4, 0.1, 1.3, -0.2, white);
      pipe(-1.4, 1.3, 1.3, 1.2, forest);
      pipe(-1.4, 0.1, 1.3, 1.2, white);
      for (const z of [-1.1, 0.1, 1.3]) ball(to, -1.4, z, 0.22, white);
      for (const z of [-0.2, 1.2]) ball(to, 1.3, z, 0.27, forest);
    },
    ring(to) {
      const ring = add(to, new T.TorusGeometry(0.95, 0.17, 24, 72), white);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, thick + 0.1, 0);
      ball(to, 0, 0, 0.34, pollen);
      ball(to, 1.45, 1.45, 0.15, white);
      ball(to, -1.45, -1.45, 0.15, white);
    },
    discs(to) {
      const heights = [
        [2, 1, 3],
        [1, 3, 2],
        [3, 2, 1],
      ];
      const disc = new T.CylinderGeometry(0.4, 0.4, 0.1, 48);
      for (const [i, row] of heights.entries()) {
        for (const [j, height] of row.entries()) {
          for (let n = 0; n < height; n++) {
            add(to, disc, (i + j + n) % 3 === 0 ? sage : pale).position.set(
              -1.15 + i * 1.15,
              thick + 0.055 + n * 0.135,
              -1.15 + j * 1.15,
            );
          }
        }
      }
    },
    plain() {},
  };

  const slabs = layers.map(({ colour, surface }) => {
    const layer = new T.Group();
    const material = known[colour] ?? paint(tone(colour));
    slab(layer, [size, size, thick], [1.35, 0.22], material);
    surfaces[surface as Surface]?.(layer);
    group.add(layer);
    return layer;
  });

  const ground = new T.Mesh(
    new T.PlaneGeometry(60, 60),
    new T.ShadowMaterial({ opacity: 0.13, color: '#22362a' }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // One sun makes hard shadows. Eight small ones beside each other make a soft one.
  const suns = 8;
  for (let i = 0; i < suns; i++) {
    const sun = new T.DirectionalLight('#fff6e4', 2.5 / suns);
    const around = i * 2.39996;
    const out = Math.sqrt((i + 0.5) / suns) * 7;
    sun.position.set(-4.5 + out * Math.cos(around), 19, 3.5 + out * Math.sin(around));
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 50 });
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 4;
    scene.add(sun);
  }

  const camera = new T.PerspectiveCamera(16, 1700 / 2200, 1, 100);
  const far = 12.6 / (2 * Math.tan((8 * Math.PI) / 180));
  camera.position.set(0, 4.5 + Math.sin(0.46) * far, Math.cos(0.46) * far);
  camera.lookAt(0, 4.5, 0);

  const now = { open: 0, x: 0, y: 0, lifts: slabs.map(() => 0) };
  const goal = { open: 0, x: 0, y: 0, lifts: slabs.map(() => 0) };
  let frame = 0;
  let seen = true;

  function place() {
    const gap = 0.03 + gaps[open] * now.open;
    const height = (slabs.length - 1) * (thick + gap);
    // It opens from its middle, so it stays beside the texts.
    const base = 3.88 - height / 2;
    for (const [i, layer] of slabs.entries()) {
      layer.position.y = base + (slabs.length - 1 - i) * (thick + gap) + (now.lifts[i] ?? 0) * 0.32;
    }
    ground.position.y = base - 0.01;
    const most = (turn * Math.PI) / 180;
    group.rotation.y = -0.62 + now.x * most;
    group.rotation.x = now.y * most * 0.35;
  }
  /** Draws only while something still moves. */
  function draw() {
    frame = 0;
    if (!seen) return;
    let left = 0;
    const toward = (from: number, to: number, speed: number) => {
      const next = Math.abs(to - from) < 0.0008 ? to : from + (to - from) * speed;
      left += Math.abs(to - next);
      return next;
    };
    now.open = toward(now.open, goal.open, 0.16);
    now.x = toward(now.x, goal.x, 0.08);
    now.y = toward(now.y, goal.y, 0.08);
    now.lifts = now.lifts.map((lift, i) => toward(lift, goal.lifts[i] ?? 0, 0.14));
    place();
    renderer.render(scene, camera);
    if (left) ask();
  }
  function ask() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  return {
    size(width: number) {
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      renderer.setSize(width, (width * 2200) / 1700, false);
      ask();
    },
    open(amount: number, atOnce = false) {
      goal.open = amount;
      if (atOnce) now.open = amount;
      ask();
    },
    look(x: number, y: number) {
      goal.x = x;
      goal.y = y;
      ask();
    },
    lift(index: number | null) {
      goal.lifts = slabs.map((_, i) => (i === index ? 1 : 0));
      ask();
    },
    show(value: boolean) {
      seen = value;
      if (value) ask();
    },
    stop() {
      cancelAnimationFrame(frame);
      renderer.dispose();
    },
  };
}
