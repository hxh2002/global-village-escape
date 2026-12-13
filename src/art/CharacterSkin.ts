/**
 * 单权重硬蒙皮。每个低模片只随一个枢轴转动，服装折边不会像橡胶一样弯曲。
 * 大轮廓的索引排在前面，远景只缩短 drawRange，两个 LOD 共用骨架和缓存。
 */
import * as THREE from 'three';
import { matInstance } from './Mat';

interface Paint {
  color: number;
  rough: number;
  metal?: number;
  light?: number;
}

export interface Part {
  pivot: THREE.Bone;
  paint: Paint;
  top: number; base: number; height: number; depthTop: number; depthBase: number;
  x: number; y: number; z: number;
  rx: number; ry: number; rz: number;
  cut: number;
  dropFront: number; dropBack: number;
}

export class Kit {
  constructor(private pivot: THREE.Bone, private parts: Part[]) {}

  box(p: Paint, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    return this.taper(p, w, w, h, d, d, x, y, z, rx, ry, rz);
  }

  /** cut 是四角切去的边长比例，0 即方截面。 */
  taper(p: Paint, wt: number, wb: number, h: number, dt: number, db: number,
        x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, cut = 0) {
    this.parts.push({
      pivot: this.pivot, paint: p, top: wt, base: wb, height: h, depthTop: dt, depthBase: db,
      x, y, z, rx, ry, rz, cut, dropFront: 0, dropBack: 0,
    });
    return this;
  }

  slope(p: Paint, w: number, h: number, d: number, x: number, y: number, z: number,
        front: number, back = 0, rx = 0, ry = 0, rz = 0) {
    this.box(p, w, h, d, x, y, z, rx, ry, rz);
    const last = this.parts[this.parts.length - 1];
    last.dropFront = front;
    last.dropBack = back;
    return this;
  }
}

function outfitMaterial() {
  const m = matInstance({ vertexColors: true, ao: 0.33, aoH: 0.7, rim: 1.01, rimColor: 0xb5e7ee });
  // 保留全场统一的月光和接地处理。每片的粗糙度、金属度、设备灯通量随顶点传入。
  const base = m.onBeforeCompile;
  const key = m.customProgramCacheKey();
  m.customProgramCacheKey = () => key + '|uniform';
  m.onBeforeCompile = (shader, renderer) => {
    base.call(m, shader, renderer);
    // 稀疏的干笔色块随布片一起运动。使用绑定姿态位置，缩小时衰减以抑制闪点。
    const varyings = 'varying vec3 vFabric; varying vec3 vCut;\n';
    shader.vertexShader = 'attribute vec3 fabric; ' + varyings + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFabric = fabric; vCut = position;');
    shader.fragmentShader = varyings + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 stroke = vec3(vCut.x + vCut.y * 0.34, vCut.y - vCut.z * 0.20, vCut.z) * vec3(8., 24., 11.);
  vec3 p = fract(floor(stroke) * vec3(0.1697, 0.2543, 0.3239));
  p += dot(p, p.yzx + 31.31);
  float tint = fract((p.x + p.z) * p.y) - 0.5;
  float fade = 1. - smoothstep(0.43, 1.43, length(fwidth(stroke)));
  diffuseColor.rgb *= 1. + vec3(0.19, 0.14, 0.09) * (tint * fade * vFabric.x);
  float wool = smoothstep(.61,.79,vFabric.x)*(1.-step(.1,vFabric.y));
  float thread = sin(vCut.y*347.+vCut.x*98.)*sin(vCut.x*261.-vCut.z*157.);
  float close = 1.-smoothstep(.002,.009,length(fwidth(vCut)));
  diffuseColor.rgb *= 1.+wool*(.075*thread*close-.14*(1.-smoothstep(.4,1.,vCut.y)));
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vFabric.x;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vFabric.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (vFabric.z + .14);');
  };
  return m;
}

export class CharacterSkin {
  private readonly mesh: THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly farCount: number;
  readonly height: number;
  private distant = false;
  private marker?: THREE.MeshBasicMaterial;

