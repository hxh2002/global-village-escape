"""Recalculate the comparison from recorded data. No npm or browser needed."""
from pathlib import Path
from statistics import median
import json, re, sys
root=Path(sys.argv[1]) if len(sys.argv)>1 else Path('docs/v22')

def read(stem):
    return json.loads((root/(stem+'.json')).read_text(encoding='utf8'))

def frame_stats(stem):
    record=read(stem)
    samples=record['samples']
    fps=(len(samples)-1)*1000/(samples[-1]['now']-samples[0]['now'])
    first=next(row['first'] for row in samples if row['first']>0)
    return [str(len(samples)),f'{first/1000:.3f}',f'{fps:.2f}',
        str(max(row['calls'] for row in samples)),str(max(row['tris'] for row in samples))]

def table(headings, rows):
    print('| '+' | '.join(headings.split())+' |')
    print('|'+'---|'*len(headings.split()))
    for row in rows:
        print('| '+' | '.join(row)+' |')
    print()

def timings():
    for name,key in [('2.1.0','before'),('2.2 串行预热','serial'),('2.2.0','after')]:
        for w,h in [(390,844),(1280,720)]:
            ts=[x['action']/1000 for x in read('menu-'+key) if x['viewport']==[w,h]]
            assert len(ts)==3
            yield [name,f'{w}×{h}',*[f'{n:.3f}' for n in ts],f'**{median(ts):.3f}**']

def comparisons():
    for name,scene in [('竖屏平民','phone'),('横屏平民','play'),('校长巡查','chase'),('撤离阶段','station'),('主菜单','menu')]:
        old,new=[frame_stats(p+'-'+scene) for p in ('before','after')]
        yield [name]+[a+' → '+b for a,b in zip(old,new)]

def profiles():
    for device,case in [('390×844','phone'),('1280×720','play')]:
        for q,key in [('流畅','low'),('均衡','medium'),('精细','high')]:
            stem=f'perf-{key}-{case}'
            rec=read(stem)
            assert rec['quality']==key
            text=rec['text']
            tex=re.search(r'tex\s*([0-9.]+) MiB',text)
            gpu=re.search(r'gpu\s*([0-9.]+) ms',text)
            yield [device,q,*frame_stats(stem),tex[1] if tex else 'N/A',gpu[1] if gpu else 'N/A']

if __name__=='__main__':
    table('版本 视口 第一次/s 第二次/s 第三次/s 中位数/s',timings())
    table('场景 样本帧 首次提交/s FPS 绘制峰值 三角形峰值',comparisons())
    table('视口 画质 帧数 首次提交/s FPS 绘制峰值 三角形峰值 纹理估算/MiB GPU读数/ms',profiles())
