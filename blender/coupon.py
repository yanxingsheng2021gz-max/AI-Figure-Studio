# SPDX-License-Identifier: GPL-3.0-or-later
"""Non-character test piece: silk swatch with a weighted fold, two edges and a clasp."""
import hashlib
import math
from math import cos, sin, pi

import bpy
import numpy as np


def material(name, color, metal, rough):
    mat = bpy.data.materials.new(name)
    shader = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Metallic"].default_value = metal
    shader.inputs["Roughness"].default_value = rough
    mat.use_backface_culling = False
    return mat


def fabric():
    mat = material("Weave", (0.03, 0.4, 0.32), 0.32, 0.39)
    tree = mat.node_tree
    shader = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    image = bpy.data.images.new("Woven", width=1024, height=512, alpha=False)
    y, x = np.mgrid[0:512, 0:1024]
    field = .83 + .048*np.cos(x*pi/2) + .041*np.sin(y*pi/2) + .02*np.cos((x+y)*pi/4)
    weave = np.abs(np.sin(x*pi/128) + np.cos(y*pi/64))
    thread = np.exp(-((weave-.08)/.025)**2) * .65
    thread += np.exp(-(weave/.022)**2)*.28
    border = np.minimum(y,511-y)
    thread = np.where((border<21) & ((border%7)<2),.92,thread)
    rgb = [0.042,0.40,0.38] + thread[...,None]*[.73,.48,.39]
    pixels = np.ones((512,1024,4), dtype=np.float32)
    pixels[:,:,:3] = rgb * field[...,None]
    image.pixels.foreach_set(pixels.ravel())
    image.update()
    image.pack()
    node = tree.nodes.new("ShaderNodeTexImage")
    node.image = image
    node.location = (-440, 240)
    tree.links.new(node.outputs["Color"], shader.inputs["Base Color"])
    return mat


def fastener(label, radius, depth, scale, mat, rig):
    # Fixed ring order avoids run-dependent face ordering from primitive operators.
    rx, ry, rz = (radius*k for k in scale)
    vertices, faces = [(0., depth, -rz)], []
    segments, rows = 48, 24
    for j in range(1, rows):
        latitude = pi*(j/rows-.5)
        for i in range(segments):
            a = 2*pi*i/segments
            vertices.append((rx*cos(latitude)*cos(a), depth+ry*cos(latitude)*sin(a), rz*sin(latitude)))
    top = len(vertices)
    vertices.append((0., depth, rz))
    for j in range(rows-1):
        base = 1+segments*j
        for i in range(segments):
            a, b = base+i, base+(i+1)%segments
            if not j:
                faces.append((0, b, a))
            if j == rows-2:
                faces.append((a, b, top))
            else:
                faces.append((a, b, b+segments, a+segments))
    mesh = bpy.data.meshes.new(label)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(label, mesh)
    bpy.context.scene.collection.objects.link(obj)
    mesh.materials.append(mat)
    for p in mesh.polygons:
        p.use_smooth = True
    obj.vertex_groups.new(name="Anchor").add(list(range(len(vertices))),1,'REPLACE')
    obj.parent = rig
    obj.modifiers.new("Hinge", 'ARMATURE').object = rig