  constructor(root: THREE.Group, parts: Part[]) {
    root.updateMatrixWorld(true);
    const bones: THREE.Bone[] = [];
    let height = 0;
    const vertices: number[] = [], colors: number[] = [], fabric: number[] = [];
    const joints: number[] = [], weights: number[] = [];
    const silhouette: number[] = [], detail: number[] = [];
    const pos = new THREE.Vector3(), rotation = new THREE.Euler(), tint = new THREE.Color();
    for (const p of parts) {
      let bone = bones.indexOf(p.pivot);
      if (bone < 0) { bone = bones.length; bones.push(p.pivot); }
      const start = vertices.length / 3;
      const w = Math.max(p.top, p.base), d = Math.max(p.depthTop, p.depthBase);
      const area = Math.max(w * d, p.height * Math.max(w, d));
      const index = area >= 0.009 || p.paint.light ? silhouette : detail;
      const corners = p.cut ? 8 : 4;
      rotation.set(p.rx, p.ry, p.rz);
      tint.setHex(p.paint.color);
      // 横截面沿 XZ 平面正向绕行，底面朝下。每个顶点只写一次，片元以面导数求平直法线。
      for (let layer = 0; layer < 2; layer++) {
        for (let k = 0; k < corners; k++) {
          const edge = p.cut ? k >> 1 : k;
          const dx = edge === 0 || edge === 3 ? -1 : 1;
          const dz = edge < 2 ? -1 : 1;
          const cutX = ((edge + k) & 1) !== 0;
          const x = dx * (0.5 - (cutX ? p.cut : 0)) * (layer ? p.top : p.base);
          const z = dz * (0.5 - (cutX ? 0 : p.cut)) * (layer ? p.depthTop : p.depthBase);
          const y = (layer - 0.5) * p.height - (layer ? (dz > 0 ? p.dropFront : p.dropBack) : 0);
          pos.set(x, y, z).applyEuler(rotation);
          pos.x += p.x; pos.y += p.y; pos.z += p.z;
          pos.applyMatrix4(p.pivot.matrixWorld);
          vertices.push(pos.x, pos.y, pos.z);
          height = Math.max(height, pos.y);
          const shade = layer || p.paint.light ? 1 : 0.84;
          colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
          fabric.push(p.paint.rough, p.paint.metal ?? 0, p.paint.light ?? 0);
          joints.push(bone, 0, 0, 0);
          weights.push(1, 0, 0, 0);
        }
      }
      for (let k = 0; k < corners; k++) {
        const a = start + k, b = start + (k + 1) % corners;
        index.push(a, a + corners, b, b, a + corners, b + corners);
        if (k > 0 && k < corners - 1) {
          index.push(start, a, b, start + corners, b + corners, a + corners);
        }
      }
    }
    this.height = height;
    this.farCount = silhouette.length;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setAttribute('fabric', new THREE.Float32BufferAttribute(fabric, 3));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(joints, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
    geo.setIndex(silhouette.concat(detail));
    geo.computeVertexNormals();
    this.mesh = new THREE.SkinnedMesh(geo, outfitMaterial());
    root.add(this.mesh);
    this.mesh.bind(new THREE.Skeleton(bones));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    // 包含趴下、伸臂、举手的最大包络，避免逐帧 CPU 蒙皮计算包围球。
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.15);
  }

  /** Print a hatched silhouette only where solid scenery is closer. The
   * normal opaque pass then covers self-overlap. Share pose and draw range. */
  markLocal(root: THREE.Group) {
    const m = this.marker = new THREE.MeshBasicMaterial({
      color:0xffdf96,depthFunc:THREE.GreaterDepth,depthWrite:false,
    });
    m.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        if (mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),5.)>1.) discard;
        outgoingLight=vec3(.72,.57,.32);
        #include <opaque_fragment>`);
    };
    const ink=new THREE.SkinnedMesh(this.mesh.geometry,m);
    ink.bind(this.mesh.skeleton,this.mesh.bindMatrix);
    ink.boundingSphere=this.mesh.boundingSphere;
    ink.renderOrder=10; this.mesh.renderOrder=11;
    root.add(ink);
  }

  update(distance: number, hurt: number) {
    // 正交相机沿地面按焦点距离分档，迟滞区防止在边界连续切换。
    const far = distance > (this.distant ? 8 : 9.5);
    if (far !== this.distant) {
      this.distant = far;
      this.mesh.geometry.setDrawRange(0, far ? this.farCount : Infinity);
    }
    this.mesh.material.emissive.setRGB(hurt * 0.22, hurt * 0.16, hurt * 0.10);
  }

  dispose() {
    this.marker?.dispose();
    this.mesh.skeleton.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
