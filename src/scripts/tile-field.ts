/**
 * Wordmark rendered as a dense grid of square tiles.
 *
 * A slow morphing colour wave wanders across and lights tiles up; the cursor
 * brushes a soft morphing light blob with occasional sparks.
 *
 * Like scene.ts this owns its own rAF and knows nothing about GSAP, so the
 * reduced-motion path can render a static wordmark without pulling in the
 * animation bundle.
 *
 * How the word becomes tiles: the glyphs are drawn once to an offscreen
 * canvas, then sampled on a lattice — every cell whose centre lands on an
 * opaque pixel becomes a tile. Rasterise once on resize, animate forever.
 */

const TAU = Math.PI * 2;

/* --------------------------------------------------------------- palette */
/* Mirrors the tokens in src/styles/global.css. Literals rather than reads of
   getComputedStyle because parsing the hex tokens into oklch at runtime would
   cost more than it saves, and these never change at runtime.

   One hue, on purpose. The upstream engine had a second "bright" row mode
   that swept hue across the full 360° per tile; that is exactly the rainbow
   this design forbids, so it is gone rather than merely switched off. */
const REST = "oklch(0.80 0.006 75)"; //  warm light grey, ~--faint
const REST_STATIC = "oklch(0.62 0.03 40)"; //  reduced-motion, needs to read as a word
const WAVE_L = 0.56;
const WAVE_C = 0.1;
const BRAND_HUE = 38; //  --accent #b03f26, printer's red
const HUE_DRIFT = 14; //  wave stays inside one hue family
const GLOW_LCH = "0.5 0.15 38";
const SPARK_RGB = "176,63,38";

/* ----------------------------------------------------------------- tuning */
const MAX_TILE = 0.9; //  fraction of a cell, fully lit
const WAVE_SPEED = 1.2; //  time units per second (was per-frame upstream)
const TARGET_COLUMNS = 430;
const MIN_CELL = 3;
/* Upper bound on lattice cells. Column count alone does not bound the work:
   the stage width caps at 1240px while its height keeps growing with the
   viewport, so on a 4K display the same 430 columns gain half again as many
   rows. This coarsens the grid instead of letting the tile count run. */
const CELL_BUDGET = 34_000;

/* Hue is quantised so tiles can be batched into a handful of Path2D fills
   instead of one fillRect each. Upstream spread these buckets over the whole
   colour wheel, which for a ±15° drift meant ~21 of 24 buckets sat empty and
   the surviving three banded the wave into visible steps. Here the buckets
   span only the range the wave actually uses, so every one earns its keep. */
