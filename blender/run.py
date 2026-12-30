# SPDX-License-Identifier: GPL-3.0-or-later
"""Read-only audit by default. Only write into a fresh directory created by the CLI."""
import hashlib
import json
import math
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))
from transitions import Probe, matrix_test, test_switch


def ensure(value, message):
    if not value:
        raise ValueError(message)


def exact_keys(data, allowed):
    ensure(isinstance(data, dict) and not set(data).difference(allowed), "Unknown configuration key: " + str(data)[:200])


def coords(mesh):
    data = np.empty(len(mesh.vertices) * 3, dtype=np.float32)
    mesh.vertices.foreach_get("co", data)
    ensure(np.isfinite(data).all(), "Nonfinite vertex coordinates")
    return data.reshape(-1, 3)


def mesh_object(name):
    obj = bpy.context.scene.objects.get(name)
    ensure(obj is not None and obj.type == 'MESH', "Expected mesh: " + str(name))
    return obj


def describe():
    scene = bpy.context.scene
    meshes, rigs = [], []
    for obj in scene.objects:
        if obj.type == 'ARMATURE':
            rigs.append({"name": obj.name, "bones": len(obj.data.bones),
                         "deforming": sum(b.use_deform for b in obj.data.bones)})
        if obj.type != 'MESH':
            continue
        me = obj.data
        xyz = coords(me)
        item = {
            "name": obj.name, "vertices": len(me.vertices), "polygons": len(me.polygons),
            "triangles": len(me.loop_triangles), "xyz": hashlib.sha256(xyz.tobytes()).hexdigest(),
            "groups": len(obj.vertex_groups), "uv": [u.name for u in me.uv_layers],
            "renderUV": [u.name for u in me.uv_layers if u.active_render],
            "materials": [s.material.name if s.material else None for s in obj.material_slots],
            "morphs": [s.name for s in me.shape_keys.key_blocks[1:]] if me.shape_keys else [],
            "armatures": [m.object.name for m in obj.modifiers if m.type == 'ARMATURE' and m.object],
            "hiddenRender": obj.hide_render,
        }
        if len(xyz):
            item["localBounds"] = [xyz.min(axis=0).tolist(), xyz.max(axis=0).tolist()]
        meshes.append(item)
    images = [i for i in bpy.data.images if i.source in {'FILE', 'TILED'}]
    return {
        "blender": bpy.app.version_string, "scene": scene.name, "fps": scene.render.fps / scene.render.fps_base,
        "range": [scene.frame_start, scene.frame_end], "meshes": meshes, "rigs": rigs,
        "triangles": sum(m["triangles"] for m in meshes),
        "images": len(images), "unpacked": [i.name for i in images if not i.packed_file],
        "absoluteImagePaths": sum(bool(i.filepath) and not i.filepath.startswith("//") and
                                  (Path(i.filepath).is_absolute() or i.filepath[1:2] == ":") for i in images),
        "libraries": len(bpy.data.libraries),
        "actions": [{"name": a.name, "range": list(a.frame_range)} for a in bpy.data.actions],
    }


def sample(spec):
    """World-space triangle surface intersections, not signed distance or containment."""
    scene = bpy.context.scene
    original = scene.frame_current
    reference = {}
    rows = []
    pairs = spec.get("pairs", [])
    probes = spec.get("probes", [])
    for pair in pairs:
        ensure(len(pair) == 2 and pair[0] != pair[1], "Use two different mesh objects")
        for name in pair:
            mesh_object(name)
    for frame in spec.get("frames", []):
        ensure(type(frame) is int and scene.frame_start <= frame <= scene.frame_end, "Frame outside active scene")
        scene.frame_set(frame)
        graph = bpy.context.evaluated_depsgraph_get()
        row = {"frame": frame, "contacts": [], "points": [], "morphs": {}, "area": {}}
        trees = {}
        check_pairs = {n for pair in pairs for n in pair}
        for name in sorted(check_pairs | set(spec.get("areaObjects", []))):
            obj = mesh_object(name).evaluated_get(graph)
            me = obj.to_mesh()
            try:
                xyz = coords(me).astype(np.float64)
                transform = np.array(obj.matrix_world)
                world = xyz @ transform[:3, :3].T + transform[:3, 3]
                tri = np.empty(len(me.loop_triangles) * 3, dtype=np.int32)
                me.loop_triangles.foreach_get("vertices", tri)
                ensure(len(tri), "No triangles to test: " + name)
                tri = tri.reshape(-1, 3)
                if name in spec.get("areaObjects", []):
                    pts = world[tri]
                    area = np.linalg.norm(np.cross(pts[:,1]-pts[:,0], pts[:,2]-pts[:,0]), axis=1) * .5
                    original_tri, start = reference.setdefault(name, (tri, area))
                    ensure(np.array_equal(tri, original_tri), "Changing topology in area probe")
                    good = start > 1e-14
                    ensure(good.any(), "No usable reference faces")
                    ratio = area[good] / start[good]
                    row["area"][name] = {"referenceSkipped": int((~good).sum()),
                        "min_p01_median_p99_max": np.percentile(ratio,[0,1,50,99,100]).tolist(),
                        "outsideHalfToDouble": int(((ratio < .5) | (ratio > 2)).sum())}
                if name in check_pairs:
                    trees[name] = BVHTree.FromPolygons(world.tolist(), tri.tolist(), all_triangles=True)
            finally:
                obj.to_mesh_clear()
        for a, b in pairs:
            hits = trees[a].overlap(trees[b])
            row["contacts"].append({"pair": [a, b], "count": len(hits), "examples": hits[:5]})
        for name, index in probes:
            obj = mesh_object(name).evaluated_get(graph)
            ensure(type(index) is int and 0 <= index < len(obj.data.vertices), "Bad probe index")
            point = obj.matrix_world @ obj.data.vertices[index].co
            ensure(all(math.isfinite(x) for x in point), "Invalid evaluated position")
            row["points"].append({"object": name, "index": index, "world": list(point)})
        for name in spec.get("morphObjects", []):
            keys = mesh_object(name).evaluated_get(graph).data.shape_keys
            ensure(keys is not None, "Missing shape keys: " + name)
            row["morphs"][name] = {s.name: s.value for s in keys.key_blocks[1:]}
        rows.append(row)
    scene.frame_set(original)
    return rows


