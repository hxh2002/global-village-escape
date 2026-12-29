"""Run from the project root with Python Playwright, Chrome and npm dependencies.
OUT=/tmp python tools/character-sheet.py before after
The original is read from git 1b84a4e. A source-only checkout can render 'after'
or supply BEFORE_DIR pointing at an unpacked 2.1.0 source tree.
"""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright


def modules(version):
    names = ['Characters', 'Mat', 'Textures']
    if version == 'after':
        names.extend(['CharacterSkin', 'StageFloor', 'FootPlant', 'NightTailor', 'DressForms', 'HandProps', 'Salon', 'CastFace', 'Portrait', 'Coiffure', 'Prefect', 'Sculpt', 'Atelier', 'Costumes', 'Pigments', 'Brush'])
    sources = {}
    for name in names:
        path = Path('src/art') / f'{name}.ts'
        if version == 'before' and not os.getenv('BEFORE_DIR'):
            source = subprocess.check_output(['git', 'show', f'1b84a4e:{path}'], text=True)
        else:
            root = Path(os.getenv('BEFORE_DIR', '.')) if version == 'before' else Path('.')
            source = (root / path).read_text(encoding='utf-8')
        sources['/' + name] = source
    if version == 'after':
        for module in ('core/Gait', 'world/Levels', 'engine/world'):
            sources['/' + module] = Path('src/' + module + '.ts').read_text(encoding='utf-8')
    js = """
const ts = require('typescript');
const modules = JSON.parse(require('fs').readFileSync(0, 'utf8'));
for (const key in modules) modules[key] = ts.transpileModule(modules[key], {
  compilerOptions: {target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext, useDefineForClassFields: true}
}).outputText;
process.stdout.write(JSON.stringify(modules));
"""
    result = json.loads(subprocess.check_output(['node', '-e', js], input=json.dumps(sources), text=True))
    root = Path('node_modules/three')
    result['/three.js'] = (root / 'build/three.module.js').read_text(encoding='utf-8')
    result['/utils.js'] = (root / 'examples/jsm/utils/BufferGeometryUtils.js').read_text(encoding='utf-8')
    if version == 'after':
        result['/sections.json'] = 'export default ' + Path('src/art/sections.json').read_text(encoding='utf-8')
        result['/face-cages.json'] = 'export default ' + Path('src/art/face-cages.json').read_text(encoding='utf-8')
    return result


