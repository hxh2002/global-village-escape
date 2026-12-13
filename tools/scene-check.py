"""Reproducible render fixtures, with synthetic events. Never linked into the game.
Run in the project root, e.g. python tools/scene-check.py before after.
Playwright routes requests to files in memory. No external server is required.
"""
import json, os, shutil, subprocess, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

fixture = r"""
import {GameView} from './src/core/GameView';
import {GameLogic} from './src/core/GameLogic';
import {getSettings} from './src/core/Settings';
let seed=330;
Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
const view=new GameView(document.querySelector('canvas'));
const prefs={...getSettings(),quality:'medium'};
view.applySettings(prefs);
view.setMode('play');
view.resize();
let st;
window.prepare=(scene)=>{
  st=new GameLogic(scene==='scan'?'custodian':'civilian',1).getState();
  const u=st.units.find(u=>u.isLocal);
  const d=st.tasks[2], gate=st.exits[1];
  for(const actor of st.units) actor.visible=actor.isLocal;
  let events=[];
  const [x,z]=({
    track:[-1,1], station:[15,-12], scan:[0,-4.9], fan:[-11,-12], gate:[26,1], paper:[d.x,d.z+1.1]
  })[scene];
  Object.assign(u,{x,z,rot:Math.PI});
  st.threat=0;
  if(scene==='paper') {
    d.done=true;d.progress=1;
    events.push({type:'taskDone',taskId:d.id,x:d.x,z:d.z});
  }
  if(scene==='gate') {
    gate.open=gate.powered=true;gate.progress=1;
    events.push({type:'gateOpen',exitId:gate.id});
  }
  if(scene==='scan')events.push({type:'scan',x,z,r:10});
  view.newMatch(st);
  for(let i=0;i<5;i++)view.frame(.04,st,i===0?events:[]);
  if(scene==='track'||scene==='fan')for(let i=0;i<6;i++)view.frame(.04,st,[]);
};
window.shift=()=>{
  const a=view.particles?.data?.array;
  const r=view.rain.mesh.geometry.getAttribute('landing')?.array;
  const ar=a?.slice(), rr=r?.slice();
  let splashes=0, bad=0, shelter=0, platform=0;
  const x=view.camera.position.x;
  view.focus.x+=3;
  view.frame(0,st,[]);
  if(!r)return null;
  for(let i=0;i<a.length;i+=12){
    if(a[i+7]<=0 || a[i+8]!==0 || a[i+3]>view.particles.clock)continue;
    splashes++;
    if(Math.abs(a[i+1]-view.groundY(a[i],a[i+2])-.035)>.0001)bad++;
    if(a[i+1]>.16)platform++;
  }
  for(let i=0;i<r.length;i+=8){
    if(view.world.covers.some(b=>r[i]>b.x0&&r[i]<b.x1&&r[i+2]>b.z0&&r[i+2]<b.z1&&r[i+1]<b.h-.001))shelter++;
  }
  return {cameraDx:view.camera.position.x-x,landings:r.length/8,splashes,platform,bad,shelter,
    changedSlots:ar.reduce((k,v,i)=>k+(v!==a[i]),0),changedRain:rr.reduce((k,v,i)=>k+(v!==r[i]),0)};
};
window.quiet=()=>{
  view.applySettings({...prefs,flashes:false,shake:false});
  view.lightning.next=0;
  const u=st.units.find(u=>u.isLocal);
  view.frame(.05,st,[{type:'hit',id:u.id,x:u.x,z:u.z}]);
  const p=view.post;
  return {near:p.grade.uniforms.flash.value,far:p.grade.uniforms.distant.value,noise:p.grade.uniforms.dynamicNoise.value,
    moon:view.moon.intensity,extraX:view.camera.position.x-view.focus.x-Math.sin(-.38)*Math.cos(55*Math.PI/180)*50};
};
window.quality=async()=>{
  const post=view.post;
  const widths=[];
  function sample(ms,n) { for(let i=0;i<n;i++)post.adaptSize(ms); widths.push(post.scene.width); }
  // Exactly 45 measured intervals per window. Avoid depending on wall-clock GPU speed.
  post.samples=post.frameTime=0;
  sample(50,44); sample(50,1); sample(50,180); sample(20,270);
  const levels=[];
  for (const quality of ['low','high','medium','high']) {
    view.applySettings({...prefs,quality});
    view.frame(0,st,[]);
    levels.push([quality,post.scene.width,post.bloom,post.useSMAA,view.moon.castShadow]);
  }
  for(let i=0;i<250&&view.reflectionState==='loading';i++)
    await new Promise(r=>setTimeout(r,40));
  view.frame(0,st,[]);
  const high=!!view.scene.environment;
  view.applySettings({...prefs,quality:'low'});
  view.frame(0,st,[]);
  return {widths,levels,high,low:!!view.scene.environment};
};
window.redraw=()=>view.frame(0,st,[]);
window.artDetail=(scene)=>{
  if(scene==='track')view.applySettings({...prefs,quality:'low'});
  prepare(scene);
  if(scene==='paper')for(let i=0;i<12;i++)view.frame(.04,st,[]);
  redraw();
};
"""
if os.getenv('OIL_DETAIL'):
    fixture += r"""
import * as T from 'three';
import {matInstance, SharedUniforms} from './src/art/Mat';
import {ParticleSystem} from './src/art/Particles';
window.highTrack=async()=>{
  view.applySettings({...prefs,quality:'high'});
  prepare('track');
  for(let i=0;i<600&&view.reflectionState==='loading';i++)
    await new Promise(resolve=>setTimeout(resolve,50));
  redraw();
  return !!view.scene.environment;
};
window.closeUp=(zoom,y)=>{
  const c=view.camera, info=view.renderer.info;
  c.zoom=zoom; c.position.y+=y; c.updateProjectionMatrix();
  info.autoReset=false; info.reset();
  view.post.render(view.scene,c,0);
  const result={calls:info.render.calls,triangles:info.render.triangles};
  info.autoReset=true;
  c.zoom=1; c.position.y-=y; c.updateProjectionMatrix();
  return result;
};
// Isolate one drop straddling the ground. A corner sent offscreen stretches
// this small sprite into a long triangle even without any post-processing.
window.dropSize=()=>{
  const scene=new T.Scene(), r=view.renderer, savedSeed=seed;
  const p=new ParticleSystem({steam:[],arcs:[],drips:[]},()=>0);
  p.configure('low',true,false);
  scene.background=new T.Color(0);
  scene.add(p.mesh);
  p.emit('drip',-4,.022,1);p.update(0);
  r.setRenderTarget(null);r.render(scene,view.camera);
  const gl=r.getContext(), w=gl.drawingBufferWidth, h=gl.drawingBufferHeight;
  const pixels=new Uint8Array(w*h*4);
  gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  let left=w,right=-1,top=h,bottom=-1;
  for(let i=0;i<w*h;i++)if(pixels[i*4+2]){
    const x=i%w, y=Math.floor(i/w);
    left=Math.min(left,x);right=Math.max(right,x);
    top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  p.dispose(); seed=savedSeed;
  return [right-left+1,bottom-top+1];
};
// A single untextured plane. A 0.5 m pan must translate its paint by 32 px.
// Mirroring a raking light should change the relief, but leave a flat plane alone.
window.surfaceCheck=()=>{
  const scene=new T.Scene(), r=view.renderer, camera=new T.OrthographicCamera(-2,2,2,-2,.1,10);
  const rt=new T.WebGLRenderTarget(256,256), sun=new T.DirectionalLight(0xffffff,2);
  const plane=new T.Mesh(new T.PlaneGeometry(8,8),matInstance({ao:0,rim:0}));
  scene.add(sun,plane);
  SharedUniforms.uCloud.value=0;
  function render(oil,x,side) {
    camera.position.set(x,0,4);sun.position.set(side,0,.65);
    SharedUniforms.uOil.value=oil;
    r.setRenderTarget(rt);r.render(scene,camera);
    const a=new Uint8Array(256*256*4);
    r.readRenderTargetPixels(rt,0,0,256,256,a);
    return a;
  }
  function diff(a,b,offset=0){
    let sum=0;
    for(let y=0;y<256;y++)for(let x=0;x<224;x++){
      const i=(256*y+x)*4;
      sum+=Math.abs(a[i+offset*4]-b[i]);
    }
    return sum/(224*256);
  }
  const oil=render(3,0,1);
  const pan=diff(oil,render(3,.5,1),32), relit=diff(oil,render(3,0,-1));
  const flat=diff(render(0,0,1),render(0,0,-1));
  r.setRenderTarget(null);rt.dispose();plane.geometry.dispose();plane.material.dispose();
  return {pan,relit,flat};
};
"""

