import * as THREE from 'three';

/**
 * Procedural albedo textures painted at runtime on <canvas>.
 * Deterministic (seeded PRNG), tileable (wrapped noise + wrapped drawing),
 * slightly desaturated and value-compressed for the dither/CRT post pass.
 */

export type TexName =
  | 'brick'
  | 'plaster'
  | 'woodPlank'
  | 'woodCrate'
  | 'roofTile'
  | 'tin'
  | 'cobble'
  | 'gravel'
  | 'dirt'
  | 'grass'
  | 'concrete'
  | 'metalPanel'
  | 'poster'
  | 'sign'
  | 'rust'
  | 'leaves'
  | 'fabric'
  | 'shingle';

// ---------------------------------------------------------------------------
// Small math / colour helpers
// ---------------------------------------------------------------------------

type RGB = [number, number, number];
type Rand = () => number;
type Field = (u: number, v: number) => number;

function mulberry32(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stateless integer hash -> [0,1). Used for per-pixel speckle. */
function hash2(x: number, y: number, s: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function hex(h: string): RGB {
  const n = parseInt(h.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (e0: number, e1: number, x: number): number => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const mix = (a: RGB, b: RGB, t: number): RGB => {
  const k = clamp01(t);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
};
const mulC = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
const wrapI = (v: number, n: number): number => ((Math.floor(v) % n) + n) % n;

const P = {
  paper: hex('#D8CCAF'),
  olive: hex('#77816B'),
  coal: hex('#303B44'),
  rust: hex('#A45D48'),
  yellow: hex('#E1B65B'),
  cyan: hex('#78B8B5'),
  shadow: hex('#171E26'),
};

// ---------------------------------------------------------------------------
// Tileable value noise / fbm
// ---------------------------------------------------------------------------

class TileNoise {
  private readonly g: Float32Array;
  constructor(rand: Rand, private readonly px: number, private readonly py: number) {
    this.g = new Float32Array(px * py);
    for (let i = 0; i < this.g.length; i++) this.g[i] = rand();
  }
  /** u, v in texture space (period 1). */
  at(u: number, v: number): number {
    const px = this.px;
    const py = this.py;
    const x = u * px;
    const y = v * py;
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    let fx = x - xi;
    let fy = y - yi;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const x0 = xi >= 0 && xi < px ? xi : ((xi % px) + px) % px;
    const y0 = yi >= 0 && yi < py ? yi : ((yi % py) + py) % py;
    const x1 = x0 + 1 === px ? 0 : x0 + 1;
    const y1 = y0 + 1 === py ? 0 : y0 + 1;
    const g = this.g;
    const a = g[y0 * px + x0];
    const b = g[y0 * px + x1];
    const c = g[y1 * px + x0];
    const d = g[y1 * px + x1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
}

/** Tileable fbm, base lattice px x py cells across the texture. Output ~[0,1], mean 0.5. */
function fbm(rand: Rand, px: number, py: number, octaves: number): Field {
  const layers: TileNoise[] = [];
  const amps: number[] = [];
  let amp = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    layers.push(new TileNoise(rand, px << o, py << o));
    amps.push(amp);
    norm += amp;
    amp *= 0.5;
  }
  return (u, v) => {
    let s = 0;
    for (let o = 0; o < layers.length; o++) s += layers[o].at(u, v) * amps[o];
    // stretch contrast a little: fbm sums cluster around 0.5
    return clamp01((s / norm - 0.5) * 1.6 + 0.5);
  };
}

// ---------------------------------------------------------------------------
// Float RGB buffer with wrapped addressing
// ---------------------------------------------------------------------------

class Buf {
  readonly d: Float32Array;
  constructor(readonly w: number, readonly h: number) {
    this.d = new Float32Array(w * h * 3);
  }
  i(x: number, y: number): number {
    return (wrapI(y, this.h) * this.w + wrapI(x, this.w)) * 3;
  }
  set(x: number, y: number, c: RGB): void {
    const i = this.i(x, y);
    this.d[i] = c[0];
    this.d[i + 1] = c[1];
    this.d[i + 2] = c[2];
  }
  get(x: number, y: number): RGB {
    const i = this.i(x, y);
    return [this.d[i], this.d[i + 1], this.d[i + 2]];
  }
  blend(x: number, y: number, c: RGB, a: number): void {
    const i = this.i(x, y);
    const k = clamp01(a);
    this.d[i] += (c[0] - this.d[i]) * k;
    this.d[i + 1] += (c[1] - this.d[i + 1]) * k;
    this.d[i + 2] += (c[2] - this.d[i + 2]) * k;
  }
  mul(x: number, y: number, k: number): void {
    const i = this.i(x, y);
    this.d[i] *= k;
    this.d[i + 1] *= k;
    this.d[i + 2] *= k;
  }
  each(fn: (x: number, y: number) => RGB): void {
    const d = this.d;
    let i = 0;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++, i += 3) {
        const c = fn(x, y);
        d[i] = c[0];
        d[i + 1] = c[1];
        d[i + 2] = c[2];
      }
    }
  }
}

/** Visit pixels of a disc (wrapped by Buf). t = normalised radius 0..1, dx/dy offsets / r. */
function disc(cx: number, cy: number, r: number, fn: (x: number, y: number, t: number, dx: number, dy: number) => void): void {
  const R = Math.ceil(r);
  for (let oy = -R; oy <= R; oy++) {
    for (let ox = -R; ox <= R; ox++) {
      const x = Math.floor(cx) + ox;
      const y = Math.floor(cy) + oy;
      const dx = (x + 0.5 - cx) / r;
      const dy = (y + 0.5 - cy) / r;
      const t = Math.sqrt(dx * dx + dy * dy);
      if (t <= 1) fn(x, y, t, dx, dy);
    }
  }
}

function line(x0: number, y0: number, x1: number, y1: number, fn: (x: number, y: number, t: number) => void): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    fn(Math.round(x0 + dx * t), Math.round(y0 + dy * t), t);
  }
}

/**
 * 大尺度风化层：按噪声阈值向指定颜色混合。
 * 细节提升一律走这个函数，阈值取低频（4–8 格），保证低分辨率像素化后仍是"块面"而不是噪点。
 */
function weather(b: Buf, n: Field, lo: number, hi: number, col: RGB, amt: number): void {
  const W = b.w;
  const H = b.h;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const v = n(x / W, y / H);
      if (v > lo) b.blend(x, y, col, amt * smooth(lo, hi, v));
    }
  }
}

/** 铆钉 / 钉头：右下投影 + 左上受光，靠 2–3 个像素读出"凸起" */
function rivet(b: Buf, cx: number, cy: number, col: RGB, shadow = 0.55): void {
  disc(cx + 1, cy + 1, 2.4, (x, y) => b.blend(x, y, P.shadow, shadow));
  disc(cx, cy, 2.2, (x, y, _t, dx, dy) => b.set(x, y, mulC(col, 1 + (-dx - dy) * 0.35)));
}

