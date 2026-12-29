"""Subdivide the four registered face cages in Blender, retaining skin coordinates.
Only the original artist's landmarks and brushwork enter the game.
"""
import argparse
import base64
import json
import bpy
import math
import struct
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument('--blend', type=Path)
parser.add_argument('--out', type=Path, default=Path('src/art/relief.json'))
args = parser.parse_args()
source = json.loads(Path('src/art/face-cages.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
result = {'cast': []}
for slot, base in enumerate(source['cast']):
    mesh = bpy.data.meshes.new('Face')
    xyz, uv, triangles = base['xyz'], base['uv'], source['faces']
    pts = []
    for i in range(0, len(xyz), 3):
        x, y, z = [v/10000 for v in xyz[i:i+3]]
        def mass(u, v, a, b):
            return math.exp(-((abs(x)-u)/a)**2-((y-v)/b)**2)
        # Retain the nasal plane and lip bow after smoothing. Soften the
        # angular cheek to ear transition, never flatten a profile to a card.
        z += .005*mass(.069,.218,.035,.013) + .003*mass(.017,.111,.029,.012)
        z += .004*mass(.081,.187,.034,.032) - .003*mass(.025,.148,.015,.011)
        pts.append((x,-z,y))
    mesh.from_pydata(pts, [], [triangles[i:i+3] for i in range(0,len(triangles),3)])
    for j, key in enumerate(('s','t')):
        attr = mesh.attributes.new(key,'FLOAT','POINT')
        for k in range(len(pts)):
            attr.data[k].value = uv[k*2+j]/10000
    obj = bpy.data.objects.new(['Lin','Mara','Chen','Elias'][slot],mesh)
    bpy.context.collection.objects.link(obj)
    obj.location.x = slot*.4
    mod = obj.modifiers.new('Lids and cheeks','SUBSURF')
    mod.levels = 1
    mod.boundary_smooth = 'PRESERVE_CORNERS'
    bpy.context.view_layer.update()
    evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    faces = []
    for face in evaluated.polygons:
        a,b,c,d = face.vertices
        faces.extend((a,b,c,a,c,d))
    # Original edge endpoints remain in source order. Find the inserted
    # vertex on every rim edge for a continuous join to the back of the skull.
    adjacent = [set() for _ in evaluated.vertices]
    for edge in evaluated.edges:
        a,b = edge.vertices
        adjacent[a].add(b)
        adjacent[b].add(a)
    rim = []
    for a,b in zip(source['rim'],source['rim'][1:]+source['rim'][:1]):
        mid, = adjacent[a] & adjacent[b]
        rim.extend((a,mid))
    if slot:
        assert faces == result['faces'] and result['rim'] == rim
    else:
        result.update(faces=faces,rim=rim)
    coords, ink = [], []
    for v in evaluated.vertices:
        x,z,y = v.co
        coords.extend(round(c*10000) for c in [x,y,-z])
        ink.extend(round(evaluated.attributes[key].data[v.index].value*10000) for key in ('s','t'))
    result['cast'].append(dict(xyz=coords,uv=ink))
    print(obj.name,len(coords)//3,len(faces)//3,len(rim))
if args.blend:
    bpy.ops.wm.save_as_mainfile(filepath=str(args.blend.resolve()))


# Millimetre fractions and all indices fit in signed shorts. Packing them
# once keeps the browser from parsing 71,000 separate JavaScript literals.
def pack(values):
    return base64.b64encode(struct.pack(f'<{len(values)}h', *values)).decode('ascii')


result['faces'] = pack(result['faces'])
for plate in result['cast']:
    for attr in ('xyz', 'uv'):
        plate[attr] = pack(plate[attr])
args.out.write_text(json.dumps(result,separators=(',',':'))+'\n',encoding='utf8',newline='\n')
