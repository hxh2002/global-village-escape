import * as THREE from 'three';
import { MP, glow } from '../art/Mat';
import { ROADS, type Block } from './MapData';
import type { WorldBatch } from './WorldBatch';

export function box(parent: THREE.Object3D, w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, ry = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z); mesh.rotation.y = ry;
  mesh.castShadow = true; mesh.receiveShadow = true;
  parent.add(mesh); return mesh;
}
export function cyl(parent: THREE.Object3D, rt: number, rb: number, h: number, seg: number, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
  mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
  parent.add(mesh); return mesh;
}

// 共用氧化铜、黄铜和搪瓷。所有装饰并入原建筑或街段，随各自的遮挡和 LOD 切换。
const bronze = () => MP.color(0xe5b760, .39, .36);
const copper = () => MP.color(0x487776, .47, .26);
const enamel = () => MP.color(0x183742, .36, .13);

export function eaves(g: THREE.Group, b: Block, alongX: boolean, rise: number, over: number) {
  const cx = (b.x0+b.x1)/2, cz = (b.z0+b.z1)/2;
  const span = (alongX ? b.z1-b.z0 : b.x1-b.x0)/2 + over;
  const len = (alongX ? b.x1-b.x0 : b.z1-b.z0) + 2*over;
  const rafters = new THREE.Group();
  rafters.position.set(cx,b.h,cz);
  if (!alongX) rafters.rotation.y = Math.PI/2;
  g.add(rafters);
  const n = Math.ceil(len / 1.48);
  for (const side of [-1,1]) {
    box(rafters,len,.18,.14,enamel(),0,-.065,side*span);
    box(rafters,len+.04,.045,.18,copper(),0,.03,side*span);
    for (let k=0;k<=n;k++) {
      const x = (k/n-.5)*(len-.12);
      box(rafters,.095,.082,Math.hypot(span,rise),k===0 || k===n ? copper() : MP.iron(),
        x,rise/2+.026,side*span/2).rotation.x = side*Math.atan2(rise,span);
      box(rafters,.115,.19,.23,MP.woodDark(),x,-.18,side*(span-.13)).rotation.x = side*-.44;
    }
  }
}

export function stationMetalwork(g: THREE.Group, canopy: THREE.Group, b: Block) {
  const x = (b.x0+b.x1)/2, z = (b.z0+b.z1)/2, y = b.h;
  const front = z+2.1;
  eaves(g,b,true,1.8,.5);
  // 钟阁两翼的鱼鳞铜板与斜撑。给表针和透光表盘让出正面。
  box(g,2.08,.15,2.02,copper(),x,y+2.39,z+1.2);
  box(g,2.12,.048,2.04,bronze(),x,y+2.32,z+1.2);
  box(g,2.06,.14,.46,enamel(),x,y+.96,front);
  for (const s of [-1,1]) {
    box(g,.17,1.31,.18,copper(),x+s*.813,y+1.65,front);
    box(g,.042,1.28,.04,bronze(),x+s*.813,y+1.65,front+.101);
    for (let k=0;k<3;k++) {
      const w = 1.57-k*.34;
      box(g,w,.19,.26,copper(),x+s*(.88+w/2),y+1.91-k*.24,front-.08);
      box(g,w,.04,.035,bronze(),x+s*(.88+w/2),y+1.96-k*.24,front+.055);
    }
    // 斜面采光窗，玻璃退入铜框。
    const skylight = new THREE.Group();
    g.add(skylight);
    skylight.position.set(x+s*3.4,y+.96,z+2.05);
    skylight.rotation.x = Math.atan2(1.8,4);
    box(skylight,1.32,.18,1.85,enamel(),0,0,0);
    for (let j=-1;j<=1;j++) for (const i of [-1,1])
      box(skylight,.49,.045,.48,glow(j===1 ? 0xd29253 : 0xffca80,.57),i*.292,.095,j*.552);
    for (const i of [-1,1]) box(skylight,.055,.09,1.9,copper(),i*.64,.09,0);

    const pole = x+s*4.76;
    cyl(g,.042,.092,1.05,8,copper(),pole,y+2.13,z);
    cyl(g,.015,.145,.27,8,bronze(),pole,y+2.73,z);
    for (const j of [1.2,3.5]) {
      const px = x+s*j;
      box(g,.31,.22,.31,copper(),px,2.8,b.z1+1.6);
      for (const d of [-1,1])
        box(canopy,.09,.78,.1,bronze(),px+d*.27,2.59,b.z1+1.6).rotation.z = -d*.78;
    }
  }
  box(canopy,b.x1-b.x0,.21,.13,enamel(),x,2.87,b.z1+2);
  for (const dy of [-.095,.095]) box(canopy,9.02,.036,.16,bronze(),x,2.87+dy,b.z1+2);
  for (let i=-7;i<=7;i++)
    box(canopy,.13,.13,.05,i%3 ? copper() : bronze(),x+i*.57,2.86,b.z1+2.073).rotation.z=Math.PI/4;
}

