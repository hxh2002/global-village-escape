import * as THREE from 'three';
import { rooms, stairs, inside } from './Levels';
import { mat } from '../art/Mat';
import { BLOCKS, LAMPS, ROADS } from './MapData';

/** Curbside reed beds, flowering stems and swept leaves. All coordinates are
 * fixed when the map is built. UV.y pins the roots and the fallen leaves. */
export function roadside() {
  let seed = 281;
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  const vertices: number[] = [], colors: number[] = [], uv: number[] = [], indices: number[] = [];
  const pigment = new THREE.Color();
  const green = [0x35a387, 0x77ac6e, 0x25766f, 0xa4b55b, 0x377b84];
  const gold = [0xcb8531, 0xbb5223, 0xedd074, 0xe77a2e, 0x943126];

  function dab(x: number,y: number,z: number,angle: number,w: number,length: number,h: number,tint: number,root: number,flutter: number) {
    if(rooms.some(r=>inside(r,x,z,.06))||stairs.some(r=>inside(r,x,z,.06)))return;
    const nx=Math.sin(angle), nz=Math.cos(angle);
    const i=vertices.length/3, dx=nx*length,dz=nz*length;
    vertices.push(x,y,z, x+dx*.46+w*nz,y+h*.66,z+dz*.46-w*nx,
      x+dx,y+h,z+dz, x+dx*.53-w*nz,y+h*.61,z+dz*.53+w*nx);
    pigment.setHex(tint);
    const {r,g,b}=pigment;
    colors.push(r*root,g*root,b*root, r*.6,g*.67,b*.59, r*1.35,g*1.25,b, r*.81,g*.8,b*.7);
    uv.push(0,1,0,1-flutter*.4,1,1-flutter,1,1-flutter*.38);
    indices.push(i,i+1,i+2,i,i+2,i+3);
  }

  function tuft(x: number,z: number,scale: number) {
    if (ROADS.some(r => x>r.x0 && x<r.x1 && z>r.z0 && z<r.z1)) return;
    const c=green[Math.floor(rand()*green.length)];
    for(let j=0;j<9;j++) {
      const a=j*2.4+rand()*.62;
      const reach=(.08+rand()*.25)*scale;
      dab(x+.08*Math.sin(a),.006,z+.08*Math.cos(a),a,(.024+rand()*.04)*scale,
        reach, (.15+rand()*.25)*scale-reach*.42, c,.12,1);
    }
    if(rand()<.24) {
      const y=scale*(.24+rand()*.2);
      dab(x,.003,z,0,.016,.05,y,0x92a35a,.14,.5);
      for(let j=0;j<4;j++)dab(x,y,z+.05,j*1.57,.044,.094,.039,0xffcc66,.66,.5);
    }
  }

  function drift(x:number,z:number,angle:number,count:number) {
    for (let i=0;i<count;i++) {
      const t=rand()-.5, u=(rand()-.5)*(.85-Math.abs(t));
      dab(x+t*Math.cos(angle)*2-u*Math.sin(angle),.024+rand()*.007,
        z+t*Math.sin(angle)*2+u*Math.cos(angle),rand()*6.28,.038+rand()*.055,.109+rand()*.16,
        .013+rand()*.024,gold[Math.floor(rand()*gold.length)],.56,0);
    }
  }
  for(const b of BLOCKS) {
    if(b.h<1.2||b.kind==='partition'||b.kind==='wagon')continue;
    for(let i=0;i<10;i++) {
      const x=i<5?b.x0-.19:b.x1+.19;
      tuft(x+rand()*.18-.09,b.z0+rand()*(b.z1-b.z0),.66+rand()*.7);
    }
    if (b.kind==='house' || b.kind==='warehouse') {
      drift(b.x0+.35,b.z1+.48,.04,12);
      for(let i=0;i<6;i++)tuft((i<3?b.x0:b.x1)+rand()*.5-.25,b.z1+.15+rand()*.25,1);
    }
  }
  for(const l of LAMPS)drift(l.x,l.z+.23,rand()*3,16);
  for (let i=0;i<99;i++) {
    const v=rand()*51-25, s=rand()>.5?1:-1;
    const x=i%2?s*2.38:v, z=i%2?v:s*2.38;
    drift(x,z,i%2?1.57:0,4+rand()*8);
    for(let k=0;k<4;k++)tuft(x+(i%2?s*.56:rand()-.5),z+(i%2?rand()-.5:s*.56),.45+rand()*.5);
  }
  for(const [x,z] of [[-7,8],[-9.75,10],[-23,-7],[21,16],[13,9],[-17,23],[-19,11.4],[15,-8.7]]) {
    for(let j=0;j<22;j++)tuft(x+(rand()-.5)*3,z+(rand()-.5)*1.4,.65+rand()*.9);
    drift(x,z-.35,rand(),19);
  }
  for(let i=0;i<85;i++){
    const x=i*.68-28.5;
    for(let k=0;k<4;k++)tuft(x+rand()*.72,28.7+rand()*1.02,.42+rand()*1.08);
    if(i%4===0)drift(x,28.45,.16,20);
  }
  for(const [x,z] of [[-8,24],[-3.3,21.4],[-2.97,23.68],[3.4,26.2],[7.4,21.5],[8,14.8],[13,14.3],[-12,-5.3],[-6,5]]){
    for(let i=0;i<16;i++)tuft(x+rand()*1.6-.8,z+rand()-.5,.77+rand()*.75);
    drift(x,z+.8,rand()*2,22);
  }
  const geo=new THREE.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.computeVertexNormals();
  const m=mat('bank',{ vertexColors:true, ao:.13, aoH:.35, rim:.08, side:THREE.DoubleSide,
    rough:.82, translucent:.8, sway:{amp:.042,by:'uvy',freq:2.55,worldPhase:true} });
  const mesh=new THREE.Mesh(geo,m);
  mesh.name='curbside-gouache';
  mesh.receiveShadow=true;
  return mesh;
}
