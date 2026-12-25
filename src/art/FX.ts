import * as THREE from 'three';
import {rooms,stairs,inside} from '../world/Levels';

const gradeBreaks=[...rooms,...stairs];
// Projected window light lives on the street plane. Truncate the whole
// trapezoid before it reaches an open stairwell, basement or raised floor.
export function projectionLength(x:number,z:number,dx:number,dz:number,width:number,length:number){
  const steps=Math.ceil(length/.09);
  for(let i=0;i<=steps;i++){
    const t=i/steps,reach=t*length,half=width*(.5+.55*t);
    for(const a of [-1,-.5,0,.5,1]){
      const px=x+dx*reach+dz*a*half,pz=z+dz*reach-dx*a*half;
      if(gradeBreaks.some(r=>inside(r,px,pz,.07)))return Math.max(0,(i-1)*length/steps);
    }
  }
  return length;
}

// ── 共用：径向渐变贴图 ───────────────────────────────────────────────
let radialTex: THREE.Texture | null = null;
function radial(): THREE.Texture {
  if (radialTex) return radialTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  grd.addColorStop(0.6, 'rgba(255,255,255,0.12)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  radialTex = new THREE.CanvasTexture(c);
  return radialTex;
}

// ── 窗光：亮着的窗在地面投下的暖色光斑 ─────────────────────────────
/**
 * 每扇亮着的窗在墙脚外铺一块梯形光斑（带窗棂的十字暗条），加法混合。
 * 全部窗合并成一个网格、一个 draw call；窗明灭时光斑连续淡入淡出，不硬切。
 */
export class WindowLight {
  readonly mesh: THREE.Mesh;
  private readonly on: THREE.BufferAttribute;
  private readonly k: Float32Array;
  private readonly panes: THREE.Mesh[];
  private readonly mat: THREE.ShaderMaterial;

  constructor(panes: THREE.Mesh[], color = 0xff963b) {
    const n = panes.length;
    const pos = new Float32Array(n * 12), uv = new Float32Array(n * 8), seed = new Float32Array(n * 4);
    const idx = new Uint16Array(n * 6);
    this.k = new Float32Array(n);
    this.panes = panes;
    const p = new THREE.Vector3(), d = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const pane = panes[i];
      pane.updateWorldMatrix(true, false);
      pane.getWorldPosition(p);
      pane.getWorldDirection(d);                 // 窗面法线（PlaneGeometry 的 +Z），即朝向屋外
      d.y = 0; d.normalize();
      const g = pane.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      const w = (g.boundingBox!.max.x - g.boundingBox!.min.x) * 1.2;
      const reach = Math.min(3.4, Math.max(1.0, p.y * 1.15));   // 窗越高，光斑甩得越远
      const tx = d.z, tz = -d.x;
      const x0 = p.x + d.x * 0.05, z0 = p.z + d.z * 0.05;
      const len=projectionLength(x0,z0,d.x,d.z,w,reach);
      const c: [number, number, number, number][] = [
        [x0 - tx * w * 0.5, z0 - tz * w * 0.5, 0, 0],
        [x0 + tx * w * 0.5, z0 + tz * w * 0.5, 1, 0],
        [x0 + d.x * len + tx * w * 1.05, z0 + d.z * len + tz * w * 1.05, 1, 1],
        [x0 + d.x * len - tx * w * 1.05, z0 + d.z * len - tz * w * 1.05, 0, 1],
      ];
      for (let j = 0; j < 4; j++) {
        pos.set([c[j][0], 0.034, c[j][1]], (i * 4 + j) * 3);
        uv.set([c[j][2], c[j][3]], (i * 4 + j) * 2);
        seed[i * 4 + j] = i * 1.37;
      }
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
      this.k[i] = pane.visible ? 1 : 0;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.on = new THREE.BufferAttribute(new Float32Array(n * 4), 1);
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) this.on.setX(i * 4 + j, this.k[i]);
    geo.setAttribute('aOn', this.on);
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uTime: { value: 0 }, uGain: { value: 1 } },
      vertexShader: `
        attribute float aOn; attribute float aSeed; varying vec2 vUv; varying float vOn; varying float vSeed;
        void main(){ vUv = uv; vOn = aOn; vSeed = aSeed; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 uColor; uniform float uTime; uniform float uGain; varying vec2 vUv; varying float vOn; varying float vSeed;
        void main(){
          // 两侧收边；靠墙根处最暗（窗台挡住了直射光），向外渐淡
          float edge = smoothstep(0.0, 0.22, vUv.x) * (1.0-smoothstep(0.78, 1.0, vUv.x));
          float fall = smoothstep(0.03, 0.3, vUv.y) * (1.0 - smoothstep(0.4, 1.0, vUv.y));
          // 窗棂的影子：十字暗条
          float bx = 1.0 - smoothstep(0.03, 0.08, abs(vUv.x - 0.5));
          float by = 1.0 - smoothstep(0.025, 0.07, abs(vUv.y - 0.45));
          float pane = 1.0 - 0.55 * max(bx, by);
          float fl = 0.93 + 0.07 * sin(uTime * 2.1 + vSeed * 3.7);
          gl_FragColor = vec4(uColor, edge * fall * pane * fl * vOn * 0.38 * uGain);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  /** gain：整体强度（关闭动态光影时传 0） */
  update(dt: number, t: number, gain = 1) {
    this.mat.uniforms.uTime.value = t;
    this.mat.uniforms.uGain.value = gain;
    let dirty = false;
    for (let i = 0; i < this.panes.length; i++) {
      const pane=this.panes[i];
      const tgt=pane.visible&&(!pane.userData.slice||pane.userData.slice.x>=pane.userData.level)?1:0;
      const cur = this.k[i];
      if (cur === tgt) continue;
      const next = dt===0?tgt:cur + (tgt - cur) * Math.min(1, dt * 14);
      this.k[i] = Math.abs(tgt - next) < 0.004 ? tgt : next;
      for (let j = 0; j < 4; j++) this.on.setX(i * 4 + j, this.k[i]);
      dirty = true;
    }
    if (dirty) this.on.needsUpdate = true;
  }

  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); }
}

/** 角色脚下的软阴影 / 标记圈 */
export function blobTexture(): THREE.Texture { return radial(); }