/** Wandering hairline crack (random walk), wraps across edges. */
function crack(b: Buf, r: Rand, len: number, col: RGB, a: number, dir: number): void {
  let x = r() * b.w;
  let y = r() * b.h;
  let ang = dir + (r() - 0.5) * 1.2;
  for (let i = 0; i < len; i++) {
    ang += (r() - 0.5) * 0.9;
    x += Math.cos(ang);
    y += Math.sin(ang);
    b.blend(x, y, col, a * (1 - (i / len) * 0.5));
    if (r() < 0.03) {
      // tiny side branch
      let bx = x;
      let by = y;
      const ba = ang + (r() < 0.5 ? 1 : -1) * (0.6 + r() * 0.6);
      const bl = 3 + r() * 8;
      for (let k = 0; k < bl; k++) {
        bx += Math.cos(ba);
        by += Math.sin(ba);
        b.blend(bx, by, col, a * 0.6);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Generators
// ---------------------------------------------------------------------------

function genBrick(): Buf {
  const W = 256;
  const b = new Buf(W, W);
  const r = mulberry32(101);
  const bw = 32;
  const bh = 16;
  const cols = W / bw;
  const rows = W / bh;
  const grime = fbm(r, 4, 4, 3);
  const fine = fbm(r, 32, 32, 2);
  const tone = new Float32Array(cols * rows);
  const soot = new Uint8Array(cols * rows);
  for (let k = 0; k < tone.length; k++) {
    tone[k] = r();
    soot[k] = r() < 0.09 ? 1 : 0;
  }
  const dark = hex('#6B3A2E');
  const light = hex('#B57458');
  const mortar = hex('#8E8676');
  const sootC = hex('#2B2626');
  b.each((x, y) => {
    const row = (y / bh) | 0;
    const ly = y % bh;
    const off = (row & 1) * (bw / 2);
    const xx = (x + off) % W;
    const col = (xx / bw) | 0;
    const lx = xx % bw;
    const g = grime(x / W, y / W);
    const f = fine(x / W, y / W);
    const s = hash2(x, y, 7);
    let c: RGB;
    if (ly < 2 || lx < 2) {
      c = mulC(mortar, 0.8 + 0.25 * f + 0.12 * (s - 0.5));
      if (ly === 0 || lx === 0) c = mulC(c, 0.82); // recessed shadow under brick above
    } else {
      const id = row * cols + col;
      c = mix(dark, light, 0.2 + 0.6 * tone[id] + (f - 0.5) * 0.45);
      c = mix(c, P.rust, 0.3);
      if (soot[id]) c = mix(c, sootC, 0.5 + 0.3 * f);
      if (ly === 2) c = mulC(c, 1.1);
      else if (ly === bh - 1) c = mulC(c, 0.78);
      if (lx === 2) c = mulC(c, 1.05);
      else if (lx === bw - 1) c = mulC(c, 0.82);
      c = mulC(c, 0.92 + 0.16 * s);
    }
    return mulC(c, 0.72 + 0.42 * g);
  });
  // 细节提升：泛碱白霜（亮）与烟熏竖痕（暗）成对出现，平均明度不变；再加几条贯穿砖缝的裂缝
  const salt = fbm(r, 4, 4, 3);
  const sootN = fbm(r, 8, 2, 3);
  const saltC = hex('#C6BCA4');
  weather(b, salt, 0.64, 0.82, saltC, 0.3);
  weather(b, sootN, 0.62, 0.84, P.shadow, 0.26);
  const crackC = hex('#3A2C26');
  for (let k = 0; k < 4; k++) crack(b, r, 26 + r() * 34, crackC, 0.55, r() * Math.PI * 2);
  return b;
}

function genPlaster(): Buf {
  const W = 256;
  const b = new Buf(W, W);
  const r = mulberry32(202);
  const mott = fbm(r, 4, 4, 4);
  const fine = fbm(r, 32, 32, 2);
  const streakN = fbm(r, 16, 2, 3);
  const chip = fbm(r, 6, 6, 3);
  const darkP = hex('#A99D82');
  const stainC = hex('#7E735E');
  const mud = hex('#5A5144');
  const brickC = hex('#8C5444');
  const stain = new Float32Array(W * W);
  for (let k = 0; k < 22; k++) {
    const sx = r() * W;
    const sy = r() * W;
    const sw = 3 + r() * 9;
    const len = 40 + r() * 140;
    const str = 0.25 + r() * 0.45;
    for (let dy = 0; dy < len; dy++) {
      const t = dy / len;
      const wob = (streakN(sx / W, (sy + dy) / W) - 0.5) * 8;
      const wc = sw * (1 - 0.5 * t);
      const R = Math.ceil(wc);
      for (let dx = -R; dx <= R; dx++) {
        const px = wrapI(sx + dx + wob, W);
        const py = wrapI(sy + dy, W);
        const prof = 1 - Math.abs(dx) / (wc + 1);
        const v = str * prof * Math.pow(1 - t, 0.7);
        const i = py * W + px;
        if (v > stain[i]) stain[i] = v;
      }
    }
  }
  b.each((x, y) => {
    const u = x / W;
    const v = y / W;
    const m = mott(u, v);
    let c = mix(darkP, P.paper, 0.15 + 0.95 * m);
    c = mulC(c, 0.94 + 0.12 * fine(u, v));
    c = mix(c, stainC, stain[y * W + x] * (0.5 + 0.7 * streakN(u, v)));
    // fallen-off plaster showing brick
    const ch = chip(u, v);
    if (ch > 0.84) c = mix(c, brickC, 0.75);
    else if (ch > 0.815) c = mulC(c, 0.72);
    // bottom 15% splashed with dirt
    if (y > W * 0.85) {
      const t = (y - W * 0.85) / (W * 0.15);
      c = mix(c, mud, t * (0.3 + 0.4 * m));
    }
    return mulC(c, 0.96 + 0.08 * hash2(x, y, 3));
  });
  const crackC = hex('#5A5244');
  for (let k = 0; k < 6; k++) crack(b, r, 30 + r() * 50, crackC, 0.65, Math.PI / 2);
  // 细节提升：背阴处返潮长出的青苔（暗）与日晒泛白（亮）成对，墙面上出现大块可读的明暗分区
  const algae = fbm(r, 4, 4, 3);
  const bleach = fbm(r, 3, 3, 3);
  weather(b, algae, 0.66, 0.86, hex('#6E765C'), 0.3);
  weather(b, bleach, 0.66, 0.88, hex('#EFE6CE'), 0.26);
  return b;
}

function genWoodPlank(): Buf {
  const W = 128;
  const b = new Buf(W, W);
  const r = mulberry32(303);
  const pw = 16;
  const n = W / pw;
  const grain = fbm(r, 64, 4, 3);
  // 注意：不能叫 weather，会遮蔽同文件顶部的 weather(b, field, lo, hi, col, amt) 工具函数
  const weatherN = fbm(r, 4, 4, 4);
  const tone: number[] = [];
  const joint: number[] = [];
  for (let p = 0; p < n; p++) {
    tone.push(r());
    joint.push(r() < 0.6 ? (r() * W) | 0 : -10);
  }
  const dark = hex('#4B4136');
  const light = hex('#9A8B74');
  const grey = hex('#717069');
  b.each((x, y) => {
    const p = (x / pw) | 0;
    const lx = x % pw;
    const u = x / W;
    const v = y / W;
    const g = grain(u + p * 0.13, v);
    const w = weatherN(u, v);
    let c = mix(dark, light, 0.42 + 0.35 * (tone[p] - 0.5) + 0.2 * Math.sin(g * 40 + p * 2.1) + (w - 0.5) * 0.45);
    c = mix(c, grey, 0.3 + 0.3 * w);
    if (lx === 0) c = mix(c, P.shadow, 0.85);
    else if (lx === 1) c = mulC(c, 0.8);
    else if (lx === pw - 1) c = mulC(c, 1.07);
    const jy = wrapI(y - joint[p], W);
    if (joint[p] >= 0 && lx > 0) {
      if (jy === 0) c = mix(c, P.shadow, 0.8);
      else if (jy === 1) c = mulC(c, 0.8);
    }
    return mulC(c, 0.95 + 0.1 * hash2(x, y, 5));
  });
  // nails near joints
  for (let p = 0; p < n; p++) {
    if (joint[p] < 0) continue;
    for (const nx of [4, 11]) {
      b.blend(p * pw + nx, joint[p] + 3, hex('#2E2824'), 0.85);
      b.blend(p * pw + nx, joint[p] - 3, hex('#2E2824'), 0.85);
      b.blend(p * pw + nx, joint[p] + 4, P.rust, 0.35);
    }
  }
  // knots
  for (let k = 0; k < 6; k++) {
    const p = (r() * n) | 0;
    const kx = p * pw + 4 + r() * 8;
    const ky = r() * W;
    const rx = 1.8 + r() * 1.5;
    const ry = rx * 1.7;
    disc(kx, ky, ry * 2, (x, y, _t, dx, dy) => {
      const e = Math.sqrt(Math.pow((dx * ry * 2) / rx, 2) + Math.pow((dy * ry * 2) / ry, 2));
      if (x - p * pw < 2 || x - p * pw > pw - 2) return;
      if (e < 1) b.blend(x, y, hex('#2F2822'), 0.75 * (1 - e * 0.4));
      else if (e < 2.2) b.mul(x, y, 0.9 + 0.1 * Math.cos(e * 7));
    });
  }
  // 细节提升：顺纹的雨水黑痕与板缝返青、端头磨损发白，三者互相抵消，保持平均明度
  const dripN = fbm(r, 16, 2, 3);
  const wearN = fbm(r, 8, 4, 3);
  weather(b, dripN, 0.6, 0.8, hex('#3A3A34'), 0.34);
  weather(b, wearN, 0.64, 0.84, hex('#B5AE9C'), 0.24);
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x += pw) {
      if (hash2(x, y >> 3, 71) < 0.3) b.blend(x, y, hex('#5E6B4E'), 0.5);
    }
  }
  return b;
}

function genWoodCrate(): Buf {
  const W = 128;
  const b = new Buf(W, W);
  const r = mulberry32(404);
  const gH = fbm(r, 4, 48, 3);
  const gV = fbm(r, 48, 4, 3);
  const mott = fbm(r, 4, 4, 3);
  const dark = hex('#7E6444');
  const light = hex('#CDB384');
  const F = 14;
  const bw = 7;
  const tone: number[] = [];
  for (let k = 0; k < 9; k++) tone.push(r());
  b.each((x, y) => {
    const u = x / W;
    const v = y / W;
    let shade = 1;
    let g: number;
    let t: number;
    const frame = x < F || x >= W - F || y < F || y >= W - F;
    const d = (x + y - (W - 1)) / Math.SQRT2; // brace: bottom-left -> top-right
    if (frame) {
      const horiz = y < F || y >= W - F;
      g = horiz ? gH(u, v) : gV(u, v);
      t = horiz ? tone[y < F ? 0 : 1] : tone[x < F ? 2 : 3];
      const e = horiz ? (y < F ? y : W - 1 - y) : x < F ? x : W - 1 - x;
      if (e === F - 1) shade = 0.72;
      else if (e === 0) shade = 0.7;
      else if (e === 1) shade = 1.1;
      if (!horiz && (y === F || y === W - F - 1)) shade *= 0.7;
    } else if (Math.abs(d) < bw) {
      g = gH((x - y) / W / Math.SQRT2, (x + y) / W / Math.SQRT2);
      t = tone[4];
      if (d > bw - 1.5) shade = 0.68;
      else if (d < -bw + 1.5) shade = 1.1;
    } else {
      const bi = Math.min(3, Math.floor((y - F) / 25));
      const ly = (y - F) % 25;
      g = gH(u, v);
      t = tone[5 + bi];
      if (ly === 0) shade = 0.5;
      else if (ly === 1) shade = 0.85;
      if (x < F + 3 || y < F + 3) shade *= 0.74; // frame casts shadow inward
      if (d >= bw && d < bw + 3) shade *= 0.72; // brace casts shadow
    }
    const gv = Math.sin(g * 45) * 0.5 + 0.5;
    const c = mix(dark, light, 0.3 + 0.35 * t + 0.2 * gv + (mott(u, v) - 0.5) * 0.4);
    return mulC(c, shade * (0.95 + 0.1 * hash2(x, y, 11)));
  });
  const nail = (x: number, y: number): void => {
    b.set(x, y, hex('#3A3430'));
    b.set(x + 1, y, hex('#3A3430'));
    b.set(x, y + 1, hex('#3A3430'));
    b.set(x + 1, y + 1, hex('#58504A'));
  };
  for (const p of [4, W - 6]) {
    for (const q of [4, W - 6, W / 2 - 1]) {
      nail(p, q);
      nail(q, p);
    }
  }
  nail(F + 3, W - F - 6);
  nail(W - F - 6, F + 3);
  // 细节提升：受潮黑斑与搬运磨白成对出现；箱角再压一道旧货号色带（不引入文字，避免像真实文字）
  const damp = fbm(r, 4, 4, 3);
  const scuff = fbm(r, 6, 6, 3);
  weather(b, damp, 0.62, 0.82, hex('#5A4634'), 0.36);
  weather(b, scuff, 0.64, 0.84, hex('#E2D2AE'), 0.28);
  for (let y = W - F - 12; y < W - F - 5; y++) {
    for (let x = F + 8; x < W - F - 8; x++) {
      if (hash2(x >> 2, y, 73) < 0.72) b.blend(x, y, hex('#3E3A34'), 0.42);
    }
  }
  return b;
}

function genRoofTile(): Buf {
  const W = 128;
  const b = new Buf(W, W);
  const r = mulberry32(505);
  const th = 16;
  const tw = 16;
  const mott = fbm(r, 4, 4, 4);
  const fine = fbm(r, 32, 32, 2);
  const terra = hex('#9C5A43');
  const brown = hex('#6A4434');
  const dark = hex('#2E2522');
  const tone = new Float32Array((W / tw) * (W / th));
  for (let k = 0; k < tone.length; k++) tone[k] = r();
  b.each((x, y) => {
    const row = (y / th) | 0;
    const ly = y % th;
    const off = (row & 1) * (tw / 2);
    const xx = (x + off) % W;
    const col = (xx / tw) | 0;
    const lx = xx % tw;
    const u = x / W;
    const v = y / W;
    const m = mott(u, v);
    const across = Math.sin((Math.PI * (lx + 0.5)) / tw);
    const edge = 11.5 + 3.5 * across; // rounded lower lip
    let c = mix(brown, terra, 0.25 + 0.6 * tone[row * (W / tw) + col] + (m - 0.5) * 0.5);
    c = mulC(c, 0.62 + 0.45 * across);
    c = mulC(c, 0.85 + 0.2 * (ly / th));
    if (ly < 3) c = mulC(c, 0.58 + 0.13 * ly);
    if (ly > edge) c = mix(dark, c, 0.2);
    else if (ly > edge - 1) c = mulC(c, 1.12);
    if (lx === 0 || lx === tw - 1) c = mix(c, dark, 0.45);
    if (m > 0.68) c = mix(c, P.olive, 0.35 * smooth(0.68, 0.8, m)); // lichen
    return mulC(c, 0.93 + 0.1 * fine(u, v) + 0.05 * hash2(x, y, 13));
  });
  // 细节提升：瓦垄里的积灰水痕（暗）与瓦面风化褪色（亮）成对；再压两道顺坡的雨痕
  const dustN = fbm(r, 8, 4, 3);
  const fadeN = fbm(r, 4, 4, 3);
  weather(b, dustN, 0.62, 0.84, hex('#3A302A'), 0.34);
  weather(b, fadeN, 0.66, 0.86, hex('#C39A80'), 0.26);
  const mossC = hex('#5C6A4A');
  for (let k = 0; k < 10; k++) {
    const mx = ((r() * 8) | 0) * 16 + 2;
    const my = ((r() * 8) | 0) * 16;
    for (let dy = 0; dy < 5; dy++) {
      for (let dx = 0; dx < 4; dx++) {
        if (hash2(mx + dx, my + dy, 79) < 0.7 - dy * 0.1) b.blend(mx + dx, my + dy, mossC, 0.5);
      }
    }
  }
  return b;
}

function genTin(): Buf {
  const W = 128;
  const b = new Buf(W, W);
  const r = mulberry32(606);
  const mott = fbm(r, 4, 4, 4);
  const rustN = fbm(r, 4, 4, 5);
  const fine = fbm(r, 32, 32, 2);
  const metalL = hex('#8E9594');
  const metalD = hex('#4A555C');
  const rustD = hex('#6A3A2C');
  const drip = new Float32Array(W * W);
  for (let k = 0; k < 16; k++) {
    const x0 = ((r() * 16) | 0) * 8 + 5 + (r() < 0.5 ? 0 : 1); // in a valley
    const y0 = r() * W;
    const len = 12 + r() * 45;
    const s = 0.5 + r() * 0.5;
    const wd = r() < 0.4 ? 2 : 1;
    for (let dy = 0; dy < len; dy++) {
      for (let dx = 0; dx < wd; dx++) {
        const i = wrapI(y0 + dy, W) * W + wrapI(x0 + dx, W);
        drip[i] = Math.max(drip[i], s * Math.pow(1 - dy / len, 0.6));
      }
    }
  }
  b.each((x, y) => {
    const u = x / W;
    const v = y / W;
    const ph = Math.sin((2 * Math.PI * (x + 0.5)) / 8);
    const shade = Math.round((0.5 + 0.5 * ph) * 3) / 3; // chunky 4-step ridge
    const m = mott(u, v);
    let c = mix(metalD, metalL, 0.2 + 0.55 * shade + (m - 0.5) * 0.4);
    const f = fine(u, v);
    const amt = Math.max(smooth(0.55, 0.7, rustN(u, v) + (f - 0.5) * 0.2), drip[y * W + x]);
    const rc = mulC(mix(rustD, P.rust, f), 0.75 + 0.35 * shade);
    c = mix(c, rc, amt);
    // sheet overlap seam at top of tile
    if (y < 2) c = mix(c, P.shadow, 0.7);
    else if (y === 2) c = mulC(c, 1.12);
    return mulC(c, 0.95 + 0.1 * hash2(x, y, 17));
  });
  for (let i = 0; i < 8; i++) {
    const x = i * 16 + 2; // on a ridge crest
    b.set(x, 5, hex('#3A3F42'));
    b.set(x + 1, 5, hex('#3A3F42'));
    b.blend(x, 6, P.rust, 0.6);
    b.blend(x, 7, P.rust, 0.35);
  }
  // 细节提升：波谷里的藻痕（暗）与镀锌层白锈（亮）成对；再补几处从钉头往下淌的锈水
  const algaeN = fbm(r, 8, 2, 3);
  const zincN = fbm(r, 4, 4, 3);
  weather(b, algaeN, 0.63, 0.85, hex('#3F4A3C'), 0.32);
  weather(b, zincN, 0.66, 0.88, hex('#C2C8C4'), 0.26);
  for (let k = 0; k < 7; k++) {
    const x0 = ((r() * 16) | 0) * 8 + 2;
    const y0 = r() * W;
    const len = 10 + r() * 26;
    for (let dy = 0; dy < len; dy++) {
      b.blend(x0, wrapI(y0 + dy, W), P.rust, 0.5 * (1 - dy / len));
    }
  }
  return b;
}

function genCobble(): Buf {
  const W = 256;
  const b = new Buf(W, W);
  const r = mulberry32(707);
  const N = 8;
  const C = W / N;
  const jx = new Float32Array(N * N);
  const jy = new Float32Array(N * N);
  const tone = new Float32Array(N * N);
  const lightStone = new Uint8Array(N * N);
  for (let k = 0; k < N * N; k++) {
    jx[k] = 0.22 + r() * 0.56;
    jy[k] = 0.22 + r() * 0.56;
    tone[k] = r();
    lightStone[k] = r() < 0.15 ? 1 : 0;
  }
  const tex = fbm(r, 8, 8, 3);
  const edgeN = fbm(r, 16, 16, 2);
  const stoneD = hex('#3C454B');
  const stoneM = hex('#5E6466');
  const stoneL = hex('#8C8B82');
  const gap = hex('#1E2528');
  b.each((x, y) => {
    const cx = Math.floor(x / C);
    const cy = Math.floor(y / C);
    let d1 = 1e9;
    let d2 = 1e9;
    let ax = 0;
    let ay = 0;
    let bx = 0;
    let by = 0;
    let id = 0;
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const gx = cx + ox;
        const gy = cy + oy;
        const k = wrapI(gy, N) * N + wrapI(gx, N);
        const px = (gx + jx[k]) * C;
        const py = (gy + jy[k]) * C;
        const dx = px - (x + 0.5);
        const dy = py - (y + 0.5);
        const dd = dx * dx + dy * dy;
        if (dd < d1) {
          d2 = d1;
          bx = ax;
          by = ay;
          d1 = dd;
          ax = px;
          ay = py;
          id = k;
        } else if (dd < d2) {
          d2 = dd;
          bx = px;
          by = py;
        }
      }
    }
    const u = x / W;
    const v = y / W;
    const sep = Math.hypot(bx - ax, by - ay) || 1;
    const en = edgeN(u, v);
    const edge = (d2 - d1) / (2 * sep) + (en - 0.5) * 4;
    if (edge < 2.2) {
      // wet gap: dark mud with a hint of reflected cyan
      return mix(gap, P.cyan, 0.08 * en);
    }
    const vx = (x + 0.5 - ax) / (C * 0.6);
    const vy = (y + 0.5 - ay) / (C * 0.6);
    const rim = smooth(2.2, 8, edge);
    const lit = clamp01(0.55 - (vx + vy) * 0.35);
    let c = lightStone[id] ? mix(stoneM, stoneL, 0.5 + 0.5 * tone[id]) : mix(stoneD, stoneM, tone[id]);
    c = mulC(c, 0.8 + 0.3 * tex(u, v));
    c = mulC(c, (0.55 + 0.45 * rim) * (0.8 + 0.4 * lit));
    // wet specular glint, upper-left of each stone
    const spec = smooth(0.55, 0.8, lit) * rim * (0.5 + 0.5 * en);
    c = mix(c, mix(P.cyan, P.paper, 0.4), spec * 0.45);
    return mulC(c, 0.95 + 0.1 * hash2(x, y, 19));
  });
  // 细节提升：石缝里的苔（暗绿）与被踩亮的石面（亮）成对；再加几道贯穿石板的车辙裂纹
  const mossN = fbm(r, 4, 4, 3);
  const wornN = fbm(r, 3, 3, 3);
  weather(b, mossN, 0.64, 0.86, hex('#46543E'), 0.34);
  weather(b, wornN, 0.66, 0.88, hex('#A9A79A'), 0.22);
  const crackC = hex('#171C1E');
  for (let k = 0; k < 3; k++) crack(b, r, 30 + r() * 40, crackC, 0.6, r() * Math.PI * 2);
  return b;
}

