import * as T from 'three';
import { box, brass, canvas, card, cherry, cyl, flat, grain, group, hoop, ink, orb, plane, rng, stroke } from './Workshop';
import maple from '../art/plates/maple.webp';
import { librarian } from './Librarian';
import { ease, type Cut, type Dawn } from './Direction';
import { telegram } from '../core/NightShift';

function binding(parent:T.Group) {
  const book=group(parent);
  book.visible=false;
  box(book,0x164952,.439,.013,.298,0,.008,0);
  for(const side of [-1,1]){
    const half=group(book);
    half.rotation.z=side*.067;
    box(half,0xe0b875,.209,.024,.277,.106*side,.027,0);
    const map=canvas(512,682,g=>{
      g.fillStyle='#f4dfae';g.fillRect(0,0,512,682);
      g.strokeStyle='#7c5d3c';g.strokeRect(27,27,458,628);
      g.fillStyle='#553d26';g.font='bold 31px "Songti SC",serif';g.textAlign='center';
      g.fillText(side<0?'铁路沿线植物图册':'第 三 十 七 页',256,79);
      g.fillRect(42,105,428,2);
      const rand=rng(93);
      for(let i=0;i<159;i++)g.fillRect(45+217*(i%2),127+Math.floor(i/2)*5.6,130+rand()*60,1.9);
      if(side<0){
        g.fillStyle='#f4dfae';g.fillRect(38,112,430,480);
        g.lineWidth=4;
        for(let k=0;k<3;k++){
          g.beginPath();g.moveTo(241,566);g.quadraticCurveTo(264,380,140+k*110,185+k*34);g.stroke();
          for(let i=0;i<10;i++){
            g.fillStyle=['#37533f','#a98333','#547252'][(i+k)%3];
            g.beginPath();g.ellipse(150+k*110+(i%2?19:-19)+i*(10-11*k),205+k*24+i*29,12,35,i%2?.78:-.78,0,7);g.fill();
          }
        }
      }else{
        g.lineWidth=7;g.strokeStyle='#8557275c';g.fillStyle='#a8793036';
        g.beginPath();g.ellipse(362,410,121,91,-.64,0,7);g.stroke();g.fill();
        g.font='bold 26px serif';
        g.fillStyle='#f4dfae';g.fillRect(45,119,407,143);
        g.fillStyle='#60442c';
        g.fillText('红 枫　·　槭 树 科',256,158);
        g.font='22px serif';
        g.fillText('秋深叶赤，翅果成对。',256,202);
        g.fillText('沿铁道向南，过桥即见。',256,237);
        g.fillStyle='#8c4526';g.font='bold 41px Georgia';g.fillText('37',256,618);
      }
      grain(g,512,682);
    });
    if(side<0){
      // Keep the procedural leaf study until the printed insert has arrived.
      const art=new Image();
      const release=()=>{art.onload=null;map.removeEventListener('dispose',release)};
      map.addEventListener('dispose',release);
      art.onload=()=>{
        const page=map.image.getContext('2d')!;
        page.drawImage(art,38,113,436,494);
        map.needsUpdate=true;
        release();
      };
      art.src=maple;
    }
    plane(half,new T.MeshLambertMaterial({map}),.207,.276,.106*side,.0394,0);
  }
  box(book,cherry,.014,.002,.321,-.019,.044,.018);
  return book;
}

