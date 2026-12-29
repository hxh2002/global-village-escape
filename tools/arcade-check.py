"""Exercise the exact offline ZIP in Chromium. No network or live account required."""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import os
import sys
import re
from playwright.sync_api import sync_playwright

package = Path(sys.argv[1])
dest = Path(sys.argv[2]) if len(sys.argv) > 2 else Path('.sim/mini')
dest.mkdir(parents=True, exist_ok=True)
errors = []

# Drive the game's animation clock, leaving browser event dispatch and layout alone.
clock = """
let tickTime = 1, uid = 0;
const frames = new Map();
window.requestAnimationFrame = fn => {frames.set(++uid,fn);return uid};
window.cancelAnimationFrame = id => frames.delete(id);
window.advance = n => {
  for(let i=0;i<n;i++){
    tickTime+=50;
    const q=[...frames.values()];
    if(q.length>1)throw Error("Duplicate animation frame");
    frames.clear();
    for(const f of q)f(tickTime);
  }
};
window.frameCount = () => frames.size;
"""
bridge = """
window.calls=[];
window.xhs = {launchOptions:{miniToolEnv:{buildVersion:9550003}},miniTool:{
 getWindowInfo:async()=>({windowWidth:innerWidth,windowHeight:innerHeight,safeArea:{top:29,left:0,right:innerWidth,bottom:innerHeight-20},menuButtons:{capsule:{width:80,height:36,bottom:74}}}),
 getStorage:async({key})=>({data:key.endsWith('best.v1')?'10':''}),
 setStorage:async params=>{calls.push(params);return {errMsg:'setStorage:ok'}}
}};
"""
with TemporaryDirectory() as folder, ZipFile(package) as z, sync_playwright() as pw:
    files=z.namelist()
    assert len(set(files))==len(files)<=2000 and z.testzip() is None
    assert [n for n in files if n.endswith('.html')]==['index.html']
    assert 0<package.stat().st_size<=10*1024**2
    assert sum(f.file_size for f in z.infolist())<=30*1024**2
    for f in z.infolist():
        assert (f.external_attr>>16)&0o170000!=0o120000
        assert re.fullmatch(r'[a-zA-Z0-9_-]+\.(html|css|js|json|woff2|png)',f.filename)
    html=z.read('index.html').decode()
    assert '<script defer src="./game.js"></script>' in html
    assert not re.search(r'<base|type=.module|<script(?! defer)|\son\w+=|https?://',html)
    assert not re.search(rb'eval\(|new Function\(|fetch\(|XMLHttpRequest|WebSocket|localStorage|sessionStorage|https?://',z.read('game.js'))
    assert all(name in files for name in re.findall(r'(?:href="|src="|url\()\./([\w.-]+)',html+z.read('game.css').decode()))
    print('ZIP',package.stat().st_size,sum(f.file_size for f in z.infolist()),files)
    z.extractall(folder)
    url=(Path(folder)/'index.html').as_uri()
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME'))
    def setup(w,h,extra='',js=True):
        page=browser.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,java_script_enabled=js)
        page.set_default_timeout(4000)
        page.on('pageerror', lambda e:errors.append(str(e)))
        page.on('request',lambda req:errors.append(req.url) if not req.url.startswith('file:') else None)
        page.context.set_offline(True)
        if extra:
            page.add_init_script(extra)
        page.goto(url)
        return page
    p=setup(390,844,js=False)
    assert '修好四处设施' in p.locator('body').inner_text()
    p.close()
    def shot(name):
        p.screenshot(path=str(dest/(name+'.png')))
    def tap(id):
        p.locator('#'+id).tap()
    # Real touch dispatch, no artificial clock.
    p=setup(390,844)
    p.locator('#start').wait_for()
    p.wait_for_timeout(340)
    shot('home')
    tap('area')
    assert p.locator('.district').count()==2
    tap('area1')
    assert '东塔夜市' in p.locator('#area').inner_text()
    p.wait_for_timeout(280)
    shot('market')
    tap('custodian');tap('start')
    assert p.locator('#stop0').is_visible() and not p.locator('#act').count()
    tap('close');tap('civilian');tap('start')
    p.wait_for_timeout(170)
    assert '东塔夜市' in p.locator('body').inner_text()
    shot('tower')
    tap('turnRight');tap('pause');tap('exit');tap('areaNext')
    assert '转运总站' in p.locator('#area').inner_text()
    tap('crew');tap('f2');shot('bosses')
    front=p.locator('#portrait').screenshot()
    tap('nextAngle')
    assert p.locator('#portrait').screenshot()!=front
    tap('prevAngle')
    tap('pick5')
    assert not p.locator('#confirm').count()
    tap('rival')
    assert '二周目通关解锁' in p.locator('#custodian').inner_text()
    assert not p.locator('#express,#endless').count()
    assert '可解锁 玛拉' in p.locator('#challenge').inner_text()
    tap('challenge')
    assert not p.locator('#endless').count()
    assert p.locator('#stop1').is_disabled()
    shot('stops')
    tap('close');tap('crew');tap('pick4')
    assert p.locator('#unlock').count()==1 and p.locator('#confirm').count()==0
    tap('unlock');tap('stop0')
    assert p.locator('#jump').count()==1
    tap('pause');tap('exit')
    p.close()
    p=setup(390,844,bridge+"xhs.miniTool.getStorage=async({key})=>({data:key.endsWith('chase.v1')?'[7,1,8,0,5,3]':'10'})")
    tap('challenge')
    assert p.locator('#endless').count()==1
    shot('full')
    tap('endless')
    assert '1/2' not in p.locator('#foe').inner_text()
    tap('pause')
    assert '火花芯片' in p.locator('.powers').inner_text()
    tap('exit')
    tap('crew');tap('f2');tap('pick5');tap('confirm')
    assert '转运员' in p.locator('#crew').inner_text()
    tap('start')
    assert p.locator('#act').inner_text()=='攻击'
    p.set_viewport_size({'width':844,'height':390})
    tap('route');p.wait_for_timeout(200)
    shot('hunter')
    tap('pause');tap('exit')
    p.set_viewport_size({'width':390,'height':844})
    tap('civilian');tap('start')
    p.wait_for_timeout(150)
    assert p.locator('.actionPad button:visible').all_inner_texts()==['疾跑','捡石子'] and p.locator('#route').is_visible()
    shot('station')
    tap('route')
    p.get_by_role('button',name='维修',exact=True).wait_for(timeout=15000)
    assert p.locator('#talent').is_hidden()
    action_box=p.locator('#act').bounding_box()
    tap('act')
    p.get_by_role('button',name='维修中').wait_for()
    assert p.locator('#act').bounding_box()==action_box
    assert p.locator('#route').is_hidden() and p.locator('#one').is_hidden()
    tap('talent')
    p.wait_for_timeout(180)
    assert p.locator('#talent').is_disabled()
    shot('repair')
    p.close()
    print('Touch, mode and role selection, route, repair, talent and rotation passed')
    p=setup(390,844,clock+bridge)
    def step(n):
        p.evaluate('n=>advance(n)',n)
    def click(id):
        p.evaluate('id=>document.getElementById(id).click()',id)
    step(4)
    assert p.locator('#best').inner_text()=='000010'
    assert p.locator('.head').bounding_box()['y']>=74
    click('start')
    assert p.locator('#timer').inner_text()=='04:00'
    step(30)
    assert '捡石子' in p.locator('#one').inner_text()
    route_box=p.locator('#route').bounding_box()
    assert p.locator('#act,#two,#talent').evaluate_all('a=>a.every(b=>b.hidden&&b.disabled)')
    tap('one');step(9)
    assert '扔石子' in p.locator('#one').inner_text()
    shot('aim')
    p.keyboard.press('q');step(6)
    assert p.locator('#one').is_disabled() and p.locator('#one').is_hidden()
    shot('throw')
    step(16)
    assert p.locator('#one').is_hidden() and p.locator('#route').bounding_box()==route_box
    assert p.locator('#route').is_enabled()
    p.keyboard.down('w');step(4)
    assert p.locator('#stamina').evaluate('e=>e.style.width')=='50px'
    p.keyboard.down('Shift');step(8)
    assert p.locator('#sprint').get_attribute('aria-pressed')=='true'
    assert p.locator('#stamina').evaluate('e=>parseInt(e.style.width)')<50
    p.keyboard.up('Shift');step(3);p.keyboard.up('w')
    assert p.locator('#sprint').get_attribute('aria-pressed')=='false'
    p.evaluate("window.dispatchEvent(new Event('blur'))")
    t=p.locator('#timer').inner_text()
    step(200)
    assert p.evaluate('frameCount()')==0 and p.locator('#timer').inner_text()==t
    click('resume');step(20)
    assert p.evaluate('frameCount()')==1 and p.locator('#timer').inner_text()!=t
    # The mock clock advances 50 ms per frame, 5 seconds per batch.
    for _ in range(48):
        step(100)
        if p.locator('#retry').count():break
    assert p.locator('#retry').count()==1
    assert p.evaluate('frameCount()')==0
    assert p.evaluate("calls.length>0 && +calls[0].data>10")
    shot('result')
    click('retry');step(10)
    assert p.locator('#timer').inner_text()=='04:00'
    click('pause');click('exit');click('challenge');click('stop0')
    step(22);p.keyboard.press('Space');step(5);click('power');step(2)
    assert p.locator('#power').is_disabled()
    shot('challenge')
    step(500)
    assert p.locator('#retry').count()+p.locator('[id^=perk]').count()>0
    p.close()
    # Keep the left thumb on the stick as a second finger holds sprint.
    # Exercise both the normal PointerEvent route and the WebView fallback.
    for fallback in ('',';window.PointerEvent=undefined'):
        p=setup(390,844,clock+bridge+fallback)
        click('start');step(4)
        session=p.context.new_cdp_session(p)
        def finger(selector,k):
            r=p.locator(selector).bounding_box()
            return dict(id=k,x=r['x']+r['width']/2,y=r['y']+r['height']/2)
        def touch(kind,points):
            session.send("Input.dispatchTouchEvent",{"type":kind,"touchPoints":points})
            step(4)
        stick=finger('#joystick',1)
        sprint=finger('#sprint',2)
        touch('touchStart',[stick])
        stick['x']+=42
        touch('touchMove',[stick])
        assert p.locator('#stamina').evaluate("e=>e.style.width")=='50px'
        touch('touchStart',[stick,sprint])
        assert p.locator('#sprint').get_attribute('aria-pressed')=='true'
        assert p.locator('#stamina').evaluate("e=>parseInt(e.style.width)")<50
        touch('touchEnd',[])
        assert p.locator('#sprint').get_attribute('aria-pressed')=='false'
        p.close()
    print('Hold-to-sprint on multi-touch and touch fallback passed')
    def fight():
        step(25);click('power')
        step(55);click('jump')
        step(72);click('power')
        step(145)
    # Pin the reward draw in this scenario. Some high-damage perks and
    # the new healing ticket can now win a round even with no input.
    p=setup(390,844,clock+bridge+"Math.random=()=>.99;")
    click('challenge');click('stop0');fight()
    assert p.locator('[id^=perk]').count()==3
    assert not p.evaluate("calls.some(c=>c.key.endsWith('chase.v1'))")
    click('perk2')  # Ticket magnet leaves damage and health unchanged.
    step(2)
    assert '2/2' in p.locator('#foe').inner_text()
    fight()
    assert '新解锁 玛拉' in p.locator('.summary').inner_text()
    assert p.evaluate("calls.some(c=>c.key.endsWith('chase.v1')&&JSON.parse(c.data).length===1)")
    shot('reward')
    click('exit');click('crew');click('pick1');click('confirm')
    assert '玛拉' in p.locator('#crew').inner_text()
    click('challenge')
    assert '林秋' in p.locator('#runCrew').inner_text()
    click('runCrew');click('runner1');click('kit2')
    assert '玛拉' in p.locator('#runCrew').inner_text() and p.locator('#kit2').get_attribute('aria-pressed')=='true'
    click('runCrew');click('runner0');click('kit0')
    assert not p.locator('#stop1').is_disabled() and p.locator('#stop2').is_disabled()
    click('stop1');step(500)
    assert '追击失败' in p.locator('#overlay').inner_text()
    click('exit');click('challenge')
    assert p.locator('#stop2').is_disabled()
    p.close()
    # A corrupt ticket must never be replaced by a smaller local value.
    p=setup(390,844,clock+bridge+"xhs.miniTool.getStorage=async({key})=>({data:key.endsWith('chase.v1')?'99':'10'})")
    click('challenge')
    assert p.locator('#stop1').is_disabled()
    click('stop0');fight()
    p.evaluate("document.querySelector('[id^=perk]').click()")
    fight()
    assert '仅本次有效' in p.locator('#progress').inner_text()
    assert not p.evaluate("calls.some(c=>c.key.endsWith('chase.v1'))")
    p.close()
    # Restore five abilities, beat the final pair and enter the new side.
    p=setup(390,844,clock+bridge+"xhs.miniTool.getStorage=async({key})=>({data:key.endsWith('chase.v1')?'[7,1,8,0,5]':'10'})")
    assert '二周目通关解锁' in p.locator('#custodian').inner_text()
    click('challenge')
    assert not p.locator('#endless').count()
    click('stop5');step(3)
    assert '强化 园丁' in p.locator('#foe').inner_text()
    shot('elite')
    # Dodge the opening cone and train, then time double jumps for the
    # fences. Idling invites the enhanced bosses to repeat ground attacks.
    for n,jumps in enumerate(((3,4,7,8),(3,4,11,12,16,17))):
        for i in range(70):
            if p.locator('#retry,[id^=perk]').count():break
            if not p.locator('#power').is_disabled():click('power')
            if i in jumps:click('jump')
            step(6)
        if n==0:
            p.evaluate("document.querySelector('[id^=perk]').click()")
            step(2)
            assert '强化 转运员' in p.locator('#foe').inner_text()
    assert '无尽模式已开放' in p.locator('#overlay').inner_text()
    assert p.evaluate("calls.some(c=>c.key.endsWith('chase.v1')&&JSON.parse(c.data).length===6)")
    click('next');step(5)
    assert p.locator('#act').inner_text()=='攻击'
    p.close()
    # Public controls only. With the four-minute limit, seed 4 yields two
    # escapes (draw), while seed 1 gets at least three out (win).
    for seed,expected,outcome in [(4,'势均力敌','draw'),(1,'逃离成功','escaped')]:
        p=setup(390,844,clock+";Date.now=()=>"+str(seed))
        actions=p.evaluate("""() => {
            const button=id=>document.getElementById(id), tap=id=>{
                if(button(id).hidden||button(id).disabled)throw Error('unavailable '+id);
                button(id).click();
            };
            const actions=[];
            tap('start'); advance(2);
            for(let i=0;i<2400&&!button('retry');i++){
                const a=button('act').textContent;
                if(['维修','拉闸','解救','扶起','快进'].includes(a)){
                    tap('act'); actions.push(a);
                }else if(a==='校验'){
                    advance(23);
                    if(button('act').textContent===a){tap('act');actions.push(a);}
                }else if(a==='维修中'&&!button('talent').disabled){
                    tap('talent'); actions.push('校订');
                }else if(['互动','翻墙','躲藏','包扎'].includes(a)&&!button('route').hidden&&button('route').textContent==='带路'){
                    tap('route');
                }
                advance(2);
            }
            return actions;
        }""")
        assert {'维修','校订','校验','拉闸','快进'}.issubset(actions)
        assert expected in p.locator('#overlay').inner_text()
        shot(outcome)
        p.close()
    for bad in ["xhs.launchOptions=undefined", "xhs.miniTool.getStorage=async()=>{throw Error('no access')}"]:
        p=setup(320,568,clock+bridge+bad)
        step(5)
        assert p.locator('#best').inner_text()=='000000'
        click('challenge');click('stop0');step(500)
        assert p.locator('#retry').count()==1 and p.evaluate('calls.length')==0
        p.close()
    # Rotation uses only the production controls. The held player stays at
    # spawn and the HUD remains reachable after a full revolution.
    p=setup(320,568,clock)
    click('areaNext');click('start');step(5)
    poses=[]
    for i in range(8):
        poses.append(p.locator('#scene').screenshot())
        click('turnRight');step(9)
    assert len(set(poses))==8
    p.keyboard.press('BracketLeft');step(10)
    p.keyboard.press('BracketRight');step(10)
    click('route');step(12)
    assert p.locator('#route').inner_text()=='停止'
    click('pause');click('resume');step(4)
    assert p.evaluate('frameCount()')==1
    shot('orbit')
    p.close()
    browser.close()
    assert not errors,errors
    print('Static HTML, offline run, pause, visibility, results, retry, mock host and storage failure passed')