const HUE_STEPS = 14;
const ALPHA_STEPS = 8;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const smoothstep = (x: number, e0: number, e1: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

function hash(x: number, y: number) {
  const r = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return r - Math.floor(r);
}

/** Frame-rate independent exponential smoothing. */
const lerpRate = (perFrame: number, dtMs: number) =>
  1 - Math.pow(1 - perFrame, dtMs / 16.667);

export interface TileFieldOptions {
  /** The wordmark itself. */
  word: string;
  /** Fraction of the host width the word should span. */
  fillFrac?: number;
  /** Letter-spacing as a fraction of font size. */
  letterTrack?: number;
  fontWeight?: number;
}

export class TileField {
  private host: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private reduced: boolean;
  private opts: Required<TileFieldOptions>;

  private dpr = 1;
  private viewW = 0;
  private viewH = 0;
  private cell = MIN_CELL;
  private time = 0;
  private last = 0;

  /* Tile arrays, rebuilt on resize. */
  private n = 0;
  private px = new Float32Array(0);
  private py = new Float32Array(0);
  private hueSeed = new Float32Array(0);
  private seed = new Float32Array(0);
  private spark = new Uint8Array(0);
  private lit = new Float32Array(0);

  /* Pointer. clientX/Y is kept alongside the canvas-local copy so the blob
     can be re-derived when the page scrolls under a stationary cursor —
     this section lives inside ScrollSmoother's transformed content. */
  private hasPointer = false;
  private clientX = 0;
  private clientY = 0;
  private rawX = 0;
  private rawY = 0;
  private lightX = 0;
  private lightY = 0;
  private lightSpeed = 0;

  private raf = 0;
  private visible = true;
  private running = false;

  /* Hoisted per-frame scratch: these were reallocated every frame upstream
     (144 Path2D + a Float32Array + an array, ~8.6k allocations/second). */
  private hueOfStep = new Float32Array(HUE_STEPS);
  private litList: number[] = [];

  private ro: ResizeObserver | null = null;
  private io: IntersectionObserver | null = null;

  constructor(host: HTMLElement, opts: TileFieldOptions) {
    this.host = host;
    this.opts = {
      fillFrac: 0.94,
      letterTrack: -0.015,
      /* Instrument Serif ships a single weight. */
      fontWeight: 400,
      ...opts,
    };

    this.canvas = document.createElement("canvas");
    this.canvas.className = "tile-field-canvas";
    this.canvas.setAttribute("aria-hidden", "true");
    const ctx = this.canvas.getContext("2d");
    if (!ctx) throw new Error("[tile-field] 2D context unavailable");
    this.ctx = ctx;
    host.appendChild(this.canvas);

    this.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

    this.resize();

    /* The lattice is sampled from rasterised glyphs, so a late webfont swap
       changes the shape of the word. Re-sample once fonts settle. */
    if (document.fonts?.ready) {
      void document.fonts.ready.then(() => this.resize());
    }

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);

    this.io = new IntersectionObserver((entries) => {
      /* Entries accumulate oldest-first when the callback task is delayed —
         and ScrollTrigger.refresh() on load/fonts.ready is exactly the kind
         of long layout task that delays it. Current state is the last one. */
      this.visible = entries[entries.length - 1]?.isIntersecting ?? true;
      this.sync();
    }, { rootMargin: "120px" });
    this.io.observe(host);

    document.addEventListener("visibilitychange", this.sync);
    window.addEventListener("pointermove", this.onMove, { passive: true });
    /* pointerleave has bubbles:false and is dispatched at elements, topping
       out at <html> — window is never in that path, so a bubble-phase
       listener there never fires. Bind the document element itself, plus
       blur for alt-tab. Without this the glow freezes fully lit when the
       cursor exits the viewport edge (reachable on any viewport under
       1240px, where the stage runs flush to the window edges). */
    document.documentElement.addEventListener("pointerleave", this.onLeave);
    window.addEventListener("blur", this.onLeave);
  }

  /* ------------------------------------------------------------- geometry */

  resize() {
    const rect = this.host.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;

    this.viewW = rect.width;
    this.viewH = rect.height;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    let cellSize = Math.max(MIN_CELL, Math.round(this.viewW / TARGET_COLUMNS));
    while ((this.viewW / cellSize) * (this.viewH / cellSize) > CELL_BUDGET) cellSize++;
    this.cell = cellSize;

    const { canvas, ctx, viewW, viewH, cell } = this;

    /* Rasterise the word offscreen at CSS resolution — the lattice samples
       coverage, so device pixels would only cost memory.

       Built BEFORE the main canvas is resized: assigning canvas.width resets
       the bitmap, so bailing out after that point would leave the section
       blank with no path back. */
    const stamp = document.createElement("canvas");
    stamp.width = Math.max(1, Math.floor(viewW));
    stamp.height = Math.max(1, Math.floor(viewH));
    const s = stamp.getContext("2d", { willReadFrequently: true });
    if (!s) return;

    canvas.style.width = Math.round(viewW) + "px";
    canvas.style.height = Math.round(viewH) + "px";
    canvas.width = Math.ceil(viewW * this.dpr);
    canvas.height = Math.ceil(viewH * this.dpr);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    const spaced = s as CanvasRenderingContext2D & { letterSpacing?: string };
    s.fillStyle = "#000";
    s.textAlign = "center";
    s.textBaseline = "middle";

    const font = (pxSize: number) =>
      `${this.opts.fontWeight} ${pxSize}px "Instrument Serif", "Times New Roman", Georgia, serif`;

    /* Measure once at a trial size, then scale to the requested fill. */
    let fs = viewH * 0.9;
    spaced.letterSpacing = `${this.opts.letterTrack * fs}px`;
    s.font = font(fs);
    const measured = s.measureText(this.opts.word).width || 1;
    fs *= (viewW * this.opts.fillFrac) / measured;
    /* Never let a long word grow taller than the band. */
    fs = Math.min(fs, viewH * 0.92);
    spaced.letterSpacing = `${this.opts.letterTrack * fs}px`;
    s.font = font(fs);
    s.fillText(this.opts.word, viewW / 2, viewH / 2);

    const data = s.getImageData(0, 0, stamp.width, stamp.height).data;
    const cols = Math.ceil(viewW / cell);
    const rows = Math.ceil(viewH / cell);

    const xs: number[] = [];
    const ys: number[] = [];
    const sp: number[] = [];
    const sd: number[] = [];
    const hs: number[] = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const lx = Math.floor(c * cell + cell / 2);
        const ly = Math.floor(r * cell + cell / 2);
        if (lx >= stamp.width || ly >= stamp.height) continue;
        const alpha = data[(ly * stamp.width + lx) * 4 + 3] ?? 0;
        if (alpha <= 127) continue;
        xs.push(lx);
        ys.push(ly);
        sp.push(hash(lx + 7, ly - 3) > 0.82 ? 1 : 0);
        sd.push(hash(lx * 1.3, ly * 0.7));
        hs.push(hash(lx * 0.7 + 11, ly * 1.9 - 5));
      }
    }

    this.n = xs.length;
    this.px = new Float32Array(xs);
    this.py = new Float32Array(ys);
    this.spark = new Uint8Array(sp);
    this.seed = new Float32Array(sd);
    this.hueSeed = new Float32Array(hs);
    this.lit = new Float32Array(this.n);

    /* Assigning canvas.width above always resets the bitmap, so resize()
       must leave something painted. Gate on the rAF handle, not on
       `running`: the loop is also parked while the tab is hidden or the
       section is scrolled out of view, and `running` stays true for both. */
    if (!this.raf) this.renderStatic();
  }

  /** Squared distance from a point to the segment the cursor swept this frame. */
  private distSegSq(qx: number, qy: number, ax: number, ay: number, bx: number, by: number) {
    const dx = bx - ax;
    const dy = by - ay;
    if (dx === 0 && dy === 0) {
      const ex = qx - ax;
      const ey = qy - ay;
      return ex * ex + ey * ey;
    }
    const t = clamp(((qx - ax) * dx + (qy - ay) * dy) / (dx * dx + dy * dy), 0, 1);
    const ex = qx - (ax + dx * t);
    const ey = qy - (ay + dy * t);
    return ex * ex + ey * ey;
  }

  /* ---------------------------------------------------------------- frame */

  private frame = (now: number) => {
    /* Clamp BOTH ends. With dt === 0 the stepDist term below becomes
       0 * Infinity = NaN, and since lightSpeed is an instance field the NaN
       is sticky: reach, influence and the bounding box all go NaN and the
       cursor blob silently never works again. Repeated rAF timestamps are
       real — Firefox with privacy.resistFingerprinting buckets them. */
    const dt = this.last ? clamp(now - this.last, 1, 64) : 16.667;
    this.last = now;

    const ctx = this.ctx;
    const { viewW, viewH, cell, n, px, py, hueSeed, spark, lit, seed } = this;

    ctx.clearRect(0, 0, viewW, viewH);
    this.time += (dt / 1000) * WAVE_SPEED;
    const T = this.time;

    /* Cursor: ease toward the raw position, remembering where it was so the
       influence test can sweep the whole segment rather than sampling points
       and leaving gaps on fast flicks. */
    /* ScrollSmoother eases #smooth-content's transform toward the native
       scroll position, so the canvas keeps sliding for up to ~1.15s after the
       last scroll event — a scroll listener samples the wrong position and
       then stops firing mid-glide. Re-derive local coords from the last
       clientX/Y every frame instead. One layout read, and only while the
       cursor is actually over the field. */
    if (this.hasPointer) {
      const rect = this.canvas.getBoundingClientRect();
      this.rawX = this.clientX - rect.left;
      this.rawY = this.clientY - rect.top;
    }

    const prevX = this.lightX;
    const prevY = this.lightY;
    if (this.hasPointer) {
      const k = lerpRate(0.5, dt);
      this.lightX += (this.rawX - this.lightX) * k;
      this.lightY += (this.rawY - this.lightY) * k;
    }
    const lightX = this.lightX;
    const lightY = this.lightY;

    const stepDist = Math.hypot(lightX - prevX, lightY - prevY) * (16.667 / dt);
    this.lightSpeed += (stepDist - this.lightSpeed) * lerpRate(0.1, dt);
    const moving = this.hasPointer;

    /* Radius scales with band height, and grows a little with cursor speed so
       a fast sweep leaves a wider trail. Keep this modest: much above ~0.25
       of the band and the "soft blob" turns into a floodlight that lights the
       whole wordmark at once. */
    const reach = clamp(viewH * 0.22 + this.lightSpeed * 0.9, viewH * 0.18, viewH * 0.42);
    const influence = 1.5 * reach;
    const influenceSq = influence * influence;
    const minX = Math.min(prevX, lightX) - influence;
    const maxX = Math.max(prevX, lightX) + influence;
    const minY = Math.min(prevY, lightY) - influence;
    const maxY = Math.max(prevY, lightY) + influence;

    const restPath = new Path2D();
    const buckets: Path2D[][] = [];
    for (let h = 0; h < HUE_STEPS; h++) {
      const row: Path2D[] = [];
      for (let a = 0; a < ALPHA_STEPS; a++) row.push(new Path2D());
      buckets.push(row);
    }
    const hueOfStep = this.hueOfStep;
    const litList = this.litList;
    litList.length = 0;

    const invW = 1 / Math.max(viewW, 1);
    const invH = 1 / Math.max(viewH, 1);
    const litRate = lerpRate(0.24, dt);
    const fadeRate = lerpRate(0.02, dt);

    for (let i = 0; i < n; i++) {
      const x = px[i]!;
      const y = py[i]!;

      /* --- cursor blob ------------------------------------------------- */
      let target = 0;
      if (moving && x >= minX && x <= maxX && y >= minY && y <= maxY) {
        const dSq = this.distSegSq(x, y, prevX, prevY, lightX, lightY);
        if (dSq <= influenceSq) {
          /* Angular wobble is what keeps the blob from reading as a circle. */
          const ang = Math.atan2(y - lightY, x - lightX);
          const wobble =
            1 +
            0.3 * Math.sin(3 * ang + T * 1.6) +
            0.16 * Math.sin(5 * ang - T * 1.1 + 1.3);
          const f = clamp(1 - Math.sqrt(dSq) / (reach * wobble), 0, 1);
          target = f * f * (3 - 2 * f);
        }
      }
      const cur = lit[i]!;
      lit[i] = cur + (target - cur) * (target > cur ? litRate : fadeRate);
      const L = lit[i]!;

      /* --- wandering colour wave --------------------------------------- */
      const u = x * invW;
      const v = y * invH;
      const flow =
        Math.sin((u * 1.6 + 0.4 * Math.sin(T * 0.3)) * TAU + T * 0.8) +
        0.7 * Math.sin((v * 2.1 - u * 0.9) * TAU - T * 0.6 + 1.7) +
        0.5 * Math.sin((u * 3.3 + v * 2.7) * TAU + T * 0.4 + 4.2) +
        0.4 * Math.cos((v * 1.3 - 1.1 * Math.sin(T * 0.2)) * TAU - T * 0.5);

      let colorAmt = smoothstep(flow, 0.1, 1.6);
      if (L > colorAmt) colorAmt = L;

      const breathe = 0.5 + 0.5 * Math.sin(seed[i]! * TAU + T * 1.3);
      const base = 0.22 + 0.1 * breathe;
      const sz = cell * (base + (MAX_TILE - base) * colorAmt);
      const h = sz * 0.5;
      restPath.rect(x - h, y - h, sz, sz);

      if (colorAmt > 0.04) {
        /* Normalised drift in [0,1] so buckets span only the used range. */
        const drift = clamp((flow - 0.8) / 3.2 + 0.5, 0, 1);
        const jitter = (hueSeed[i]! - 0.5) * 0.35;
        const t01 = clamp(drift + jitter, 0, 1);
        const hStep = Math.min(HUE_STEPS - 1, (t01 * HUE_STEPS) | 0);
        hueOfStep[hStep] = BRAND_HUE + (t01 - 0.5) * 2 * HUE_DRIFT;
        const aStep = Math.min(ALPHA_STEPS - 1, (colorAmt * ALPHA_STEPS) | 0);
        buckets[hStep]![aStep]!.rect(x - h, y - h, sz, sz);
      }

      if (L > 0.02) litList.push(i);
    }

    ctx.fillStyle = REST;
    ctx.fill(restPath);

    for (let hs = 0; hs < HUE_STEPS; hs++) {
      const hue = hueOfStep[hs]!;
      const row = buckets[hs]!;
      for (let as = 0; as < ALPHA_STEPS; as++) {
        ctx.globalAlpha = (as + 1) / ALPHA_STEPS;
        ctx.fillStyle = `oklch(${WAVE_L} ${WAVE_C} ${hue})`;
        ctx.fill(row[as]!);
      }
    }
    ctx.globalAlpha = 1;

    /* --- cursor glow + sparks, drawn last so they sit on top ----------- */
    for (let k = 0; k < litList.length; k++) {
      const i = litList[k]!;
      const L = lit[i]!;
      const x = px[i]!;
      const y = py[i]!;
      const gsz = cell * (0.7 + (MAX_TILE - 0.7) * L);
      const gh = gsz * 0.5;

      if (spark[i]) {
        const ph = seed[i]!;
        const tt = T * 0.25;
        const amp = (0.45 + ph) * cell * 0.28;
        const jx = x + Math.sin(0.05 * x + 1.3 * tt + ph * TAU) * amp;
        const jy = y + Math.cos(0.04 * y - 0.9 * tt + ph * TAU) * amp;
        ctx.fillStyle = `rgba(${SPARK_RGB},${(0.1 * L).toFixed(3)})`;
        ctx.fillRect(jx - gh * 1.5, jy - gh * 1.5, gsz * 1.5, gsz * 1.5);
        ctx.fillStyle = `rgba(${SPARK_RGB},${(0.55 * L).toFixed(3)})`;
        ctx.fillRect(jx - gh, jy - gh, gsz, gsz);
      } else {
        ctx.fillStyle = `oklch(${GLOW_LCH} / ${(0.85 * L).toFixed(3)})`;
        ctx.fillRect(x - gh, y - gh, gsz, gsz);
      }
    }

    this.raf = requestAnimationFrame(this.frame);
  };

  /** One flat frame for reduced motion, or before the loop starts. */
  renderStatic() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.viewW, this.viewH);
    const path = new Path2D();
    const sz = this.cell * 0.72;
    const h = sz * 0.5;
    for (let i = 0; i < this.n; i++) {
      path.rect(this.px[i]! - h, this.py[i]! - h, sz, sz);
    }
    ctx.fillStyle = this.reduced ? REST_STATIC : REST;
    ctx.fill(path);
  }

  /* --------------------------------------------------------------- events */

  private onMove = (e: PointerEvent) => {
    this.clientX = e.clientX;
    this.clientY = e.clientY;
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const pad = 40;
    if (x >= -pad && y >= -pad && x <= rect.width + pad && y <= rect.height + pad) {
      if (!this.hasPointer) {
        /* Snap on entry so the blob doesn't streak in from the last exit. */
        this.hasPointer = true;
        this.lightX = x;
        this.lightY = y;
        this.lightSpeed = 0;
      }
      this.rawX = x;
      this.rawY = y;
    } else {
      this.hasPointer = false;
    }
  };

  private onLeave = () => {
    this.hasPointer = false;
  };

  /* --------------------------------------------------------------- control */

  private sync = () => {
    const should = this.running && this.visible && !document.hidden;
    if (should && !this.raf) {
      this.last = 0;
      this.raf = requestAnimationFrame(this.frame);
    } else if (!should && this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  };

  start() {
    if (this.reduced) {
      this.renderStatic();
      return;
    }
    this.running = true;
    this.sync();
  }

  stop() {
    this.running = false;
    this.sync();
  }

  destroy() {
    this.stop();
    this.ro?.disconnect();
    this.io?.disconnect();
    document.removeEventListener("visibilitychange", this.sync);
    window.removeEventListener("pointermove", this.onMove);
    document.documentElement.removeEventListener("pointerleave", this.onLeave);
    window.removeEventListener("blur", this.onLeave);
    this.canvas.remove();
  }
}