function genGravel(): Buf {
  const W = 128;
  const b = new Buf(W, W);
  const r = mulberry32(808);
  const m = fbm(r, 4, 4, 4);
  const fine = fbm(r, 16, 16, 2);
  const dirtC = hex('#5E5548');
  const greyC = hex('#77736A');
  b.each((x, y) => {
    const u = x / W;
    const v = y / W;
    const c = mix(dirtC, greyC, m(u, v));
    return mulC(c, 0.85 + 0.2 * fine(u, v) + 0.12 * (hash2(x, y, 23) - 0.5));
  });
  const cols = [hex('#8C877A'), hex('#6F6C64'), hex('#A29A86'), hex('#585A57'), hex('#7A6E5E')];
  for (let k = 0; k < 190; k++) {
    const px = r() * W;
    const py = r() * W;
    const rad = 0.9 + r() * 1.9;
    const col = mulC(cols[(r() * cols.length) | 0], 0.85 + r() * 0.25);
    disc(px + 0.8, py + 0.9, rad, (x, y) => b.blend(x, y, P.shadow, 0.4));
    disc(px, py, rad, (x, y, t, dx, dy) => {
      const s = 1 + (-dx - dy) * 0.22 - t * t * 0.18;
      b.set(x, y, mulC(col, s));
    });
  }
  // 细节提升：压实的湿泥洼（暗）与被车轮带起的浮石（亮）成对；再压几块大石打破均匀感
  const wetN = fbm(r, 4, 4, 3);
  const dryN = fbm(r, 3, 3, 3);
  weather(b, wetN, 0.64, 0.86, hex('#3C3A33'), 0.36);
  weather(b, dryN, 0.66, 0.88, hex('#B0A893'), 0.24);
  for (let k = 0; k < 14; k++) {
    const px = r() * W;
    const py = r() * W;
    const rad = 3 + r() * 2.5;
    const col = mulC(cols[(r() * cols.length) | 0], 0.8 + r() * 0.2);
    disc(px + 1.2, py + 1.4, rad, (x, y) => b.blend(x, y, P.shadow, 0.45));
    disc(px, py, rad, (x, y, t, dx, dy) => b.set(x, y, mulC(col, 1 + (-dx - dy) * 0.25 - t * t * 0.2)));
  }
  return b;
}