def edit(op):
    obj = mesh_object(op["object"])
    mesh = obj.data
    ensure(mesh.users == 1 and not mesh.library, "Use a local, single-user mesh")
    kind = op["kind"]
    base = {"object", "kind", "vertices", "xyz"}
    ensure(op["vertices"] == len(mesh.vertices) and op["xyz"] == hashlib.sha256(coords(mesh).tobytes()).hexdigest(),
           "Geometry guard failed for " + obj.name)
    if kind == "renderUV":
        exact_keys(op, base | {"layer"})
        layer = mesh.uv_layers[op["layer"]]
        mesh.uv_layers.active = layer
        layer.active_render = True
    elif kind == "roughness":
        exact_keys(op, base | {"slot", "value"})
        slot = obj.material_slots[op["slot"]]
        ensure(slot.material and slot.material.node_tree and 0 <= op["value"] <= 1, "Invalid material")
        mat = slot.material.copy()
        shaders = [n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED']
        ensure(len(shaders) == 1 and not shaders[0].inputs["Roughness"].is_linked, "Expected one unlinked roughness input")
        shaders[0].inputs["Roughness"].default_value = op["value"]
        slot.material = mat
    elif kind in ("offset", "relax", "weights", "morph"):
        ids = op["indices"]
        ensure(ids and len(set(ids)) == len(ids) and all(type(i) is int and 0 <= i < len(mesh.vertices) for i in ids),
               "Select nonempty, unique, local vertex indices")
        fields = base | {"indices"}
        if kind == "weights":
            exact_keys(op, fields | {"values"})
            rig = obj.find_armature()
            weights = op["values"]
            ensure(rig and 1 <= len(weights) <= 4 and abs(sum(weights.values()) - 1) < 1e-6, "Bad skin or weight sum")
            bones = {b.name for b in rig.data.bones if b.use_deform}
            ensure(set(weights) <= bones and all(0 < w <= 1 for w in weights.values()), "Invalid deform group")
            for group in obj.vertex_groups:
                if group.name in bones:
                    ensure(not group.lock_weight, "Locked deform group")
                    group.remove(ids)
            for name, value in weights.items():
                group = obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name)
                group.add(ids, value, 'REPLACE')
        elif kind == "morph":
            exact_keys(op, fields | {"delta", "name"})
            if not mesh.shape_keys:
                obj.shape_key_add(name="Basis", from_mix=False)
            ensure(mesh.shape_keys.use_relative and op["name"] not in mesh.shape_keys.key_blocks, "Expected new relative morph")
            key = obj.shape_key_add(name=op["name"], from_mix=False)
            for i in ids:
                key.data[i].co += Vector(op["delta"])
        else:
            ensure(not mesh.shape_keys, "Edit the basis and its keys together in Blender")
            if kind == "offset":
                exact_keys(op, fields | {"delta"})
                for i in ids:
                    mesh.vertices[i].co += Vector(op["delta"])
            else:
                exact_keys(op, fields | {"factor"})
                f = op["factor"]
                ensure(0 < f <= 1, "Relax factor must be in (0,1]")
                neighbors = {i: [] for i in ids}
                for edge in mesh.edges:
                    a, b = edge.vertices
                    if a in neighbors:
                        neighbors[a].append(b)
                    if b in neighbors:
                        neighbors[b].append(a)
                xyz = coords(mesh)
                for i, adjacent in neighbors.items():
                    ensure(adjacent, "Cannot relax an isolated vertex")
                    mesh.vertices[i].co = (1-f)*xyz[i] + f*xyz[adjacent].mean(axis=0)
        mesh.update()
    else:
        raise ValueError("Unknown operation: " + str(kind))
    bpy.context.view_layer.update()


