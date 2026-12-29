import { landmark, type Foundry } from './Landmarks';
import * as THREE from 'three';
import { MP, glow } from '../art/Mat';
import { box, cyl } from './StationCraft';
import { partitions, stairs, rooms, registry, substation, type Rect } from './Levels';

// Props that impede movement belong to a partition. Smaller objects stay on
// the shelving, outside the route, or under the handrails.
export function interiors(
  add:(g:THREE.Group, footprint?:Rect, top?:number, roof?:boolean, group?:object)=>void,
  light:(e:{id:string;x:number;y:number;z:number;color:number;intensity:number;distance:number})=>unknown,
  foundry?: Foundry
){
  const steel=MP.iron(), timber=MP.woodDark(), teal=MP.color(0x246568), brass=MP.color(0xefaa53,.38,.42);
  const paper=MP.color(0xf9dda1), vermilion=MP.color(0xa23727), enamel=MP.color(0x163a42);
  const glass=glow(0xffbf64,1.75), guide=glow(0x85f2db,1.44);
  for(const r of rooms){
    const {x0,x1,z0,z1,level:y}=r, width=x1-x0,depth=z1-z0,x=(x0+x1)/2,z=(z0+z1)/2;
    const pump=r===substation, east=r===registry;
    const floor=new THREE.Group(), roof=new THREE.Group();
    const back=z1-r.balcony;
    // Slab, west utility cover and a clerestory over the two archives.
    box(floor,width,.24,depth,pump?MP.panel(4,4):MP.plank(4,5),x,y-.098,z);
    if(east){
      box(floor,width,2.83,depth,MP.brick(4,3),x,1.415,z);
      for(let i=0;i<3;i++){
        const wx=x+3.6-i*2.25;
        box(floor,1.5,1.52,.16,teal,wx,1.46,z1+.02);
        for(let s=-1;s<=1;s++)box(floor,.38,1.23,.07,i===1?glass:MP.coal(),wx+.43*s,1.51,z1+.1);
        box(floor,1.86,.12,.34,brass,wx,.72,z1+.06);
      }
    }
    for(let i=0;i<depth;i++){
      box(floor,width-.12,.01,.033,steel,x,y+.024,z0+i+.1);
      for(const side of [-1,1])box(floor,.045,.013,.79,brass,x+side*(width/2-.77),y+.026,z0+i+.58);
    }
    for(const [dx,dz] of [[r.north,z0+1],[r.south,z1-1]]){
      for(const s of [-1,1])box(floor,.66,.022,.09,guide,dx+s*.28,y+.036,dz,s*.54);
    }
    // Floor markings stay below the player's feet. Each one leads to a
    // different landmark when the camera peels back the roof.
    if(east){
      // Runner, brass stair rods and maple leaves blown onto the balcony.
      box(floor,2.36,.016,3.65,vermilion,31.43,y+.045,13.36);
      for(const side of [-1,1]){
        for(const offset of [.93,1.08])box(floor,.041,.01,3.65,brass,31.43+offset*side,y+.06,13.36);
        box(floor,2.38,.018,.042,brass,31.43,y+.06,13.36+1.8*side);
      }
      for(let j=0;j<19;j++){
        const lx=27.15+(j*3.078)%7.8,lz=16.8+.47*Math.cos(j*4.17);
        for(const a of [-.67,0,.67])box(floor,.067,.008,.142,j%3?vermilion:brass,lx,y+.041+.002*a,lz,a+j*1.07);
      }
    }else if(pump){
      for(const side of [-1,1]){
        const px=x+side*3.54;
        for(let j=0;j<18;j++)box(floor,.38,.016,.12,j%2?brass:steel,px,y+.048,z0+1+j*.41,-.36);
      }
      // A pumping line reappears on either side of the valve block.
      for(const side of [-1,1]){
        const px=x+side*2.55;
        for(const zoff of [-.23,.23]){
          cyl(floor,.116,.116,3.14,10,teal,px,y+.014,z+zoff).rotation.z=Math.PI/2;
          for(const dx of [-1.44,0,1.44])cyl(floor,.147,.147,.084,10,brass,px+dx,y+.014,z+zoff).rotation.z=Math.PI/2;
        }
      }
    }else{
      for(const side of [-1,1]){
        const px=-4.48+.86*side;
        for(let j=0;j<9;j++)box(floor,.089,.017,.48,brass,px,y+.046,z1-.75-j*.74);
      }
    }
    const ceiling=y+3.28;
    if(foundry)landmark(r,roof,floor,foundry);
    else {
      box(roof,width+.18,.22,back-z0+.18,pump?MP.panel(3,4):MP.tin(4,3),x,ceiling,(z0+back)/2);
      for(let i=0;i<=width;i++)box(roof,.08,.1,back-z0+.24,teal,x0+i,ceiling+.12,(z0+back)/2);
      for(const side of [-1,1]){
        box(roof,width+.35,.23,.22,timber,x,ceiling,side>0?back:z0);
        box(roof,width+.38,.05,.25,brass,x,ceiling+.036,side>0?back:z0);
      }
      box(roof,width*.66,.43,1.58,teal,x,ceiling+.27,z-.9);
      for(let i=-2;i<=2;i++)box(roof,width*.107,.07,1.18,pump?steel:glass,x+i*width*.122,ceiling+.52,z-.9);
    }
    add(roof,{x0,x1,z0,z1:back},ceiling+.55,true,r);
    // The envelope dissolves as a unit. Keep floor markings, rails and furniture independent.
    for(const p of partitions.filter(p=>p.room===r && p.style!=='stair')){
      const w=p.x1-p.x0,d=p.z1-p.z0,u=(p.x0+p.x1)/2,v=(p.z0+p.z1)/2;
      const wall=new THREE.Group();
      box(floor,w,.25,d,steel,u,y+.14,v);
      if(p.style==='balustrade'){
        for(const h of [.43,1.04])box(wall,w<d?.09:w,.084,w<d?d:.09,h===.43?teal:brass,u,y+h,v);
        const bars=Math.ceil(Math.max(w,d)/.38);
        for(let i=0;i<=bars;i++)box(wall,.05,.83,.05,teal,w>d?p.x0+w*i/bars:u,y+.65,d>w?p.z0+d*i/bars:v);
      }else if(p.style==='shelf'){
        box(wall,w,1.34,d,timber,u,y+.7,v);
        if(pump){
          for(const dx of [-.6,0,.6]){
            cyl(wall,.257,.27,1.55,10,teal,u+dx,y+.87,v);
            for(const h of [.5,1.51])cyl(wall,.28,.28,.071,10,brass,u+dx,y+h,v);
          }
          for(const dx of [-.62,.62]){
            const valve=new THREE.Mesh(new THREE.TorusGeometry(.23,.033,6,16),vermilion);
            valve.position.set(u+dx,y+1.78,v);valve.rotation.x=Math.PI/2;wall.add(valve);
            for(let i=0;i<3;i++)box(wall,.43,.044,.04,vermilion,u+dx,y+1.78,v,i*Math.PI/3);
            cyl(wall,.077,.077,.24,8,brass,u+dx,y+1.72,v);
          }
        }else if(east){
          for(let k=0;k<4;k++){
            box(wall,w+.04,.21,d+.028,k%2?teal:enamel,u,y+.4+.26*k,v);
            box(wall,.31,.098,.049,paper,u,y+.4+.26*k,v+d/2+.02);
            box(wall,.24,.03,.094,brass,u,y+.35+.26*k,v+d/2+.05);
          }
          for(let i=0;i<12;i++)box(wall,w/13,.22+.03*(i%4),d*.86,
            [teal,vermilion,brass,timber][i%4],p.x0+w*(i+.5)/12,y+1.47,v);
        }else{
          for(const side of [-1,1]){
            const dx=u+side*.48;
            box(wall,.94,.68,.93,MP.crate(),dx,y+1.696,v);
            for(const off of [-.28,.28])box(wall,.061,.714,.951,steel,dx+off,y+1.7,v);
            box(wall,.32,.18,.025,paper,dx,y+1.79,v+.477);
            box(wall,.25,.038,.038,vermilion,dx,y+1.79,v+.48);
          }
        }
      }else{
        box(wall,w,2.98,d,pump?MP.brick(3,2):MP.plaster(2,2),u,y+1.75,v);
        for(const h of [.49,2.94])box(wall,w+.05,.16,d+.052,teal,u,y+h,v);
        box(wall,w+.058,.04,d+.06,brass,u,y+.61,v);
        if(w>1.6){
          const count=Math.floor(w/1.45);
          for(let i=0;i<count;i++){
            const cx=p.x0+(i+.5)*w/count;
            box(wall,1.19,1.48,d+.08,timber,cx,y+1.75,v);
            for(const sign of [-1,1])box(wall,.45,1.22,d+.095,pump?guide:glass,cx+sign*.26,y+1.75,v);
            box(wall,1.25,.065,d+.11,teal,cx,y+1.89,v);
          }
        }else if(d>2){
          for(let i=0;i<3;i++)box(wall,w+.12,.085,d-.15,i===2?brass:steel,u,y+2.06+i*.19,v);
          for(let i=1;i<d;i+=2)box(wall,w+.18,.64,.08,steel,u,y+2.23,p.z0+i);
        }
        if(w<d&&d>3){
          const face=u+(u<x?1:-1)*.29;
          for(let i=0;i<Math.floor(d/1.8);i++){
            const q=p.z0+i*1.8+1;
            if(pump){
              box(wall,.13,.88,1.18,enamel,face,y+1.41,q);
              for(const dz of [-.32,0,.32])box(wall,.15,.47,.089,guide,face,y+1.46,q+dz);
            }else if(east){
              box(wall,.112,1.74,1.52,timber,face,y+1.47,q);
              for(let j=0;j<3;j++)for(let n=0;n<10;n++)
                box(wall,.22,.34+.052*((n+j)%3),.117,[teal,brass,vermilion,paper,enamel][(n+2*j)%5],
                  face,y+.94+j*.53,q-.615+n*.137);
            }else{
              box(wall,.19,1.3,1.34,timber,face,y+1.43,q);
              box(wall,.24,.67,.5,paper,face,y+1.51,q-.18);
              box(wall,.27,.096,.32,vermilion,face,y+1.72,q-.18);
              box(wall,.23,.057,1.42,glass,face,y+2.1,q);
            }
          }
        }
      }
      if(pump&&p.style==='wall'){
        // The roof and exterior cladding dissolve together, but the inside
        // of the excavated shaft is always present. One-sided brick liners
        // face into the room, so the near wall cannot occlude the player.
        const axis=w<d, length=axis?d:w;
        const sign=Math.sign(axis?x-u:z-v);
        const yaw=axis?sign*Math.PI/2:sign===1?0:Math.PI;
        const face=(width:number,height:number,i:number,j:number,offset:number,mat:THREE.Material)=>{
          const panel=new THREE.Mesh(new THREE.PlaneGeometry(width,height),mat);
          panel.rotation.y=yaw;
          const line=(axis?w:d)/2+.006+offset;
          panel.position.set(u+i*Math.cos(yaw)+line*Math.sin(yaw),y+j,v-i*Math.sin(yaw)+line*Math.cos(yaw));
          floor.add(panel);
        };
        face(length,2.98,0,1.50,0,MP.brick(Math.ceil(length/2),2));
        for(const h of [.36,2.56,2.87]){
          face(length,.112,0,h,.006,teal);
          face(length,.022,0,h+.039,.011,brass);
        }
        const count=Math.max(1,Math.round(length/1.67));
        for(let i=0;i<count;i++){
          const t=(i+.5)*length/count-length/2;
          face(.088,2.84,t,1.51,.016,steel);
          face(.014,2.84,t-.026,1.51,.019,teal);
          for(const h of [.54,2.34]){
            face(.23,.13,t,h,.021,enamel);
            for(const dir of [-1,1])face(.038,.038,t+dir*.078,h,.026,brass);
          }
          if(i%2===0){
            face(.48,.49,t,1.83,.031,enamel);
            for(const dir of [-1,0,1])face(.066,.284,t+dir*.118,1.83,.036,guide);
          }
        }
      }
      add(wall,p,ceiling,false,p.style==='wall'?r:undefined);
    }
    for(const side of [-1,1]){
      const lx=x+side*width*.32,lz=z-side*1.2-(east?1:0);
      light({id:r.name+side,x:lx,y:y+2.35,z:lz,color:pump?0x68eeca:0xffac51,intensity:pump?5.7:1.8,distance:7});
    }
    add(floor);
  }
  for(const a of stairs){
    const g=new THREE.Group(),x=a.x0+1.5,dy=a.room.level;
    for(let i=0;i<18;i++){
      const z=a.lip+a.sign*(i+.5)/3,y=dy*(1-(i+.5)/18);
      box(g,2.87,.23,.334,dy>0?MP.plank():MP.concrete(),x,y-.1,z);
      box(g,2.28,.026,.049,i%3===0?guide:brass,x,y+.024,z+a.sign*.134);
      for(const s of [-1,1]){
        const xx=x+s*1.28;
        const h=Math.abs(y)+.17;
        box(g,.32,h,.335,MP.brick(),xx,y/2,z);
        if(i%3===0 || i===17)box(g,.07,.98,.076,teal,xx,y+.49,z);
      }
    }
    for(const s of [-1,1]){
      const xx=x+s*1.28,z=a.lip+a.sign*3;
      box(g,.104,.09,Math.hypot(6,dy),brass,xx,dy*.5+.98,z).rotation.x=Math.atan(dy*a.sign/6);
      box(g,.19,.22,.19,glass,xx,1.09,a.lip+a.sign*5.85);
    }
    add(g);
  }
}