function genDirt(): Buf {
  const W = 128;
  const b = new Buf(W, W);
  const r = mulberry32(909);
  const m = fbm(r, 4, 4, 5);
  const pud = fbm(r, 3, 3, 4);
  const streak = fbm(r, 32, 2, 3);
  const mud = hex('#4F4335');
  const light = hex('#7B6A52');
  const wet = hex('#25292A');
  const ruts = [34, 94];
  b.each((x, y) => {
    const u = x / W;
    const v = y / W;
    let rd = 1e9;
    for (const rc of ruts) {
      const dx = Math.abs(x + 0.5 - rc);
      rd = Math.min(rd, Math.min(dx, W - dx));
    }
    const depth = 1 - smooth(3, 10, rd);
    const s = streak(u, v);
    let c = mix(mud, light, 0.15 + 0.6 * m(u, v));
    c = mulC(c, 1 - 0.32 * depth * (0.6 + 0.8 * s));
    if (rd > 10 && rd < 13) c = mulC(c, 1.08); // thrown-up rut lip
    const pm = smooth(0.6, 0.66, pud(u, v) + depth * 0.12 + (s - 0.5) * 0.06);
    c = mix(c, wet, pm * 0.85);
    c = mix(c, P.cyan, pm * 0.1 * smooth(0.6, 0.8, pud(u, v)));
    return mulC(c, 0.93 + 0.14 * hash2(x, y, 29));
  });
  // 细节提升：车辙两侧的积泥（暗）与被踩实发白的干土（亮）成对；再撒几颗小石子
  const mudN = fbm(r, 4, 4, 3);
  const dryN = fbm(r, 3, 3, 3);
  weather(b, mudN, 0.64, 0.86, hex('#3A3229'), 0.34);
  weather(b, dryN, 0.66, 0.88, hex('#A8977A'), 0.24);
  const peb = [hex('#8C877A'), hex('#6F6C64'), hex('#A29A86')];
  for (let k = 0; k < 26; k++) {
    const px = r() * W;
    const py = r() * W;
    const rad = 1 + r() * 1.4;
    const col = peb[(r() * peb.length) | 0];
    disc(px + 0.8, py + 0.9, rad, (x, y) => b.blend(x, y, P.shadow, 0.4));
    disc(px, py, rad, (x, y, t, dx, dy) => b.set(x, y, mulC(col, 1 + (-dx - dy) * 0.2 - t * t * 0.15)));
  }
  return b;
}

