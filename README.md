# AI Figure Studio

**From a Tripo base mesh to a detailed digital figure in Blender.**

[简体中文](README.zh-CN.md) · [Workflow](docs/workflow.md) · [Command reference](docs/commands.md) · [Visual QA](docs/qa.md) · [Release v1.0.0](RELEASE.md)

[![Chatty and Roxy, two digital figures by Moris](https://yanxingsheng2021gz-max.github.io/AI-Figure-Studio/art/01-cover.jpg)](https://yanxingsheng2021gz-max.github.io/AI-Figure-Studio/)

[Figure gallery](https://yanxingsheng2021gz-max.github.io/AI-Figure-Studio/) · [Interactive fabric study](https://yanxingsheng2021gz-max.github.io/AI-Figure-Studio/study/) · [Chatty](https://github.com/yanxingsheng2021gz-max/Chatty-3D) · [Roxy](https://github.com/yanxingsheng2021gz-max/Roxy-3D)

Character inspiration: [ZipZipPipe](https://www.bilibili.com/video/BV1tE9XBbErS/) · Noncommercial figure adaptation: **Moris**.

A hand looks wrong around a prop. Is the bone rotated, the fingertip compressed, or the nail texture off center? AI Figure Studio pairs matched views with mesh, material and motion checks so you can test one explanation at a time.

**Two figures · 12 animation clips · 68 ordered transitions checked**

Moris started without professional modeling training. Tripo supplied the base meshes. GPT-6.3 Astra helped turn visual feedback into Blender edits and repeatable checks. The creator directed each pass and decided which changes to keep.

## What you can reuse

| Task | Start here |
| --- | --- |
| Identify a problem | [Visual checklist](docs/qa.md) and [prompt patterns](docs/prompts.md) |
| Test one change | Compare GLB streams, isolate a static part and verify its source hash. [Commands](docs/commands.md) |
| Catch motion leakage | Compare the first pose after a switch with clean playback. [Evidence from both projects](docs/cases.md) |
| Inspect the result | Open a standalone Three.js viewer, switch finishes and test the controls at four viewport sizes. |

The first figure established the inspection routine. The second exposed a transition failure worth testing on both. In one case, checking only the end of each clip missed eight bad switches from mid-motion.

Start with the procedural fabric swatch. The test runs locally and needs neither an account nor the original character files.

## First run

Use a new working directory **outside this repository**. Tested locally with Node 24.16, Blender 5.2.3 LTS and Chrome 159 on Windows. Python and NumPy come from Blender. Exact JavaScript versions are in [package.json](package.json). The basic reader and diff need only Node. For the full run, make the listed packages available, e.g. `npm install --no-audit --no-fund` in a working copy if network access is permitted. No global package, Python environment, API key or browser profile is necessary.

```powershell
$env:BLENDER = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
$env:CHROME  = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
node --test tests/glb.test.cjs
node tests/rehearse.cjs ../trial-01
```

Open `../trial-01/page/index.html`. Switch finishes, rotate the swatch and play both clips. Results are in results.json and browser/browser.json.

## Use your own asset

Use only trusted local files you have permission to process. The commands below make new files, not changes to the inputs.

```powershell
node studio.cjs inspect ../input.glb --validate --out ../base.json
node studio.cjs audit ../input.glb ../base-audit
node studio.cjs plan ../base-audit "PartName" --out ../part.json
node studio.cjs revise ../input.glb ../part-study --config ../part.json
node studio.cjs inspect ../part-study/model.glb --validate
```

Replace `PartName` with a static mesh in `base-audit/scene.json`. The plan sets roughness to 0.38 on **one material of one part** and exports just that part. For an existing rig, skip the part study and audit the native scene, actions and contact pairs instead. Use [the full procedure](docs/workflow.md) for shape, texture, weights, facial motion, export and QA.

```powershell
node studio.cjs sweep ../approved.glb --out ../motion.json
node studio.cjs viewer ../approved.glb ../review
node studio.cjs check-page ../review/index.html ../browser-review
```

The viewer applies six generic finishes to a single GLB. The offline page embeds the GLB. See the [distribution guide](docs/release.md).

## Project map

| Path | Role |
|---|---|
| `studio.cjs` | Single CLI. Run with `--help`. |
| `lib/` | GLB reader, stream diff, Khronos adapter, rotation sampling, path scan, viewer build and browser checks |
| `blender/` | Read-only audit, guarded operations and generated calibration object |
| `web/` | Three.js viewer template and controls |
| `examples/`, `tests/` | Sample configs and positive/negative reproduction tests |
| `docs/` | Human decisions, reusable instructions, acceptance limits and release gates |

## Credits and license

Project direction and workflow: **[Moris](https://github.com/yanxingsheng2021gz-max)**. Independent tools: [MIT](LICENSE). Four Blender Python files: [GPL-3.0-or-later](LICENSES/GPL-3.0-or-later.txt). Original documentation: [CC BY 4.0](LICENSE-DOCS.md). [Scope and third-party notices](docs/release.md).
