# CLI and configuration | 命令与配置

Run `node studio.cjs --help` from the repository root. Quote paths with spaces. Keep inputs and generated directories outside the repository. Use trusted files only: disabling Blender auto-execution and browser networking does not make an untrusted project safe. No background service is required.

在仓库根目录运行命令。路径有空格要加引号。只接受可信输入，关闭自动脚本与浏览器网络不等于沙箱。Blender 在独立后台进程里运行，不操作已打开的界面。可用 `BLENDER`、`CHROME` 指定可执行文件。下列名字是示例，使用前换成自己的版本与路径。

## Commands | 命令

| Command after `node studio.cjs` | Output and limit / 结果与边界 |
|---|---|
| `inspect input.glb [--validate] [--out file.json]` | Structure, skin sums, UV availability, clip channels, cubic sign flags; optional Khronos validation. 默认检查结构、权重、底色 UV 和旋转键。未加 --validate 不等价于标准验证。|
| `diff a.glb b.glb [--out file.json]` | Ordered attribute, index, morph, animation, image, bind and selected JSON fingerprints. 按 mesh/primitive 序号比较；重排、切缝和材质重分配会导致差异，不是同构检测。 |
| `sweep file.glb [--out file.json]` | Three.js rotation-only pass. In-memory header omits meshes/images, no file rewrite. 仅测局部四元数，不测位置、缩放、形态键或屏幕可见性。 |
| `paths scene.blend [--out file.json]` | Scans plain / Zstandard Blender bytes for common home path patterns, returns counts only. Node 24 recommended. 不改文件，不识别所有编码、盘符、作者名、嵌套压缩和隐私项；零命中不是脱敏证明。 |
| `audit source.glb new-dir [--config spec.json]` | Or use a .blend. `scene.json` holds mesh digests, actions, packed asset status and optional samples. 无写回；GLB 导入不合并顶点、不创建骨骼显示球。 |
| `plan audit-dir "Mesh" --out plan.json` | Builds a small static-part trial from an intact audit. 单个静态物件，槽 0 需有一个未接管线的 Principled 粗糙度输入。 |
| `revise source.blend new-dir --config spec.json` | Also accepts GLB. Source SHA-256 required. 默认仅新存 studio.blend；probeOnly 只出单件 GLB；显式 export 可同时导出完整 GLB。 |
| `fixture new-dir` | Builds a procedural test swatch, its .blend, GLB and reports. 用布样代替角色跑冒烟测试。 |
| `viewer input.glb new-dir [--config viewer.json]` | Embedded offline `index.html`. 原始完整 GLB 与前端依赖都在其中。 |
| `check-page page/index.html new-dir` | For this template only; local Chromium with #qa. 浏览器实测及截图，非其他项目网页的通用自动化。 |

**Exit**: 0 = command completed, not artistic approval. 1 = invalid input or failed stage. 2 = review required by inspect (issues, validator errors or warnings) or paths (matches). Successful directory commands finish with `receipt.json` containing input, config and output SHA-256 values. An existing destination is refused. A failed run can leave a partial directory. Never promote a directory without its receipt. Reports may include object names; screenshots may show the model.

**退出码**：0 表示命令完成；1 表示异常或拒绝；2 表示 inspect 或 paths 检出需复核项。sweep 的异常计数、area 和非强制相交结果要看报告，不能只看退出码。文件型报告默认写到终端，指定 --out 只新建。目录型成功后才有 receipt.json。报告、截图及失败现场均留在本地。

## Audit | 动态检查

Use [the runnable swatch config](../examples/audit.json) against `generated/studio.blend`. For a real asset start with a plain audit. Replace every label, index and frame; never reuse another object's vertex numbers. Choose the correct action before sampling. A GLB importer may put animation data on NLA tracks and leave a default scene frame range.

```json
{
  "frames": [1, 12, 24],
  "pairs": [["Hand", "Grip"]],
  "probes": [["Hand", 20]],
  "areaObjects": ["Hand"],
  "morphObjects": ["Face"],
  "failOnContact": false
}
```

- `pairs`: world-space triangle BVH overlaps of **different** evaluated meshes. Candidate pairs, not penetration depth. A positive count can be intentional contact. Enable failOnContact only for forbidden pairs. If edits are requested the gate uses the final samples.
- `areaObjects`: triangle area divided by its value at the first sampled frame. Topology must remain fixed. Reference areas ≤1e-14 in squared scene units are skipped; outsideHalfToDouble counts ratios <0.5 or >2. Not a winding or signed-flip test.
- `probes`: evaluated world coordinates of object-local indices. `morphObjects`: sampled non-basis values. Frames are integers, inclusive and relative to the active scene. An empty audit is not a motion pass.
- `rigAction`: optional audit-only array such as `["Rig", "Open"]`. Clears pose basis, disables NLA on that rig and sets one single-slot action in memory. Do not use it to infer the resulting state of independent shape-key actions.
- `switchTest`: optional audit-only object. Compares direct and reset transitions to a master timeline using armature-space bone heads and matrices. The target action is assumed to start at 1. Positions are scene units, not millimetres. Matrix element threshold 1e-5. Example:

```json
{
  "switchTest": {
    "rig": "Rig", "from": "Grip", "fromFrame": 48, "to": "Relax",
    "frames": [1, 12, 24], "master": "Timeline", "masterStart": 61
  }
}
```

中文口径：相交为不同物体的三角面候选，不能测完全包裹或自交。面积取首个样本作基准，拓扑变化即拒绝，半倍到两倍以外只提示。切换测试在内存比较“直接切”“归零后切”与总轨，目标片段从第 1 帧起。骨头位置差按骨架空间记录，矩阵元素差超过 1e-5 计为变化。单独的形态键动画还要另查。

## All ordered transitions | 中段切换矩阵

In a **native** .blend audit, use this instead of switchTest. Replace the two action names with your own (2–32 distinct single-slot object actions on one armature). By default, the reference is each target in isolation after clearing pose basis. For a master timeline add both `"master": "Timeline"` and `"starts": [1,61]` inside matrixTest, in the same order as clips. Optionally add `"morphObjects": ["Face"]` in that object. This samples keyed or driven shape values; it cannot infer intended facial states.

```json
{
  "matrixTest": {
    "rig": "Rig",
    "clips": ["Lift", "Relax"],
    "failOnLeak": true
  }
}
```

Every ordered pair starts from both the middle and the last source frame. The target runs **without** resetting; up to six target samples include start, adjacent frames, interior and end. Matrix elements and requested morph values use an absolute threshold of 1e-5. A failure leaves the diagnostic scene.json but no successful receipt when failOnLeak is true. Position differences are reported separately in armature space. This is an in-memory test, not an auto-keying command.

原生工程里没有总轨也能测试。每对动作分别从中段、末帧直接切换，与归零后独立播放或给定总轨比较。只在末帧切换会漏掉已回到中立位的骨骼。每次最多比较六个目标帧，按有向动作对计数，不是全部帧。若某一段本来就设计为叠加动作，要先确认预期，不应盲目归零。修正时在副本里补齐片段缺少的中性通道，保留已有曲线，重新验证矩阵、表情和 GLB。自测的 sparse 故障只在中段可见，complete 对照必须通过。

## Edits | 局部修改

A complete sample `patch.json` is generated by the rehearsal. Copy the hash from the source audit receipt. Each operation must name a single-user local mesh and supply its integer vertex count and raw coordinate digest from `scene.json → before → meshes`. Guards run **before each operation**. Place coordinate-changing edits last, then re-audit before the next change. Local coordinates and zero-based indices are not interchangeable with GLB rows.

```json
{
  "sourceSHA256": "<from receipt>",
  "export": "SCENE",
  "edits": [{
    "object": "Panel", "vertices": 1250, "xyz": "<from scene>",
    "kind": "relax", "indices": [10,11,12], "factor": 0.12
  }]
}
```

| kind | Extra fields | Effect / 作用 |
|---|---|---|
| `renderUV` | `layer` | Set active and render layer, not explicit nodes. 选择已有 UV 层。 |
| `roughness` | `slot, value` | Copy one material, edit an unlinked input in [0,1]. 局部复制，不改共享原材质。|
| `offset` | `indices, delta` | Local XYZ delta. 仅无形态键网格。 |
| `relax` | `indices, factor` | One adjacency-mean step, (0,1]. 一轮局部平滑，无自动守边，拒绝已有形态键。|
| `weights` | `indices, values` | E.g. `{"Root":0.3,"Hinge":0.7}`. Replace deform groups, 1–4 positive influences summing to one. 拒绝锁定权重，保留非变形组。 |
| `morph` | `indices, name, delta` | New relative shape key. 新建相对形态键，不自动给表情打关键帧。 |

中文操作：用源文件和审计报告配对，逐条填写对象名、顶点数、xyz 摘要。修改网格坐标后摘要会变，不能继续使用旧保护值。先做材质、权重，再做坐标。带形态键的模型若需改基础形状，要人工同步每个键，不要删除键绕过检查。局部位置与 GLB 导出的拆点序号并非一一对应。

**Export**: omit `export` for a Blender-only copy. `SCENE` samples the scene; `ACTIONS` or `NLA_TRACKS` use Blender's matching export modes. These are not promises about clip counts. Renderable mesh objects may include a backdrop. `removeArmatureObject: true` is opt-in; test hierarchy and reimport before relying on it. `probeOnly: "Mesh"` is mutually exclusive with export and writes one static selection without a full .blend. Only use it on unrigged parts without shape keys.

## Browser | 查看器

[Example](../examples/viewer.json): `title` up to 60 characters, `language` en or zh, `keep` exact **GLB material names**. Omit the file for defaults. Unrecognized keep names stop the build. Transparent and non-standard materials are skipped. The simplified opaque finishes can intentionally drop base textures and vertex color. Compare to the original and protect labels, eyes, masks and special effects. The template does not import separate props, proprietary shaders, external images or compressed geometry. Format scope: GLB 2.0, JSON + one internal BIN, triangle primitives, embedded bufferView images, no Draco or meshopt. Use PNG/JPEG for the portable path.

外观差异是展示用近似。若一整件共用一个材质槽，先在工程内分区，不能靠部件名称猜测哪里是脸。HTML 是可逆封装，不是防提取措施。运行环境要求 WebGL 2；大型资产可能耗尽手机内存。