function genGrass(): Buf {
  const W = 128;
  const b = new Buf(W, W);
  const r = mulberry32(1010);
  const m = fbm(r, 4, 4, 4);
  const dens = fbm(r, 4, 4, 3);
  const mudD = hex('#3A342B');
  const mudL = hex('#564B3C');
  b.each((x, y) => {
    const u = x / W;
    const v = y / W;
    const c = mix(mudD, mudL, m(u, v));
    return mix(mulC(c, 0.9 + 0.2 * hash2(x, y, 31)), P.olive, 0.25 * dens(u, v));
  });
  const bD = hex('#4A5342');
  const bL = hex('#8A9470');
  const dry = hex('#9A9064');
  for (let k = 0; k < 1500; k++) {
    const x = r() * W;
    const y = r() * W;
    const d = dens(x / W, y / W);
    if (r() > d * 1.6 - 0.15) continue;
    const len = 2 + ((r() * 5) | 0);
    const lean = (r() - 0.5) * 1.6;
    let col = mix(mix(bD, bL, r()), P.olive, 0.3);
    if (r() < 0.08) col = mix(col, dry, 0.6);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      b.blend(x + lean * i * 0.5, y - i, mulC(col, 0.72 + 0.4 * t), 0.9);
    }
  }
  // 细节提升：三叶草/杂草丛（成团的大块面）与踩秃露土（暗）成对出现，低分辨率下读成"草里有东西"
  const cloverN = fbm(r, 4, 4, 3);
  const bareN = fbm(r, 3, 3, 3);
  const cloverC = hex('#5E7248');
  const bareC = hex('#3E362C');
  weather(b, cloverN, 0.62, 0.8, cloverC, 0.42);
  weather(b, bareN, 0.66, 0.86, bareC, 0.34);
  for (let k = 0; k < 26; k++) {
    const px = r() * W;
    const py = r() * W;
    if (cloverN(px / W, py / W) < 0.6) continue;
    const c = mix(cloverC, hex('#93A070'), r());
    disc(px, py, 1.9, (x, y, t, dx, dy) => b.set(x, y, mulC(c, 1.1 - 0.3 * t + (-dx - dy) * 0.2)));
  }
  return b;
}

function genConcrete(): Buf {
  const W = 128;
  const b = new Buf(W, W);
  const r = mulberry32(1111);
  const m = fbm(r, 4, 4, 5);
  const fine = fbm(r, 32, 32, 2);
  const stain = fbm(r, 4, 4, 4);
  const base = hex('#8C887C');
  const light = hex('#A7A291');
  const dark = hex('#5F5D56');
  const joint = hex('#33393A');
  const oil = hex('#4A4B47');
  const S = 64;
  const tone = [r(), r(), r(), r()];
  b.each((x, y) => {
    const u = x / W;
    const v = y / W;
    const lx = x % S;
    const ly = y % S;
    const t = tone[((y / S) | 0) * 2 + ((x / S) | 0)];
    if (lx < 2 || ly < 2) return mulC(joint, 0.85 + 0.3 * fine(u, v));
    let c = mix(dark, light, 0.3 + 0.35 * m(u, v) + 0.25 * (t - 0.5));
    c = mix(c, base, 0.3);
    const h = hash2(x, y, 37);
    if (h > 0.94) c = mulC(c, 0.8);
    else if (h < 0.04) c = mulC(c, 1.12);
    c = mix(c, oil, smooth(0.56, 0.72, stain(u, v)) * 0.55);
    const jd = Math.min(lx - 2, ly - 2, S - 1 - lx, S - 1 - ly);
    c = mulC(c, 0.84 + 0.16 * smooth(0, 6, jd)); // damp near joints
    if (lx === 2 || ly === 2) c = mulC(c, 1.08);
    return mulC(c, 0.95 + 0.08 * fine(u, v));
  });
  for (let k = 0; k < 3; k++) crack(b, r, 20 + r() * 30, hex('#454642'), 0.6, r() * Math.PI * 2);
  // 细节提升：板缝返潮的苔（暗绿）与骨料外露发白（亮）成对；再加几道钢筋锈水与轮胎擦痕
  const mossN = fbm(r, 4, 4, 3);
  const chalkN = fbm(r, 3, 3, 3);
  weather(b, mossN, 0.64, 0.86, hex('#5C6650'), 0.32);
  weather(b, chalkN, 0.66, 0.88, hex('#C6C2B2'), 0.26);
  for (let k = 0; k < 5; k++) {
    const x0 = 6 + r() * (W - 12);
    const y0 = r() * W;
    const len = 8 + r() * 22;
    for (let dy = 0; dy < len; dy++) b.blend(x0, wrapI(y0 + dy, W), P.rust, 0.42 * (1 - dy / len));
  }
  for (let k = 0; k < 3; k++) {
    const y0 = r() * W;
    const x0 = r() * W;
    const len = 20 + r() * 40;
    line(x0, y0, x0 + len, y0 + (r() - 0.5) * 6, (x, y, t) => b.blend(x, y, hex('#3C3D3A'), 0.4 * Math.sin(Math.PI * t)));
  }
  return b;
}

function genMetalPanel(): Buf {
  const W = 128;
  const b = new Buf(W, W);
  const r = mulberry32(1212);
  const m = fbm(r, 4, 4, 4);
  const fine = fbm(r, 32, 32, 2);
  const rustN = fbm(r, 8, 8, 3);
  const coalL = hex('#4A5964');
  const scratchC = hex('#7D8A90');
  const rustD = hex('#5E3328');
  const rust = new Float32Array(W * W);
  for (let k = 0; k < 7; k++) {
    const sx = 10 + r() * (W - 20);
    const sy = 10 + r() * (W - 20);
    const rad = 2 + r() * 3.5;
    disc(sx, sy, rad * 1.6, (x, y, t) => {
      const i = wrapI(y, W) * W + wrapI(x, W);
      const val = clamp01((1 - t) * 1.6 * (0.5 + rustN(x / W, y / W)));
      rust[i] = Math.max(rust[i], val);
    });
    const len = 6 + r() * 18;
    const dx = Math.round(sx + (r() - 0.5) * rad);
    for (let dy = 0; dy < len; dy++) {
      const i = wrapI(sy + rad + dy, W) * W + wrapI(dx, W);
      rust[i] = Math.max(rust[i], 0.7 * (1 - dy / len));
    }
  }
  b.each((x, y) => {
    const u = x / W;
    const v = y / W;
    let c = mix(P.coal, coalL, 0.25 + 0.5 * m(u, v) + (fine(u, v) - 0.5) * 0.3);
    const e = Math.min(x, y, W - 1 - x, W - 1 - y);
    if (e === 0) c = mix(c, P.shadow, 0.7);
    else if (e < 3) {
      const topLeft = (y < 3 && y <= W - 1 - x) || (x < 3 && x <= W - 1 - y);
      c = mulC(c, topLeft ? 1.22 : 0.7);
    }
    c = mix(c, mix(rustD, P.rust, fine(u, v)), rust[y * W + x]);
    return mulC(c, 0.96 + 0.08 * hash2(x, y, 41));
  });
  // scratches
  for (let k = 0; k < 30; k++) {
    const x0 = r() * W;
    const y0 = r() * W;
    const a = (r() - 0.5) * 1.2 + (r() < 0.3 ? Math.PI / 2 : 0);
    const len = 4 + r() * 10;
    line(x0, y0, x0 + Math.cos(a) * len, y0 + Math.sin(a) * len, (x, y, t) => {
      b.blend(x, y, scratchC, 0.5 * Math.sin(Math.PI * t));
    });
  }
  // rivets
  const rivet = (cx: number, cy: number): void => {
    disc(cx + 1, cy + 1, 2.4, (x, y) => b.blend(x, y, P.shadow, 0.55));
    disc(cx, cy, 2.2, (x, y, _t, dx, dy) => b.set(x, y, mulC(coalL, 1 + (-dx - dy) * 0.35)));
    if (hash2(cx, cy, 43) < 0.3) b.blend(cx, cy + 3, P.rust, 0.6);
  };
  for (let i = 0; i < 8; i++) {
    const a = 8 + i * 16;
    rivet(a, 7);
    rivet(a, W - 8);
    if (i > 0) {
      rivet(7, a);
      rivet(W - 8, a);
    }
  }
  // 细节提升：中腰一道焊接折边 + 凹坑（暗）与其边缘的磨损高光（亮）成对；再补几处锈点
  for (let x = 3; x < W - 3; x++) {
    b.blend(x, 64, P.shadow, 0.6);
    b.blend(x, 65, scratchC, 0.5);
  }
  const dentN = fbm(r, 4, 4, 3);
  const wornN = fbm(r, 3, 3, 3);
  weather(b, dentN, 0.66, 0.86, P.shadow, 0.3);
  weather(b, wornN, 0.66, 0.88, hex('#9AA6AC'), 0.24);
  for (let k = 0; k < 5; k++) {
    const sx = 10 + r() * (W - 20);
    const sy = 10 + r() * (W - 20);
    disc(sx, sy, 1.6 + r() * 1.6, (x, y, t) => b.blend(x, y, mix(rustD, P.rust, 1 - t), 0.75));
  }
  return b;
}

