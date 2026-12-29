"""Run South Bank from an old save with DOM input. No access to game internals."""
import os
import shutil
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

url, output = sys.argv[1:3]
out = Path(output)
out.mkdir(exist_ok=True, parents=True)
# Only control the clock. Keep the app's real renderer, event handlers and storage.
init = """
localStorage.setItem('eev.settings.v1', JSON.stringify({quality:'low'}))
localStorage.setItem('eev.nightShift.book.v1', JSON.stringify({runs:1,cleared:1,pages:4,finds:0,endings:['home']}))
const raf = window.requestAnimationFrame.bind(window)
let manual = false, t = 0, pending = []
window.requestAnimationFrame = f => manual ? -pending.push(f) : raf(now => manual ? pending.push(f) : f(now))
window.freeze = () => { manual = true; t = performance.now() }
window.advance = n => {
  while(n-- > 0) {
    t += 100
    pending.splice(0).forEach(f => f(t))
  }
}
"""
def run(browser, touch):
    w,h = (390,844) if touch else (1280,720)
    page = browser.new_page(viewport={'width':w,'height':h}, has_touch=touch)
    page.set_default_timeout(70000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script(init)
    page.goto(url)
    page.get_by_role('button',name='前往南岸').click()
    page.wait_for_selector('.shore-dialog h1')
    page.wait_for_timeout(800)
    page.evaluate('freeze()')
    page.wait_for_timeout(300)

    def frames(n):
        page.evaluate('advance', n)
        page.wait_for_timeout(35)

    def capture(tag):
        if tag in ('gate','call','end'):
            frames(8)
        prefix = 'phone' if touch else 'desk'
        page.screenshot(path=str(out / f'{prefix}-{tag}.png'))
        print(prefix,tag,page.locator('.south').inner_text()[:40].replace('\n',' '),flush=True)

    def point(selector):
        return page.locator(selector).evaluate('e=>{const b=e.getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]}')

    def press(key='e', target=None):
        if touch:
            page.touchscreen.tap(*point(target or ('.shore-act' if not page.locator('article[data-page]').count() else 'button[data-selected=true]')))
        else:
            page.keyboard.press(key)
        page.wait_for_timeout(60)

    def go(on):
        if touch:
            if on:
                page.mouse.move(*point('.shore-pad button:nth-child(2)'))
                page.mouse.down()
            else:
                page.mouse.up()
        elif on:
            page.keyboard.down('d')
        else:
            page.keyboard.up('d')

    def jump(n):
        press('Space','.shore-jump')
        frames(n)

    def stop():
        go(False)
        frames(1)
        assert page.locator('.shore-act').count(),page.locator('.south').inner_text()
        press()

    def choose_second():
        if not touch:
            press('ArrowRight')
        press('e','article footer button:nth-child(2)')

    def book():
        return page.evaluate("JSON.parse(localStorage.getItem('eev.nightShift.book.v1'))")

    try:
        capture('intro')
        press()
        frames(1)
        capture('start')
        press('j','[aria-label=随身记录]')
        assert page.locator('article[data-page=log]').count()
        press()
        go(True)
        frames(15)
        capture('edge')
        jump(14)
        stop()
        capture('gate')
        press()
        assert book()['south'] == 1
        go(True)
        frames(29)
        jump(27)
        stop()
        press()
        assert page.locator('p[role=status]').count()
        capture('motor')
        choose_second()
        assert book()['south'] == 2
        go(True)
        frames(27)
        capture('boat')
        frames(31)
        go(False)
        capture('lamp')
        frames(9)
        go(True)
        frames(5)
        jump(14)
        stop()
        capture('shift')
        press()
        assert book()['south'] == 3
        go(True)
        frames(28)
        jump(17)
        stop()
        capture('dial')
        choose_second()
        capture('call')
        if touch:
            choose_second()
        else:
            press()
        capture('end')
        assert book()['cleared'] == 2 and book()['south'] == 0
        assert book()['replies'] == (2 if touch else 1)
        if touch:
            press('e','article[data-page=end] footer button:first-child')
            page.locator('.pumphouse').wait_for(state='attached')
            frames(2)
            assert '七号门接到刘老师' in page.locator('.pumphouse').inner_text()
            page.touchscreen.tap(*point('.pumphouse header button'))
        else:
            press()
        frames(2)
        assert page.get_by_role('button', name='重访南岸').count()
        assert page.get_by_role('button', name='前往旧站台').count()
        assert not errors, errors
    except Exception:
        print(page.locator('body').inner_text()[:250],errors)
        page.screenshot(path=str(out/'failed.png'))
        raise
    finally:
        page.close()

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROME') or shutil.which('chromium') or shutil.which('google-chrome'),
                         args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    for phone in (False,True):
        run(b, phone)
    b.close()
