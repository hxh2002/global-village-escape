"""Exercise the chapter gate with disposable browser profiles, never the player's save."""
import json
import os
from pathlib import Path
import shutil
import sys
from playwright.sync_api import sync_playwright

url, output = sys.argv[1:3]
out = Path(output)
out.mkdir(exist_ok=True, parents=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv('CHROME') or shutil.which('chromium') or shutil.which('google-chrome'),
        args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    for cleared in [0, 1, 2, 3]:
        page = browser.new_page(viewport={"width": 1024, "height": 768})
        page.set_default_timeout(80000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        journal = {"cleared": cleared, "runs": cleared, "pages": 4 if cleared else 0,
                   "finds": 0, "endings": ["paper"] if cleared else []}
        page.add_init_script("""
          localStorage.setItem('eev.settings.v1', JSON.stringify({quality:'low'}));
          localStorage.setItem('eev.nightShift.book.v1', JSON.stringify(%s));
        """ % json.dumps(journal))
        page.goto(url + "?autoplay=custodian&ff=90")
        page.get_by_role("button", name="无限模式").click()
        guard = page.get_by_role("button", name="监管者")
        if cleared < 3:
            page.get_by_text("通关第三章", exact=False).wait_for()
            assert guard.count() == 0
            page.get_by_role("button", name="返回").click()
            assert page.get_by_role("button", name="重返站台").count() == int(cleared > 0)
            assert page.get_by_role("button", name="南岸").count() == int(cleared > 0)
        else:
            guard.click()
            page.get_by_text("无限模式 · 监管者").wait_for()
            page.get_by_role("button", name="开始行动").click()
            page.get_by_label("暂停", exact=True).wait_for()
            page.get_by_text("点名", exact=True).first.wait_for()
            page.screenshot(path=str(out / "unlocked.png"))
            page.keyboard.press("Escape")
            page.get_by_text("退出行动", exact=True).click()
            assert page.evaluate("JSON.parse(localStorage.getItem('eev.nightShift.book.v1'))") == journal
        assert not errors, errors
        print("Chapter progress", cleared, "gate OK", flush=True)
        page.close()
    browser.close()
