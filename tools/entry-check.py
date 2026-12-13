"""Queue an early start during texture generation. Run against a local build."""
from pathlib import Path
import shutil, sys
from playwright.sync_api import sync_playwright
out=Path(sys.argv[2])
out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium') or shutil.which('google-chrome'),
        args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    for route in [False, True]:
        page=browser.new_page(viewport=({'width':390,'height':844} if route else {'width':1280,'height':720}),has_touch=route)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:errors.append(m.text[:450]) if m.type=='error' else None)
        page.add_init_script("""
          localStorage.setItem('eev.settings.v1',JSON.stringify({quality:'medium'}));
          window.pending=[];
          const send=Worker.prototype.postMessage;
          Worker.prototype.postMessage=function(...args){
            pending.push(()=>send.apply(this,args));
          };
        """)
        page.goto(sys.argv[1])
        page.wait_for_function('pending.length>0')
        page.wait_for_timeout(550)
        suffix='-phone' if route else ''
        page.screenshot(path=str(out/('after-entry'+suffix+'.png')))
        if route:
            page.get_by_text('行动练习',exact=True).tap()
            page.get_by_text('站区实习',exact=False).tap()
            page.locator('dialog button').filter(has_text='东线').tap()
        else:
            page.get_by_role('button',name='开始故事').click()
            page.get_by_text('跳过动画',exact=True).click()
        page.get_by_role('status').wait_for(timeout=2800)
        page.screenshot(path=str(out/('after-loading'+suffix+'.png')))
        assert page.evaluate("!performance.getEntriesByName('village-ready').length")
        page.evaluate("pending.splice(0).forEach(send=>send())")
        page.get_by_label('暂停',exact=True).wait_for()
        expected='东线 · 清点回执' if route else '核对客运名册'
        page.get_by_text(expected,exact=True).first.wait_for()
        assert page.evaluate("performance.getEntriesByName('village-ready').length")==1
        print(expected,'early selection preserved',errors,flush=True)
        assert not errors
        page.close()
    browser.close()
