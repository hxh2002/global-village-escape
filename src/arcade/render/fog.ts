import {castVision,CELL,N} from '../../core/VisibilityGrid'
import {viewRange} from '../../core/Sight'
import type {Unit} from '../../core/GameLogic'
import {WORLD} from '../../world/MapData'
import {elevation,rooms,stairs} from '../../world/Levels'
import {type Ctx,layer,viewport} from './pixel'
import {basis} from './projection'
import {waterLevel} from '../surface'

const grid=(v:number)=>Math.floor((v-WORLD.min)/CELL)
type Observer=Pick<Unit,'x'|'z'|'role'|'id'>

// Memory belongs to this match, never to the camera, and never makes
// an opponent visible. The old shader's two channels become three inks.
export class SightField{
  private rays=new Uint8Array(N*N)
  readonly cells=new Uint8Array(N*N)
  private x=Infinity
  private z=Infinity
  private who=''
  private elapsed=1
  update(dt:number,eye:Observer){
    this.elapsed+=dt
    if(this.who===eye.id&&((dt>0&&this.elapsed<1/30)||(this.x===eye.x&&this.z===eye.z)))return
    this.who=eye.id;this.x=eye.x;this.z=eye.z;this.elapsed=0
    const current=this.rays,field=this.cells
    castVision(current,eye.x,eye.z,viewRange[eye.role])
    for(let i=0;i<field.length;i++){
      // Fill isolated raster gaps between rays, never extend a silhouette.
      const lit=current[i]||current[i-1]&&current[i+1]&&current[i-N]&&current[i+N]
      field[i]=lit?2:field[i]?1:0
    }
  }
  at(x:number,z:number){
    const i=grid(x),j=grid(z)
    return i<0||j<0||i>=N||j>=N?0:this.cells[i+j*N]
  }
}

export class Fog{
  readonly field=new SightField()
  private ctx=layer(1,1)
  private mask=this.ctx.createImageData(1,1)
  private pixels=new Uint32Array(this.mask.data.buffer)
  private floor=new Int32Array(N*N)
  private angle=Infinity
  // B1 supplies real depth. Remap the raised room and each half-metre
  // tread of its painted stairs once per camera angle.
  private floors(ax:number,az:number){
    this.floor.fill(0)
    const lift=(x0:number,z0:number,x1:number,z1:number,y:number)=>{
      const dx=Math.round(12*y*ax),dz=Math.round(12*y*az)
      const delta=dx+dz*N
      for(let j=grid(z0)-dz;j<grid(z1)-dz;j++){
        this.floor.fill(delta,j*N+grid(x0)-dx,j*N+grid(x1)-dx)
      }
    }
    for(const r of rooms)if(r.level>0)lift(r.x0,r.z0,r.x1,r.z1,r.level)
    for(const a of stairs)if(a.room.level>0)for(let z=a.z0;z<a.z1;z+=.5)
      lift(a.x0,z,a.x1,z+.5,elevation(a.x0+1,z+.25))
    this.angle=basis.angle
  }
  draw(c:Ctx,depth:Float32Array,ox:number,oy:number){
    const {width:w,height:h}=viewport(c)
    if(w!==this.mask.width||h!==this.mask.height){
      this.ctx=layer(w,h)
      this.mask=this.ctx.createImageData(w,h)
      this.pixels=new Uint32Array(this.mask.data.buffer)
    }
    const {xx,xz,yx,yz}=basis,det=(xx*yz-xz*yx)*CELL
    const ux=yz/det,uz=-yx/det,vx=-xz/det,vz=xx/det
    if(this.angle!==basis.angle)this.floors(vx,vz)
    const pixels=this.pixels,field=this.field.cells,floor=this.floor
    // Screen Y = projected ground - height, depth = ground + height.
    // Recover each visible surface instead of painting ground fog over roofs.
    const origin=-WORLD.min/CELL,bank=-12*waterLevel*Math.max(0,vz)
    for(let j=0,n=0;j<h;j++){
      const v=j+.5-oy
      for(let i=0;i<w;i++,n++){
        const u=i+.5-ox,d=depth[n],flat=d< -1e5,g=flat?v:(v+d)*.5
        const x=Math.floor(origin+u*ux+g*vx),z=Math.floor(origin+u*uz+g*vz),at=z*N+x
        // The non-playable river continues past the square sight atlas.
        // Give it atmospheric distance without revealing any land cells.
        const river=(u*uz+g*vz-(flat?bank:0))*CELL-WORLD.south
        if(river>0){
          pixels[n]=0x49291d|Math.min(138,Math.max(0,Math.floor((river-5)*6)))<<24
          continue
        }
        const level=x<0||x>=N||z<0||z>=N?0:field[flat?at+floor[at]:at]
        pixels[n]=level===2?0:level===1?0x65271109:0xa4251009
      }
    }
    this.ctx.putImageData(this.mask,0,0)
    c.drawImage(this.ctx.canvas,-ox,-oy)
  }
}
