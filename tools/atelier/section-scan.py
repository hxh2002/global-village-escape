"""From an upright Y-up generated surface to a ring guide for game retopology.

Use Blender bpy in its own interpreter. Each input is NAME.npz with 'verts'
and 'faces', supplied by the reconstruction tools. This keeps a rest-pose
reference in Blender and bakes cross sections; it does not rig a fused coat.
"""
import argparse, json
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import numpy as np


def clean(data,name):
    # Convert to Blender's Z-up coordinate system.
    mesh=bpy.data.meshes.new(name)
    v=data['verts'].astype(np.float32)
    v=v[:,[0,2,1]]*np.array([1,-1,1])
    mesh.from_pydata(v.tolist(),[],data['faces'].tolist())
    mesh.validate(verbose=False)
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active=obj
    obj.select_set(True)
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm,verts=bm.verts[:],dist=.00003)
    # Isolated floaters from sparse fields are not useful for fitting.
    todo=set(bm.verts)
    components=[]
    while todo:
        stack=[todo.pop()]
        component=stack[:]
        while stack:
            pt=stack.pop()
            for edge in pt.link_edges:
                other=edge.other_vert(pt)
                if other in todo:
                    todo.remove(other)
                    stack.append(other)
                    component.append(other)
        components.append(component)
    removed=[v for c in components if len(c)<max(40,.002*len(bm.verts)) for v in c]
    if removed:bmesh.ops.delete(bm,geom=removed,context='VERTS')
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()
    obj.modifiers.new('Remove sampling ripples','SMOOTH')
    obj.modifiers[-1].factor=.48
    obj.modifiers[-1].iterations=4
    bpy.ops.object.modifier_apply(modifier=obj.modifiers[-1].name)
    if len(mesh.polygons)>22400:
        dec=obj.modifiers.new('Preserve silhouette','DECIMATE')
        dec.ratio=22400/len(mesh.polygons)
        dec.use_collapse_triangulate=True
        bpy.ops.object.modifier_apply(modifier=dec.name)
    mesh.update()
    return obj


def sample(obj):
    bm=bmesh.new();bm.from_mesh(obj.data)
    base=min(pt.co.z for pt in bm.verts)
    top=max(pt.co.z for pt in bm.verts)
    scale=top-base
    tree=BVHTree.FromBMesh(bm)
    bm.free()
    rows=[]
    for i in range(1,64):
        level=base+scale*(1-i/64)
        row=[]
        # Store paired front & back depths at horizontal coordinates. Fit the
        # base form, keeping both sides available to the garment artist.
        for j in range(-32,33):
            x=j/96*scale
            front=tree.ray_cast(Vector((x,-2,level)),Vector((0,1,0)),4)[0]
            rear=tree.ray_cast(Vector((x,2,level)),Vector((0,-1,0)),4)[0]
            if front is not None and rear is not None:
                row.append([j,round(-front.y/scale*10000),round(-rear.y/scale*10000)])
        rows.append(row)
    return rows


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('sources',type=Path,nargs='+')
    parser.add_argument('--blend',type=Path)
    parser.add_argument('--out',type=Path,required=True)
    args=parser.parse_args()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sections={}
    for j,source in enumerate(args.sources):
        name=source.stem.rstrip('0123456789')
        spec=np.load(source)
        model=clean(spec,name)
        rows=sample(model)
        model.location.x=j*1.12
        sections[name]=rows
        print(name,len(spec['faces']),'->',len(model.data.polygons),'triangles',sum(len(r) for r in rows),'samples')
        model.select_set(False)
    args.out.write_text(json.dumps(sections,separators=(',',':'))+'\n',encoding='utf-8')
    if args.blend:bpy.ops.wm.save_as_mainfile(filepath=str(args.blend.resolve()),compress=True)