function room(parent:T.Group,dawn:boolean){
  const wood=canvas(1024,512,g=>{
    const r=rng(207);
    g.fillStyle='#714132';g.fillRect(0,0,1024,512);
    for(let i=0;i<9200;i++){
      g.fillStyle=r()<.5?'#330f1a35':'#ea975f28';
      g.fillRect(r()*1024,r()*512,20+r()*160,.5+r()*2);
    }
    for(let i=0;i<6;i++){
      g.fillStyle='#281818';g.fillRect(0,i*94,1024,2);
      g.fillStyle='#b16f4d';g.fillRect(0,i*94+3,1024,1);
    }
  });
  plane(parent,new T.MeshLambertMaterial({map:wood}),2.6,1.24,0,0,.368).castShadow=false;
  const shelf=group(parent,0,0,-.98);
  box(shelf,0x171926,4,3,.1,0,.45,0);
  const next=rng(45);
  for(let i=-1;i<=4;i++){
    box(shelf,0x472429,3,.03,.25,0,i*.238,.09);
    for(let j=0;j<48;j++){
      const x=(j-24)*.056;
      if(x>.04&&x<.79)continue;
      const h=.148+next()*.053, z=.192+next()*.017;
      box(shelf,[0x3d3342,0x793d2c,0x243846,0xaa7944,0x42342b][j%5],.053,h,.08,x,.017+i*.238+h/2,z-.04);
      box(shelf,brass,.046,.006,.003,x,i*.238+.053,z);
    }
  }
  const window=group(shelf,.413,.47,.256);
  const outside=canvas(512,768,g=>{
    const sky=g.createLinearGradient(0,190,0,530);
    sky.addColorStop(0,dawn?'#63939e':'#192848');sky.addColorStop(.56,dawn?'#ffd698':'#579daa');sky.addColorStop(1,'#143047');
    g.fillStyle=sky;g.fillRect(0,0,512,768);
    for(let i=0;i<250;i++){
      const x=next()*512,y=next()*768;
      g.fillStyle=next()>.83?'#ffc977bb':'#295b6eaa';g.fillRect(x,403+next()*90,6,8);
      g.fillStyle='#cbe6e942';g.fillRect(x,y,1.4,next()*34);
    }
    grain(g,512,768);
  });
  plane(window,new T.MeshBasicMaterial({map:outside}),.81,1.64,0,0,0).rotation.x=0;
  for(let j=-2;j<=2;j++)box(window,ink,.025,1.6,.03,j*.193,0,.01);
  for(let j=-3;j<=3;j++)box(window,ink,.8,.026,.03,0,j*.287,.016);
  const lamp=group(parent,-.423,0,-.051);
  cyl(lamp,ink,.082,.026,0,.014,0,.101);
  cyl(lamp,brass,.055,.009,0,.032,0,.076);
  stroke(lamp,brass,.009,[[0,.032,0],[0,.284,0],[.018,.338,0],[.136,.365,0],[.145,.332,0]]);
  cyl(lamp,0x0c5146,.064,.092,.145,.295,0,.124);
  cyl(lamp,flat(0xffc458),.124,.006,.145,.249,0);
  orb(lamp,flat(0xffefb8),.041,.041,.041,.145,.235,0);
  // The aperture is below the brass lip. The shade stays opaque when
  // the camera tilts past it, including the shot over the desk.
  cyl(lamp,brass,.125,.007,.145,.25,0,.125);
  const bulb=new T.SpotLight(0xffb261,.205,1.43,1.16,.48,2);
  bulb.position.set(.145,.225,0);bulb.target.position.set(.145,0,0);
  lamp.add(bulb,bulb.target);
  const stack=group(parent,.447,0,.125);
  for(let i=0;i<5;i++){
    const book=group(stack,0,.041*i,0);book.rotation.y=i*.127-.34;
    box(book,[0x225455,0x612f28,0x4f292a][i%3],.25,.04,.184,0,.021,0);
    box(book,0xb79564,.248,.03,.184,.005,.021,.002);
    box(book,brass,.029,.041,.184,-.094,.021,.001);
  }
  const pen=group(parent,.257,.009,.108);
  cyl(pen,ink,.007,.17,0,0,0);cyl(pen,brass,.007,.027,0,.049,0);cyl(pen,brass,.001,.024,0,.091,0,.007);
  pen.rotation.set(-1.57,.37,.22);
  const pad=group(parent,-.294,.013,.156);pad.rotation.y=.32;
  box(pad,ink,.134,.023,.082);box(pad,brass,.131,.005,.079,0,.013,0);box(pad,0x8a121c,.12,.004,.068,0,.016,0);
}

