# Reproduction guide | 复现指南

[English](#english) · [指令模板 / Prompts](prompts.md) · [命令参考 / CLI](commands.md) · [QA](qa.md)

## 中文

**先把三条线分开。** 原始导出永远不改；可编辑工程用版本号另存；GLB、网页、报告都从某次确定的工程派生。把模型带回 Blender 只能验证交换文件，不能从 GLB 还原一份等价母版。给 AI 的每轮需求应包含输入摘要、允许修改的部位、必须保持的部位、复现视角和验收条件。

### 01 选择基模

输入为本人有权处理的、多方向一致的参考图与任务记录。正、背、两侧尽量保持同一高度、姿势、镜头和轮廓；易遮挡的独立道具另列。提交第三方生成前先确认上传范围、预算、隐私设置和拟议用途。本文从已下载的文件开始，未自动上传或支付，也不保证同一组图生成同样的网格。

导出后保留有贴图的整体版与分件版。用 `inspect` 比较分件数、三角面、UV、骨架和外部引用。建立正背侧、掌心、指缝、发根、衣摆底部的基准图。先看缺件、重件、错接、比例、可拆性，再看面数；一体高面数未必更适合动。记下实际尺度与锚点：例如鞋底到主发顶，不把配饰算入身高。输出：输入文件摘要、选版理由、缺陷表。

### 02 紧闭修改范围

`audit` 导入静态 GLB。核对物体名称、顶点数、局部坐标摘要、UV 层和材质槽。先用 `plan` 选一个静态分件，核对生成的配置，用 `revise` 做一份小试片。粗糙度的示范数值没有艺术上的通用意义。若替换模型、改过顶点顺序、分件或再导入，重新取摘要，不能照搬索引。

真实修改从白模开始。复制场景，保持同一相机和灯位，给检查副本用同一中灰粗糙材质；再看无光底色、正常材质、侧逆光。白模也有折角就查轮廓、面朝向、错误桥接或法线；无光仍有色斑就查贴图、顶点色、UV 和材质边界；只随反光移动的暗带先检查高光，别先磨平网格。对细小手指至少转三面，检查根部连续性和指甲朝向。输出：复现镜头、分因、只改目标的小版本。

### 03 几何、贴图与接缝

在 Blender 编辑模式局部选点，记录目标对象与顶点编号。用 `offset` 做已知位移，或用一次 `relax` 沿一环邻域少量平滑。先保护开边、硬折、手指缝、动态接口及 UV 缝；这些操作不会替你判断选区。重拓扑、补洞、错误分件合并和重新投射需人工处理，置于形态键之前。处理后按同一机位复看对侧与背面。

检查 Principled 底色来自哪张图、哪套 UV、是否还有顶点色相乘，法线和粗糙度是否连接正确。明确 UV Map 节点优先于默认活动层；`renderUV` 不改节点。需要修贴图时复制图像，在可见 UV 岛附近取样，按实际纹理方向延伸过缝，保留自然明暗和微法线；新图另存，重新接线并打包。小标记优先沿既有布面建立局部 UV 或遮罩；验收角点、朝向、拉伸、翻转和遮挡，不能用悬浮平面遮丑。输出：白模对照、基础色与光照对照、打包工程。

### 04 绑定与表情

先冻结比例与静止姿势。按关节中心搭建骨架，区分变形骨和控制骨。掌骨、指节、前臂扭转、衣物和附属件各自决定跟随范围；刚性件随一根骨，柔性接口做连续过渡。用 Armature 修改器加同名顶点组，逐处检查多余影响。在手腕、袖口、脸部边缘和挂件处轮流试最大弯曲、回中与握持。脚本的 `weights` 只替换指定点的变形骨权重，不是自动绑定器。若需要超过四个有效影响，重新定义目标平台与导出门槛。

相对形态键从 Basis 建立。闭眼检查上眼皮、眼线、睫毛、眼影和眼球遮挡；用 0、0.5、1 和左右不对称姿势核对。没有闭眼结构就先不承诺眨眼。独立道具接到手部锚点，检查道具不穿手、指腹能接触、释放后姿势不残留。剪辑起止显式给必要通道设置中性值，另存总轨与片段对应表。导出前检查动作单播、顺切、逆切和循环。输出：可编辑绑定、表情清单、动作帧表、问题帧列表。

### 05 有目的地做动态检查

设置同一世界坐标系，写出最可能相交的两件对象。先查静止与关键帧，再把异常区间加密。用 `audit` 的 pairs 检查三角面交叉，areaObjects 看相对首帧面积，probes 看运动轨迹，必要时切换明确指定的 Action。面积比异常先排查微小面；有意重叠的皮肤接缝不等于可见穿模。无交叉也不代表没有悬空、完全包裹、翻面或自交。回到出问题的可见角度复核。输出：抽样对象、帧与风险，修前修后各一份。

### 06 导出、网页和验收

工程保存后关闭再开，检查材质、图像、动作和驱动器。脚本默认只写工程副本；显式选择 SCENE、ACTIONS 或 NLA_TRACKS 才同时写 GLB。导出方式不保证与原时间轴一一对应：按动作名称、区间、骨骼与形态键通道核对。摄影棚网格、辅助物和隐藏层要明确决定是否参与导出。对 GLB 依次运行 `inspect --validate`、`sweep`、`diff` 和二次 `audit`。

形成网页时，把不应镀金的材质列入 keep，例如眼睛、文字、肤色或特定装饰。确认多材质物体的每个槽都符合意图。页面通过实时参数换外观，不改变 GLB。直接从磁盘打开成品，而非只测开发模板。暂停在动作中段，检查切换后时间、相机、骨骼和表情，返回原色再对比。最后分别做数字展示、权利、打印三项决策，禁止用一项代替另一项。

## English

**Keep the export, editable scene and review products separate.** Hash each input. Give every run a new destination. A GLB round trip tests interchange, not recovery of the original authoring scene.

1. **Intake.** Establish rights, upload scope and budget before using a service. Match the pose, height and camera across front, rear and side references; keep occluding props separate. Start this tool from the downloaded GLB. Compare a merged and a split version by anatomy, joins, UVs, part access and silhouette, not just triangle count. Save a fixed scale definition and baseline views.
2. **Isolate.** Audit the input and guard one static part with a source hash, name, vertex count and coordinate digest. Run a part study before spending time on a whole figure. Check the same view in neutral clay, unlit base color, lit PBR and grazing light. A crease in clay suggests geometry or normals. A fixed unlit stain points toward a map, color attribute or material boundary. A moving dark strip may be reflection.
3. **Repair.** Protect open edges, silhouette, UV seams and deforming joints. Apply one selected offset or neighborhood relaxation at a time. Do topology changes before shape keys. For texture repair, duplicate the image, follow local grain across the seam, inspect both sides and reconnect the saved image. Check which explicit UV node drives each texture. Use a fitted mask on existing fabric instead of floating decals; compare corner attributes and movement.
4. **Rig.** Freeze proportions and joint centers. Build and name deform bones separately from controls. Use matching vertex groups and an Armature modifier. Test rigid attachments, wrist twist, finger curl and flexible transitions. Relative shape keys require half, full and asymmetric expressions; inspect lids, lashes and eyeball occlusion together. Verify prop contact as well as collision. Key neutral states and record master-to-clip offsets.
5. **Measure.** Specify mesh pairs, frames, probes and area checks on the active timeline. Add samples near suspected failures. Revisit visible contacts in context. Isolated action playback, direct transition and reset-then-transition are different tests. Record exceptions and what was not sampled.
6. **Deliver locally.** Reopen a copy, confirm packed images, then export with an explicit animation strategy. Validate the GLB, compare streams, sample rotations and reimport it. Build a page with protected material names. Pause partway through a clip, change finishes and restore the original. Verify the actual file on desktop and touch-sized viewports. Keep asset permission, rendering acceptance and physical print qualification separate.

## 与手办制作流程的对应 | Production context

| 制作环节 | 在数字手办里怎么做 | 检查对象 |
| --- | --- | --- |
| 企划与规格 | 对齐四个方向的参考图，明确服装、配饰和姿态 | 轮廓、比例、前后关系 |
| 原型与精修 | 用 Tripo 起稿，再到 Blender 分件精修 | 遮挡、连接、关节 |
| 色样与监修 | 在固定光照和机位下切换白模、原色与不同材质 | 分区、明暗、纹理方向 |
| 数字展示 | 重开工程，回读 GLB，检查实际网页 | 表情、切换、交互 |

这里的交付终点是数字展示。若进入实体制作，还需验证样品、拆件、公差、模具、涂装和装配。

Creators set the design and compare matched renders. Modelers can reuse the same inspection steps for topology, weight transfer and motion. The workflow ends with digital review. Physical prototyping, tooling and assembly require a separate production trial.

流程对照 / Production references: [Good Smile · prototyping](https://www.goodsmile20th.jp/pickupitem/04/), [Good Smile · staged supervision](https://www.goodsmile20th.jp/en/pickupitem/01/), [Opus Figures · tooling and finishing](https://opusfigures.com/how-we-work-custom-figure-manufacturing-process/).