def build():
    scene = bpy.context.scene
    # Factory workspaces can carry the local Documents folder even in background mode.
    for screen in bpy.data.screens:
        for area in screen.areas:
            for space in area.spaces:
                if space.type == 'FILE_BROWSER' and space.params:
                    space.params.directory = b"//"
    scene.frame_start, scene.frame_end = 1, 49
    scene.render.fps = 24
    data = bpy.data.armatures.new("Hinge")
    rig = bpy.data.objects.new("Hinge", data)
    scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    root = data.edit_bones.new("Anchor")
    root.head, root.tail = (0,0,0), (0,0,.2)
    for side, label in [(-1,"Left"),(1,"Right")]:
        bone = data.edit_bones.new(label)
        bone.head, bone.tail, bone.parent = (0,0,0), (side*1.3,0,0), root
    bpy.ops.object.mode_set(mode='OBJECT')
    trim = material("Binding", (0.94,0.48,0.13), 0.82, 0.25)
    silk = fabric()

    def swatch(name, v0, v1, rows, mat):
        cols = 97
        verts, uv, faces = [], [], []
        for i in range(cols):
            x = (i/48-1)*1.45
            t = abs(x)/1.45
            for j in range(rows):
                v = v0 + (v1-v0)*j/(rows-1)
                verts.append((x, (.04+.055*t)*sin(3.5*pi*v + t*2) + .09*cos(x*4),
                              (.19+.37*t**.7)*v + .085*sin(3*x)))
                uv.append((i/(cols-1),j/(rows-1)))
                k = i*rows+j
                if i and j:
                    faces.append((k-rows-1, k-1, k, k-rows))
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(verts, [], faces)
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        scene.collection.objects.link(obj)
        obj.data.materials.append(mat)
        for p in mesh.polygons:
            p.use_smooth = True
        layer = mesh.uv_layers.new(name="WeaveUV")
        for loop in mesh.loops:
            layer.data[loop.index].uv = uv[loop.vertex_index]
        groups = {n:obj.vertex_groups.new(name=n) for n in ("Anchor","Left","Right")}
        for k, (x, _, _) in enumerate(verts):
            w = min(1, abs(x)/.52)
            w = w*w*(3-2*w)
            if w < 1:
                groups["Anchor"].add([k], 1-w, 'REPLACE')
            if w > 0:
                groups["Left" if x < 0 else "Right"].add([k], w, 'REPLACE')
        obj.parent = rig
        obj.modifiers.new("Hinge", 'ARMATURE').object = rig
        return obj

    cloth = swatch("Cloth", -1, 1, 41, silk)
    swatch("Upper", 1, 1.065, 4, trim)
    swatch("Lower", -1.065, -1, 4, trim)
    cloth.shape_key_add(name="Basis")
    fold = cloth.shape_key_add(name="Gather")
    for p in fold.data:
        x, y, z = p.co
        p.co.y = y - .16*(1-(x/1.45)**2)*cos((z-.085*sin(3*x))/(.19+.37*(abs(x)/1.45)**.7)*pi/2)**2
    for label, radius, depth, scale, mat in [
        ("Pin",.25,-.025,(.22,1.05,.25),trim),
        ("Backplate",.16,.169,(.72,.19,1.04),trim),
        ("Clasp",.242,-.245,(.78,.37,1.18),trim),
        ("Stone",.198,-.296,(.78,.56,1.18),material("Enamel",(.026,.13,.25),.40,.16))
    ]:
        fastener(label, radius, depth, scale, mat, rig)
    for frame, angle, strength in [(1,0,0),(13,19,1),(25,0,0),(37,-12,.45),(49,0,0)]:
        for name, sign in [("Left",-1),("Right",1)]:
            bone = rig.pose.bones[name]
            bone.rotation_mode = 'XYZ'
            bone.rotation_euler = (math.radians(angle),0,sign*math.radians(angle*.7))
            bone.keyframe_insert(data_path="rotation_euler",frame=frame)
        fold.value = strength
        fold.keyframe_insert(data_path="value",frame=frame)
    scene.frame_set(1)
    xyz = np.empty(len(cloth.data.vertices)*3, dtype=np.float32)
    cloth.data.vertices.foreach_get("co",xyz)
    return {"frames":[1,13,25,37,49], "probes":[["Cloth",20],["Cloth",1988]],
            "pairs":[["Upper","Lower"]], "morphObjects":["Cloth"], "failOnContact":True,
            "edits":[{"object":"Cloth","vertices":len(cloth.data.vertices),
                      "xyz":hashlib.sha256(xyz.tobytes()).hexdigest(),
                      "kind":"roughness","slot":0,"value":.31}], "export":"SCENE"}
