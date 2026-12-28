/** Cross section of the station. Each footprint has a single traversable
 * surface. Two open stairs on opposite ends make a continuous chase loop. */
export interface Rect {x0:number; x1:number; z0:number; z1:number}
export interface Room extends Rect {
  name:string; level:number; north:number; south:number; balcony:number;
}
export const substation:Room={name:'西泵房',x0:-37,x1:-27,z0:9,z1:18,level:-3,north:-30,south:-34,balcony:0};
export const registry:Room={name:'东楼',x0:26,x1:36,z0:10,z1:18,level:3,north:33,south:28.5,balcony:3};
export const depot:Room={name:'乙仓',x0:-9,x1:-2,z0:-15,z1:-6,level:0,north:-6.5,south:-4.5,balcony:0};
export const rooms=[registry,substation,depot];
export const inside=(b:Rect,x:number,z:number,pad=0)=>
  x>=b.x0-pad&&x<=b.x1+pad&&z>=b.z0-pad&&z<=b.z1+pad;
// The offline WebView baseline predates Array.flatMap.
function stairPair(r:Room){
  return [-1,1].map(sign=>{
    const x=sign<0?r.north:r.south, lip=sign<0?r.z0:r.z1;
    return {x0:x-1.5,x1:x+1.5,z0:lip+(sign<0?-6:0),z1:lip+(sign>0?6:0),sign,lip,room:r};
  })
}
export const stairs=stairPair(registry).concat(stairPair(substation));
export function elevation(x:number,z:number){
  for(const r of rooms)if(inside(r,x,z))return r.level;
  for(const a of stairs)if(inside(a,x,z))return a.room.level*(1-Math.abs(z-a.lip)/6);
  return 0;
}
export function place(x:number,z:number){
  for(const r of rooms)if(inside(r,x,z)){
    if(r===registry)return z>r.z1-r.balcony?'2F 阳台':'2F 档案室';
    return r===depot?'1F 乙仓':'B1 泵房';
  }
  for(const a of stairs)if(inside(a,x,z))return a.room===registry?'东楼梯':'泵房梯';
  if(z<=-19)return '北货场';
  if(z>20)return '南街';
  return x>5?'东街':x<-5?'西街':'钟楼街';
}
export const partitions: (Rect & {room:Room; style:'wall'|'balustrade'|'shelf'|'stair'})[]=[];
for(const room of rooms){
  const {x0,x1,z0,z1,north,south,balcony}=room;
  const end=z1-balcony;
  const wall=(x0:number,z0:number,x1:number,z1:number,style:typeof partitions[number]['style']='wall')=>
    partitions.push({room,x0,z0,x1,z1,style});
  wall(x0,z0,x0+.5,end);wall(x1-.5,z0,x1,end);
  wall(x0+.5,z0,north-1.5,z0+.5);wall(north+1.5,z0,x1-.5,z0+.5);
  if(balcony){
    wall(x0+.5,end-.5,30,end);wall(33,end-.5,x1-.5,end);
    wall(x0,end,x0+.5,z1,'balustrade');wall(x1-.5,end,x1,end+3,'balustrade');
    wall(x0+.5,z1-.5,south-1.5,z1,'balustrade');wall(south+1.5,z1-.5,x1-.5,z1,'balustrade');
    wall(28,12,29,13.5,'shelf');
  }else{
    wall(x0+.5,z1-.5,south-1.5,z1);wall(south+1.5,z1-.5,x1-.5,z1);
    if(room===depot)wall(-8,-11,-6,-10,'shelf');
    else wall(-33,13,-31,14,'shelf');
  }
  for(const s of stairs)if(s.room===room){
    wall(s.x0,s.z0,s.x0+.5,s.z1,'stair');
    wall(s.x1-.5,s.z0,s.x1,s.z1,'stair');
  }
}
