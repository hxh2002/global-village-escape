"""Exercise real builds with Chromium/Playwright. Pass a local preview URL and a screenshot directory."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import shutil, sys, json
out=Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
errors=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium') or shutil.which('google-chrome'),
        args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    for phone in [False,True]:
        suffix='-phone' if phone else ''
        page=browser.new_page(viewport=({'width':390,'height':844} if phone else {'width':1280,'height':720}),has_touch=phone)
        page.set_default_timeout(75000)
        page.on('console',lambda m:errors.append(m.text[:800]) if m.type=='error' else None)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.add_init_script("""
          localStorage.setItem('eev.settings.v1',JSON.stringify({quality:'medium'}));
          window.ctxs=[];
          window.AudioContext=class extends AudioContext { constructor(...args){ super(...args); ctxs.push(this) } };
          window.engines={};
          for(const func of ['createConvolver','createStereoPanner','createBufferSource']){
            const method=AudioContext.prototype[func];
            AudioContext.prototype[func]=function(...args){
              engines[func]=(engines[func]||0)+1;
              return method.apply(this,args);
            }
          }
        """)
        page.goto(sys.argv[1])
        def click(text):
            el=page.get_by_text(text,exact=True).last
            if phone:el.tap()
            else:el.click()
        def shot(name):
            if name in ('routes','telegraph','settings','locked'):
                page.locator('dialog[open]').wait_for()
            page.wait_for_timeout(900)
            if name in ('start','field'):
                nav=page.get_by_label('任务与方向')
                nav.get_by_role('img',name='朝屏幕',exact=False).wait_for()
                assert nav.locator('.fg-destination').count()==1
                bounds=nav.bounding_box()
                size=page.viewport_size
                assert 0 <= size['width']-bounds['x']-bounds['width'] < 35
                assert bounds['y']+bounds['height']<size['height']*.45
                people=page.locator('.fg-people').bounding_box()
                if size['width'] <= 730 and size['width'] <= size['height']:
                    assert people['y']+people['height'] < bounds['y'] < 100
                else:
                    assert bounds['y'] < 35 and people['x']+people['width'] < bounds['x']
                assert page.locator('.fg-crew .ns-face').evaluate_all('faces=>faces.every(f=>getComputedStyle(f).backgroundSize==="200% 200%")')
                assert page.locator('.fg-hud button:visible').evaluate_all('''buttons=>buttons.every(b=>{
                    const r=b.getBoundingClientRect();
                    return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest("button")===b;
                })''')
                if name=='start':
                    nav.get_by_text('查周三的客车名单',exact=True).wait_for()
                    assert nav.locator('.fg-help').count()==1
            targets=page.evaluate("""() => Array.from(document.querySelectorAll(
              document.querySelector('dialog[open]')?'dialog[open] button, dialog[open] input':'button, input'
            )).flatMap(el=>{
              let {width:w,height:h}=el.getBoundingClientRect();
              return w>0 && h>0 && (w<43.98 || h<43.98)?[[el.innerText||el.getAttribute('aria-label'),w,h]]:[];
            })""")
            print(name,suffix,'small targets',targets,'errors',errors,flush=True)
            if targets:errors.append(str(targets))
            page.screenshot(path=str(out/('after-'+name+suffix+'.png')))
        page.get_by_role('button',name='开始故事').wait_for()
        if phone:shot('menu')
        click('行动练习')
        click('电报校验')
        shot('telegraph')
        click('开始练习')
        if phone:click('按下电键')
        else:page.keyboard.press('e')
        page.get_by_text('准备下一字',exact=True).wait_for()
        click('返回')
        click('站区实习　/　熟悉两条路线')
        shot('routes')
        page.locator('dialog button').filter(has_text='东线' if phone else '西线').click()
        page.wait_for_function("document.querySelector('[aria-label=暂停]') !== null")
        shot('field')
        if phone:
            page.get_by_label('暂停',exact=True).tap()
        else:
            page.keyboard.down('w'); page.wait_for_timeout(700); page.keyboard.up('w')
            page.keyboard.press('Escape')
        page.get_by_text('行动暂停',exact=True).wait_for()
        page.locator('dialog').get_by_text('设置',exact=True).click()
        click('闪烁与闪光'); click('镜头震动')
        settings=page.evaluate("JSON.parse(localStorage.getItem('eev.settings.v1'))")
        assert settings['flashes']==False and settings['shake']==False
        if phone: shot('settings')
        click('完成')
        click('继续')
        page.locator('dialog[open]').wait_for(state='hidden')
        page.get_by_label('暂停',exact=True).click()
        click('退出行动')
        click('无限模式')
        page.get_by_text('通关第三章',exact=False).wait_for()
        assert not page.get_by_role('button',name='监管者').count()
        if phone:shot('locked')
        click('返回')
        page.get_by_role('button',name='开始故事').click()
        page.get_by_label('暂停动画').click()
        shot('opening')
        click('跳过动画')
        click('我去东楼二层')
        page.get_by_label('暂停',exact=True).wait_for()
        shot('start')
        page.get_by_text('查周三的客车名单', exact=True).wait_for()
        page.get_by_label('剩余时间 08:00').wait_for()
        page.get_by_role('button',name='捡石子').click()
        page.get_by_role('button',name='扔石子').click()
        page.get_by_label('任务与方向').get_by_text('石子已扔出',exact=False).wait_for()
        sound=page.evaluate('()=>({engines,contexts:ctxs.map(c=>c.state)})')
        print('Audio',sound,flush=True)
        assert 'running' in sound['contexts'] and sound['engines'].get('createConvolver',0)>=3
        page.close()
    browser.close()
print(json.dumps(errors,ensure_ascii=False))
assert not errors
