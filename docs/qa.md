# QA checklist | 验收清单

## 不会建模，先怎么查？ | Visual first pass

先保存上次认可的版本。把正面、侧面、背面和斜下方各截一张，再从头顶一路看到脚底。只需说清“从哪看、哪里变了、在什么状态下出现、什么要保留”，不用先猜专业术语。

|先看哪里|常见症状|先做一次隔离|放行条件；不通过时怎么做|
|---|---|---|---|
|整身和背面|重复的手、翅片，身体和配饰误接|对照输入四视图，隐藏头发和道具，数清正反两侧|数量和设定一致；错连就回到分件前，不在合并网格上整片删除。|
|额头、耳后、颈侧|黑块、断口、碎边|同镜头依次看白模、无光底色和正常材质，再临时移走遮挡物|查明是缺面、贴图还是阴影；只在一个灯位消失，不能认定已修好。|
|头发与金属饰件|纹路横穿发束，交织处像破洞|旋转灯光，再看白模轮廓；比较原色和高反光材质|顺着发根能追到发梢，交叠关系清楚；新凹坑出现就退回前一版，不把整个曲面磨平。|
|眼睑与表情|闭眼后仍看见旧睫毛或两条眉|把表情依次设为 0、0.5、1，单侧和双侧分开看|半闭和全闭都不能留下静止残影；失败先退回上次通过的色层或形态键。|
|肩、手、腿的肤色|身体像衣料一样白，或整段偏红|固定中性光和曝光，在同镜头对照脸颊、前臂、手背|只改异常区域，保留衣料投影；若眼睛或服装也变色，撤回这一层遮罩。|
|手指与道具|小指折断、指甲朝错、握住却悬空|从掌心、手背和拇指侧看白模，拆开道具后再装回|手指数、关节朝向和接触均合理；单纯零相交不算通过。|
|裙摆、袖口、尾根|静止正常，摆动时漏出锯齿|停在最明显处，前后各看两帧，复查相邻部件|指定禁止相交对无命中，或有已记录的设计接触；若压瘪或弹开，先撤销最近权重或坐标变化。|
|动作与切换|第一段播完后手势或发束停在原地|分别从动作中段和最后一帧切出，和清空姿态后独播比较|以制作意图为准。独立动作按下文阈值核验；缺少中性通道先补通道，不重做整段。|
|交互页|材质切换重置、短横屏按钮点不到|暂停在非零进度，切换再恢复；打开每个浮层并实际点关闭|时间、姿态和视角保持；触屏、横屏都能关闭。失败回到前一版查看器，不改模型。|

**提交给助手的最短描述**：“右侧发结下面，转到斜后方时有一条横断纹，换成银色仍在。保留发型轮廓。请先给同机位白模和无光底色，再只修这一处。”每次只换一个变量。如果新图更好但旁边的睫毛、饰件或动作变坏，驳回本次修改，保留失败图和原因。所有回滚都是重新从已验收输入开始，不用删除旧文件。

Start with a saved baseline. Describe a camera, a visible symptom, its trigger and the detail to protect. Count appendages from the back; hide occluders; compare clay, unlit color and shaded views. Follow hair from root to tip, close one eye halfway, inspect both sides of the grip, then move through the problem frame. Test a mid-clip switch and an actual tap on the smallest viewport. Reject a change that repairs one area by breaking another. Resume from the prior accepted input and retain the rejected evidence.

Record the input SHA-256, environment, version, camera, action, frame range, viewport, operator, exceptions and actual denominator. Label each line **retested**, **historical only**, **not tested** or **failed**. These are local project gates, not universal tolerances.

在同一机位、灯光和动作时间比较。每项填“复测／仅旧记录／未测／失败”。下面的数值是本工具或示例的门槛，不是工业统一标准。

## Before and after | 变更前后

