"""Run against a static build. Capture the real canvas without save or game hooks."""
from pathlib import Path
import shutil, sys
from playwright.sync_api import sync_playwright

url, folder = sys.argv[1:3]
out = Path(folder)
out.mkdir(exist_ok=True, parents=True)
errors = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=shutil.which('chromium') or shutil.which('google-chrome'),
        args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for width, height in [(1280, 720), (390, 844)]:
        phone = width < 500
        page = browser.new_page(viewport=dict(width=width, height=height), has_touch=phone)
        page.set_default_timeout(90000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text[:1000]) if m.type == 'error' else None)
        def action(title):
            button = page.get_by_role('button', name=title).last
            button.tap() if phone else button.click()
        def cut(name, delay=150):
            page.locator('[data-shot="%s"][data-ready=true]' % name).wait_for()
            page.wait_for_timeout(delay)
            assert page.locator('canvas').count() == 1
            assert page.evaluate("""() => [...document.querySelectorAll('section.ns-film button')].every(b=>{
               const r=b.getBoundingClientRect();
               return r.width>=44 && r.height>=44 && r.x>=0 && r.right<=innerWidth+1 && r.bottom<=innerHeight+1;
            })""")
            page.screenshot(path=str(out / f'{page.viewport_size["width"]}-{name}.png'))
            print(width, name, errors, flush=True)
        if phone:
            page.emulate_media(reduced_motion='reduce')
            page.add_init_script("localStorage.setItem('eev.settings.v1',JSON.stringify({quality:'low',muted:true}))")
        page.goto(url)
        action('开始故事')
        cut('book', 1450)
        action('下一幕')
        cut('portrait', 880)
        action('暂停动画')
        page.wait_for_timeout(670)
        page.locator('[data-shot="portrait"].is-paused').wait_for()
        action('播放动画')
        action('下一幕')
        cut('lift')
        if phone:
            action('挪开印章')
        else:
            # A short, wrong-direction gesture must not submit the comparison.
            page.mouse.move(490, 280)
            page.mouse.down()
            page.mouse.move(572, 280, steps=3)
            page.mouse.up()
            assert page.locator('[data-shot="lift"]').count()
            page.mouse.move(480, 280)
            page.mouse.down()
            page.mouse.move(295, 285, steps=5)
            page.mouse.up()
        cut('align')
        if phone:
            page.set_viewport_size(dict(width=568,height=320))
            cut('align', 500)
            action('对齐日期栏')
            page.set_viewport_size(dict(width=width,height=height))
        else:
            page.mouse.move(780, 400)
            page.mouse.down()
            page.mouse.move(785, 205, steps=5)
            page.mouse.up()
        cut('proof')
        page.keyboard.press('e') if not phone else action('下一幕')
        cut('parcel', 1750)
        action('下一幕')
        cut('station', 1650)
        page.get_by_text('候车室关门了。', exact=False).wait_for()
        action('下一幕')
        action('进入站区')
        page.get_by_label('剩余时间 08:00').wait_for()
        page.wait_for_timeout(750)
        assert page.get_by_label('剩余时间 08:00').count() == 1
        page.get_by_text('图书管理员 · 林秋').wait_for()
        assert page.evaluate("localStorage.getItem('eev.nightShift.book.v1')") is None
        page.screenshot(path=str(out / f'{width}-street.png'))
        action('投响片')
        page.get_by_label('任务与方向').get_by_text('响片已投出', exact=False).wait_for()
        page.close()
        print(width, 'entry & control OK', flush=True)
    browser.close()
assert not errors, errors
