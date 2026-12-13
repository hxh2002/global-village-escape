/** 烘焙时保留每块木板、瓦片自己的平铺尺度和材质参数，运行时只按遮挡与活动轴分批。 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { matInstance, MP } from '../art/Mat';
import { BLOCKS, LAMPS, LOCKERS, TASKS, RESTRAINTS, PLATFORM } from './MapData';

/** 地面遮蔽图每格 12.5 cm。沿轮廓分别积累近处接触和较宽的天空遮蔽。 */
export function bakeOcclusion() {
  const N = 512, pixels = new Uint8Array(N * N).fill(255);
  function stamp(x0: number, z0: number, x1: number, z1: number, h: number) {
    const span = Math.min(2.5, h * 0.54 + 0.28);
    const xMin = Math.max(0, Math.floor((x0 - span) * 8 + N / 2));
    const zMin = Math.max(0, Math.floor((z0 - span) * 8 + N / 2));
    const xMax = Math.min(N, Math.ceil((x1 + span) * 8 + N / 2));
    const zMax = Math.min(N, Math.ceil((z1 + span) * 8 + N / 2));
    for (let j = zMin; j < zMax; j++) for (let i = xMin; i < xMax; i++) {
      const x = (i + 0.5 - N / 2) / 8, z = (j + 0.5 - N / 2) / 8;
      const dx = Math.max(x0 - x, x - x1, 0), dz = Math.max(z0 - z, z - z1, 0);
      const r = Math.sqrt(dx * dx + dz * dz);
      const sky = Math.max(0, 1 - r / span), contact = Math.max(0, 1 - r / 0.54);
      const idx = j * N + i;
      pixels[idx] = Math.max(48, pixels[idx] * (1 - 0.36 * sky ** 2 - 0.39 * contact ** 2));
    }
  }
  for (const b of BLOCKS) {
    if (b.kind === 'tower' || b.kind === 'waterTower') {
      for (const x of [b.x0 + 0.3, b.x1 - 0.3]) for (const z of [b.z0 + 0.3, b.z1 - 0.3]) {
        stamp(x - 0.12, z - 0.12, x + 0.12, z + 0.12, 0.8);
      }
    } else stamp(b.x0, b.z0, b.x1, b.z1, b.h);
  }
  stamp(PLATFORM.x0, PLATFORM.z0, PLATFORM.x1, PLATFORM.z1, PLATFORM.h);
  for (const { x, z } of LAMPS) stamp(x - 0.15, z - 0.15, x + 0.15, z + 0.15, 0.65);
  for (const { x, z } of [...LOCKERS, ...TASKS, ...RESTRAINTS]) stamp(x - 0.4, z - 0.3, x + 0.4, z + 0.3, 1.1);
  const texture = new THREE.DataTexture(pixels, N, N, THREE.RedFormat);
  texture.name = 'ground-occlusion';
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.channel = 1;
  texture.needsUpdate = true;
  return texture;
}

