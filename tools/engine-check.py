from pathlib import Path
from playwright.sync_api import sync_playwright
import os, subprocess

root = Path(__file__).resolve().parent.parent
os.chdir(root)
js = root / 'node_modules' / '.bin' / ('esbuild.cmd' if os.name == 'nt' else 'esbuild')
for filename, namespace, entry in [('depth','DEPTH','engine/index'),('sfx','SFX','arcade/audio/index'),
                                    ('street','STREET','arcade/render/reflections'),
                                    ('sky','SKY','arcade/render/sky'),('rain','RAIN','arcade/render/weather'),
                                    ('viaduct','WATER','arcade/render/viaduct')]:
    subprocess.run([str(js), 'src/'+entry+'.ts','--bundle','--global-name='+namespace,
                    '--outfile=.sim/'+filename+'.js'],check=True)

with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROME'))
 p=b.new_page()
 p.add_script_tag(path='.sim/depth.js')
 p.add_script_tag(path='.sim/sfx.js')
 p.add_script_tag(path='.sim/viaduct.js')
 p.add_script_tag(path='.sim/sky.js')
 p.add_script_tag(path='.sim/street.js')
 print(p.evaluate("""()=>{
   const c=DEPTH.layer(200,200),view=new DEPTH.Projection()
   const actor={x:3.1,z:22.2},x=view.sx(actor.x,actor.z),y=view.sy(actor.x,actor.z)
   const p={w:32,h:66,top:-66,left:-16,pixels:new Uint32Array(32*66).fill(0xffffffff)}
   const probe=paint=>{
     c.save()
     c.clearRect(0,0,200,200)
     c.translate(100-x,100-y)
     paint()
     c.restore()
     const a=new Uint32Array(c.getImageData(0,0,200,200).data.buffer)
     let count=0
     for(let i=0;i<a.length;i++)if(a[i]){
       const q=view.unproject(x+i%200-99.5,y+Math.floor(i/200)-99.5)
       if(q.x>2.7)throw Error('reflection escaped onto the grass')
       count++
     }
     if(count<12)throw Error('dry origin suppressed a wet receiver')
     return count
   }
   return {unoccupiedStreet:probe(()=>STREET.reflection(c,actor.x,actor.z,3,4,'#ffab43',1,10)),
           fromVerge:probe(()=>STREET.wetPortrait(c,p,actor,4,0))}
 }"""))
 p.add_script_tag(path='.sim/rain.js')
 print(p.evaluate("""()=>{
   const sky=new SKY.NightSky(240,276),rain=new RAIN.PlatformRain(240,518,286)
   const c=DEPTH.layer(480,1036)
   c.scale(2,2)
   const draw=t=>{
     c.clearRect(0,0,240,518)
     sky.draw(c,t,0)
     rain.track(c,t,0)
     rain.river(c,t,0)
     return new Uint32Array(c.getImageData(0,0,480,1036).data.buffer)
   }
   const a=draw(3),b=draw(6),repeat=draw(3)
   let skyChanges=0,impacts=0
   for(let i=0;i<a.length;i++){
     const y=Math.floor(i/960)
     if(a[i]!==repeat[i])throw Error('weather drifted while paused')
     if(y>=292&&y<304&&(a[i]||b[i]))throw Error('rain impacts on station wall')
     if(a[i]===b[i])continue
     if(y<276)skyChanges++
     if(y>=304)impacts++
   }
   if(skyChanges<4000||impacts<100)throw Error('missing weather animation')
   return {skyChanges,impacts}
 }"""))
 print(p.evaluate("""()=>{
   const c=DEPTH.layer(320,440),sky=DEPTH.layer(320,180)
   const water=new WATER.ViaductWater(160,220,100)
   sky.fillStyle='#203055';sky.fillRect(0,0,320,180)
   const draw=(lift,shake=0)=>{
     c.setTransform(2,0,0,2,shake*2,-shake*2)
     c.fillStyle='#00ff00';c.fillRect(-3,-3,166,226)
     const g=water.begin(sky.canvas,()=>{})
     if(lift!==null){
       g.fillStyle='#ff0000'
       g.fillRect(66,91-lift,28,8)
     }
     water.draw(c,3,15,true,wall=>{
       wall.fillStyle='#101530'
       wall.fillRect(0,105,160,13)
     })
     return new Uint32Array(c.getImageData(8+shake*2,236-shake*2,304,192).data.buffer)
   }
   const blank=draw(null),low=draw(20),high=draw(44)
   const center=a=>{
     let n=0,y=0
     for(let i=0;i<a.length;i++)if(a[i]!==blank[i]){n++;y+=Math.floor(i/304)}
     if(n<500)throw Error('missing jumper')
     return y/n/2
   }
   const jump=center(high)-center(low)
   if(Math.abs(jump-24)>1)throw Error('incorrect jump reflection '+jump)
   if(draw(44,2).some((p,i)=>p!==high[i]))throw Error('camera shake sampled a different surface')
   if(draw(-4).some((p,i)=>p!==blank[i]))throw Error('feet leak through fascia')
   if(draw(null).some((p,i)=>p!==blank[i]))throw Error('stale reflection')
   if(blank.some(p=>(p>>8&255)>220))throw Error('main canvas leaked into mirror')
   return {jump,shake:true,fascia:true}
 }"""))
 print(p.evaluate("""()=>{
 const S=new DEPTH.Stage(),c=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
 c.canvas.width=160;c.canvas.height=160;c.scale(2,2);c.imageSmoothingEnabled=false
 const rect=(w,h)=>({w,h,left:0,top:0,pixels:new Uint32Array(w*h).fill(0xff222222),z:new Float32Array(w*h),faces:new Uint8Array(w*h).fill(16)})
 const sample=(mode,on)=>{
   c.clearRect(0,0,80,80)
   S.begin(c)
   if(mode==='roof')S.put(rect(48,14),16,30,34,1,0,-Infinity)
   if(mode==='wall')S.put(rect(12,48),34,15,100)
   if(mode==='shade')S.put(rect(20,12),30,6,70)
   if(mode==='floor')S.put(rect(30,15),25,36,32)
   if(on){ S.illuminate(40,18,70,74,0xf8854d,'lamp');S.shaft(40,18,70,42,0xff9944) }
   S.flush(c)
   return new Uint32Array(c.getImageData(0,0,160,160).data.buffer)
 }
 const test=(mode,l,t,r,b,yes)=>{
   const a=sample(mode,false),s=sample(mode,true)
   let n=0
   for(let x=l;x<r;x++)for(let y=t;y<b;y++)if(a[y*320+x*2]!==s[y*320+x*2])n++
   if(!!n!==yes)throw Error(mode+' changed '+n)
   return n
 }
 return {air:test('air',33,24,48,49,true),roof:test('roof',16,30,64,44,false),wall:test('wall',34,15,46,63,false),shade:test('shade',0,0,80,18,false),floor:test('floor',25,36,55,51,true)}
}"""))
 print(p.evaluate("""()=>{
   // A lower hull is occluded, including when translated across the crop.
   const c=DEPTH.layer(120,120),stage=new DEPTH.Stage()
   const hull={w:20,h:16,left:-10,top:-8,pixels:new Uint32Array(320).fill(0xffffffff),
     z:new Float32Array(320),faces:new Uint8Array(320).fill(8)}
   let visible=0
   for(const [dx,dy] of [[30,30],[5,57],[52,2]]){
     stage.begin(c,dx,dy)
     stage.put(hull,0,0,10,1,0,Infinity,(u,v)=>v>u*.25?11:9)
     const depths=stage.flush(c)
     for(let j=0;j<60;j++)for(let i=0;i<60;i++){
       const x=i-dx+.5,y=j-dy+.5
       const expected=Math.abs(x)<10&&Math.abs(y)<8&&y<=x*.25
       const painted=depths[i+j*60]===10
       if(expected!==painted)throw Error('hull clipping at '+x+','+y)
       if(painted)visible++
     }
   }
   return {visibleHullPixels:visible}
 }"""))
 print(p.evaluate("""()=>{
 const S=new DEPTH.Stage(),c=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
 c.canvas.width=160;c.canvas.height=160;c.scale(2,2);c.imageSmoothingEnabled=false
 const rect=(w,h,col)=>({w,h,left:0,top:0,pixels:new Uint32Array(w*h).fill(col),z:new Float32Array(w*h),faces:new Uint8Array(w*h).fill(32)})
 const wall=rect(32,64,0xff0000ff),player=rect(96,96,0xff00ff00),rim=0xff00ffff,border=0xff111111
 for(let i=0;i<96;i++)for(const n of [i,i+95*96,i*96,i*96+95]){player.pixels[n]=border;player.faces[n]=0}
 const count=[]
 for(const [alpha,z] of [[1,35],[.25,35],[1,-35]]){
  c.clearRect(0,0,80,80)
  S.begin(c)
  S.put(wall,0,0,z,alpha)
  S.figure('me',player,8,8,0,rim,0)
  S.flush(c);S.drawFigures(c)
  const pix=(x,y)=>new Uint32Array(c.getImageData(x,y,1,1).data.buffer)[0]
  let visible=0,cover=0
  for(let i=24;i<56;i++)for(let j=24;j<88;j++){
    if(pix(i,j)===0xff00ff00)visible++
    else if(pix(i,j)===0xff0000ff)cover++
    else throw Error('unrecognized body pixel')
  }
  if(cover!==(z>0?2048*alpha:0)||pix(16,40)!==(z>0?rim:border)||pix(111,40)!==border||pix(94,40)!==0xff00ff00)throw Error('coverage or rim')
  count.push({alpha,z,cover,visible})
 }
 return count
}"""))
 print(p.evaluate("""()=>{
   const c=DEPTH.layer(160,160)
   c.translate(80,80)
   const map=new DEPTH.SurfaceMap({x0:-4,x1:4,z0:-4,z1:4},'wood')
   map.paint({x0:0,x1:4,z0:-4,z1:4},'paving')
   const view=new DEPTH.Projection()
   let accepted=0,leaks=0
   for(let i=0;i<8;i++){
     c.clearRect(-80,-80,160,160)
     view.orient(i*Math.PI/4)
     c.save();view.plane(c)
     if(!DEPTH.clipReceiver(c,map.regions('paving'),0,0,4))throw Error('missing receiver')
     c.fillRect(-64,-64,128,128);c.restore()
     const data=c.getImageData(0,0,160,160).data
     for(let j=-80;j<80;j++)for(let k=-80;k<80;k++){
       if(data[4*((j+80)*160+k+80)+3]===0)continue
       const q=view.unproject(k+.5,j+.5)
       // Exclude anti-aliased edge pixels within one sample of the boundary.
       if(q.x<-.08)leaks++
       if(q.x>.08)accepted++
     }
   }
   if(leaks||accepted<1000)throw Error('cross-material clip')
   return {accepted,leaks}
 }"""))
 print(p.evaluate("""async ()=>{
   const levels={}
   for(const cue of [...Object.keys(SFX.patches),'street','inside','pumpRoom','danger','stop','mute','burst','mono']){
     const ctx=new OfflineAudioContext(2,44100,44100)
     Object.defineProperty(ctx,'state',{get:()=>'running'})
     if(cue==='mono')ctx.createStereoPanner=undefined
     window.AudioContext=function(){return ctx}
     const audio=new SFX.AudioFX()
     audio.unlock()
     if(cue in SFX.patches)audio.play(cue,{pan:cue==='metal'?1:cue==='wood'?-1:0})
     else if(cue==='burst'){
       const a=audio.output
       for(let i=0;i<20;i++)a.play(SFX.patches.metal,{priority:0})
       if(!a.play(SFX.patches.hurt,{priority:4})||a.layers>32)throw Error('voice priority')
     }else if(cue==='mono')audio.play('metal',{pan:1})
     else{
       const pos=cue==='inside'?{x:-5,z:-9}:cue==='pumpRoom'?{x:-31,z:12}:{x:0,z:0}
       audio.station(pos,cue==='danger'?1:0,()=>0)
       if(cue==='mute'||cue==='stop'){
         audio.play('hurt')
         if(cue==='mute')audio.muted=true
         else audio.stop()
       }
     }
     const result=await ctx.startRendering()
     const rms=[0,1].map(i=>Math.sqrt(result.getChannelData(i).reduce((s,v)=>s+v*v,0)/44100))
     const peak=Math.max(...[0,1].map(i=>result.getChannelData(i).reduce((n,v)=>Math.max(n,Math.abs(v)),0)))
     if(!Number.isFinite(peak)||peak>.92)throw Error('saturation '+cue)
     if((cue==='mute'||cue==='stop')?peak>1e-7:peak<.0001)throw Error('level '+cue+' '+peak)
     levels[cue]=[...rms,peak].map(v=>+v.toFixed(6))
   }
   if(levels.wood[1]||levels.metal[0]||levels.mono[0]!==levels.mono[1])throw Error('panning')
   if(levels.street[0]<levels.inside[0]*4||levels.danger[0]<=levels.street[0])throw Error('mix')
   return {patches:Object.keys(SFX.patches).length,levels}
 }"""))
 b.close()
