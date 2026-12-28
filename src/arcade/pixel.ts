export type Ctx = CanvasRenderingContext2D
// World pixels remain chunky. The display buffer includes a second sample
// per axis for moving silhouettes, subpixel scrolling and fine particles.
export const detail=2
export const viewport=(c:Ctx)=>({width:c.canvas.width/detail,height:c.canvas.height/detail})
export const footMargin=12
export function drawCast(c:Ctx,img:HTMLCanvasElement,x:number,y:number,k:number){
  const w=Math.round(img.width*k),h=Math.round(img.height*k)
  const u=Math.round(x*detail-w/2),v=Math.round(y*detail-h+footMargin*k)
  c.imageSmoothingEnabled=false
  c.drawImage(img,u/detail,v/detail,w/detail,h/detail)
}
export const ink='#070e2a',white='#fffbe0',gold='#ffd743',mint='#58f7d9'
export function layer(w:number,h:number){
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  const g=c.getContext('2d')!
  g.imageSmoothingEnabled=false
  return g
}
export function rect(c:Ctx,x:number,y:number,w:number,h:number,col:string){
  c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))
}
export function line(c:Ctx,x:number,y:number,u:number,v:number,col:string,size=1){
  const n=Math.max(1,Math.ceil(Math.max(Math.abs(x-u),Math.abs(y-v))))
  for(let i=0;i<=n;i++)rect(c,x+(u-x)*i/n,y+(v-y)*i/n,size,size,col)
}
export function oval(c:Ctx,x:number,y:number,w:number,h:number,col:string){
  for(let i=-h;i<=h;i++){
    const r=Math.floor(w*Math.sqrt(1-i*i/((h+.22)*(h+.22))))
    rect(c,x-r,y+i,2*r+1,1,col)
  }
}
export function star(c:Ctx,x:number,y:number,col:string,s=2){
  rect(c,x-s,y,s*2+1,1,col);rect(c,x,y-s,1,2*s+1,col)
  if(s>=3)rect(c,x-1,y-1,3,3,col)
  rect(c,x,y,1,1,white)
}
// One flat, stepped light footprint. Scale the same pixel mask for street
// lamps, ability markers and the moon, without interpolating its boundary.
const spots=new Map<string,HTMLCanvasElement>()
export function halo(c:Ctx,x:number,y:number,r:number,color:string,ry=r){
  let spot=spots.get(color)
  if(!spot){
    const g=layer(41,41)
    oval(g,20,20,20,20,color)
    spot=g.canvas
    if(spots.size>=64)spots.delete(spots.keys().next().value!)
    spots.set(color,spot)
  }
  const alpha=c.globalAlpha
  c.globalAlpha=alpha*.40
  const w=Math.round(r*.76),h=Math.round(ry*.76)
  c.drawImage(spot,Math.round(x)-w,Math.round(y)-h,2*w+1,2*h+1)
  c.globalAlpha=alpha
}
export function paint(c:Ctx,image:HTMLCanvasElement,x:number,y:number,k=1){
  c.drawImage(image,Math.round(x),Math.round(y),Math.round(image.width*k),Math.round(image.height*k))
}
// Compose the key line behind the sprite, so each moving limb shares a silhouette.
export function outline(c:Ctx,stroke=ink){
  const {width:w,height:h}=c.canvas
  const mask=layer(w,h)
  paint(mask,c.canvas,0,0)
  mask.globalCompositeOperation='source-in'
  rect(mask,0,0,w,h,stroke)
  c.save();c.globalCompositeOperation='destination-over'
  for(const [x,y] of [[1,0],[-1,0],[0,-1],[0,1]])paint(c,mask.canvas,x,y)
  c.restore()
  return c.canvas
}
export function label(c:Ctx,x:number,y:number,str:string,color=white,size=12){
  c.font=size+'px Rail, sans-serif';c.textAlign='center';c.textBaseline='middle'
  c.lineWidth=3;c.strokeStyle=ink;c.strokeText(str,Math.round(x),Math.round(y))
  c.fillStyle=color;c.fillText(str,Math.round(x),Math.round(y))
}

// Hand-lettered 19 x 19 grid. The shear and extrusion stay on the same pixel grid.
export function wordmark(){
  const c=layer(126,27)
  const g=layer(114,19)
  const b=(x:number,y:number,w:number,h:number)=>rect(g,x,y,w,h,white)
  const p=(x:number,y:number,X:number,Y:number,w=2)=>line(g,x,y,X,Y,white,w)
  // 逃
  p(0,0,2,2,3);b(0,7,5,3);b(2,9,3,6);p(3,14,0,16,3);p(4,14,7,16,3);b(8,16,11,3)
  b(9,0,3,10);p(9,9,6,13,3);p(5,2,6,5);p(5,9,8,7)
  b(13,0,3,14);b(14,12,5,3);p(16,4,17,2);p(16,7,17,9)
  // 离
  g.translate(21,0);b(7,0,5,2);b(0,2,19,2);b(1,5,3,5);b(15,5,3,5);b(1,9,17,2)
  p(5,5,11,7);p(5,7,11,5);b(7,10,3,3);b(0,12,19,2);b(0,13,3,6);b(16,13,3,6)
  p(7,13,5,16);b(5,16,8,2);p(11,14,12,16);b(14,17,3,2)
  // 地
  g.translate(21,0);b(2,1,3,14);b(0,5,6,3);p(0,15,4,13,3)
  b(7,2,3,16);b(11,0,3,15);b(16,3,3,10);p(6,7,16,3,3);b(14,11,4,2);b(8,16,11,3);b(16,14,3,4)
  // 球
  g.translate(21,0);b(0,1,7,3);b(2,3,3,13);b(0,8,7,2);p(0,15,4,14,3)
  b(8,4,11,3);b(11,0,3,18);b(8,16,5,3);p(15,0,16,1);p(7,8,8,9);p(6,14,9,11)
  p(15,9,17,7);p(13,10,16,15,3)
  // 村
  g.translate(21,0);b(3,0,3,19);b(0,4,9,3);p(3,7,0,13);p(5,8,7,11)
  b(10,4,9,3);b(14,0,3,18);b(10,16,6,3);p(9,8,10,11,3)
  g.translate(21,0);b(1,0,7,8);b(2,8,5,5);b(2,14,5,5)
  const face=layer(126,27)
  for(let y=0;y<19;y++)face.drawImage(g.canvas,0,y,114,1,3+Math.floor((18-y)*.22),2+y,114,1)
  face.globalCompositeOperation='source-atop'
  for(let i=0;i<21;i++){
    rect(face,0,i,108,1,i<11?white:i===11?'#c1fff6':i<18?'#6dedee':'#36c9e8')
    rect(face,108,i,18,1,i<13?'#ffed5b':i<18?'#ffb324':'#ff6639')
  }
  const stamp=(col:string,dy:number,padding:number)=>{
    const stamp=layer(126,27);paint(stamp,face.canvas,0,0)
    stamp.globalCompositeOperation='source-in';rect(stamp,0,0,126,27,col)
    for(let j=-padding;j<=padding;j++)for(let i=-padding;i<=padding;i++)paint(c,stamp.canvas,i,dy+j)
  }
  stamp(ink,4,2);stamp(ink,0,2);stamp('#1e538c',3,0);stamp(ink,1,0)
  paint(c,face.canvas,0,0)
  return c.canvas
}