// 地面镶嵌沿道路分段。交叉口保留完整石面，雨水篦子和嵌条都不参与碰撞。
export function streets(root: THREE.Group, batch: WorldBatch) {
  for (const road of ROADS) {
    const alongX = road.x1-road.x0 > road.z1-road.z0;
    const from = alongX ? road.x0 : road.z0, to = alongX ? road.x1 : road.z1;
    const width = alongX ? road.z1-road.z0 : road.x1-road.x0;
    const cross = alongX ? (road.z0+road.z1)/2 : (road.x0+road.x1)/2;
    const main = road.kind === 'cobble';
    for (let start=from;start<to;start+=12) {
      const group = new THREE.Group();
      // 主嵌条随街段保留，只有篦子横档可在远景省略。
      const strip = (u:number,v:number,len:number,w:number,h:number,m:THREE.Material) =>
        box(group,alongX?len:w,.003,alongX?w:len,m,alongX?u:v,h,alongX?v:u).userData.keep = len>.5;
      for (let u=start+.5;u<=Math.min(to,start+12)-.5;u++) {
        for (const s of [-1,1]) {
          const v = cross+s*(width/2-.39);
          if (ROADS.some(r=>r!==road && (alongX ? u>=r.x0-.5 && u<=r.x1+.5 && v>=r.z0 && v<=r.z1 :
            v>=r.x0 && v<=r.x1 && u>=r.z0-.5 && u<=r.z1+.5))) continue;
          if (!main) {
            strip(u,v,.94,.27,.021,Math.floor(u)%3 ? MP.iron() : copper());
            strip(u,v,.68,.081,.03,bronze());
            continue;
          }
          strip(u,v,.99,.34,.021,enamel());
          strip(u,v-s*.19,.98,.058,.022,bronze());
          if (Math.floor(u)%5===0) {
            for (let k=-3;k<=3;k++) strip(u+.12*k,v,.057,.29,.032,copper());
          } else {
            strip(u,v,.91,.206,.029,copper());
          }
        }
      }
      if (group.children.length) root.add(batch.bake(group,true));
    }
  }
  // 十字街的站钟马赛克。断环、黄铜时标与站房的双翼呼应。
  const plaza = new THREE.Group();
  cyl(plaza,1.68,1.68,.014,48,enamel(),0,.022,0);
  cyl(plaza,1.16,1.16,.012,48,copper(),0,.032,0);
  for (let i=0;i<48;i++) {
    const a = Math.PI*i/24;
    const mark = (r:number,w:number,d:number,m:THREE.Material) =>
      box(plaza,w,.014,d,m,r*Math.sin(a),.045,r*Math.cos(a),a);
    mark(1.58,.186,.114,i%4 ? copper() : bronze());
    if (!(i%4)) mark(1.34,.09,.28,bronze());
  }
  for (const s of [-1,1]) for (let i=0;i<3;i++)
    box(plaza,.62-i*.13,.017,.108,bronze(),s*(.58-.065*i),.046,i*.2-.2);
  box(plaza,.47,.014,.47,enamel(),0,.049,0,Math.PI/4);
  box(plaza,.29,.014,.29,bronze(),0,.061,0,Math.PI/4);
  plaza.scale.y=.44;
  plaza.position.y=.009;
  root.add(batch.bake(plaza));
}
