"""Lower-memory CPU path for offline fitting studies with the TripoSR ONNX export.
The output is a Y-up triangle mesh with linear-space coordinates and sRGB colour.
No weights, runtime or inference server are needed in the game.
"""
import argparse
import gc
from pathlib import Path
import time
import mcubes
import numpy as np
from PIL import Image
import onnxruntime as ort
from scipy.ndimage import map_coordinates, maximum_filter, minimum_filter

def image_tensor(source):
    # TripoSR model preprocessing: normalized 512 square tensor and neutral
    # padding, 85% silhouette coverage. The source asset is never modified.
    rgba=np.asarray(Image.open(source).convert('RGBA'),dtype=np.float32)/255
    y,x=np.nonzero(rgba[:,:,3]>.5)
    span=max(np.ptp(y),np.ptp(x))/(512*.85)
    axis=(np.arange(512)-255.5)*span
    yy,xx=np.meshgrid(axis+(y.max()+y.min())*.5,axis+(x.max()+x.min())*.5,indexing='ij')
    tensor=[map_coordinates(channel,(yy,xx),order=1) for channel in rgba.transpose(2,0,1)]
    alpha=tensor[3]
    return (np.stack(tensor[:3])*alpha[None]+.5*(1-alpha[None]))[None].astype(np.float32)

def session(path):
    options=ort.SessionOptions()
    options.intra_op_num_threads=3
    options.inter_op_num_threads=1
    options.enable_mem_pattern=False
    options.enable_cpu_mem_arena=False
    return ort.InferenceSession(str(path),sess_options=options,providers=['CPUExecutionProvider'])

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('source',type=Path)
    parser.add_argument('--models',type=Path,default=Path('.sim/tripo'))
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--full',action='store_true')
    parser.add_argument('--resume',type=Path,help='Reuse a previous .npz for a denser mesh')
    parser.add_argument('--resolution',type=int,default=128,choices=[64,128,256,512])
    parser.add_argument('--threshold',type=float,default=25.)
    args=parser.parse_args()
    start=time.monotonic()
    if args.resume:
        code=np.load(args.resume)['codes']
    else:
        enc=session(args.models/('triposr_encoder.onnx' if args.full else 'triposr_encoder_int8.onnx'))
        code=enc.run(None,{enc.get_inputs()[0].name:image_tensor(args.source)})[0]
        del enc
    gc.collect()
    print('Encoded',code.shape,time.monotonic()-start)
    decoder=session(args.models/'triposr_decoder.onnx')
    def query(points,port):
        pts=points.astype(np.float32)
        return np.concatenate([decoder.run([port],{'scene_codes':code,'points':pts[i:i+32768][None]})[0][0]
                               for i in range(0,len(pts),32768)])
    # Refine only cells near the iso-surface; preserve the sign of known
    # inside/outside regions to prevent phantom sheets between subdivisions.
    radius=.87
    resolution=64
    field=None
    while resolution<=args.resolution:
        if field is None:
            mask=np.ones((resolution+1,)*3,dtype=bool)
            field=np.zeros(mask.shape,dtype=np.float32)
        else:
            band=(maximum_filter(field,3)>args.threshold*.73)&(minimum_filter(field,3)<args.threshold*1.5)
            mask=band
            for axis in range(3):
                mask=np.repeat(mask,2,axis=axis)
                field=np.repeat(field,2,axis=axis)
            mask=mask[:-1,:-1,:-1].copy()
            field=field[:-1,:-1,:-1].copy()
            mask[::2,::2,::2]=False
        where=np.argwhere(mask)
        print(resolution,'query',len(where),time.monotonic()-start,flush=True)
        field[mask]=query((where/resolution*2-1)*radius,'density')[:,0]
        resolution*=2
    v,f=mcubes.marching_cubes(field,args.threshold)
    if not len(f):raise RuntimeError('No surface')
    v=(v/args.resolution*2-1)*radius
    rgb=query(v,'color')
    # The ONNX field uses Z-up. +X points towards the observer.
    y_up=v[:,[1,2,0]]
    f=f[:,[0,2,1]]
    tri=y_up[f]
    volume=np.sum(tri[:,0,:]*np.cross(tri[:,1,:],tri[:,2,:]))/6
    if volume<0:f=f[:,[0,2,1]]
    np.savez(args.out,verts=y_up.astype(np.float32),faces=f.astype(np.int32),
             rgb=(np.clip(rgb,0,1)*255+.5).astype(np.uint8),codes=code)
    print('Saved',args.out,len(v),len(f),np.ptp(y_up,axis=0),time.monotonic()-start)

if __name__=='__main__':main()
