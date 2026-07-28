/**
 * Hero scene: a depth-sorted 3D node cloud with two inclined orbital rings,
 * projected to 2D canvas by hand.
 *
 * Deliberately not Three.js — the whole renderer is ~4 kB and does exactly the
 * one thing this hero needs, versus ~110 kB gzipped for a WebGL engine whose
 * scene graph, materials and loaders would all go unused.
 *
 * Knows nothing about GSAP. It exposes a plain `camera` object; the animation
 * layer tweens those numbers and calls `draw()`. That keeps a static
 * first frame renderable without pulling in the animation bundle at all.
 */

export interface Camera {
  yaw: number;
  pitch: number;
  /** pointer parallax offsets, added on top of yaw/pitch */
  mx: number;
  my: number;
  /** focal-length offset — negative dollies the camera in */
  dolly: number;
  scale: number;
  alpha: number;
}

export interface Scene {
  camera: Camera;
  draw: (deltaMs: number) => void;
  resize: () => void;
}

interface Node {
  x: number;
  y: number;
  z: number;
  /** index into RINGS, or -1 for the core cloud */
  ring: number;
  /** orbital angle, rings only */
  angle: number;
}

const CORE_COUNT = 150;
const RADIUS = 300;
const FOCAL = 700;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/* Ink on paper. Dark-on-light reads far stronger than light-on-dark, so
   every alpha here is roughly a third of what the same drawing needed on a
   near-black background. --accent is the only hue, used sparingly. */
const INK = "27,27,27";
const ACCENT = "31,79,216";

const RINGS = [
  { count: 54, radius: RADIUS * 1.34, tilt: 0.42, spin: 0.00013, rgb: INK },
  { count: 42, radius: RADIUS * 1.62, tilt: -0.68, spin: -0.00009, rgb: ACCENT },
] as const;

