"""Check the entire chest animation inside the corresponding body.

Run Blender in background mode with --python-exit-code 1. Arguments after
'--' must be the reference rig GLB and the separate visceral animation GLB.
"""
from pathlib import Path
import sys

import bpy
from mathutils.bvhtree import BVHTree


def tree(vertices, indices, transform):
    return BVHTree.FromPolygons([transform @ point for point in vertices],
                                indices, all_triangles=True)


def triangles(obj):
    # Work on a copy. Blender may invalidate pointers to an evaluated
    # mesh on the next frame. The neutral character itself stays at rest.
    mesh = obj.data
    mesh.calc_loop_triangles()
    return ([v.co.copy() for v in mesh.vertices],
            [tuple(f.vertices) for f in mesh.loop_triangles])


def verify(body, organs):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = 24
    bpy.ops.import_scene.gltf(filepath=str(body), merge_vertices=False)
    # The importer may also make an icosphere to visualize joints.
    outer = max((o for o in scene.objects if o.type == 'MESH'),
                key=lambda o: len(o.data.polygons))
    # Alternate outfits have synchronized morph targets. Blender imports
    # multiple actions, so select the breathing clip rather than a toe clip.
    breathing = outer.data.shape_keys
    if breathing:
        motion = next(a for a in bpy.data.actions if a.name.startswith("Torso_Breathe"))
        breathing.animation_data_create().action = motion
        for obj in scene.objects:
            if obj.type == 'ARMATURE' and obj.animation_data:
                obj.animation_data.action = None
    static = None if breathing else tree(*triangles(outer), outer.matrix_world)
    extremes = [0., 0.]
    bpy.ops.import_scene.gltf(filepath=str(organs), merge_vertices=False)
    parts = [(o, *triangles(o)) for o in scene.objects
             if o.type == 'MESH' and o.get('key')]
    keys={obj['key'] for obj,_,_ in parts}
    count=20+6*('pelvis' in keys)+4*('pectoral' in keys)
    assert len(parts)==len(keys)==count, 'Missing structure or glTF extras'
    if 'pelvis' in keys:
        assert {'pelvis','sacrum','rectum','uterus','rightOvary','leftOvary'}<=keys
    if 'pectoral' in keys:
        assert {'pectoral','fascia','lobules','subcutaneous'}<=keys
    tests = 0
    for frame in range(361):
        scene.frame_set(frame)
        if breathing:
            # FromObject evaluates shape keys and returns an object-space BVH.
            surface = BVHTree.FromObject(outer, bpy.context.evaluated_depsgraph_get())
            local = outer.matrix_world.inverted()
            for i, key in enumerate(('Inhale', 'Exhale')):
                extremes[i] = max(extremes[i], breathing.key_blocks[key].value)
        else:
            surface = static
        for obj, points, faces in parts:
            transform = local @ obj.matrix_world if breathing else obj.matrix_world
            if obj.data.shape_keys:
                # Test the animated wall including the travelling constriction.
                deformed = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
                points = (v.co for v in deformed.data.vertices)
            inner = tree(points, faces, transform)
            collisions = surface.overlap(inner)
            # Checking the nearest visible surface alone misses the
            # underside of the folded, double-thickness sailor collar.
            if collisions:
                raise AssertionError((frame, obj['key'], len(collisions),
                                      collisions[:4]))
            tests += len(faces)
    if breathing:
        assert min(extremes) > .998, extremes
        print('OK  inhalation and exhalation', extremes)
    print('OK  no overlap with the character in 361 samples,',
          tests, 'internal triangles checked')


if __name__ == '__main__':
    filenames = sys.argv[sys.argv.index('--') + 1:]
    assert len(filenames) == 2, 'Expected body.glb and organs.glb'
    verify(*(Path(f).resolve() for f in filenames))
