"""Compare locked reference, baseline and final silhouettes at playing size.

python tools/atelier/small-mask.py .sim/lin-fit-base .sim/lin-fit-final
--pack emits anonymous PNG masks as JSON for piping to another interpreter.
--stdin evaluates that JSON without filenames, textures or camera overrides.
"""
import base64
import json
from pathlib import Path
import sys


def pack(before, after):
    result={}
    for name in ('front','back'):
        paths=[before/(name+'-art-mask.png'),before/(name+'-mask.png'),after/(name+'-mask.png')]
        result[name]=[base64.b64encode(p.read_bytes()).decode() for p in paths]
    return result


def check(payload):
    import cv2 as cv
    import numpy as np
    report={}
    for name,masks in payload.items():
        ref,base,final=[cv.imdecode(np.frombuffer(base64.b64decode(s),dtype=np.uint8),0) for s in masks]
        assert ref.shape==base.shape==final.shape
        height=cv.boundingRect(base)[3]
        report[name]={}
        for h in (84,132,188):
            ratio=h/height
            size=tuple(round(v*ratio) for v in reversed(ref.shape))
            # Each comparison uses a shared resampling grid and half coverage.
            truth,a,b=[cv.resize(m,size,interpolation=cv.INTER_AREA)>127 for m in (ref,base,final)]
            def iou(x):
                return round(float((truth & x).sum()/(truth | x).sum()),5)
            report[name][h]=dict(before=iou(a),after=iou(b))
    return report


if __name__=='__main__':
    args=sys.argv[1:]
    if args==['--stdin']:
        print(json.dumps(check(json.load(sys.stdin))))
    elif len(args)==3 and args[0]=='--pack':
        print(json.dumps(pack(*map(Path,args[1:]))))
    else:
        print(json.dumps(check(pack(*map(Path,args))),indent=2))
