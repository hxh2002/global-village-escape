"""Measure the rendered main menu, independently of WebGL submission.
Usage: python tools/first-screen.py dist docs/v22/menu-after.json
Each sample launches a new profile. The proxy is the frame following a visible,
hit-testable start story button (menu opacity >= 90%). It includes animation and
software-renderer stalls, and does not measure physical display scan-out.
"""
import json, shutil, sys, threading
from pathlib import Path
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=sys.argv[1]))
threading.Thread(target=server.serve_forever,daemon=True).start()
rows=[]
with sync_playwright() as pw:
    for w,h in [(390,844),(1280,720)]:
        for run in range(3):
            browser=pw.chromium.launch(executable_path=shutil.which('chromium') or shutil.which('google-chrome'),
                args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
            page=browser.new_page(viewport={'width':w,'height':h},has_touch=w==390,device_scale_factor=1)
            errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.add_init_script("""
              localStorage.setItem('eev.settings.v1',JSON.stringify({quality:'medium'}));
              window.measure={};
              const tag=new MutationObserver(()=>{
                const nav=document.querySelector('nav[aria-label="主菜单"]');
                const button=nav?.querySelector('.term-ticket');
                if(!button)return;
                tag.disconnect();
                measure.dom=performance.now();
                function visible(){
                  const r=button.getBoundingClientRect();
                  if(+getComputedStyle(nav).opacity>=.90 &&
                    button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))){
                    measure.visible=performance.now();
                    requestAnimationFrame(()=>{measure.action=performance.now()});
                  }else requestAnimationFrame(visible);
                }
                requestAnimationFrame(visible);
              });tag.observe(document,{subtree:true,childList:true});
            """)
            page.goto('http://127.0.0.1:%d/'%server.server_port,wait_until='domcontentloaded')
            page.wait_for_function('measure.action>0',timeout=35000)
            sample=page.evaluate("""() => ({...measure, fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
                ready:performance.getEntriesByName('village-ready')[0]?.startTime})""")
            assert not errors, errors
            rows.append(dict(sample,browser=browser.version,viewport=[w,h],run=run+1))
            print(rows[-1],flush=True)
            browser.close()
server.shutdown()
Path(sys.argv[2]).write_text(json.dumps(rows,indent=2)+'\n')