def bundle(version):
    with tempfile.TemporaryDirectory() as tmp:
        root=Path(tmp)
        if version=='before' and not os.getenv('BEFORE_DIR'):
            subprocess.run(['tar','-x','-C',tmp],input=subprocess.check_output(['git','archive','1b84a4e','src']),check=True)
        else:
            shutil.copytree(Path(os.getenv('BEFORE_DIR','.'))/'src' if version=='before' else Path('src'),root/'src')
        (root/'node_modules').symlink_to(Path('node_modules').resolve())
        (root/'qa.js').write_text(fixture)
        return subprocess.check_output(['node_modules/.bin/esbuild','qa.js','--bundle','--define:import.meta.env.BASE_URL="/"',
          '--format=iife','--log-level=error'],cwd=root)

out=Path(os.getenv('OUT','docs/v22'))
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium') or shutil.which('google-chrome'),
        args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    for version in sys.argv[1:] or ['after']:
        errors=[]
        page=browser.new_page(viewport={'width':1280,'height':720})
        code=bundle(version)
        def serve(route):
            path=route.request.url
            if path.endswith('.js'):route.fulfill(content_type='text/javascript',body=code)
            elif path.endswith('.hdr'):route.fulfill(path='public/assets/hdri/moonless_golf_1k.hdr')
            else:route.fulfill(content_type='text/html',body='<style>body{margin:0}canvas{width:100%;height:100%}</style><canvas></canvas><script src="/qa.js"></script>')
        page.route('**/*',serve)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:errors.append(m.text[:600]) if m.type=='error' else None)
        page.goto('http://localhost/',timeout=60000)
        for scene in ['track','station','fan','paper','gate','scan']:
            page.evaluate('name=>prepare(name)',scene)
            page.evaluate('redraw()')
            page.screenshot(path=str(out/f'{version}-fx-{scene}.png'))
            print(version,scene,errors,flush=True)
            if scene=='track':
                result=page.evaluate('shift()')
                page.screenshot(path=str(out/f'{version}-fx-shift.png'))
                if version=='after':
                    print('world check',json.dumps(result),flush=True)
                    assert abs(result['cameraDx']-3)<.00001 and result['splashes']>0
                    assert not any(result[key] for key in ('bad','shelter','changedRain','changedSlots'))
        if version=='after':
            quiet=page.evaluate('quiet()')
            print('flashes & shake disabled',json.dumps(quiet),flush=True)
            assert not quiet['near'] and not quiet['far'] and not quiet['noise'] and abs(quiet['extraX'])<1e-5
            qa=page.evaluate('quality()')
            print('quality & adaptation',json.dumps(qa),flush=True)
            assert qa['widths']==[1152,1037,806,1152] and qa['high'] and not qa['low']
            assert qa['levels']==[[q,w,b,b,b] for q,w,b in [
                ('low',870,False),('high',1280,True),('medium',1152,True),('high',1280,True)]]
        if version=='after' and os.getenv('ART_DETAIL'):
            for scene,label in [('paper','paper-late'),('track','track-low')]:
                page.evaluate('name=>artDetail(name)',scene)
                page.screenshot(path=str(out/f'after-fx-{label}.png'))
        if os.getenv('OIL_DETAIL'):
            # Restart the seed and the exposure history for the same high-quality shots.
            page.reload()
            assert page.evaluate('highTrack()')
            for scene,zoom,y in [('track',2.7,.2),('station',2.1,1)]:
                if scene=='station':
                    page.evaluate("prepare('station');redraw()")
                page.screenshot(path=str(out/f'{version}-high-{scene}.png'))
                print(version,scene,page.evaluate(f'closeUp({zoom},{y})'),flush=True)
                page.screenshot(path=str(out/f'{version}-high-{scene}-close.png'))
                if scene=='track':
                    drop=page.evaluate('dropSize()')
                    print(version,'drop extent',drop,flush=True)
                    if version=='after':
                        assert all(0 < v <= 16 for v in drop)
            if version=='after':
                surface=page.evaluate('surfaceCheck()')
                print('surface',surface,flush=True)
                assert surface['pan']<1 and surface['flat']<1 and surface['relit']>5
        print('browser errors', errors,flush=True)
        assert not errors
        page.close()
    browser.close()