def write_outputs(folder, mode, remove_root, probe=None):
    ensure(not bpy.data.libraries, "Localize linked data before export")
    if probe is not None:
        obj = mesh_object(probe)
        ensure(not obj.find_armature() and not obj.data.shape_keys, "Probe is only for a static part")
        bpy.ops.object.select_all(action='DESELECT')
        obj.select_set(True)
        ensure(list(bpy.context.selected_objects) == [obj], "Cannot isolate part")
        ensure('FINISHED' in bpy.ops.export_scene.gltf(
            filepath=str(folder/"model.glb"), export_format='GLB', use_selection=True,
            export_skins=False, export_morph=False, export_animations=False), "Probe export failed")
        return
    bpy.ops.file.pack_all()
    ensure(not describe()["unpacked"], "Some images could not be packed")
    bpy.context.preferences.filepaths.save_version = 0
    ensure('FINISHED' in bpy.ops.wm.save_as_mainfile(filepath=str(folder/"studio.blend"), compress=True, copy=True),
           "Failed to write Blender copy")
    if mode == "blend":
        return
    ensure('FINISHED' in bpy.ops.export_scene.gltf(
        filepath=str(folder/"model.glb"), export_format='GLB', use_renderable=True,
        export_skins=True, export_morph=True, export_animations=True, export_animation_mode=mode,
        export_armature_object_remove=remove_root, export_force_sampling=True, export_yup=True), "Export failed")


def main(args):
    task, source, target, config = args
    directory = Path(target)
    ensure(directory.is_dir() and not any(directory.iterdir()), "Output directory must be empty")
    spec = {} if config == "-" else json.loads(Path(config).read_text(encoding="utf-8-sig"))
    exact_keys(spec, {"frames","pairs","probes","morphObjects","edits","export","sourceSHA256","failOnContact",
                      "removeArmatureObject","areaObjects","rigAction","switchTest","matrixTest","probeOnly"})
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.use_auto_save_temporary_files = False
    if task == "fixture":
        import coupon
        spec = coupon.build()
    else:
        src = Path(source)
        if src.suffix.lower() == '.blend':
            bpy.ops.wm.open_mainfile(filepath=str(src), load_ui=False, use_scripts=False)
        elif src.suffix.lower() == '.glb':
            bpy.ops.import_scene.gltf(filepath=str(src), merge_vertices=False, disable_bone_shape=True)
        else:
            raise ValueError("Expected GLB or Blender project")
    if task == "audit":
        ensure(not spec.get("edits") and not spec.get("export") and "probeOnly" not in spec, "Audit never applies edits or exports")
    if spec.get("rigAction"):
        ensure(task == "audit", "rigAction is audit-only")
        rig, clip = spec["rigAction"]
        Probe(rig).select(clip)
        bpy.context.scene.frame_start, bpy.context.scene.frame_end = map(round, bpy.data.actions[clip].frame_range)
    if spec.get("pairs") or spec.get("probes") or spec.get("morphObjects") or spec.get("areaObjects"):
        ensure(spec.get("frames"), "Provide active timeline frames")
    report = {"task": task, "before": describe(), "samplesBefore": sample(spec)}
    if spec.get("switchTest"):
        ensure(task == "audit", "switchTest is audit-only")
        report["switchTest"] = test_switch(spec["switchTest"])
    if spec.get("matrixTest"):
        ensure(task == "audit" and not spec.get("switchTest"), "Use matrixTest alone in an audit")
        report["matrixTest"] = matrix_test(spec["matrixTest"])
    for op in spec.get("edits", []):
        edit(op)
    if spec.get("edits"):
        report.update(after=describe(), samplesAfter=sample(spec))
    contact = any(hit["count"] for row in report.get("samplesAfter", report["samplesBefore"]) for hit in row["contacts"])
    report["contactReview"] = contact
    report["export"] = spec.get("export")
    (directory/"scene.json").write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    ensure(not (contact and spec.get("failOnContact")), "Selected mesh surfaces overlap")
    if spec.get("matrixTest", {}).get("failOnLeak"):
        ensure(report["matrixTest"]["failedPairs"] == 0, "Pose transition failed")
    if task != "audit":
        mode = spec.get("export", "blend")
        ensure(mode in ["blend", "SCENE", "ACTIONS", "NLA_TRACKS"], "Unknown export mode")
        probe = spec.get("probeOnly")
        if "probeOnly" in spec:
            ensure(isinstance(probe, str) and probe and not spec.get("export"), "Specify probeOnly without export")
            ensure(all(op["object"] == probe for op in spec.get("edits", [])), "Edit only the probed object")
        write_outputs(directory, mode, task == "fixture" or spec.get("removeArmatureObject", False), probe)


if __name__ == "__main__":
    main(sys.argv[sys.argv.index("--")+1:])