export function createScene(canvas: HTMLCanvasElement, host: HTMLElement): Scene | null {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const camera: Camera = { yaw: 0.7, pitch: -0.22, mx: 0, my: 0, dolly: 0, scale: 1, alpha: 0 };

  /* Deterministic PRNG — the cloud looks identical on every load, which
     keeps the static (reduced-motion) frame stable too. */
  let seed = 42;
  const rand = () => (seed = (seed * 16807 + 19) % 2147483647) / 2147483647;

  const nodes: Node[] = [];

  // Core cloud: fibonacci sphere with a jittered radius so it reads as a
  // volume rather than a shell.
  for (let i = 0; i < CORE_COUNT; i++) {
    const t = (i + 0.5) / CORE_COUNT;
    const phi = Math.acos(1 - 2 * t);
    const theta = GOLDEN_ANGLE * i;
    const r = RADIUS * (i % 5 === 0 ? 0.5 + rand() * 0.22 : 0.8 + rand() * 0.28);
    nodes.push({
      x: r * Math.sin(phi) * Math.cos(theta),
      y: r * Math.sin(phi) * Math.sin(theta) * 0.9,
      z: r * Math.cos(phi),
      ring: -1,
      angle: 0,
    });
  }

  // Orbital rings — the "agents in transit" layer.
  RINGS.forEach((ring, ri) => {
    for (let i = 0; i < ring.count; i++) {
      nodes.push({ x: 0, y: 0, z: 0, ring: ri, angle: (i / ring.count) * Math.PI * 2 });
    }
  });

  const total = nodes.length;

  // Nearest-neighbour edges across the core cloud only. Built once.
  const edges: Array<[number, number]> = [];
  const threshold = (RADIUS * 0.52) ** 2;
  for (let i = 0; i < CORE_COUNT; i++) {
    const candidates: Array<[number, number]> = [];
    for (let j = i + 1; j < CORE_COUNT; j++) {
      const dx = nodes[i]!.x - nodes[j]!.x;
      const dy = nodes[i]!.y - nodes[j]!.y;
      const dz = nodes[i]!.z - nodes[j]!.z;
      const d = dx * dx + dy * dy + dz * dz;
      if (d < threshold) candidates.push([d, j]);
    }
    candidates.sort((a, b) => a[0] - b[0]);
    for (let k = 0; k < 2 && k < candidates.length; k++) edges.push([i, candidates[k]![1]]);
  }

  // Projection scratch buffers, reused every frame.
  const px = new Float32Array(total);
  const py = new Float32Array(total);
  const pz = new Float32Array(total);
  const order: number[] = Array.from({ length: total }, (_, i) => i);

  interface Pulse { edge: number; t: number; speed: number }
  const pulses: Pulse[] = [];

  let w = 0;
  let h = 0;
  let ringPhase = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = host.clientWidth;
    h = host.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function draw(deltaMs: number) {
    const c = ctx!;
    ringPhase += deltaMs;

    const yaw = camera.yaw + camera.mx;
    const pitch = camera.pitch + camera.my;
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const ox = w * 0.5;
    const oy = h * 0.5;
    const a0 = camera.alpha;
    const s0 = camera.scale;
    const focal = FOCAL + camera.dolly;

    c.clearRect(0, 0, w, h);
    if (a0 <= 0.002) return;

    // Advance ring particles before projecting.
    for (let i = CORE_COUNT; i < total; i++) {
      const n = nodes[i]!;
      const ring = RINGS[n.ring]!;
      const a = n.angle + ringPhase * ring.spin;
      const x = Math.cos(a) * ring.radius;
      const z = Math.sin(a) * ring.radius;
      n.x = x;
      n.y = z * Math.sin(ring.tilt);
      n.z = z * Math.cos(ring.tilt);
    }

    // Rotate → project.
    for (let i = 0; i < total; i++) {
      const n = nodes[i]!;
      const x1 = (n.x * cy + n.z * sy) * s0;
      let z1 = (-n.x * sy + n.z * cy) * s0;
      const y1 = n.y * cp * s0 - z1 * sp;
      z1 = n.y * sp * s0 + z1 * cp;
      const k = focal / (focal + z1);
      px[i] = ox + x1 * k;
      py[i] = oy + y1 * k;
      pz[i] = z1;
    }

    // Edges first — depth fades them into the paper.
    c.lineWidth = 1;
    for (let e = 0; e < edges.length; e++) {
      const [i, j] = edges[e]!;
      const depth = 1 - ((pz[i]! + pz[j]!) * 0.5 + RADIUS) / (2 * RADIUS);
      const a = (0.045 + depth * 0.14) * a0;
      c.strokeStyle = `rgba(${INK},${a.toFixed(3)})`;
      c.beginPath();
      c.moveTo(px[i]!, py[i]!);
      c.lineTo(px[j]!, py[j]!);
      c.stroke();
    }

    // Nodes painted far → near so close ones genuinely occlude.
    // No bloom halo: on paper an additive glow reads as a smudge.
    order.sort((a, b) => pz[b]! - pz[a]!);
    const span = RADIUS * 1.7;
    for (let k = 0; k < total; k++) {
      const i = order[k]!;
      const n = nodes[i]!;
      const depth = 1 - (pz[i]! + span) / (2 * span);
      const alpha = (0.17 + depth * 0.52) * a0;
      const isRing = n.ring >= 0;
      const r = (isRing ? 0.7 : 0.8) + depth * (isRing ? 1.25 : 1.75);
      const rgb = isRing ? RINGS[n.ring]!.rgb : i % 9 === 0 ? ACCENT : INK;

      c.fillStyle = `rgba(${rgb},${alpha.toFixed(3)})`;
      c.beginPath();
      c.arc(px[i]!, py[i]!, r, 0, 6.2832);
      c.fill();
    }

    // Signal pulses travelling along edges.
    if (pulses.length < 6 && Math.random() < 0.035) {
      pulses.push({
        edge: (Math.random() * edges.length) | 0,
        t: 0,
        speed: 0.0009 + Math.random() * 0.0012,
      });
    }
    for (let k = pulses.length - 1; k >= 0; k--) {
      const p = pulses[k]!;
      p.t += p.speed * deltaMs;
      if (p.t >= 1) {
        pulses.splice(k, 1);
        continue;
      }
      const [i, j] = edges[p.edge]!;
      const x = px[i]! + (px[j]! - px[i]!) * p.t;
      const y = py[i]! + (py[j]! - py[i]!) * p.t;
      c.fillStyle = `rgba(${ACCENT},${(0.07 * a0).toFixed(3)})`;
      c.beginPath();
      c.arc(x, y, 5, 0, 6.2832);
      c.fill();
      c.fillStyle = `rgba(${ACCENT},${(0.7 * a0).toFixed(3)})`;
      c.beginPath();
      c.arc(x, y, 1.7, 0, 6.2832);
      c.fill();
    }
  }

  resize();
  return { camera, draw, resize };
}
