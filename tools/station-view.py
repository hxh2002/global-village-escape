"""Capture fixed game-camera views against a local Vite dev server.

python tools/station-view.py http://localhost:5173 .sim/station-views
Requires Python Playwright and Chromium. No test hook in the shipped game.
"""
import os
from pathlib import Path
import shutil
import sys
from playwright.sync_api import sync_playwright

url, output = sys.argv[1:3]
dest = Path(output)
dest.mkdir(parents=True, exist_ok=True)
errors = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv('CHROME') or shutil.which('chromium') or shutil.which('google-chrome'),
        args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader'])
    page = browser.new_page(viewport={'width':960,'height':620})
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.on('console',lambda m:errors.append(m.text[:1800]) if m.type=='error' else None)
    page.route('**/src/main.tsx',lambda route:route.fulfill(content_type='application/javascript',body=''))
    page.goto(url)
    page.evaluate("""async()=>{
      const {GameView}=await import('/src/core/GameView.ts')
      const {GameLogic}=await import('/src/core/GameLogic.ts')
      const {getSettings}=await import('/src/core/Settings.ts')
      const {prepareTextures}=await import('/src/art/Textures.ts')
      document.body.innerHTML='<canvas style="width:100vw;height:100vh"></canvas>'
      document.body.style.margin='0'
      await prepareTextures()
      const view=new GameView(document.querySelector('canvas'))
      view.setMode('play')
      view.resize()
      const base={...getSettings(),flashes:false}
      const st=new GameLogic('civilian',1,false,0).getState()
      st.time=16
      st.units.slice(1).forEach(u=>u.visible=false)
      window.stationShot=([x,z,quality,lights])=>{
        view.applySettings({...base,quality,lights})
        Object.assign(st.units[0],{x,z,rot:.48})
        view.newMatch(st)
        view.frame(0,st,[])
        view.frame(.041,st,[])
        const active=view.pool.filter(l=>l.intensity>0)
        const downward=active.every(l=>l.isSpotLight&&l.position.y>l.target.position.y&&
          l.position.x===l.target.position.x&&l.position.z===l.target.position.z&&l.angle<Math.PI/2)
        const cut=view.world.occluders.filter(o=>o.open)
        return {downward,on:active.length,glow:view.afterglow.visible,key:view.key.intensity,
          canopy:cut.filter(o=>o.canopy).length,sills:cut.filter(o=>!o.canopy).map(o=>o.sill),
          opaque:cut.every(o=>!o.material.transparent&&o.material.depthWrite)}
      }
    }""")
    def snap(name,x,z,quality='high',lights=True):
        report=page.evaluate('args=>stationShot(args)',[x,z,quality,lights])
        page.screenshot(path=str(dest/(name+'.png')))
        assert not errors, errors
        assert report['downward'] and report['opaque'],report
        assert report['glow']==lights,report
        print(name,report,flush=True)
        return report
    assert snap('street',2,-2)['on']>0
    assert snap('pump',-33.6,12)['canopy']
    assert snap('east',31.5,12.7)['canopy']
    assert snap('sill',28.5,13.98)['sills']
    assert not snap('balcony',31,16.65)['canopy']
    assert snap('warehouse',-5,-11.7)['canopy']
    assert any(y<0 for y in snap('basement',-32,16.98)['sills'])
    snap('stairs',-30,6)
    assert snap('tower',26.4,19.8)['sills']
    assert snap('train',-10,-27.2)['sills']
    assert snap('street-low',2,-2,'low')['on']>0
    off=snap('street-dark',2,-2,'medium',False)
    assert not off['on'] and not off['key']
    browser.close()
