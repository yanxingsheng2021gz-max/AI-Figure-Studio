# SPDX-License-Identifier: GPL-3.0-or-later
"""Differential, in-memory transition probes for single-slot armature actions."""
import bpy
import numpy as np
from mathutils import Matrix


def check(ok, message):
    if not ok:
        raise ValueError(message)


class Probe:
    def __init__(self, rig, morph_objects=()):
        obj = bpy.context.scene.objects[rig]
        check(obj.type == 'ARMATURE', "Expected an armature")
        self.poses = list(obj.pose.bones)
        self.anim = obj.animation_data_create()
        self.anim.use_nla = False
        self.morphs = []
        for name in morph_objects:
            keys = bpy.context.scene.objects[name].data.shape_keys
            check(keys and len(keys.key_blocks)>1, "Missing shape keys: " + name)
            self.morphs.extend(keys.key_blocks[1:])

    def select(self, name, clear=True):
        action = bpy.data.actions[name]
        check(len(action.slots)==1 and action.slots[0].target_id_type=='OBJECT',
              "Use an armature object action with a single slot")
        if clear:
            self.anim.action = None
            for pose in self.poses:
                pose.matrix_basis = Matrix.Identity(4)
            bpy.context.view_layer.update()
        self.anim.action = action
        self.anim.action_slot = action.slots[0]

    def capture(self, frame):
        bpy.context.scene.frame_set(frame)
        matrices = np.array([np.array(b.matrix) for b in self.poses])
        values = np.array([k.value for k in self.morphs])
        check(np.isfinite(matrices).all() and np.isfinite(values).all(), "Nonfinite pose")
        return matrices, values

    def compare(self, a, b):
        axes = np.abs(a[0]-b[0]).max(axis=(1,2))
        distance = np.linalg.norm(a[0][:,:3,3] - b[0][:,:3,3], axis=1)
        ids = np.flatnonzero(axes > 1e-5)
        return {"peakHeadDistance":float(distance.max()), "bone":self.poses[distance.argmax()].name,
                "peakMatrixElement":float(axes.max()), "changedBones1e5":len(ids),
                "examples":[self.poses[i].name for i in ids[:5]], "matrixElementThreshold":1e-5,
                "peakMorphDelta":float(np.abs(a[1]-b[1]).max()) if a[1].size else None}


def frame_range(name):
    lo, hi = bpy.data.actions[name].frame_range
    check(lo == round(lo) and hi == round(hi) and hi >= lo, "Use an integer action range")
    return int(lo), int(hi)


def test_switch(spec):
    fields={"rig","from","to","fromFrame","frames","master","masterStart"}
    check(set(spec)==fields, "Check switchTest fields")
    probe = Probe(spec["rig"])
    lo, hi = frame_range(spec["from"])
    check(lo <= spec["fromFrame"] <= hi, "Source frame outside action")
    lo, hi = frame_range(spec["to"])
    check(lo == 1 and spec["frames"] and all(1 <= f <= hi for f in spec["frames"]), "Invalid target time")
    probe.select(spec["master"])
    reference = [probe.capture(spec["masterStart"]+f-1) for f in spec["frames"]]
    result = {}
    for reset in [False, True]:
        probe.select(spec["from"])
        probe.capture(spec["fromFrame"])
        probe.select(spec["to"], reset)
        result["reset" if reset else "direct"] = [
            {"frame":f, **probe.compare(probe.capture(f), ref)} for f,ref in zip(spec["frames"],reference)]
    return result


def matrix_test(spec):
    allowed = {"rig","clips","master","starts","morphObjects","failOnLeak"}
    check(not set(spec)-allowed, "Unknown matrixTest field")
    clips = spec["clips"]
    check(isinstance(clips,list) and 2 <= len(clips) <= 32 and len(set(clips)) == len(clips),
          "Provide 2 to 32 distinct action names")
    check(("master" in spec) == ("starts" in spec), "Supply master and starts together")
    probe = Probe(spec["rig"],spec.get("morphObjects",[]))
    limits = [frame_range(name) for name in clips]
    use_master = "master" in spec
    if use_master:
        master = spec["master"]
        starts = spec["starts"]
        check(len(starts)==len(clips) and all(type(f) is int for f in starts), "Missing master offsets")
        first, last = frame_range(master)
        check(all(first <= start <= start+hi-lo <= last for start,(lo,hi) in zip(starts,limits)),
              "Clip does not fit master")
        probe.select(master)

    reference, sources, targets = [], [], []
    for j, (lo,hi) in enumerate(limits):
        length = hi-lo+1
        mid = lo+max(0,length//2-1)
        sources.append(sorted({mid,hi}))
        frames = sorted({lo, min(lo+1,hi), lo+max(0,length//3-1), mid, max(hi-1,lo), hi})
        targets.append(frames)
        if not use_master:
            probe.select(clips[j])
        offset = starts[j]-lo if use_master else 0
        reference.append([probe.capture(t+offset) for t in frames])

    rows, failed, comparisons = [], set(), 0
    for i, src in enumerate(clips):
        for j, dst in enumerate(clips):
            if i == j:
                continue
            for source_frame in sources[i]:
                # Only the source is reset. A reset before the target hides residual channels.
                probe.select(src)
                probe.capture(source_frame)
                probe.select(dst, clear=False)
                samples = []
                for t,ref in zip(targets[j],reference[j]):
                    delta = probe.compare(probe.capture(t),ref)
                    samples.append({"frame":t,**delta})
                    comparisons += 1
                peak = max(samples, key=lambda s:max(s["peakMatrixElement"],s["peakMorphDelta"] or 0))
                if max(peak["peakMatrixElement"],peak["peakMorphDelta"] or 0) > 1e-5:
                    failed.add((i,j))
                rows.append({"source":src,"fromFrame":source_frame,"target":dst,
                             "peak":peak,"maxPosition":max(s["peakHeadDistance"] for s in samples)})
    return {"reference":"master" if use_master else "isolated after reset","clips":clips,
            "sourceFrames":sources,"targetFrames":targets,"orderedPairs":len(clips)*(len(clips)-1),
            "comparisons":comparisons,"failedPairs":len(failed),"rows":rows}