function genPoster(): Buf {
  const W = 128;
  const H = 160;
  const b = new Buf(W, H);
  const r = mulberry32(1313);
  const m = fbm(r, 4, 5, 4);
  const fine = fbm(r, 32, 40, 2);
  const fadeN = fbm(r, 3, 4, 3);
  const aged = hex('#B9A57E');
  const ink = hex('#2F2B2A');
  const stainC = hex('#9C855E');
  const wall = hex('#4A443A');
  const inkM = new Float32Array(W * H);
  const redM = new Float32Array(W * H);
  const rect = (arr: Float32Array, x0: number, y0: number, w: number, h: number, val = 1): void => {
    for (let y = Math.max(0, y0); y < Math.min(H, y0 + h); y++)
      for (let x = Math.max(0, x0); x < Math.min(W, x0 + w); x++) arr[y * W + x] = val;
  };
  // frame
  rect(redM, 6, 6, 116, 2);
  rect(redM, 6, 152, 116, 2);
  rect(redM, 6, 6, 2, 148);
  rect(redM, 120, 6, 2, 148);
  // title band with knocked-out blocky "letters"
  rect(redM, 14, 13, 100, 14);
  for (let x = 19; x < 108; ) {
    const w = 3 + ((r() * 6) | 0);
    rect(redM, x, 16, Math.min(w, 109 - x), 8, 0);
    if (r() < 0.5) rect(redM, x + 1, 19, Math.max(1, w - 2), 2, 1); // glyph crossbar
    x += w + 2 + (r() < 0.2 ? 4 : 0);
  }
  // emblem: sunrise over an open book
  const cx = 64;
  const cy = 78;
  const rays = 9;
  for (let y = 36; y < cy; y++) {
    for (let x = 22; x < 106; x++) {
      const dx = x + 0.5 - cx;
      const dy = cy - (y + 0.5);
      const rr = Math.hypot(dx, dy);
      if (rr < 17) {
        redM[y * W + x] = 1;
        continue;
      }
      if (rr >= 21 && rr < 37) {
        const ang = Math.atan2(dy, dx);
        for (let i = 0; i < rays; i++) {
          const ai = ((i + 0.5) / rays) * Math.PI;
          if (Math.abs(ang - ai) < 0.06 * (1 + ((rr - 21) / 16) * 0.7)) redM[y * W + x] = 1;
        }
      }
    }
  }
  rect(inkM, 24, cy, 80, 2);
  for (let x = cx - 30; x < cx + 30; x++) {
    const t = Math.abs(x + 0.5 - cx) / 30;
    const top = Math.round(cy + 6 - 4 * t);
    const bot = Math.round(cy + 22 - 4 * t);
    for (let y = top; y < bot; y++) {
      const knock = (t > 0.12 && (y === top + 5 || y === top + 10)) || (Math.abs(x + 0.5 - cx) < 1 && y < bot - 2);
      inkM[y * W + x] = knock ? 0 : 1;
    }
  }
  // body "text" lines
  let ty = 106;
  for (let li = 0; li < 7; li++) {
    if (li === 4) ty += 3; // paragraph break
    let x = 14 + (li === 0 || li === 4 ? 6 : 0);
    const end = li === 6 ? 72 : 104 + ((r() * 10) | 0);
    while (x < end) {
      const w = 3 + ((r() * 10) | 0);
      rect(inkM, x, ty, Math.min(w, end - x), 3);
      x += w + 2;
    }
    ty += 6;
  }
  const sx = 34;
  const sy = 118;
  b.each((x, y) => {
    const u = x / W;
    const v = y / H;
    const mm = m(u, v);
    let c = mix(aged, P.paper, 0.3 + 0.8 * mm);
    const ed = Math.min(x, y, W - 1 - x, H - 1 - y);
    c = mix(c, aged, (1 - smooth(0, 14, ed)) * 0.6);
    if (x === 64 || y === 80) c = mulC(c, 0.94); // fold creases
    const fade = 0.5 + 0.4 * fadeN(u, v) + 0.1 * fine(u, v);
    c = mix(c, ink, inkM[y * W + x] * fade * 0.9);
    c = mix(c, P.rust, redM[y * W + x] * fade * 0.85);
    // water stain with darker tide ring and a drip
    const dist = Math.hypot(x - sx, y - sy);
    const rad = 13 + 10 * (mm - 0.5);
    const e = dist / rad;
    if (e < 1) c = mix(c, stainC, 0.12 + 0.3 * smooth(0.75, 1, e));
    else if (Math.abs(x - sx) < 3 && y > sy && y < 150) c = mix(c, stainC, 0.2 * (1 - (y - sy) / (150 - sy)));
    // torn bottom-right corner
    const jag = (fine(u, v) - 0.5) * 8 + (hash2(x + y, 0, 47) - 0.5) * 3;
    const tear = x + y + jag - 258;
    if (tear > 0) return mulC(wall, 0.85 + 0.25 * mm);
    if (tear > -1.5) c = mulC(mix(c, P.paper, 0.7), 1.05);
    return mulC(c, 0.96 + 0.06 * hash2(x, y, 53));
  });
  // tack holes
  for (const [px, py] of [
    [10, 10],
    [117, 10],
    [10, 149],
  ]) {
    b.set(px, py, P.shadow);
    b.blend(px + 1, py + 1, P.rust, 0.5);
  }
  // 细节提升：霉斑（暗褐）与褪色（亮）成对；再加一处被雨水泡开的旧水渍
  const foxN = fbm(r, 4, 5, 3);
  const sunN = fbm(r, 3, 4, 3);
  weather(b, foxN, 0.66, 0.86, hex('#7A6240'), 0.3);
  weather(b, sunN, 0.66, 0.88, hex('#F2E8CC'), 0.26);
  const sx2 = 92;
  const sy2 = 30;
  const m2 = fbm(r, 4, 5, 2);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const e = Math.hypot(x - sx2, y - sy2) / (10 + 8 * (m2(x / W, y / H) - 0.5));
      if (e < 1) b.blend(x, y, stainC, 0.1 + 0.3 * smooth(0.72, 1, e));
    }
  }
  return b;
}

const GLYPHS: string[][] = [
  // 0–9 数字点阵（站牌只用站号与时刻表数字，避免像任何一种真实文字）
  ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
  ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
];

