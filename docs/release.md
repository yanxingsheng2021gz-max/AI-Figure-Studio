# Distribution checks | 分发检查

## Clean source

Run `node tests/release.cjs` before installing dependencies. The strict check compares the tree to a file list, skips only root Git metadata and checks links, embedded payloads and common private paths. It prints a hash per file. With dependencies installed, `--listed-only` checks named files but skips unexpected entries.

安装依赖前运行 `node tests/release.cjs`，核对源码文件、摘要和内部链接。依赖已安装时可加 `--listed-only` 做局部检查。要验证完整目录，另用干净副本。

## Rehearsal

Follow the [English](../README.md) or [Chinese](../README.zh-CN.md) setup. Run the tests and rehearsal in a new output folder. The five intentional refusals cover a sparse transition, a contact test, a mismatched source digest and two overwrite attempts. Compare repeated exports, inspect the browser report and open the generated viewer.

按首页运行单测和完整复现，使用新的输出目录。五项负例包括动作残留、已知接触、错误源文件摘要和两次覆盖写入。核对重复导出、浏览器报告和生成页。

## Separate outputs

- Code and prose follow the [license map](../LICENSE-DOCS.md). The four Python scripts import the Blender API. Their full license is bundled.
- The [dependency list](../package.json) pins direct packages. Node, Chrome, Blender and third-party packages are not vendored. The built viewer includes Three.js and Lucide notices.
- Review each input, prop, mark, render and recording separately. Publishing an interactive page distributes its embedded model. Keep working projects and private test receipts outside the repository.

源码和文字按[许可表](../LICENSE-DOCS.md)分区。四份 Blender Python 脚本附带单独的许可全文。生成页保留 Three.js 与 Lucide 声明。输入图、道具、标识、静帧、视频及模型分别核权；交互页内嵌的模型可以提取。工程和本机验收底稿不进入仓库。
