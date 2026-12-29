"""Measure the torso, head, outboard sleeves and legs of a section scan.
Keep samples in the character's own height units. Left and right are combined
here; they subsequently get independent cuts, UVs and skin weights.
"""
import json,sys
from statistics import median
from pathlib import Path

def extract(row):
    spans={}
    for i,a,b in row:
        if a>b:spans.setdefault(abs(i),[]).append((a-b)/2)
    groups=[]
    for j in sorted(spans):
        if not groups or j!=groups[-1][-1]+1:groups.append([])
        groups[-1].append(j)
    if not groups:return [0]*7
    body=groups[0]
    mid=lambda group:max(median(spans[i]) for i in group)
    arms=groups[-1] if len(groups)>1 else None
    inner=[i for i in body if i<=min(5,max(body)*.66)] or body
    ru=max(inner)
    # At a given height the front and rear shell often differ. Keep the
    # offset of the shoulder blades/coat tails relative to the spine.
    back=median((a+b)*.5 for i,a,b in row if abs(i)<=max(ru,1)) if min(body)<=1 else 0
    return [round(x) for x in [mid(inner),max(body),back,mid(arms) if arms else 0,
                                min(body),mid(body),median(spans[body[round(.68*(len(body)-1))]])]]

def measure(rows):
    a=[extract(row) for row in rows]
    return [[int(median([row[i] for row in a[max(0,j-1):j+2]])) for i in range(7)] for j in range(len(rows))]

if __name__=='__main__':
    scan=json.loads(Path(sys.argv[1]).read_text())
    out={key:measure(rows) for key,rows in sorted(scan.items())}
    Path(sys.argv[2]).write_text(json.dumps(out,separators=(',',':'))+'\n',encoding='utf8')
