"""Production build regression captures. Requires Python Playwright and a local Chrome."""
import json, sys, shutil, os
from pathlib import Path
from playwright.sync_api import sync_playwright

# Count submitted primitives across all passes, including shadows, independently of
# Three's renderer.info.reset. Only collect frames that draw the game canvas.
probe = """
localStorage.setItem('eev.settings.v1',JSON.stringify({quality:QUALITY}));
let calls=0,tris=0, first=0;
window.samples=[];
const gl=WebGL2RenderingContext.prototype;
for(const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
 const original=gl[name];
 gl[name]=function(...args){
   const n=args[name.includes('Arrays')?2:1], instances=name.endsWith('Instanced')?args.at(-1):1;
   calls++; if(args[0]===this.TRIANGLES)tris+=n*instances/3;
   if(!first && !this.getParameter(this.FRAMEBUFFER_BINDING))first=performance.now();
   return original.apply(this,args);
 };
}
function tick(){
 if(calls) samples.push({calls,tris,first,now:performance.now()});
 calls=tris=0;requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
"""
cases = ('play','phone','menu','archive','briefing','settings','locked')
prefix, url = sys.argv[1:3]
out = Path(os.getenv('OUT','.sim/captures'))
out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
    exe = shutil.which('chromium') or shutil.which('google-chrome')
    browser=pw.chromium.launch(executable_path=exe,args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    for key in sys.argv[3:] or cases:
        playing=key in ('play','phone')
        width,height=(390,844) if key=='phone' else (1280,720)
        page=browser.new_page(viewport={'width':width,'height':height}, device_scale_factor=1)
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('console',lambda m: errors.append(m.text[:1500]) if m.type=='error' else None)
        page.add_init_script(probe.replace('QUALITY',json.dumps(os.getenv('QUALITY','medium'))))
        target=url+'?perf=0'+os.getenv('EXTRA','')
        print(target,width,height,flush=True)
        page.goto(target,wait_until='domcontentloaded')
        page.get_by_role('button',name='开始故事').wait_for()
        if playing or key=='briefing':
            page.get_by_role('button',name='开始故事').click()
            if playing:
                page.get_by_text('跳过动画',exact=True).click()
                page.get_by_role('button',name='我去东楼二层').click()
                page.get_by_label('暂停',exact=True).wait_for(timeout=90000)
                page.keyboard.press('q')
                n=int(os.getenv('FRAMES','22'))
                page.wait_for_function(f'samples.length>={n}',timeout=120000)
            else:
                page.get_by_label('暂停动画').click()
        elif key!='menu':
            page.get_by_role('button',name={'archive':'证据册','settings':'设置','locked':'无限模式'}[key],exact=True).first.click()
            page.locator('dialog[open]').wait_for()
        page.wait_for_timeout(850)
        data=page.evaluate('''() => ({samples, text:document.body.innerText.slice(0,300), paints:performance.getEntriesByType("paint").map(e=>[e.name,e.startTime]), marks:performance.getEntriesByType("mark").map(e=>[e.name,e.startTime])})''')
        print(data,flush=True)
        page.screenshot(path=str(out/f'{prefix}-{key}.png'),timeout=60000)
        (out/f'{prefix}-{key}.json').write_text(json.dumps(dict(data,url=target,browser=browser.version,viewport=[width,height],quality=os.getenv('QUALITY','medium')),ensure_ascii=False,indent=2))
        assert not errors, errors
        assert data['text'].strip(), key
        if playing: assert data['samples'][-1]['first']>0, key
        page.close()
    browser.close()
