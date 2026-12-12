import * as THREE from 'three';

import { GEN, toBytes, type TexName } from './Pigments';
export type { TexName } from './Pigments';

type Tile = Pick<ReturnType<typeof GEN[TexName]>, "w" | "h" | "d">;
const tiles = new Map<TexName, Tile>();
function tile(name: TexName) {
  const cached = tiles.get(name);
  if (cached) return cached;
  const b = GEN[name]();
  tiles.set(name, b);
  return b;
}

// Transfer the generated height and color fields together. Both albedo and
// normals use the same field, even in browsers that cannot start module workers.
let pending: Promise<void> | undefined;
export function prepareTextures() {
  if (!pending) {
    const names = Object.keys(GEN) as TexName[];
    const count = Math.min(3, Math.max(1, (navigator.hardwareConcurrency || 2) - 1));
    pending = Promise.all(Array.from({ length: count }, (_, i) => new Promise<void>(resolve => {
      let worker: Worker;
      try { worker = new Worker(new URL('./PigmentWorker.ts', import.meta.url), { type: 'module' }); }
      catch { resolve(); return; }
      const finish = () => { clearTimeout(timer); worker.terminate(); resolve(); };
      const timer = setTimeout(finish, 5000);
      worker.onerror = finish;
      worker.onmessage = ({ data }: MessageEvent<[TexName, Tile][]>) => {
        for (const [name, field] of data) tiles.set(name, field);
        finish();
      };
      worker.postMessage(names.filter((_, index) => index % count === i));
    }))).then(() => undefined);
  }
  return pending;
}

function surface(w: number, h: number) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  return canvas;
}
const wrapI = (v: number, n: number) => (v + n) % n;

const CLAMPED: ReadonlySet<TexName> = new Set<TexName>(['poster', 'sign']);

const cache = new Map<TexName, THREE.CanvasTexture>();
const ncache = new Map<TexName, THREE.CanvasTexture>();
const clones: THREE.Texture[] = [];

function build(name: TexName): THREE.CanvasTexture {
  let t: THREE.CanvasTexture;
  if (typeof document !== 'undefined') {
    const buf = tile(name);
    const canvas = surface(buf.w, buf.h);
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
  t.magFilter = THREE.LinearFilter;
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
    const b = tile(name);
    const { w, h } = b;
    const lum = new Float32Array(w * h);
    for (let p = 0; p < w * h; p++) {
      const i = p * 3;
      lum[p] = 0.3 * b.d[i] + 0.59 * b.d[i + 1] + 0.11 * b.d[i + 2];
    }
    const H = (x: number, y: number) => lum[wrapI(y, h) * w + wrapI(x, w)];
    const canvas = surface(w, h);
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
  out.magFilter = THREE.LinearFilter;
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
  tiles.clear(); pending = undefined;
  cache.forEach((t) => t.dispose());
  cache.clear();
  ncache.forEach((t) => t.dispose());
  ncache.clear();
}