function genSign(): Buf {
  const W = 128;
  const b = new Buf(W, W);
  const r = mulberry32(1414);
  const m = fbm(r, 4, 4, 3);
  const fine = fbm(r, 32, 32, 2);
  const blue = mix(P.coal, hex('#3E5260'), 0.5);
  const cream = mix(P.paper, hex('#C9BC9C'), 0.3);
  b.each((x, y) => {
    const u = x / W;
    const v = y / W;
    const e = Math.min(x, y, W - 1 - x, W - 1 - y);
    let c = mulC(blue, 0.85 + 0.3 * m(u, v));
    if (e === 0) c = P.shadow;
    else if (e >= 4 && e < 9) c = mulC(cream, 0.9 + 0.15 * m(u, v));
    return mulC(c, 0.96 + 0.08 * fine(u, v));
  });
  const glyph = (gi: number, x0: number, y0: number, cell: number): void => {
    const g = GLYPHS[gi];
    for (let gy = 0; gy < 7; gy++)
      for (let gx = 0; gx < 5; gx++)
        if (g[gy][gx] === '#')
          for (let py = 0; py < cell; py++)
            for (let px = 0; px < cell; px++) b.set(x0 + gx * cell + px, y0 + gy * cell + py, cream);
  };
  // 大号站号「07」— 第七示范村
  glyph(0, 36, 22, 5);
  glyph(7, 66, 22, 5);
  for (let x = 14; x < 114; x++) {
    b.set(x, 64, cream);
    b.set(x, 65, cream);
  }
  for (let i = 0; i < 8; i++) glyph((r() * GLYPHS.length) | 0, 13 + i * 13, 74, 2);
  // line-colour block + blocky arrow
  for (let y = 96; y < 108; y++) for (let x = 18; x < 32; x++) b.set(x, y, mulC(P.cyan, 0.85));
  for (let y = 100; y < 104; y++) for (let x = 84; x < 102; x++) b.set(x, y, cream);
  for (let k = 0; k < 7; k++) for (let y = 96 + k; y < 108 - k; y++) b.set(102 + k, y, cream);
  // enamel chips exposing iron, rust halo
  for (let k = 0; k < 16; k++) {
    const nearEdge = r() < 0.7;
    const cx = nearEdge ? (r() < 0.5 ? 2 + r() * 10 : W - 12 + r() * 10) : 12 + r() * (W - 24);
    const cy = 2 + r() * (W - 4);
    const rad = 0.8 + r() * 2.2;
    disc(cx, cy, rad + 1, (x, y) => b.blend(x, y, P.rust, 0.5));
    disc(cx, cy, rad, (x, y) => b.set(x, y, mix(P.shadow, P.rust, 0.25)));
  }
  // mounting holes
  for (const [px, py] of [
    [2, 2],
    [W - 3, 2],
    [2, W - 3],
    [W - 3, W - 3],
  ]) {
    disc(px + 0.5, py + 0.5, 1.5, (x, y) => b.set(x, y, P.shadow));
  }
  // 细节提升：安装孔往下淌的锈水、搪瓷褪色（亮）与污渍（暗）成对；再加一道横向刮痕
  for (const [px, py] of [
    [2, 3],
    [W - 3, 3],
  ]) {
    const len = 26 + r() * 30;
    for (let dy = 0; dy < len; dy++) {
      b.blend(px, py + dy, P.rust, 0.55 * (1 - dy / len));
      b.blend(px + 1, py + dy, P.rust, 0.3 * (1 - dy / len));
    }
  }
  const fadeN = fbm(r, 3, 3, 3);
  const dirtN = fbm(r, 4, 4, 3);
  weather(b, fadeN, 0.64, 0.86, hex('#C9D2D4'), 0.2);
  weather(b, dirtN, 0.64, 0.86, hex('#2B3338'), 0.26);
  const sy = 40 + r() * 20;
  line(20, sy, 100, sy + 3, (x, y, t) => b.blend(x, y, hex('#B8C2C4'), 0.4 * Math.sin(Math.PI * t)));
  return b;
}

// ---------------------------------------------------------------------------
// 新增贴图（V2 美术升级）
// ---------------------------------------------------------------------------

/**
 * 锈蚀铁皮：整块锈斑 + 顺坡锈流 + 板缝铆钉。
 * 锈斑用 4 格低频噪声切阈值，保证像素化后仍是"大片锈 / 大片铁"的块面对比。
 */
function genRust(): Buf {
  const W = 128;
  const b = new Buf(W, W);
  const r = mulberry32(1515);
  const mott = fbm(r, 4, 4, 4);
  const rustN = fbm(r, 4, 4, 5);
  const fine = fbm(r, 16, 16, 2);
  const metalL = hex('#8A918E');
  const metalD = hex('#414C52');
  const rustD = hex('#55301F');
  const rustL = hex('#B56A4A');
  const bloom = hex('#C98A4E');
  const drip = new Float32Array(W * W);
  for (let k = 0; k < 18; k++) {
    const x0 = ((r() * 16) | 0) * 8 + 3;
    const y0 = r() * W;
    const len = 14 + r() * 50;
    const s = 0.45 + r() * 0.55;
    const wd = r() < 0.45 ? 2 : 1;
    for (let dy = 0; dy < len; dy++) {
      for (let dx = 0; dx < wd; dx++) {
        const i = wrapI(y0 + dy, W) * W + wrapI(x0 + dx, W);
        drip[i] = Math.max(drip[i], s * Math.pow(1 - dy / len, 0.55));
      }
    }
  }
  b.each((x, y) => {
    const u = x / W;
    const v = y / W;
    const m = mott(u, v);
    const f = fine(u, v);
    let c = mix(metalD, metalL, 0.25 + 0.6 * m);
    const amt = Math.max(smooth(0.42, 0.62, rustN(u, v) + (f - 0.5) * 0.15), drip[y * W + x]);
    const rc = mix(mix(rustD, rustL, f), bloom, smooth(0.6, 0.9, rustN(u, v)) * 0.5);
    c = mix(c, rc, amt);
    // 板缝：每 64px 一道横缝（搭接）与一道竖缝
    const sx = x % 64;
    const sy = y % 64;
    if (sy < 2) c = mix(c, P.shadow, 0.6);
    else if (sy === 2) c = mulC(c, 1.12);
    if (sx < 2) c = mix(c, P.shadow, 0.5);
    else if (sx === 2) c = mulC(c, 1.08);
    return mulC(c, 0.95 + 0.1 * hash2(x, y, 59));
  });
  const riv = hex('#6E7679');
  for (let i = 0; i < 8; i++) {
    const a = 6 + i * 16;
    rivet(b, a, 5, riv);
    rivet(b, a, 69, riv);
  }
  return b;
}

/**
 * 灌木 / 树篱 / 盆栽：三层叶片自暗到亮叠出叶丛。
 * 叶片尺寸取 4–8px，在低分辨率下仍能读出"一丛叶子"而不是绿色噪点。
 */
function genLeaves(): Buf {
  const W = 128;
  const b = new Buf(W, W);
  const r = mulberry32(1616);
  const shade = fbm(r, 4, 4, 3);
  const deep = hex('#1E2A20');
  const mid = hex('#3E5238');
  const lit = hex('#6E8258');
  const tip = hex('#93A070');
  const dry = hex('#8A7A4A');
  b.each((x, y) => {
    const s = shade(x / W, y / W);
    return mulC(mix(deep, mid, 0.25 + 0.6 * s), 0.92 + 0.16 * hash2(x, y, 61));
  });
  for (let layer = 0; layer < 3; layer++) {
    for (let k = 0; k < 90; k++) {
      const px = r() * W;
      const py = r() * W;
      const rx = 2.2 + r() * 2.2;
      const ry = rx * (0.55 + r() * 0.3);
      const base = layer === 0 ? mix(deep, mid, 0.5 + r() * 0.4) : layer === 1 ? mix(mid, lit, r()) : mix(lit, tip, r() * 0.7);
      const col = r() < 0.06 ? mix(base, dry, 0.6) : base;
      const ang = r() * Math.PI;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      disc(px + 1, py + 1.2, rx, (x, y) => b.blend(x, y, P.shadow, 0.35));
      const R = Math.ceil(rx);
      for (let oy = -R; oy <= R; oy++) {
        for (let ox = -R; ox <= R; ox++) {
          const lx = ox * ca + oy * sa;
          const ly = -ox * sa + oy * ca;
          const e = (lx * lx) / (rx * rx) + (ly * ly) / (ry * ry);
          if (e > 1) continue;
          const vein = Math.abs(ly) < 0.6 ? 0.82 : 1;
          b.set(Math.floor(px) + ox, Math.floor(py) + oy, mulC(col, (1.12 - 0.3 * e) * vein * (1 - 0.18 * (ly / ry))));
        }
      }
    }
  }
  return b;
}

/**
 * 粗布（晾衣 / 帆布篷 / 遮雨布）：4px 经纬交织 + 大褶皱 + 水渍。
 * 交织格取 4px（每张 32 格），像素化后读成"格子布"，不会退化成灰噪。
 */
function genFabric(): Buf {
  const W = 128;
  const b = new Buf(W, W);
  const r = mulberry32(1717);
  const mott = fbm(r, 4, 4, 4);
  const fold = fbm(r, 2, 8, 3);
  const stainN = fbm(r, 4, 4, 3);
  const warp = hex('#B9AE93');
  const weft = hex('#8D8368');
  const dark = hex('#5E5646');
  b.each((x, y) => {
    const u = x / W;
    const v = y / W;
    const over = ((x >> 2) & 1) ^ ((y >> 2) & 1);
    const lx = x & 3;
    const ly = y & 3;
    let c = over ? warp : weft;
    const edge = over ? Math.abs(lx - 1.5) : Math.abs(ly - 1.5);
    c = mulC(c, 1.08 - 0.14 * edge);
    if ((over && ly === 0) || (!over && lx === 0)) c = mulC(c, 0.8);
    c = mulC(c, 0.88 + 0.24 * mott(u, v));
    c = mulC(c, 0.9 + 0.2 * fold(u, v));
    c = mix(c, dark, smooth(0.62, 0.78, stainN(u, v)) * 0.45);
    return mulC(c, 0.96 + 0.08 * hash2(x, y, 67));
  });
  for (let k = 0; k < 14; k++) {
    const x0 = r() * W;
    const y0 = r() * W;
    const len = 6 + r() * 14;
    line(x0, y0, x0 + len, y0, (x, y, t) => b.blend(x, y, P.paper, 0.35 * Math.sin(Math.PI * t)));
  }
  return b;
}

