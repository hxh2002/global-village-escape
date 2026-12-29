"""Run against a static build. Capture the real canvas without save or game hooks."""
from pathlib import Path
import os, shutil, sys
from playwright.sync_api import sync_playwright

url, folder = sys.argv[1:3]
out = Path(folder)
out.mkdir(exist_ok=True, parents=True)
errors = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv('CHROME') or shutil.which('chromium') or shutil.which('google-chrome'),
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
        action('衣装')
        page.get_by_label('拖动旋转角色', exact=False).wait_for()
        edition = page.get_by_role('button', name='六头身', exact=True)
        assert edition.get_attribute('aria-pressed') == 'true'
        assert page.locator('.tailor-cast .ns-illustrated').count() == 4
        page.wait_for_timeout(750)
        page.screenshot(path=str(out / f'{width}-tailor.png'))
        action('六头身')
        assert edition.get_attribute('aria-pressed') == 'false'
        assert page.locator('.tailor-cast .ns-illustrated').count() == 0
        action('返回')
        page.reload()
        action('衣装')
        assert edition.get_attribute('aria-pressed') == 'false'
        action('六头身')
        action('近景')
        page.wait_for_timeout(600)
        page.screenshot(path=str(out / f'{width}-close.png'))
        action('雨季来信')
        action('试跑')
        action('穿上这套衣装')
        action('返回')
        action('衣装')
        assert edition.get_attribute('aria-pressed') == 'true'
        assert page.get_by_role('button', name='雨季来信').get_attribute('aria-pressed') == 'true'
        action('返回')
        action('开始故事')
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
        cut('portrait', 880)
        action('暂停动画')
        page.wait_for_timeout(670)
        page.locator('[data-shot="portrait"].is-paused').wait_for()
        action('播放动画')
        page.locator('.nc-memory .nc-photo').wait_for()
        page.wait_for_timeout(410)
        page.screenshot(path=str(out / f'{width}-family.png'))
        assert '缺车次' in page.locator('.nc-missing').inner_text()
        action('下一幕')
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
        cut('book', 1300)
        action('下一幕')
        cut('proof')
        page.keyboard.press('e') if not phone else action('下一幕')
        cut('parcel', 1750)
        action('下一幕')
        cut('station', 1150)
        action('回看对白')
        page.get_by_role('dialog',name='回看对白').wait_for()
        assert '候车室关门了' in page.locator('.nc-transcript').inner_text()
        page.keyboard.press('Escape')
        page.locator('[data-shot="station"]').wait_for()
        action('下一幕')
        page.get_by_text('玛拉塞给林秋的纸条').wait_for()
        assert page.get_by_role('button', name='重听本句').count() == 0
        action('下一幕')
        action('商量分工')
        page.get_by_role('dialog',name='出发前的约定').wait_for()
        page.wait_for_timeout(1050)
        assert page.locator('.survey').evaluate('el=>el.scrollHeight<=el.clientHeight+1')
        page.screenshot(path=str(out / f'{width}-meeting.png'))
        if not phone:
            warehouse = page.locator('.nc-choices').get_by_role('button',name='乙仓')
            warehouse.focus()
            page.keyboard.press('Space')
            page.get_by_role('button', name='我去乙仓').wait_for()
            page.locator('.nc-choices').get_by_role('button',name='东楼二层').click()
        action('我去东楼二层')
        page.get_by_label('剩余时间 08:00').wait_for()
        page.wait_for_timeout(750)
        assert page.get_by_label('剩余时间 08:00').count() == 1
        page.get_by_text('图书管理员 · 林秋').wait_for()
        assert page.evaluate("localStorage.getItem('eev.nightShift.book.v1')") is None
        page.screenshot(path=str(out / f'{width}-street.png'))
        action('寻人手记')
        page.get_by_role('dialog',name='寻人手记').wait_for()
        assert '南岸' not in page.locator('.nc-pages').inner_text()
        page.screenshot(path=str(out / f'{width}-notes.png'))
        action('人物')
        assert '刘建平' in page.locator('.nc-pages').inner_text()
        assert page.locator('.nc-bio .ns-face').evaluate_all(
            'faces=>faces.length===4 && faces.every(e=>e.offsetWidth===e.offsetHeight)')
        action('查看地图与分工')
        page.get_by_role('dialog', name='站区地图').wait_for()
        page.screenshot(path=str(out / f'{width}-plan.png'))
        action('收起地图')
        assert not page.get_by_role('button',name='校订').count()
        assert not page.get_by_role('button',name='交互（E） · 交互').count()
        action('捡石子')
        page.get_by_role('button',name='扔石子').wait_for()
        page.wait_for_timeout(760)
        page.screenshot(path=str(out / f'{width}-arc.png'))
        action('扔石子')
        page.get_by_label('任务与方向').get_by_text('石子已扔出', exact=False).wait_for()
        page.close()
        print(width, 'entry & control OK', flush=True)
    browser.close()
assert not errors, errors
