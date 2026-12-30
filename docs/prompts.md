# Reusable instructions | 可复用指令

Use one task per run. Replace bracketed items with your own local facts. These are newly written templates, not transcripts. Do not attach private models, logs or references to an external service without permission.

一次只做一个问题。把方括号替换为实际版本、部位、机位和帧。以下是重新编写的工作指令，不是聊天摘录。无需发出完整工程、账号信息或原图。

## 1. Intake | 选版

> 只读检查 [输入目录中指定的文件清单]。按摘要、物体数、三角面、贴图引用、UV、骨架、形态键与动作做对照；同一比例看正背侧、掌心和底部。分别列出重件、缺件、错接、遮挡和难以编辑的部位。给出一个推荐基线和一个反对理由。不上传，不重生成，不改原件。

> Read only these inputs: [files]. Compare digests, objects, triangles, texture references, UVs, skins, morphs and clips. Use matching front, back, side, palm and underside views. Flag duplicate, missing, fused, hidden and difficult-to-edit parts. Recommend a baseline and give the strongest reason against it. No upload, regeneration or write-back.

## 2. Diagnose | 定位

> 从 [输入哈希] 在 [机位、视野、光照、帧号] 复现 [症状]。同镜头输出中性白模、无光底色、正常材质和移动光源对照。把几何、法线、贴图、UV、材质分区与反射分别列为假说，给出排除依据。先查对侧和相邻分件。不能复现就报告缺少的信息，不要直接磨平。

> Reproduce [symptom] at [camera, framing, light, frame] from [digest]. Hold the camera fixed and compare clay, unlit, shaded and moving-light views. Test geometry, normals, texture, UVs, boundaries and reflection separately. Check the opposite side and neighbors. If the fault is not reproduced, name the missing condition rather than smoothing the mesh.

## 3. Smallest revision | 局部修改

> 只改 [对象、顶点或材质槽]，保护 [轮廓、装饰、颜色、动作、其他区域]。写新目录。先列变更白名单，再做最小试片。保存、重开、导出、回读，同镜头复测。按属性流列出变化与未变化部分。出现白名单外差异先解释，不能用遮挡、裁图或改变曝光掩盖问题。

> Limit the edit to [objects, vertices or slots]. Protect [silhouette, detail, color, motion, other regions]. Use a new directory and define permitted changes first. Make one study, save, reopen, export and reimport. Diff streams and retest the same shot. Explain unexpected differences before proceeding. Do not hide faults with camera changes or exposure.

## 4. Movement | 动态复查

> 检查 [动作、帧区间、相交对]。记录实际覆盖帧数、单位、最大异常值、对应对象和帧。对同一部位看静止、半程、极限、回中及前后动作直接切换。区分搭接、有效接触、悬空、挤折、穿透和导出插值跳变。把相交计数和可见性分开。表情检查左右眼、睫毛与阴影同步；没有测试的组合明确列出。

> Test [clips, frame range, object pairs]. Report denominators, units, peaks, objects and times. Compare rest, midway, extremes, return and direct clip transitions. Separate intentional joins, contact, gaps, compression, penetration and export interpolation. Report visibility separately from overlap counts. Check both eyelids, lashes and shadow together. List untested combinations.

## 5. Handoff | 交付

> 只验 [明确交付文件和哈希]。原生工程关闭后重开；导出物单独导入；网页断网直接开文件。测试 [视口]、材质、选段、播放、拖动、暂停、恢复及所有浮层关闭按钮。报告原色恢复时的像素差、姿态差和网络尝试。分开列已实测、仅有旧报告、未测、失败。标注可提取内容和权利缺口，禁止上传或发布。

> Review only [delivered files and digests]. Reopen the native scene, separately import the export and open the real page offline. Test [viewports], finishes, clip selection, play, scrub, pause, reset and panel dismissal. Report pixel and pose drift and network attempts. Separate retests, historical reports, unknowns and failures. Flag extractable assets and missing permissions. Do not publish.
