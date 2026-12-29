"""Use visible controls to reach both Monday scenes, starting at a South Bank save."""
import json
import os
import re
from pathlib import Path
import shutil
import sys
from playwright.sync_api import sync_playwright

url, output = sys.argv[1:3]
out = Path(output)
out.mkdir(exist_ok=True, parents=True)
def run(browser, phone):
    w,h = (390,844) if phone else (1280,720)
    page=browser.new_page(viewport={'width':w,'height':h},has_touch=phone)
    errors=[]
    page.set_default_timeout(30000)
    page.on('pageerror',lambda e: errors.append(str(e)))
    key='eev.nightShift.book.v1'
    profile={'runs':1,'pages':4,'finds':0,'endings':['home'],'cleared':2,'replies':2 if phone else 1}
    page.add_init_script("""if(!localStorage.getItem('%s')){
      localStorage.setItem('%s',JSON.stringify(%s))
      localStorage.setItem('eev.settings.v1',JSON.stringify({quality:'low'}))
    }"""%(key,key,json.dumps(profile)))
    def read():
        return page.evaluate("JSON.parse(localStorage.getItem('%s'))"%key)
    def button(name):
        return page.get_by_role('button',name=name,exact=True)
    def press(b):
        if phone:
            b.tap()
        else:
            b.click()
    def snap(name):
        page.wait_for_timeout(475)
        page.screenshot(path=str(out/(('phone-' if phone else 'desk-')+name+'.png')))
        print('phone' if phone else 'desktop',name,flush=True)
    try:
        page.goto(url)
        press(button('前往旧站台'))
        button('打开控制盘').wait_for(timeout=90000)
        snap('arrival')
        press(button('打开控制盘'))
        for i,label in enumerate(['去道岔房','去报务台','核对车次']):
            snap('plate'+str(i))
            for k in range(50):
                if button(label).count():
                    break
                # Read the number of turns from the in-game notebook once per piece.
                press(button('看维修笔记'))
                tile=page.locator('.rotor[data-tip=true]')
                assert tile.count()==1
                steps=int(re.search(r'转 (\d+) 次',page.locator('p[role=status]').inner_text())[1])
                piece=page.get_by_role('button',name=tile.get_attribute('aria-label').split('　')[0])
                for _ in range(steps):
                    press(piece)
                if i==0 and k==0:
                    progress=read()['board']
                    press(button('保存并返回'))
                    press(button('继续旧站台'))
                    button('看维修笔记').wait_for()
                    assert read()['board']==progress
                if i==2 and k==9:
                    snap('partial')
            assert button(label).count()
            snap('complete'+str(i))
            press(button(label))
        press(page.locator('.option').first)
        assert page.locator('p[role=status]').count() and read()['cleared']==2
        snap('manifest')
        press(page.locator('.option').nth(1))
        press(button('回学校交回执' if phone else '去图书室还书'))
        snap('monday')
        assert read()['cleared']==3 and read()['returns']==(2 if phone else 1)
        press(button('回到站台'))
        snap('menu')
        press(button('无限模式'))
        page.get_by_role('button',name='监管者').wait_for()
        assert not errors,errors
    except Exception:
        print(errors, read())
        snap('failed')
        raise
    finally:
        page.close()

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROME') or shutil.which('chromium') or shutil.which('google-chrome'),
                         args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    for phone in (False,True):
        run(b,phone)
    b.close()
