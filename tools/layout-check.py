"""Check replay menus and inner, scrollable sheets without waiting for WebGL."""
import shutil
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

url, folder = sys.argv[1:3]
out = Path(folder)
out.mkdir(parents=True, exist_ok=True)
sizes = [(1280,720), (390,844), (320,568), (568,320), (844,390), (768,1024), (1024,640), (375,667)]
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=shutil.which('chromium') or shutil.which('google-chrome'),
        args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    for w,h in sizes:
        p = browser.new_page(viewport=dict(width=w, height=h), has_touch=w<1000)
        p.set_default_timeout(12000)
        errors=[]
        p.on('pageerror',lambda err: errors.append(str(err)))
        # Freeze the worker in this disposable profile so the menu also has to
        # function while precompilation is pending.
        p.add_init_script("""
          Worker.prototype.postMessage=()=>{};
          localStorage.setItem('eev.nightShift.book.v1',JSON.stringify({
            runs:1, cleared:1, pages:4, finds:63, endings:['home','echo']
          }));
        """)
        p.goto(url)

        def shot(name, root='dialog[open]'):
            p.wait_for_timeout(460)
            issues = p.locator(root).evaluate("""panel => {
              const problems = [];
              for (const node of [panel,...panel.querySelectorAll('.eev-scroll')]){
                if(node.scrollWidth > node.clientWidth + 1) problems.push('horizontal overflow');
              }
              if(panel.scrollHeight > panel.clientHeight + 1) problems.push('outer overflow');
              for(const el of panel.querySelectorAll('button,input')){
                const r=el.getBoundingClientRect();
                if(r.width && (r.width<43.99 || r.height<43.99 || r.right>innerWidth+1 || r.left<-.01))
                  problems.push([el.innerText,r.width,r.height]);
              }
              return problems;
            }""")
            assert not errors and not issues, (w,h,name,errors,issues)
            p.screenshot(path=str(out/f'{w}-{name}.png'))

        def click(label):
            p.get_by_role('button', name=label, exact=True).last.click()

        p.locator('.term-title').wait_for()
        shot('menu','main')
        click('设置')
        shot('settings')
        click('声音')
        shot('sound')
        click('完成')
        click('证据册')
        shot('archive')
        click('学会名册')
        assert p.locator('.ns-paper .ns-face').count()==4
        click('返回')
        click('其他平民视角')
        shot('party')
        click('伊莱亚斯')
        p.get_by_text('急救',exact=True).wait_for()
        click('返回')
        assert not errors, errors
        p.close()
        print(w,h,'replay, preferences, archive, cast OK',flush=True)
    browser.close()