SHEET = """<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<style>
body {margin:0; background:#19262e; color:#eee0bf; font:15px "Noto Sans CJK SC",sans-serif}
header,footer {position:absolute; left:40px; right:40px; display:flex; justify-content:space-between;
  align-items:center; letter-spacing:.12em; font-size:13px}
header {top:0; height:64px; border-bottom:2px solid #93856c}
footer {bottom:0; height:48px; border-top:1px solid #93856c; color:#b8c3bb}
strong {font: bold 23px "Noto Serif CJK SC",serif; letter-spacing:.16em}
code {font: 13px monospace; color:#b7cfcc; letter-spacing:.14em}
section {position:absolute; top:66px; left:40px; height:605px; width:1200px;
  background:repeating-linear-gradient(90deg,#8eaca319 0 1px,transparent 1px 200px),
             linear-gradient(#243440,#42525a 48%,#293a44 50%,#3c4e56 99%);}
.row {position:absolute; left:40px; width:1200px; display:grid; grid-template-columns:repeat(6,1fr);
  align-items:center; text-align:center; height:41px; letter-spacing:.13em; background:#1c2c34}
#name {top:352px; border-block:1px solid #83968d}
#action {bottom:49px; color:#bee1da; font-size:14px; border-top:1px solid #687c78}
canvas {position:absolute; left:40px; top:66px}
</style>
<header><strong>第七示范村　人物与动作</strong><code>GV–07　/　CHARACTER STUDY　 /　VERSION</code></header>
<section></section>
<div class="row" id="name"><span>林秋</span><span>玛拉</span><span>陈守时</span><span>伊莱亚斯</span><span>校长 · 巡逻</span><span>校长 · 追击</span></div>
<div class="row" id="action"><span>疾跑</span><span>操作电报机</span><span>拉闸</span><span>施救</span><span>点名</span><span>追击背视</span></div>
<footer><span>转运站　·　独立模型检视</span><span>固定布光　/　正交相机　/　无场景后处理</span></footer>
<script type="importmap">{"imports":{"three":"/three.js","three/examples/jsm/utils/BufferGeometryUtils.js":"/utils.js"}}</script>
<script type="module">
import * as T from 'three';
import { CharacterRig } from '/Characters';
if (!LEGACY) {
  const studio = await import('/CharacterSkin');
  const textures = new Promise((res,rej) => {
    T.DefaultLoadingManager.onLoad=res;
    T.DefaultLoadingManager.onError=rej;
  });
  studio.prepareCast(true);
  await textures;
}
let seed = 764;
Math.random = () => ((seed = Math.imul(seed,1664525) + 1013904223 >>> 0) / 4294967296);
const renderer = new T.WebGLRenderer({antialias:true, alpha:true, preserveDrawingBuffer:true});
renderer.setSize(1200,605); renderer.setScissorTest(true);
document.body.appendChild(renderer.domElement);
const scene = new T.Scene();
const camera = new T.OrthographicCamera(-6,6,1.43,-1.43,.1,50);
const lamp = new T.DirectionalLight(0xffdfac,2.3); lamp.position.set(-4,6,4);
const moon = new T.DirectionalLight(0xa8d8f0,2.5); moon.position.set(3,3,-4);
const sky = new T.HemisphereLight(0xe8efff,0x989795,1.18);
scene.add(lamp,moon,sky);
const portrait = BUSTS;
const rigs = Array.from({length:portrait ? 5:6}, (_,i)=>new CharacterRig(i>=4?'custodian':'civilian',i));
rigs.forEach((a,i)=>{a.root.position.set((i-2.5)*2,0,0);scene.add(a.root);});
window.info = [];
for(let row=0;row<2;row++) {
  camera.position.set(0,row ? 9:3,10);
  camera.lookAt(0,row ? 1.06:1.22,0);
  const actions = row ? ['run','work','lever','rescue','walk','walk'] : ['idle','idle','idle','idle','walk','walk'];
  const speeds = row ? [4.8,0,0,0,3.57,4.2] : [0,0,0,0,3.57,4.2];
  const headings = row ? [2.18,-0.94,0.68,-0.97,0.66,2.59] : [0.31,0.44,0.20,-0.29,0.29,-0.36];
  rigs.forEach((a,i)=>{
    for(let n=0;n<55;n++) {
      a.setFaceAlert(i===5 ? 1:0);
      if(row && i===4 && n===37) a.signal?.('scan');
      a.update(1/30,speeds[i],headings[i],actions[i],'healthy',1,false,false);
    }
  });
  const y = row ? 41:319;
  const height = row ? 235:286;
  const scale = row ? 1.26 : 1;
  for (const a of rigs) a.root.position.x *= scale;
  camera.left = -6*scale; camera.right = 6*scale;
  camera.top=height*scale/200; camera.bottom=-height*scale/200; camera.updateProjectionMatrix();
  renderer.setScissor(0,y,1200,height);
  renderer.setViewport(0,y,1200,height);
  if (portrait) {
    const w=1200/rigs.length, r=.425;
    camera.left=-r; camera.right=r;
    camera.top=height*r/w; camera.bottom=-height*r/w;
    camera.updateProjectionMatrix();
    rigs.forEach((rig,i) => {
      rigs.forEach(a => {a.root.visible=a===rig;});
      for (let j=0;j<30;j++) rig.update(1/30,0,row?1.23:0,'idle','healthy',1,false,false);
      const pos = rig.root.position.clone();
      pos.y = rig.height-(i===4?.333:i===2?.25:.27);
      camera.position.copy(pos).z+=5;
      camera.lookAt(pos);
      renderer.setViewport(i*w,y,w,height);
      renderer.setScissor(i*w,y,w,height);
      renderer.render(scene,camera);
    });
  } else renderer.render(scene,camera);
  window.info.push({calls:renderer.info.render.calls,triangles:renderer.info.render.triangles});
}
window.ready = true;
</script></html>
"""

out = Path(os.getenv('OUT', 'docs/v22'))
out.mkdir(exist_ok=True, parents=True)
with sync_playwright() as pw:
    chrome = os.getenv('CHROME') or shutil.which('chromium') or shutil.which('google-chrome')
    browser = pw.chromium.launch(executable_path=chrome, args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for version in (sys.argv[1:] or ['after']):
        tag = os.getenv('SHEET_LABEL', {'before':'2.1.0', 'after':'4.0.0'}[version])
        files = modules(version)
        files['/'] = SHEET.replace('VERSION', tag).replace('LEGACY', json.dumps(version == 'before'))
        busts = bool(os.getenv('BUSTS'))
        files['/'] = files['/'].replace('BUSTS', json.dumps(busts))
        if busts:
            files['/'] = (files['/'].replace('repeat(6,1fr)', 'repeat(5,1fr)').replace('1px 200px', '1px 240px')
                .replace('<span>校长 · 追击</span>', '')
                .replace('校长 · 巡逻', '校长'))
            label = '<div class="row" id="action">'
            if label in files['/']:
                a = files['/'].index(label) + len(label)
                b = files['/'].index('</div>',a)
                files['/'] = files['/'][:a] + '<span>侧面 · 头部转向</span>'*5 + files['/'][b:]
        page = browser.new_page(viewport={'width':1280, 'height':720}, device_scale_factor=1)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)

        def serve(route):
            path = urlparse(route.request.url).path
            if Path(path).parent.as_posix() == '/assets/people' and path.endswith('.webp'):
                route.fulfill(content_type='image/webp', path='public' + path)
            elif path in files:
                route.fulfill(content_type='text/html' if path == '/' else 'text/javascript', body=files[path])
            else:
                route.fulfill(status=404, body='')

        page.route('**/*', serve)
        page.goto('http://127.0.0.1/', wait_until='load')
        page.wait_for_function('window.ready', timeout=12000) if not errors else None
        print(version, page.evaluate('() => window.info'), errors)
        assert page.evaluate('window.ready') and not errors
        page.screenshot(path=str(out / f'{version}-{"heads" if busts else "characters"}.png'))
        page.close()
    browser.close()