function parcel(parent:T.Group){
  const bundle=group(parent,.32,.04,-.098);
  box(bundle,0xc17a36,.175,.066,.124);
  box(bundle,0xe6a350,.176,.031,.125,0,.014,0);
  for(const side of [-1,1])hoop(bundle,cherry,.022,.002,side*.017,.041,0).rotation.set(1.4,0,.6*side);
  for(const s of [-1,1]){
    stroke(bundle,0x92271b,.0018,[[0,.046,0],[s*.032,.039,.011],[s*.047,.038,.041]]);
    box(bundle,0xb56930,.043,.001,.044,s*.055,.0335,0,0,.75);
  }
  box(bundle,cherry,.004,.071,.131);box(bundle,cherry,.181,.069,.004);
  const label=canvas(112,192,g=>{
    g.fillStyle='#f1d89c';g.fillRect(0,0,112,192);g.font='bold 75px serif';g.fillStyle='#5c251c';
    g.fillText('饭',17,80);g.fillText('后',17,165);
  });
  plane(bundle,new T.MeshLambertMaterial({map:label}),.036,.086,.063,.036,0).rotation.z=.15;
  return bundle;
}

export function counter(root:T.Group,dawn?:Dawn){
  room(root,!!dawn);
  const book=binding(root),medicine=parcel(root);
  const lin=dawn?null:librarian(root,medicine);
  const opening=group(root);
  const request=card(opening,'借书证注销申请','周 三',['离村　10 月 17 日','刘建平　东镇培训','期限　至 11 月底']);
  request.position.x=-.097;
  const loan=card(opening,'借阅卡','周 五',['还书　10 月 19 日','本人　刘建平','经手　林秋'],'#125568','#f2ebcc');
  const close=group(root);
  const deliver=dawn?morning(close,dawn):null;
  const last=group(root);
  const entry=card(last,dawn?.returned?'借阅卡':'出发前留言','留 书',
    ['刘建平','家用电机维修','请留到周一']);
  const tab=group(opening);
  for(const side of [-1,1])box(tab,flat(0xffcd62),.008,.001,.05,side*.191,.004,-.014);
  return (cut:Cut,t:number,drag:number)=>{
    const start=cut==='book', portrait=cut==='portrait', proof=cut==='proof';
    const end=cut==='window', first=start||end;
    const receiving=cut==='parcel';
    opening.visible=!first&&!dawn&&!receiving;
    close.visible=cut==='delivery';last.visible=end;
    if(close.visible)deliver?.(t);
    const rise=ease(t/.86);
    book.visible=first;
    book.position.set(0,0,start?.21*(1-rise):0);book.rotation.y=start?-.09*rise:.04;
    medicine.visible=!start&&!dawn;
    lin?.(t,cut==='lift'?drag:cut==='align'||proof||receiving||portrait?1:0,portrait?1:0,opening.visible||receiving,receiving);
    const align=proof?1:cut==='align'?drag:0;
    loan.rotation.y=-.095*(1-align);
    loan.position.set(.103-.006*align,.001,.082*(1-align));
    tab.visible=cut==='align'&&(t>8||drag>0)||proof;
    entry.position.set(.06,.061,end?.23*(1-rise):0);entry.rotation.y=-.09;
  };
}

// Water has carried the ink into the fibres at the top of the docket.
function soakedSeal(g:CanvasRenderingContext2D){
  const random=rng(719);
  g.save();
  g.translate(412,185);g.rotate(-.3);
  const stain=g.createRadialGradient(16,-25,16,16,-25,151);
  stain.addColorStop(0,'#23578208');stain.addColorStop(.82,'#3351662b');
  stain.addColorStop(.9,'#2e4d6746');stain.addColorStop(1,'#37557000');
  g.fillStyle=stain;g.fillRect(-150,-190,310,360);
  g.strokeStyle='#135284a8';g.lineWidth=6;
  for(const r of [66,56]){g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.stroke()}
  g.fillStyle='#154776d1';g.font='bold 39px serif';g.fillText('临运',0,13);
  g.fillStyle='#1661a21d';
  for(let i=0;i<480;i++){
    const a=random()*Math.PI*2,r=61+(random()-.5)*22;
    const x=r*Math.cos(a),y=r*Math.sin(a);
    g.fillRect(x,y,1+random()*6,2+random()**3*33);
  }
  g.restore();
}

