# Two existing projects | 双案例复核

These measurements compare two production snapshots. Run the same checks on your own inputs or use the included fabric study to rehearse them.

以下数据来自两份锁定的制作快照。网格数和面数按 GLB 网格定义统计；UV、法线和材质边界会让同一顶点分成多行。

| Measurement / 指标 | Case A | Case B |
|---|---:|---:|
| Split input meshes / 输入网格 | 116 | 64 |
| Input triangles / 输入三角面 | 1,148,677 | 1,195,862 |
| Input skin / 初始蒙皮 | none | none |
| Static-part study: triangles / 单件实改 | 1,359 | 1,399 |
| Sample roughness before → after | 0.50 → 0.38 | 0.90 → 0.38 |
| Base-color image bytes retained | yes | yes |
| Delivery mesh definitions / 交付网格 | 187 | 154 |
| GLB primitives | 244 | 398 |
| Delivery triangles / 交付三角面 | 1,683,853 | 3,225,480 |
| Joints / 关节 | 81 | 115 |
| Skinned vertex rows / 蒙皮顶点行 | 1,002,650 | 1,735,533 |
| Peak absolute weight sum error | <0.00000015 | <0.00000015 |
| Animation clips / 独立动作 | 4 | 8 |
| Primitives with morphs / 含形态键 | 0 | 9 |
| Validator errors / warnings | 0 / 0 | 0 / 0 |
| Rotation intervals tested / 旋转采样区间 | 65,008 | 436,984 |
| Largest sampled local step | <0.822° | <0.615° |

Both projects used the same small edit: inspect a static part, change one unlinked material value on a copy, export the selection and compare its base image. For the finished figures, we reopened the native projects and inspected the GLB and browser playback separately.

两个项目都用同一入口做静态试片，再对当时的成品做工程回读、GLB 检查和网页回放。B 复用 A 的检查方法和外观切换，各自调整拓扑、骨架和权重。

## What failed | 可复现的失败

| Symptom / 症状 | Discriminating test / 如何定位 | Action / 处理 |
|---|---|---|
| A: sudden flip between correct endpoint poses / 端点正确但中间跳转 | Six opposite cubic quaternion pairs. A real Three.js sampler showed ten local steps >45°, peak 179.820° in the older export. 两种计数分母不同。 | Compare to authored curves; preserve coupled tangent signs and inspect derivative outliers. The checked export has no >45° step under the same 65,008 intervals. 不靠减速掩盖。 |
| B: hand pose persists after a prop clip / 道具动作串姿 | Direct transition versus master timeline: 85 bones differed above 1e-5 in six sampled poses. Peak head offset ≈0.156747 scene units. | Reset pose basis in isolation, then assign the target action. Peak offset fell below 1.5e-8. Re-key missing neutral channels in an editable copy and test exit and entry orders. 这是诊断与规避，不是已证明所有切换均正确。 |
| B: closing a panel fails on short landscape / 小横屏关不掉面板 | Element exists but center hit-test at 500×320 returns a finish control; real tap fails. Five other tested sizes passed. | Test the actual hit target and open overlays. Reserve nonoverlapping space and verify dismissal, not just visibility. |
| Both: last finger clip seems still / 逐指动作看不出来 | A full-body 40% sample on a phone-sized viewport changed only 1 / 0 central pixels above threshold. | Reframe each hand. Nine progress samples per side gave >900 changed pixels at peak for each side in both projects. 近景优先，不据全身单点删动作。 |
| A: identical file length / 同体积不同版本 | Two GLBs had the same byte count; only eight tracked attribute streams changed across two mesh slots. | Pin file hashes, then diff streams. 文件大小、修改时间和文件夹名都不能代替版本指纹。 |
| B: 35 additional vertex rows / 增点是否改形 | Expand one affected primitive to its 25,293 indexed corners. Positions, normals, joints and weights matched; colors/UV changed. | Attribute splitting is not necessarily geometric motion. 先展开三角角点确认，再判断是否越界。 |
| Both: packed but not private / 已打包仍泄露路径 | File paths in Blender's visible image list were insufficient. A scan of decompressed bytes found home-directory strings. | Inspect packed records and file-browser workspace state in a fresh copy. Never patch binary bytes blindly or publish a master to demonstrate a technique. |

## Rehearsal scope | 自带复现实验

A stronger test started direct native clip transitions from both a mid-pose and the last frame. In Case A, **8 of 12 ordered pairs** exceeded a matrix-element threshold of 1e-5, all during mid-pose departures. None of those eight was caught by testing departures from the last frame alone. This defect is independent of the corrected GLB interpolation. In Case B the older snapshot had 38 of 56 affected transitions against its master timeline, considering both matrix and shape-key differences. The test suite contains a tiny two-bone positive and negative control, no production actions.

新增检查专门验证动作中段切换：A 的 12 对 144 次抽样中有 8 对存在姿态残留，若只从末帧切换则全漏。B 的旧快照按总轨比较，56 对 672 次抽样中有 38 对骨骼或形态值超差。修正后的复测结果见下表。矩阵和真实浏览器的插值问题应分开验。

The included swatch is generated locally: seven mesh objects, three joints, a woven image, animated folding and a morph. The test reopens the .blend and GLB, performs guarded edits, checks expected failures and opens a newly built page.

布样用上下包边作不应相交的对照，用穿过织物的扣针作已知有交叉的对照。程序要求后者触发拒绝；若只测试“没有错误”，一个从未真正检测交叉的脚本也能假通过。

## What moved between projects | 跨项目经验

| Direction | Evidence and outcome / 参照与结果 |
|---|---|
| A → B, early review | The author explicitly asked for the first workflow, not the same figure. Comparing the first project's clay and hidden-hair checks led the second project to expose a gap above the ear and review its seams. 先复用检查角度和观察办法，保留独立骨架与造型。 |
| B → A, silhouette | A shared orthographic setup compared both on a common floor. One calf cross-section in A changed from 57.30 to 49.90 scene mm while B measured 46.64. This was a proportion reference, not body replacement or a print dimension. 保留两种头身比，未直接缩放成同一个人形。 |
| B → A, materials | A consulted B's six-finish reference, then separated local highlights on horns, ornaments and membranes. A visual reference is not proof of shader reuse. 比较的是同一种材质下能否看出部件，不是复制着色器。 |
| A → B, hair | B consulted A's fringe study, then reworked the direction of its own curls and the parting between them. Matched views checked where changes occurred. 参考发丝层次，按第二件自己的发束走向处理。 |
| Joint QA | A transition test exposed pose leakage; testing departures from mid-clip on both uncovered a second failure. On the corrected native snapshots the same sampled test returned 0/12 and 0/56 affected ordered pairs, respectively. 人工跨项目反馈、各线制作与事后独立验证是三个不同环节。 |

To apply the same method to a new model, start with the [visual checklist](qa.md) and select the clips and contact points that matter to its pose.
