"""Run with a preview URL and output directory. Exercise the public controls only."""
import os
import shutil
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

url, folder = sys.argv[1:3]
shots = Path(folder)
shots.mkdir(parents=True, exist_ok=True)
errors = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv('CHROME') or shutil.which('chromium') or shutil.which('google-chrome'),
        args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader'])
    p = browser.new_page(viewport={'width': 1180, 'height': 736})
    p.set_default_timeout(120000)
    p.on('pageerror', lambda error: errors.append(str(error)))
    p.add_init_script("localStorage.setItem('eev.settings.v1',JSON.stringify({quality:'low',muted:true}))")
    p.goto(url)
    def click(name):
        p.get_by_role('button', name=name, exact=True).click()
    def shot(name):
        p.wait_for_function("""() => {
            const d = document.querySelector('dialog[open]');
            return !d || getComputedStyle(d).opacity === '1';
        }""")
        p.wait_for_timeout(500)
        p.screenshot(path=str(shots / (name+'.png')))
        print(name, flush=True)
    key = p.keyboard.press
    click('开始故事')
    p.locator('[data-ready=true]').wait_for()
    click('跳过动画')
    p.get_by_role('dialog', name='出发前的约定').wait_for()
    p.set_viewport_size({'width': 390, 'height': 844})
    shot('meeting')
    assert p.locator('.nc-start').evaluate('e => e.scrollHeight <= e.clientHeight + 1')
    p.set_viewport_size({'width': 1180, 'height': 736})
    shot('ready')
    key('ArrowDown')
    p.get_by_role('button', name='我去乙仓').wait_for()
    key('ArrowUp')
    key('e')
    p.get_by_label('剩余时间 08:00').wait_for()
    p.get_by_role('button', name='沿路线行走').wait_for()
    key('m')
    p.locator('.nc-site:focus').wait_for()
    key('ArrowUp')
    assert p.locator('.nc-site:focus').inner_text().startswith('4')
    shot('plan')
    key('e')
    p.locator('.fg-destination').filter(has_text='泵房').wait_for()
    key('c')
    p.get_by_role('button', name='停止带路').wait_for()
    shot('follow')
    p.keyboard.down('w')
    p.get_by_role('button', name='沿路线行走').wait_for()
    key('Escape')
    p.get_by_role('dialog', name='暂停').wait_for()
    p.keyboard.up('w')
    click('操作说明')
    shot('controls')
    key('Escape')
    click('退出行动')
    p.get_by_role('dialog', name='退出本次行动').wait_for()
    key('Escape')
    click('继续')
    p.get_by_role('button', name='沿路线行走').wait_for()
    p.set_viewport_size({'width': 390, 'height': 844})
    click('沿路线行走')
    p.get_by_role('button', name='停止带路').wait_for()
    shot('portrait')
    click('停止带路')
    p.get_by_role('button', name='沿路线行走').wait_for()
    click('寻人手记')
    assert '南岸' not in p.locator('.nc-pages').inner_text()
    key('Escape')
    click('暂停')
    click('退出行动')
    click('确认退出')
    p.get_by_role('button',name='开始故事').wait_for()
    assert not errors, errors
    browser.close()
    print('Route selection, assistance, manual override and pause OK')