/** 三种尺寸的断笔，共用一张可重复的笔触图。颜色只调制材质，不覆盖灯光。 */
function paintStrokes() {
  const size = 256, data = new Uint8Array(size * size * 4).fill(128);
  let seed = 4369;
  const next = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  for (let c = 0; c < 3; c++) {
    const w = [46, 17, 7][c], h = [16, 6, 2][c];
    for (let i = 0; i < 2 * size * size / (w * h); i++) {
      const x = next() * size, y = next() * size, paint = next() * 210 + 20;
      const incline = next() * 0.67 - 0.45;
      for (let k = 0; k < w; k++) {
        const taper = Math.min(1, k * 5 / w, (w - k) * 4 / w);
        const width = h * taper * (0.72 + next() * 0.28);
        for (let j = 0; j < width; j++) {
          const idx = (((x + k) & 255) + (((y + j + k * incline) & 255) << 8)) * 4 + c;
          data[idx] = data[idx] * 0.18 + paint * 0.82;
        }
      }
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.name = 'pigment-strokes';
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// 4 × 4 格，首格保留给纯色表面。每格留 16px 环绕边，防止缩小后相邻材质串色。
function sheet(normal: boolean) {
  const canvas = typeof document === 'undefined' ? undefined : document.createElement('canvas');
  if (canvas) canvas.width = canvas.height = 1024;
  const ctx = canvas?.getContext('2d');
  if (ctx) {
    ctx.fillStyle = normal ? '#8080ff' : '#ffffff';
    ctx.fillRect(0, 0, 1024, 1024);
  }
  const texture = new THREE.CanvasTexture(canvas as HTMLCanvasElement);
  texture.name = normal ? 'architecture-normals' : 'architecture-albedo';
  texture.colorSpace = normal ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  function add(slot: number, source?: THREE.Texture | null) {
    if (!ctx || !source?.image) return;
    const x = (slot % 4) * 256, y = (3 - Math.floor(slot / 4)) * 256;
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, 256, 256); ctx.clip();
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      ctx.drawImage(source.image, x + 16 + 224 * i, y + 16 + 224 * j, 224, 224);
    }
    ctx.restore();
  }
  return { texture, add };
}

function surfaceMaterial(color: THREE.Texture, normal: THREE.Texture, paint: THREE.Texture) {
  const m = matInstance({ vertexColors: true, vertexGlow: 1, rim: 0.1, ao: 0.14, aoH: 0.95 });
  m.map = color; m.normalMap = normal;
  const patch = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.customProgramCacheKey = () => key + '|world-atlas';
  m.onBeforeCompile = (shader, renderer) => {
    patch.call(m, shader, renderer);
    shader.uniforms.uPaint = { value: paint };
    shader.vertexShader = 'attribute vec4 aSurface; attribute float aWind; varying vec4 vSurface;\n' + shader.vertexShader
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n vSurface = aSurface;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (aWind > 0.) {
          float wave = uTime * 2.7 - position.x * 3.2 + position.z * 1.5;
          transformed.z += aWind * (sin(wave) + 0.36 * sin(wave * 1.8 + position.y));
          transformed.y += aWind * (0.35 * cos(wave * 1.2) - 0.45);
        }
      `);
    // 导数取自未经 fract 的原始 UV，避免每次跨过重复边界都错误选到最粗一层 mip。
    shader.fragmentShader = 'uniform sampler2D uPaint; varying vec4 vSurface;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `
        float tile = floor(vSurface.x + 0.5);
        vec2 base = vec2(mod(tile, 4.), floor(tile / 4.)) * 0.25;
        vec2 tileUV = base + (vec2(16.) + fract(vMapUv) * 224.) / 1024.;
        vec2 dxTile = clamp(dFdx(vMapUv) * (224./1024.), vec2(-.023), vec2(.023));
        vec2 dyTile = clamp(dFdy(vMapUv) * (224./1024.), vec2(-.023), vec2(.023));
        diffuseColor.rgb *= textureGrad(map, tileUV, dxTile, dyTile).rgb;
        vec2 brushUV = (vEevWP.xz + vec2(0.46, -0.81) * vEevWP.y) * 0.117;
        vec3 paint = texture2D(uPaint, brushUV).rgb - 0.5;
        diffuseColor.rgb *= 1.0 + dot(paint, vec3(0.34, 0.38, 0.29)) + vec3(0.19,0.045,-0.17) * paint.y;
      `)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurface.y;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurface.z;')
      .replace('#include <normal_fragment_maps>', `
        vec3 tileN = textureGrad(normalMap, tileUV, dxTile, dyTile).xyz * 2. - 1.;
        tileN.xy *= vSurface.w;
        normal = normalize(tbn * tileN);
      `);
  };
  return m;
}

export class WorldBatch {
  private readonly color = sheet(false);
  private readonly normal = sheet(true);
  private readonly paint = paintStrokes();
  private readonly material = surfaceMaterial(this.color.texture, this.normal.texture, this.paint);
  private readonly tiles = new Map<THREE.Source, number>();
  private readonly buildings: { mesh: THREE.Mesh; x: number; z: number; radius: number; low: number; close: boolean }[] = [];

  private tile(m: THREE.MeshStandardMaterial) {
    if (!m.map) return 0;
    const hit = this.tiles.get(m.map.source);
    if (hit !== undefined) return hit;
    const slot = this.tiles.size + 1;
    if (slot > 15) throw new Error('建筑材质图集已满');
    this.tiles.set(m.map.source, slot);
    this.color.add(slot, m.map);
    this.normal.add(slot, m.normalMap);
    return slot;
  }

  /** 以大块草丛和有方向的短笔打散泥地重复，不在草缘额外重叠一个平面。 */
  terrain() {
    const m = MP.dirt();
    const grass = MP.grass().map;
    const patch = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.customProgramCacheKey = () => key + '|meadow';
    m.onBeforeCompile = (shader, renderer) => {
      patch.call(m, shader, renderer);
      shader.uniforms.uGrass = { value: grass };
      shader.uniforms.uPaint = { value: this.paint };
      shader.fragmentShader = 'uniform sampler2D uGrass; uniform sampler2D uPaint;\n' + shader.fragmentShader
        .replace('#include <map_fragment>', `
          vec2 p = vEevWP.xz;
          vec3 pigment = texture2D(uPaint, p * 0.095).rgb - 0.5;
          float edge = min(min(length((p - vec2(-17.,24.)) / vec2(14.,6.)),
                               length((p - vec2(20.,18.)) / vec2(8.,7.))),
                           min(length((p - vec2(-24.,-8.)) / vec2(6.,10.)),
                               length((p - vec2(22.,-22.)) / vec2(10.,8.))));
          edge = min(edge, length((p - vec2(-6.,8.)) / vec2(6.,3.)));
          vec2 flow = texture2D(uPaint, p * 0.041).rg - 0.5;
          float cover = 1. - smoothstep(0.28, 1.19, edge + 0.36 * pigment.x + 0.25 * flow.x);
          vec3 grass = texture2D(uGrass, vMapUv * 1.08).rgb * vec3(.66,1.27,.88);
          vec3 dry = texture2D(map, vMapUv).rgb;
          vec3 wet = texture2D(map, vMapUv.yx * 0.624 + 0.27).rgb;
          vec3 soil = mix(dry, wet, 0.53 + flow.y * 0.78);
          diffuseColor.rgb *= mix(soil, grass, cover * 0.84 + 0.12)
            * (1. + dot(pigment, vec3(0.36,0.44,0.28)));
        `);
    };
    return m;
  }

  /** 输入为独立的组。静态件在世界坐标中合并，转轴下的部件在局部坐标中合并。 */
  bake(group: THREE.Group, building = false, local = false): THREE.Mesh {
    group.updateMatrixWorld(true);
    const body: THREE.BufferGeometry[] = [], details: THREE.BufferGeometry[] = [];
    let low = 0;
    group.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      const m = o.material as THREE.MeshStandardMaterial;
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
      const lit = !!(m as unknown as THREE.MeshBasicMaterial).isMeshBasicMaterial;
      const pos = g.attributes.position, uv = g.attributes.uv, n = pos.count;
      const color = new Float32Array(3 * n), surfaces = new Float32Array(4 * n);
      const glow = new Float32Array(n), wind = new Float32Array(n), tile = this.tile(m);
      const pin = o.userData.pin as 'left' | 'top' | undefined;
      if (pin) g.computeBoundingBox();
      const normal = m.normalMap ? m.normalScale.x * 0.52 : 0;
      const col = m.color;
      for (let i = 0; i < n; i++) {
        if (m.map) uv.setXY(i, uv.getX(i) * m.map.repeat.x, uv.getY(i) * m.map.repeat.y);
        // 檐下背面和墙脚收暗。局部坐标的门扇及灯柱由着色器按世界高度处理。
        const k = lit ? 0.32 : local ? 1 : (0.74 + 0.26 * THREE.MathUtils.smoothstep(pos.getY(i), 0, 1.1))
          * (1 - 0.35 * Math.max(0, -g.attributes.normal.getY(i)));
        color[3 * i] = col.r * k;
        color[3 * i + 1] = col.g * k;
        color[3 * i + 2] = col.b * k;
        surfaces[4 * i] = tile;
        surfaces[4 * i + 1] = m.roughness ?? 0.9;
        surfaces[4 * i + 2] = m.metalness ?? 0;
        surfaces[4 * i + 3] = normal;
        if (lit) glow[i] = 2.1;
        if (pin === 'left') wind[i] = Math.max(0, pos.getX(i) - g.boundingBox!.min.x) * 0.18;
        if (pin === 'top') wind[i] = Math.max(0, g.boundingBox!.max.y - pos.getY(i)) * 0.16;
      }
      g.setAttribute('color', new THREE.BufferAttribute(color, 3));
      g.setAttribute('aSurface', new THREE.BufferAttribute(surfaces, 4));
      g.setAttribute('aWind', new THREE.BufferAttribute(wind, 1));
      g.setAttribute('aGlow', new THREE.BufferAttribute(glow, 1));
      if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i));
      g.computeBoundingSphere();
      if (building && !lit && !o.userData.keep && g.boundingSphere!.radius < 0.54) details.push(g);
      else { body.push(g); low += g.index!.count; }
      o.geometry.dispose();
    });
    const parts = body.concat(details);
    const geo = mergeGeometries(parts, false);
    for (const g of parts) g.dispose();
    if (!geo) throw new Error('建筑批次几何属性不一致');
    const mesh = new THREE.Mesh(geo, this.material);
    mesh.castShadow = !local; mesh.receiveShadow = true;
    if (building) {
      geo.computeBoundingSphere();
      const { center, radius } = geo.boundingSphere!;
      this.buildings.push({ mesh, x: center.x, z: center.z, radius, low, close: true });
    }
    return mesh;
  }

  /** 门轴、仪表指针、开关等保留原节点，彼此静止的部分组成一个局部网格。 */
  pack(parent: THREE.Group, moving: THREE.Object3D[] = []) {
    const parts = new THREE.Group();
    for (const child of parent.children.slice()) if (!moving.includes(child)) parts.add(child);
    if (parts.children.length) parent.add(this.bake(parts, false, true));
  }

  updateLOD(x: number, z: number, radius: number) {
    for (const b of this.buildings) {
      const d2 = (b.x - x) ** 2 + (b.z - z) ** 2;
      b.mesh.visible = d2 < (radius + b.radius) ** 2;
      const close = d2 < (b.close ? 17 : 15) ** 2;
      if (close === b.close) continue;
      b.close = close;
      b.mesh.geometry.setDrawRange(0, close ? Infinity : b.low);
    }
  }
  dispose() {
    this.paint.dispose(); this.color.texture.dispose(); this.normal.texture.dispose(); this.material.dispose();
  }
}
