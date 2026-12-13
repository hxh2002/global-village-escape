import * as T from 'three';

// Each bank is a different cross-section of the same plume. The height field
// is quantised in local space; its stepped edges and the paint travel together.
export function steamBank(layer:number,coarse:boolean){
  const step=coarse?.16:.08;
  const vertices:number[]=[],inks:number[]=[],indices:number[]=[];
  const seed=layer*2.74;
  const lobes=[
    [0,.22,.65],[.04,1.1,.82],[.34,1.73,1.02],[1.26,2.35,1.48],[-.66,2.4,1.04],
    [2.15,3.78,1.9],[.11,3.55,1.45],[3.96,3.56,1.48],[5.02,4.36,.99],
    [2.54,5.37,1.02],[-1.54,2.83,.62],[-1.85,2.28,.46],[5.89,4.02,.52]
  ];
  const colors=[0x203955,0x508898,0xffbd68,0xfff0b9].map(c=>new T.Color(c));
  const w=Math.ceil(10/step),h=Math.ceil(7/step);
  const field=new Float32Array(w*h);
  const next=(x:number,y:number)=>(Math.sin(59*x+131*y+seed)*3819.12%1)*.026+Math.sin(8*x+1.7*Math.cos(6*y))*Math.sin(7*y+seed)*.039;
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const x=i*step-3,y=j*step;
    let height=-1;
    for(const [cx,cy,r] of lobes){
      const dx=(x-cx-.36*Math.sin(seed+cy*3))*.92;
      const dy=y-cy-.18*Math.cos(seed+cx);
      const d=r*r*(1-.16*layer)-dx*dx-dy*dy;
      if(d>0)height=Math.max(height,.45*Math.sqrt(d)+.19*r);
    }
    const ripples=next(x,y)+.038*Math.sin(x*5+Math.cos(y*3)+seed);
    if(height>0)field[i+w*j]=Math.max(0,Math.round((height+ripples)/step)*step);
  }
  function quad(x:number,y:number,z:number,dx:number,dy:number,dz:number,shade:number,light:number){
    const offset=vertices.length/3;
    if(!dz)vertices.push(x,y,z,x+dx,y,z,x+dx,y+dy,z,x,y+dy,z);
    else vertices.push(x,y,z,x+dx,y+dy,z,x+dx,y+dy,z+dz,x,y,z+dz);
    const c=colors[shade];
    for(let k=0;k<4;k++)inks.push(c.r*light,c.g*light,c.b*light);
    indices.push(offset,offset+1,offset+2,offset+2,offset+3,offset);
  }
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const k=i+w*j,depth=field[k];if(!depth)continue;
    const x=i*step-3,y=j*step;
    const left=field[k-1]||0,right=field[k+1]||0,top=field[k+w]||0,bottom=field[k-w]||0;
    const distance=coarse?2:4;
    const ridge=depth-((field[k-distance]||0)+(field[k+w*distance]||0))*.5,noise=next(x,y);
    const brightness=.31+.045*layer+.33*Math.cos(x*1.38+y*.94+depth*2.1+seed)+2.16*ridge+.2*noise;
    const shade=brightness<.18?0:brightness<.67?1:brightness<1.06?2:3;
    const light=(1.05+noise)*(1-.25*layer);
    quad(x,y,depth,step,step,0,shade,light);
    if(top<depth)quad(x,y+step,top,step,0,depth-top,shade,light*1.08);
    if(left<depth)quad(x,y,left,0,step,depth-left,shade,light);
    if(bottom<depth)quad(x,y,bottom,step,0,depth-bottom,Math.max(0,shade-1),light*.6);
    if(right<depth)quad(x+step,y,right,0,step,depth-right,Math.max(0,shade-1),light*.8);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(inks,3));geo.setIndex(indices);
  return geo;
}

export class Steam extends T.Group{
  private sheets:T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>[]=[];
  constructor(coarse=false){
    super();
    for(let i=0;i<3;i++){
      const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
      mat.userData.own=true;
      const cloud=new T.Mesh(steamBank(i,coarse),mat);
      this.sheets.push(cloud);this.add(cloud);
    }
    this.update(0,true);
  }
  update(seconds:number,power:boolean){
    for(let i=0;i<this.sheets.length;i++){
      const sheet=this.sheets[i], phase=.69*seconds+i*2;
      sheet.position.set(.21*Math.sin(phase)-.59*i,.19*Math.cos(phase)+.04*i,i*.91-1.82);
      sheet.scale.set(1+.045*Math.sin(phase),1+.046*Math.sin(phase+.7)-.096*i,1);
      sheet.rotation.z=-.042*Math.cos(phase);
      sheet.material.color.setRGB(power?1:.17,power?1:.28,power?1:.43);
    }
  }
}
