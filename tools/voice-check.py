"""Check real MP3 decoding, voice transport, and the opt-in local playtest report."""
import json
from pathlib import Path
import shutil
import sys
from playwright.sync_api import sync_playwright

url, path = sys.argv[1:3]
out = Path(path)
out.mkdir(exist_ok=True, parents=True)
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=shutil.which('chromium') or shutil.which('google-chrome'),
                          args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    p = b.new_page(viewport=dict(width=780, height=520))
    p.set_default_timeout(85000)
    errors = []
    p.on('pageerror', lambda err: errors.append(str(err)))
    p.add_init_script("""
    localStorage.setItem('eev.settings.v1', JSON.stringify({quality:'low'}));
    window.voices=[];window.rooms=[];
    const decoded=new WeakSet();
    const decode=AudioContext.prototype.decodeAudioData;
    AudioContext.prototype.decodeAudioData=async function(...args){
      const b=await decode.apply(this,args);
      decoded.add(b);
      return b;
    };
    const start=AudioBufferSourceNode.prototype.start,stop=AudioBufferSourceNode.prototype.stop;
    AudioBufferSourceNode.prototype.start=function(...args){
      if(decoded.has(this.buffer)&&this.loop) {
        this.take={offset:args[1]||0,duration:this.buffer.duration};window.rooms.push(this.take);
      } else if(decoded.has(this.buffer)){
        this.take={offset:args[1]||0,duration:this.buffer.duration};window.voices.push(this.take);
      }
      return start.apply(this,args);
    };
    AudioBufferSourceNode.prototype.stop=function(...args){
      if(this.take)this.take.stopped=true;
      return stop.apply(this,args);
    };
    """)
    p.goto(url+'?trial=1')
    def click(label):
        p.get_by_role('button',name=label,exact=True).click()
    click('设置')
    click('声音')
    click('试听林秋的声音')
    p.get_by_text('停止试听',exact=True).wait_for()
    p.get_by_label('对白音量',exact=True).press('ArrowLeft')
    assert p.evaluate("JSON.parse(localStorage.getItem('eev.settings.v1')).speechVolume===0.95")
    p.wait_for_function('voices.length===1')
    click('停止试听')
    assert p.evaluate("voices.at(-1).stopped")
    p.evaluate('voices.length=0')
    click('完成')
    click('开始故事')
    p.wait_for_function('voices.some(v=>v.duration>1)')
    p.wait_for_function('rooms.length===1')
    p.wait_for_timeout(350)
    click('暂停动画')
    assert p.evaluate("voices.at(-1).stopped && rooms.at(-1).stopped")
    click('播放动画')
    p.wait_for_function('voices.at(-1).offset>0 && rooms.at(-1).offset>0')
    click('重听本句')
    p.wait_for_function('voices.at(-1).offset===0')
    click('跳过动画')
    click('我去东楼二层')
    p.get_by_label('剩余时间 08:00').wait_for()
    assert p.evaluate("voices.every(v=>v.stopped) && rooms.every(v=>v.stopped)")
    p.keyboard.press('q')
    p.get_by_role('button',name='扔石子').wait_for()
    p.keyboard.press('q')
    p.get_by_text('石子已扔出', exact=False).wait_for()
    p.wait_for_timeout(1250)
    click('暂停')
    with p.expect_download() as dl:
        p.get_by_role('button',name='导出试玩记录',exact=False).click()
    dl.value.save_as(str(out/'trial.json'))
    data=json.loads((out/'trial.json').read_text())
    assert data['windows'] and data['windows'][0]['frames']>0
    print('Transport and export OK',data,flush=True)
    names=[f.name for f in Path('public/voice').glob('*.mp3')]
    sounds=p.evaluate("""async files=>{
      const ctx=new OfflineAudioContext(1,24000,24000);
      const result={};
      for(const name of files){
        const r=await fetch('voice/'+name);
        const a=await ctx.decodeAudioData(await r.arrayBuffer());
        const rms=Math.sqrt(a.getChannelData(0).reduce((sum,s)=>sum+s*s,0)/a.length);
        result[name]=[a.duration,rms];
      }
      return result;
    }""",names)
    assert len(sounds)==22 and all(.5<d<20 and .02<rms<.3 for d,rms in sounds.values()),sounds
    print(len(sounds),'voice files decoded',flush=True)
    p.close()
    quiet=b.new_page(viewport=dict(width=390,height=844),has_touch=True)
    quiet.set_default_timeout(85000)
    quiet.add_init_script("localStorage.setItem('eev.settings.v1',JSON.stringify({quality:'low',narration:false}))")
    hits=[]
    quiet.on('request',lambda req:hits.append(req.url) if '.mp3' in req.url else None)
    quiet.goto(url)
    quiet.get_by_role('button',name='开始故事').tap()
    quiet.locator('[data-shot=lift][data-ready=true]').wait_for()
    assert not quiet.get_by_label('重听本句').count()
    quiet.get_by_role('button',name='挪开印章').tap()
    quiet.locator('[data-shot=portrait]').wait_for()
    quiet.get_by_text('林秋，',exact=False).wait_for()
    assert not any('/voice/' in path for path in hits) and not errors,(hits,errors)
    assert any('/sound/library.mp3' in path for path in hits),hits
    print('Subtitles only OK')
    b.close()
