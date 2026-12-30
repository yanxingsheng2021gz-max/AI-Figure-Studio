# SPDX-License-Identifier: GPL-3.0-or-later
"""Author one sparse and one complete transition. No user asset or mesh is needed."""
import sys
from pathlib import Path

import bpy
from mathutils import Matrix

path = Path(sys.argv[sys.argv.index('--')+1])
if path.exists() or not path.parent.is_dir():
    raise ValueError("Use a new test file")
bpy.ops.wm.read_factory_settings(use_empty=True)
rig = bpy.data.objects.new("Probe", bpy.data.armatures.new("Test"))
bpy.context.scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for i, name in enumerate(["Slide", "Turn"]):
    bone = rig.data.edit_bones.new(name)
    bone.head, bone.tail = (i, 0, 0), (i, 0, 1)
bpy.ops.object.mode_set(mode='OBJECT')
anim = rig.animation_data_create()
slide, turn = rig.pose.bones["Slide"], rig.pose.bones["Turn"]
turn.rotation_mode = "XYZ"
for name in ("Move", "Partial", "Complete", "Reference"):
    anim.action = None
    for b in (slide,turn):
        b.matrix_basis = Matrix.Identity(4)
    for t in ([1,4,9,11,14,19] if name=='Reference' else [1,4,9]):
        slide.location.x = .25 if t==4 and name in ("Move","Reference") else 0
        turn.rotation_euler.z = .6 if (t==4 and name in ("Partial","Complete")) or t==14 else 0
        if name != "Partial":
            slide.keyframe_insert(data_path="location",frame=t)
        turn.keyframe_insert(data_path="rotation_euler",frame=t)
    anim.action.name = name
    anim.action.use_fake_user = True
bpy.context.scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(path),check_existing=False,compress=True)