function morning(parent:T.Group,dawn:Dawn){
  const {id,original,count}=dawn;
  const wet=card(parent,'交接单',telegram.number,['随车　刘建平','南岸转运处',telegram.address],'#1e5268','#d9d4b2',soakedSeal);
  wet.visible=original;
  const wire=card(parent,id==='echo'?'电报抄件':'学校收报联',telegram.number,['南岸转运处',telegram.address,'转交　刘老师']);
  wire.visible=['home','wire','echo'].includes(id);
  const pocket=group(parent,.066,0,.204);
  box(pocket,0x1a3443,.251,.015,.189,0,.014,0);
  for(let i=0;i<18;i++)box(pocket,brass,.006,.002,.002,i*.013-.11,.022,.057-.124);
  pocket.visible=id==='wire';
  const notes=Array.from({length:2},(_,i)=>{
    const note=card(parent,'口述记录',i?'待 核':'昨 夜',['学校派工','随车那一班','需问值班员'],'#4d4339');
    note.visible=id==='witness'&&i<count;
    return note;
  });
  const tin=group(parent);
  tin.visible=id==='dark';
  cyl(tin,0x224844,.086,.112,0,.057,0);cyl(tin,brass,.087,.005,0,.109,0);
  cyl(tin,ink,.079,.005,0,.111,0);
  const list=card(parent,'寻人名单','周 日',['林秋、玛拉','陈守时、伊莱亚斯','站里等回话'],'#4d4339');
  list.visible=id==='dark';
  list.position.set(.08,.005,.1);
  tin.position.set(-.14,0,-.05);
  const lid=group(tin);cyl(lid,brass,.091,.014,0,0,0);cyl(lid,0x224844,.084,.008,0,.01,0);
  cyl(lid,brass,.029,.006,0,.015,0);
  const pencil=group(parent);pencil.visible=notes[0].visible||id==='echo'||id==='dark';
  cyl(pencil,0xcc642b,.006,.18,0,.09,0);cyl(pencil,ink,.005,.018,0,0,0,.0004);
  cyl(pencil,brass,.0064,.012,0,.167,0);
  return (t:number)=>{
    const slide=ease((t-.4)/2.1), press=ease((t-2.5)/1.15);
    wet.position.set(id==='paper'?0:-.096,.002,.26*(1-slide));wet.rotation.y=.26*(1-press)+.02;
    wire.position.set(id==='echo'?0:.066,.006,id==='echo'?.5*(1-ease((t-2)/1.35)):id==='wire'?.143*press:.45*(1-press));
    wire.rotation.y=-.16+.16*ease((t-4)/1.2);
    notes.forEach((n,i)=>{n.position.set(count===1?0:i?.097:-.097,.002,.326*(1-ease((t-i)/1.6)));n.rotation.y=i?.09:-.05});
    const copied=ease((t-(id==='echo'?4.35:3.1))/.82);
    const x=(id==='witness'&&count>1?-.09:0)+.046*Math.sin(t*5);
    pencil.position.set(x*(1-copied)-.083*copied,.011+.069*Math.sin(copied*Math.PI)-.004*copied,
      (.034+.007*Math.cos(t*17))*(1-copied)-.143*copied);
    pencil.rotation.set(0,-.07*copied,-.95-(Math.PI/2-.95)*copied);
    pencil.visible=notes[0].visible&&t>1.35||id==='echo'&&t>3.2||id==='dark';
    lid.position.set(.27*(1-press),.012+.113*press+.124*Math.sin(press*Math.PI),0);
  };
}
