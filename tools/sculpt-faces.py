"""Build the four face surfaces offline from the painted cast sheet.

Run from the project root. Requires mediapipe 0.10.32, numpy, Pillow and
the two files listed in docs/CHARACTERS.md. Nothing is fetched at runtime.
"""
from pathlib import Path
from collections import Counter
import json
import numpy as np
from PIL import Image
import mediapipe as mp

folder = Path('.sim')
source = Path('public/assets/people/railway-faces.webp')
rgb = np.array(Image.open(source))
base = mp.tasks.BaseOptions(model_asset_buffer=(folder/'face_landmarker.task').read_bytes())
options = mp.tasks.vision.FaceLandmarkerOptions(
    base_options=base, num_faces=4, min_face_detection_confidence=.28,
    min_face_presence_confidence=.35)
with mp.tasks.vision.FaceLandmarker.create_from_options(options) as detector:
    image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
    result = detector.detect(image)
    seen = {}
    for landmarks in result.face_landmarks:
        pts = np.array([(p.x,p.y,p.z) for p in landmarks[:468]])
        name = int(pts[1,0]>.5)+int(pts[1,1]>.5)*2
        seen[name] = pts
    if len(seen)!=4:
        raise ValueError(f'Expected one face per quadrant. Got {sorted(seen)}')
print('Four faces detected')
obj = (folder/'canonical_face_model.obj').read_text().splitlines()
template = np.array([[float(x) for x in line.split()[1:]] for line in obj if line.startswith('v ')])
faces = [[int(p.split('/')[0])-1 for p in line.split()[1:]] for line in obj if line.startswith('f ')]
edges = [(i,j) for tri in faces for i,j in zip(tri,tri[1:]+tri[:1])]
counts = Counter(tuple(sorted(pair)) for pair in edges)
outside = {a:b for a,b in edges if counts[tuple(sorted((a,b)))]==1}
rim = [10]
while outside[rim[-1]]!=rim[0]:
    rim.append(outside[rim[-1]])
assert len(rim)==36

# A common edge loop accepts four different skulls. Use landmarks for
# likeness. Blend depth with the canonical nose and zygoma so the painted
# key light does not become a dent. Recenter the ridge and the pupils.
cast = []
for slot in range(4):
    uvw = seen[slot]
    uv = uvw[:,:2].copy()
    mid = (uvw[33]+uvw[263])*.5
    width = (uvw[454,0]-uvw[234,0])*.5
    measured = (uvw-mid)/width
    x = measured[:,0]*.80 + template[:,0]/7.664*.20
    x -= .78*x[168]
    x *= [.138,.143,.154,.143][slot]
    y = measured[:,1]
    y = np.where(y>0, -.178*y/y[152], -.155*y/abs(y[10])) + .218
    depth = -(measured[:,2]-measured[1,2])/(measured[234,2]-measured[1,2])
    relief = (template[:,2]-template[1,2])/9.91
    z = .174+(.64*relief+.36*depth)*.196
    # Inset the texture boundary to keep hair and background off the chin.
    uv[rim] += (mid[:2]-uv[rim])*.038
    uv[:,1] = 1-uv[:,1]
    pos = np.stack((x,y,z),axis=1)
    assert np.isfinite(pos).all() and (uv>=0).all() and (uv<=1).all()
    assert (pos[33,0]<0<pos[263,0] and pos[10,1]>.35 and pos[152,1]<.05)
    packed = lambda n: np.round(n*10000).astype(int).flatten().tolist()
    cast.append(dict(xyz=packed(pos),uv=packed(uv)))
    print(slot, 'nose',np.round(pos[1],3),'brow',np.round(pos[10],3),'jaw',np.round(pos[152],3))
out = Path('src/art/face-cages.json')
out.write_text(json.dumps(dict(faces=sum(faces,[]),rim=rim,cast=cast),separators=(',',':'))+'\n',encoding='utf8')