- [ ] Source digest unchanged; candidate has its own receipt. 同一输入、独立目录、完整性可回查。
- [ ] Run the swatch twice in fresh processes. The test checks identical GLB SHA-256 and stream fingerprints in the same environment, not identical .blend bytes across machines. 同一环境独立生成两次，核对 GLB 的流与文件摘要；不要求不同系统的 .blend 文件逐字节一致。
- [ ] Six views minimum: front, back, both sides, top, underside; add both palms and occluded joins. 多看侧后和贴近遮挡位置，不以一张正面代替。
- [ ] Clay, unlit and PBR agree on the diagnosis. Protect meaningful folds and silhouettes. 固定光照再动光，区分脏色与合理阴影。
- [ ] Compare geometry, normals, UV, colors, joints, weights, animation channels and maps. A material-only revision must not silently move the mesh. 材质修改出现位置变化时，按索引展开成三角角点再判断是否仅为拆点。
- [ ] Reopen natively. Missing required images and unresolved external libraries: 0 for a self-contained copy. 另查打包记录、界面历史和内部路径；打包不等于脱敏。
- [ ] GLB validator errors and warnings: 0 for this candidate. Record informational and unsupported extensions. Missing required UVs, bad indices, nonfinite values, out-of-range joints: 0. 始终独立回读，若多出 80 面先查导入器显示骨骼的辅助球。
- [ ] Absolute skin-weight sum error ≤1e-4 per skinned row. Our portable edit profile allows 1–4 positive influences. Verify true joint coverage, local normalization and intentional rigid attachment. 导出后统计有效权重，不用骨骼总数代替。

## Motion | 动态

- [ ] List each clip and whether it drives transforms, morphs or both. Test neutral, 25%, 50%, 75%, end, return and loop. 短促动作追加关键帧及两侧邻帧。手指、眼皮用近景。抽样不宣称逐帧。
- [ ] Review signs and cubic norms, then sample real interpolants. A >45° local step between subframe samples is a **review trigger**, not an automatic correction. 四元数 q 与 -q 代表同一姿态。三次曲线还依赖入、出切线；改值时需连同对应切线、原生曲线和导出结果核对，不能只逐个翻符号。
- [ ] Check each selected forbidden surface pair: 0 hits or an explicitly reviewed exception. Evaluate visibility and intended contact at the worst instant. Also test hand-to-prop separation. 记录对象对、采样帧、单位与有意搭接。BVH 没有交叉仍可能虚握、包裹、隔帧穿过。
- [ ] Spot-check area ratios outside [0.5,2], moving UV borders, stretching and normal inversion. Test both sides. 面积不含朝向信息，翻面另看法线或屏幕实渲。
- [ ] Compare isolated, forward and reverse transitions against the master timeline, especially after holding a prop. Clear the pose when diagnosing unkeyed leftovers. 拿总轨与独立轨逐帧对齐，不把时间轴间的过渡帧重复加到每段 GLB。
- [ ] Check blink, expression, garment and prop combinations separately. Label absent controls as absent. 不拿其他角色的表情通过记录顶替本版。

## Browser | 网页

- [ ] Build once, open the actual local file offline, do not load a separate debug model. Compare embedded bytes to the accepted GLB. 无外部请求、脚本和着色器错误。旧网页还可能有独立道具、纹理或遮挡数据。
- [ ] `check-page` uses 1280×800, 390×844, 500×320, 320×568. It measures the model region outside the controls. Non-background area >0.5%; gold and orbit changes >30 pixels with maximum RGB difference >8. The swatch rehearsal also checks every finish and animation. 确认所有按钮中心可命中、工具条不互盖。自定义弹层要逐一打开并真实点关闭；视口模拟不是实机。
- [ ] Wait for active state and shader readiness. In a paused shot, restore the source with ≤1/255 maximum per-channel change and pose/camera numeric drift <1e-9. No timeline drift. 这是同机同浏览器的回归门槛，不用于比较不同渲染器。隐藏、极小或受保护的材质可能不触发全身像素变化；补局部测试。
- [ ] Check spin, zoom, reset, pause, scrub, clip change, PNG and fullscreen where browser policies permit. The generated-page test drags with a mouse or simulated single touch, checks immediate reset and spin, and tries desktop wheel zoom, PNG dimensions and available fullscreen. 手动另验双指缩放、真实设备与运行性能。录屏不等于交互验收。

## Boundaries | 边界

No comparison proves every interpolated pose, all hardware, likeness rights or physical printability. A release requires a file-level rights check. A physical build additionally needs thickness, enclosed volume, part fit, supports, tolerances and a real print trial.

纯数字测试不能推出全动作无碰撞、真机性能、对外许可或可打印性。未完成壁厚、封闭性、装配公差、支撑和实打印验证时，不发打印文件。
