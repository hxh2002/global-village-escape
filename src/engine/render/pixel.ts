export type Ctx = CanvasRenderingContext2D
// World pixels remain chunky. The display buffer includes a second sample
// per axis for moving silhouettes, subpixel scrolling and fine particles.
export const detail=2
export const viewport=(c:Ctx)=>({width:c.canvas.width/detail,height:c.canvas.height/detail})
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