/**
 * 木瓦 / 碎石瓦屋面：与 roofTile 同尺寸（16px 一片）便于屋面互换，
 * 但改为方头错缝 + 逐片色差 + 端头裂纹，和圆头陶瓦在轮廓上区分开。
 */
function genShingle(): Buf {
  const W = 128;
  const b = new Buf(W, W);
  const r = mulberry32(1818);
  const tw = 16;
  const th = 16;
  const cols = W / tw;
  const rows = W / th;
  const mott = fbm(r, 4, 4, 4);
  const grain = fbm(r, 32, 4, 3);
  const slate = hex('#6E6A62');
  const warm = hex('#806C56');
  const dark = hex('#2A2622');
  const mossC = hex('#5A6648');
  const tone = new Float32Array(cols * rows);
  const lift = new Uint8Array(cols * rows);
  for (let k = 0; k < tone.length; k++) {
    tone[k] = r();
    lift[k] = r() < 0.12 ? 1 : 0;
  }
  b.each((x, y) => {
    const row = (y / th) | 0;
    const ly = y % th;
    const off = (row & 1) * (tw / 2);
    const xx = (x + off) % W;
    const col = (xx / tw) | 0;
    const lx = xx % tw;
    const id = row * cols + col;
    const u = x / W;
    const v = y / W;
    const g = grain(u, v);
    let c = mix(slate, warm, 0.2 + 0.7 * tone[id] + (mott(u, v) - 0.5) * 0.4);
    c = mulC(c, 0.9 + 0.2 * Math.sin(g * 30 + id));
    // 上缘被上一排压住：压暗；下缘是瓦片厚度的受光边
    if (ly < 3) c = mulC(c, 0.6 + 0.12 * ly);
    else if (ly === th - 2) c = mulC(c, 1.14);
    else if (ly >= th - 1) c = mix(c, dark, 0.5);
    if (lx === 0) c = mix(c, dark, 0.7);
    else if (lx === 1) c = mulC(c, 1.08);
    if (lift[id]) c = mulC(c, 0.78);
    if (mott(u, v) > 0.7 && ly < 8) c = mix(c, mossC, 0.4 * smooth(0.7, 0.85, mott(u, v)));
    return mulC(c, 0.94 + 0.1 * hash2(x, y, 83));
  });
  // 端头裂纹：每片瓦下缘随机一道竖缝
  for (let k = 0; k < 20; k++) {
    const row = (r() * rows) | 0;
    const col = (r() * cols) | 0;
    const x = (col * tw - ((row & 1) * (tw / 2)) + 3 + ((r() * 10) | 0) + W) % W;
    const y0 = row * th + 4;
    for (let dy = 0; dy < 10; dy++) b.blend(x, y0 + dy, dark, 0.6);
  }
  return b;
}

// ---------------------------------------------------------------------------
// Texture cache / public API
// ---------------------------------------------------------------------------

const GEN: Record<TexName, () => Buf> = {
  brick: genBrick,
  plaster: genPlaster,
  woodPlank: genWoodPlank,
  woodCrate: genWoodCrate,
  roofTile: genRoofTile,
  tin: genTin,
  cobble: genCobble,
  gravel: genGravel,
  dirt: genDirt,
  grass: genGrass,
  concrete: genConcrete,
  metalPanel: genMetalPanel,
  poster: genPoster,
  sign: genSign,
  rust: genRust,
  leaves: genLeaves,
  fabric: genFabric,
  shingle: genShingle,
};

const CLAMPED: ReadonlySet<TexName> = new Set<TexName>(['poster', 'sign']);

const cache = new Map<TexName, THREE.CanvasTexture>();
const ncache = new Map<TexName, THREE.CanvasTexture>();
const clones: THREE.Texture[] = [];

/** Desaturate slightly + compress value range (no pure black/white), write RGBA bytes. */
function toBytes(b: Buf, out: Uint8ClampedArray): void {
  const d = b.d;
  const n = b.w * b.h;
  for (let p = 0; p < n; p++) {
    const i = p * 3;
    const o = p * 4;
    const R = clamp01(d[i]);
    const G = clamp01(d[i + 1]);
    const B = clamp01(d[i + 2]);
    const l = 0.3 * R + 0.59 * G + 0.11 * B;
    out[o] = Math.round((0.055 + 0.87 * (l + (R - l) * 0.88)) * 255);
    out[o + 1] = Math.round((0.055 + 0.87 * (l + (G - l) * 0.88)) * 255);
    out[o + 2] = Math.round((0.055 + 0.87 * (l + (B - l) * 0.88)) * 255);
    out[o + 3] = 255;
  }
}

function build(name: TexName): THREE.CanvasTexture {
  let t: THREE.CanvasTexture;
  if (typeof document !== 'undefined') {
    const buf = GEN[name]();
    const canvas = document.createElement('canvas');
    canvas.width = buf.w;
    canvas.height = buf.h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const img = ctx.createImageData(buf.w, buf.h);
      toBytes(buf, img.data);
      ctx.putImageData(img, 0, 0);
    }
    t = new THREE.CanvasTexture(canvas);
  } else {
    // Non-browser (SSR / tests): empty placeholder, never uploaded.
    t = new THREE.CanvasTexture(undefined as unknown as HTMLCanvasElement);
  }
  t.name = `tex:${name}`;
  t.colorSpace = THREE.SRGBColorSpace;
  const wrap = CLAMPED.has(name) ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.wrapS = wrap;
  t.wrapT = wrap;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = typeof document !== 'undefined';
  return t;
}

/** Returns a cached CanvasTexture (same instance per name). */
export function tex(name: TexName): THREE.CanvasTexture {
  let t = cache.get(name);
  if (!t) {
    t = build(name);
    cache.set(name, t);
  }
  return t;
}

/** Returns a NEW clone of the cached texture with repeat set (shares the image/source). */
export function texRepeat(name: TexName, rx: number, ry: number): THREE.Texture {
  const c = tex(name).clone();
  c.repeat.set(rx, ry);
  clones.push(c);
  return c;
}

/**
 * 由反照率亮度推导切线空间法线贴图（可平铺、环绕 Sobel）。
 * 让路灯与月光在砖缝、石板、瓦垄、木纹上产生真实的起伏高光。
 * 强度由材质的 normalScale 控制，这里只负责把高度场转成法线。
 */
export function normalTex(name: TexName, strength = 2.4): THREE.CanvasTexture {
  let t = ncache.get(name);
  if (t) return t;
  let out: THREE.CanvasTexture;
  if (typeof document !== 'undefined') {
    const b = GEN[name]();
    const { w, h } = b;
    const lum = new Float32Array(w * h);
    for (let p = 0; p < w * h; p++) {
      const i = p * 3;
      lum[p] = 0.3 * b.d[i] + 0.59 * b.d[i + 1] + 0.11 * b.d[i + 2];
    }
    const H = (x: number, y: number) => lum[wrapI(y, h) * w + wrapI(x, w)];
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const img = ctx.createImageData(w, h);
      const px = img.data;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          // 画布 y 向下、纹理 v 向上：n = normalize(-dh/du, -dh/dv, 1)
          const nx = -(H(x + 1, y) - H(x - 1, y)) * strength;
          const ny = (H(x, y + 1) - H(x, y - 1)) * strength;
          const inv = 1 / Math.hypot(nx, ny, 1);
          const o = (y * w + x) * 4;
          px[o] = Math.round((nx * inv * 0.5 + 0.5) * 255);
          px[o + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
          px[o + 2] = Math.round((inv * 0.5 + 0.5) * 255);
          px[o + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    }
    out = new THREE.CanvasTexture(canvas);
  } else {
    out = new THREE.CanvasTexture(undefined as unknown as HTMLCanvasElement);
  }
  out.name = `nrm:${name}`;
  out.colorSpace = THREE.NoColorSpace;
  const wrap = CLAMPED.has(name) ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  out.wrapS = wrap;
  out.wrapT = wrap;
  out.magFilter = THREE.NearestFilter;
  out.minFilter = THREE.LinearMipmapLinearFilter;
  out.generateMipmaps = true;
  out.anisotropy = 4;
  out.needsUpdate = typeof document !== 'undefined';
  ncache.set(name, out);
  return out;
}

export function disposeTextures(): void {
  for (const c of clones) c.dispose();
  clones.length = 0;
  cache.forEach((t) => t.dispose());
  cache.clear();
  ncache.forEach((t) => t.dispose());
  ncache.clear();
}
