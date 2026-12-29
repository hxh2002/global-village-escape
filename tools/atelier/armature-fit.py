"""Measure locally downloaded OpenGame GLBs in Blender, with no mesh or clip export.

Run with a Python interpreter that provides bpy and numpy. Supply plain GLBs
for the six studies in order (see docs/CHARACTERS.md). Only quantized,
symmetrized ratios are used as tailoring guides for our own geometry.
"""
import argparse
import json
from pathlib import Path
import bpy
import numpy as np


def measure(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path.resolve()))
    bpy.context.view_layer.update()
    arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
    mesh = next(o for o in bpy.context.scene.objects if o.type == 'MESH')
    bones = {b.name.split(':')[-1]: np.array(arm.matrix_world @ b.head_local, float)
             for b in arm.data.bones}
    coords = np.empty(len(mesh.data.vertices)*3, np.float32)
    mesh.data.vertices.foreach_get('co', coords)
    world = np.array(mesh.matrix_world)
    vertices = coords.reshape(-1, 3) @ world[:3, :3].T + world[:3, 3]
    height = np.ptp(vertices[:, 2])
    assert height > 0 and len(bones) >= 52
    span = np.linalg.norm(bones['LeftArm']-bones['RightArm'])
    hands = []
    for side in ('Left', 'Right'):
        root = side + 'Hand'
        palm = bones[root]
        axis = bones[root+'Middle1'] - palm
        length = np.linalg.norm(axis)
        axis /= length
        normal = np.cross(axis, bones[root+'Pinky1'] - bones[root+'Index1'])
        normal /= np.linalg.norm(normal)
        across = np.cross(normal, axis)
        local = (vertices - palm) @ np.stack([axis, across, normal]).T / length
        # Reject the torso, cuffs and nearby props intersecting the slice.
        local = local[(abs(local[:, 1]) < .73) & (abs(local[:, 2]) < .49)]
        sections = []
        for u in (.05, .32, .68, .93):
            ring = local[abs(local[:, 0]-u) < .07, 1:]
            if len(ring) < 8:
                raise ValueError(f'{path} has no reliable hand section at {u}')
            sections.extend(np.ptp(np.percentile(ring, [2, 98], axis=0), axis=0))
        digits = []
        for digit in ('Thumb', 'Index', 'Middle', 'Ring', 'Pinky'):
            joints = np.array([bones[root+digit+str(i)] for i in (1, 2, 3)])
            segments = np.linalg.norm(np.diff(joints, axis=0), axis=1)
            digits.extend([np.dot(joints[0]-palm, axis)/length, segments.sum()/length,
                           segments[0]/segments.sum()])
        hands.append(sections + digits)
    return span/height, np.mean(hands, axis=0)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('models', type=Path, nargs=6)
    parser.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    studies = [measure(p) for p in args.models]
    # Shared last for the human cast. The school unit keeps its gauntlets.
    measures = np.median([m[1] for m in studies[:-1]], axis=0).round(2)
    table = dict(shoulders=[round(float(m[0]), 3) for m in studies],
                 palm=measures[:8].reshape(-1, 2).tolist(),
                 digits=measures[8:].reshape(-1, 3).tolist())
    args.out.write_text(json.dumps(table, indent=2)+'\n', encoding='utf8', newline='\n')


if __name__ == '__main__':
    main()
