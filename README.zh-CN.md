# AI Figure Studio｜数字手办工作流

**从 Tripo 粗模到 Blender 精修，让没有专业建模背景的创作者也能把细节做到经得起近看。**

[English](README.md) · [制作流程](docs/workflow.md) · [命令与配置](docs/commands.md) · [目视验收](docs/qa.md) · [发行说明 v1.0.0](RELEASE.md)

[![Chatty 与 Roxy 数字手办实渲](https://yanxingsheng2021gz-max.github.io/AI-Figure-Studio/art/01-cover.jpg)](https://yanxingsheng2021gz-max.github.io/AI-Figure-Studio/?lang=zh)

[双角色展厅](https://yanxingsheng2021gz-max.github.io/AI-Figure-Studio/?lang=zh) · [交互布样](https://yanxingsheng2021gz-max.github.io/AI-Figure-Studio/study/?lang=zh) · [Chatty](https://github.com/yanxingsheng2021gz-max/Chatty-3D) · [Roxy](https://github.com/yanxingsheng2021gz-max/Roxy-3D)

角色设定参考：[ZipZipPipe《大AI和小AI们》](https://www.bilibili.com/video/BV1tE9XBbErS/) ｜ 非商业手办改编与美术监修：**Moris**。

手指握住道具时看起来别扭，问题出在骨骼朝向、指尖形状，还是指甲贴图？用同机位对照缩小范围，再查网格、材质和动作，每次验证一个判断。

**两款数字手办 · 12 段动作 · 68 种有序切换验证**

Moris 从没有专业建模经验起步，先用 Tripo 生成基模，再借助 GPT-6.3 Astra 把视觉反馈转成 Blender 操作和可复查的测试。创作者负责美术方向，逐轮审阅并决定保留哪些修改。

## 可复用的环节

| 任务 | 从哪里开始 |
| --- | --- |
| 找到异常位置 | [逐部位检查](docs/qa.md)与[可复用指令](docs/prompts.md) |
| 试改一个分件 | 比较 GLB 数据，锁定源文件，单独导出静态分件。[命令示例](docs/commands.md) |
| 发现动作残留 | 对照单独播放与动作切换后的首帧。[双案例实测](docs/cases.md) |
| 验收成品 | 在独立 Three.js 页面切换材质，检查四种视口下的交互。 |

第一款先建立检查方法，第二款的动作残留又促使两边交叉复测。其中一款从末帧切换时全部正常，改从动作中段切换，才查出 8 组问题。

首次复现用脚本生成的织纹布样，本机即可完成，无需账号和角色文件。

## 先跑一次

已在 Windows、Node 24.16、Blender 5.2.3 LTS、Chrome 159 下实测。Blender 自带 Python 和 NumPy。基本读取与差分仅需 Node。完整测试使用 [package.json](package.json) 中的固定版本依赖。若允许联网，可在独立工作副本内执行 `npm install --no-audit --no-fund`；也可使用已备好的本地依赖。无需账号、云端服务、全局安装或另外下载浏览器配置。

在仓库根目录打开 PowerShell，按安装位置设置两个路径。最后一个参数必须是仓库外**尚不存在的目录**。

```powershell
$env:BLENDER = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
$env:CHROME  = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
node --test tests/glb.test.cjs
node tests/rehearse.cjs ../trial-01
```

打开 ../trial-01/page/index.html，切换外观、旋转布样并播放两段动作。运行结果见 results.json 与 browser/browser.json。

## 换成自己的输入

只处理可信且有权使用的文件。原件放仓库外。以下示例中的目录和文件都不会覆盖同名旧结果。

```powershell
node studio.cjs inspect ../input.glb --validate --out ../base.json
node studio.cjs audit ../input.glb ../base-audit
node studio.cjs plan ../base-audit "PartName" --out ../part.json
node studio.cjs revise ../input.glb ../part-study --config ../part.json
node studio.cjs inspect ../part-study/model.glb --validate
```

把 `PartName` 替换为 `base-audit/scene.json` 中的静态网格名。示例把该部件第一个材质的粗糙度改为 0.38，只导出这个部件。已有骨架的工程直接检查原生时间轴与接触对。后续按[制作步骤](docs/workflow.md)操作。

```powershell
node studio.cjs sweep ../approved.glb --out ../motion.json
node studio.cjs viewer ../approved.glb ../review
node studio.cjs check-page ../review/index.html ../browser-review
```

同一份 GLB 在网页端切换六种通用外观。离线页内嵌 GLB，详见[分发说明](docs/release.md)。

## 目录

|位置|内容|
|---|---|
|studio.cjs|统一入口，`node studio.cjs --help` 列出命令|
|lib/|GLB 检查、差分、Khronos 接口、插值扫描、私人路径提示、打包和网页复测|
|blender/|只读审计、带哈希保护的修改、程序布样|
|web/|Three.js 查看器模板与交互控件|
|examples/、tests/|参数、正常用例与明确应失败的用例|
|docs/|分阶段操作、可复用指令、验收边界和发布条件|

## 署名与许可

策划、美术监修与工作流整理：**[Moris](https://github.com/yanxingsheng2021gz-max)**。独立通用代码采用 [MIT](LICENSE)，四份 Blender Python 文件单列 [GPL-3.0-or-later](LICENSES/GPL-3.0-or-later.txt)，原创文档采用 [CC BY 4.0](LICENSE-DOCS.md)。[范围与第三方说明](docs/release.md)。
