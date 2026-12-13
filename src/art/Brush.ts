import * as THREE from 'three';

/** 可平铺的干刷与刮刀纹。R 记录明暗，G 记录积色，B 记录笔锋。
 * 一次生成，使用世界坐标和 mipmap 采样，运镜时纹理跟着物体走。 */
export function brushTexture(){
  const size=256, pixels=new Uint8Array(size*size*4);
  let seed=711;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<4200;i++){
    const x=rand()*size|0, y=rand()*size|0;
    const coarse=i<850;
    const w=coarse?7+rand()*15:2+rand()*8;
    const h=coarse?3+rand()*5:1+rand()*3;
    const ink=rand(), hue=rand(), slope=rand()*.8-.4;
    for(let v=0;v<h;v++){
      const length=w*(.6+rand()*.4);
      const offset=rand()*w*.3;
      const tint=Math.min(255,ink*215+rand()*30);
      for(let u=0;u<length;u++){
        const k=4*(((x+u+offset)&255)+size*((y+v+Math.floor(u*slope))&255));
        pixels[k]=tint;
        pixels[k+1]=255*hue;
        pixels[k+2]=v===0||u===0?180+75*rand():40*rand();
        pixels[k+3]=255;
      }
    }
  }
  const tex=new THREE.DataTexture(pixels,size,size);
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.generateMipmaps=true;
  tex.minFilter=THREE.LinearMipmapLinearFilter;
  tex.magFilter=THREE.NearestFilter;
  tex.needsUpdate=true;
  return tex;
}
