#!/usr/bin/env node
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {spawnSync} = require('node:child_process')
const {parseArgs} = require('node:util')
const {read, inspect, diff, sha, decode} = require('./lib/glb.cjs')
const usage = [
  'node studio.cjs inspect INPUT.glb [--validate] [--out REPORT.json]',
  'node studio.cjs diff BEFORE.glb AFTER.glb [--out REPORT.json]',
  'node studio.cjs sweep INPUT.glb [--out REPORT.json]',
  'node studio.cjs paths INPUT.blend [--out REPORT.json]',
  'node studio.cjs plan AUDIT_DIR STATIC_MESH --out PLAN.json',
  'node studio.cjs audit INPUT.glb|blend NEW_DIR [--config FILE.json]',
  'node studio.cjs revise INPUT.glb|blend NEW_DIR --config FILE.json',
  'node studio.cjs fixture NEW_DIR',
  'node studio.cjs viewer INPUT.glb NEW_DIR [--config FILE.json]',
  'node studio.cjs check-page PAGE.html NEW_DIR',
  'Set BLENDER and CHROME to executable paths if not on PATH.'
].join('\n')

const fail = msg => { throw new Error(msg) }
const json = x => JSON.stringify(x, null, 2)+'\n'
function exclusive(file, data) {
  fs.writeFileSync(file, data, {flag:'wx'})
}
function fingerprint(file) {
  const hash = require('node:crypto').createHash('sha256')
  const fd = fs.openSync(file, 'r'), buf=Buffer.alloc(1<<20)
  try {
    for (let n; (n=fs.readSync(fd,buf,0,buf.length,null));) hash.update(buf.subarray(0,n))
    return hash.digest('hex')
  } finally { fs.closeSync(fd) }
}
function newDir(target) {
  fs.mkdirSync(path.dirname(target), {recursive:true})
  fs.mkdirSync(target)
}
async function run(argv) {
  const {positionals:[task,...args], values:opts} = parseArgs({args:argv,allowPositionals:true,
    options:{validate:{type:'boolean'},out:{type:'string'},config:{type:'string'},help:{type:'boolean'}}})
  if (opts.help || !task) { console.log(usage); return }
  const count = {inspect:1,diff:2,sweep:1,paths:1,plan:2,audit:2,revise:2,fixture:1,viewer:2,'check-page':2}
  if (!Object.hasOwn(count, task) || args.length !== count[task]) fail(usage)
  if (opts.validate && task!=='inspect') fail('--validate requires inspect')
  if (opts.out && !['inspect','diff','sweep','paths','plan'].includes(task)) fail('Unexpected --out')
  if (opts.config && !['audit','revise','viewer'].includes(task)) fail('Unsupported --config')
  const source = task==='fixture' ? '-' : path.resolve(args[0])
  if (['inspect','diff','sweep','paths','plan'].includes(task)) {
    let report
    if (task==='diff') report = diff(read(source),read(args[1]))
    else if (task==='sweep') report = await require('./lib/sweep.cjs')(source)
    else if (task==='paths') {
      report=require('./lib/paths.cjs')(source)
      if(report.review)process.exitCode=2
    }
    else if(task==='plan'){
      const receipt=JSON.parse(fs.readFileSync(path.join(source,'receipt.json'),'utf8'))
      const scene=fs.readFileSync(path.join(source,'scene.json'))
      if(receipt.task!=='audit' || receipt.files['scene.json']!==sha(scene))fail('Expected intact audit receipt')
      const mesh=JSON.parse(scene).before.meshes.find(m=>m.name===args[1])
      if(!mesh || mesh.armatures.length || mesh.morphs.length || !mesh.materials[0])fail('Pick a static mesh with material in slot 0')
      report={sourceSHA256:receipt.sourceSHA256,probeOnly:mesh.name,edits:[
        {object:mesh.name,vertices:mesh.vertices,xyz:mesh.xyz,kind:'roughness',slot:0,value:0.38}]}
    }
    else {
      const bytes = fs.readFileSync(source)
      const {streams, ...result} = inspect(bytes)
      report=result
      if (opts.validate) report.validator=await require('./lib/validate.cjs')(bytes)
      if (report.issues.length || report.validator?.numErrors || report.validator?.numWarnings) process.exitCode=2
    }
    if (opts.out) exclusive(opts.out,json(report))
    else process.stdout.write(json(report))
    return
  }
  const folder = path.resolve(args.at(-1))
  const config = opts.config ? path.resolve(opts.config) : '-'
  const spec = opts.config ? JSON.parse(fs.readFileSync(config,'utf8').replace(/^\uFEFF/,'')) : {}
  const digest = source==='-' ? null : fingerprint(source)
  if (task==='revise' && !spec.sourceSHA256) fail('revise requires sourceSHA256 from an audit receipt')
  if (spec.sourceSHA256 && spec.sourceSHA256 !== digest) fail('Source hash mismatch')
  if (task==='viewer' || task==='check-page') {
    newDir(folder)
    await require('./lib/'+task+'.cjs')(source,folder,spec)
  } else {
    if (source!=='-' && /\.glb$/i.test(source)) decode(fs.readFileSync(source))
    newDir(folder)
    const params = ['--background','--factory-startup','--disable-autoexec','--threads','4',
      '--python-exit-code','1','--python',path.join(__dirname,'blender','run.py'),'--',task,source,folder,config]
    const result=spawnSync(process.env.BLENDER || 'blender', params, {stdio:'inherit',windowsHide:true,
      env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}})
    if (result.error) throw result.error
    if (result.status!==0) fail('Blender failed. Do not use this partial directory.')
    const glb = path.join(folder,'model.glb')
    if (fs.existsSync(glb)) {
      const {summary,issues,clips}=read(glb)
      exclusive(path.join(folder,'export.json'), json({summary,issues,clips}))
      if (issues.length) fail('Export requires review')
    }
  }
  if (digest && fingerprint(source) !== digest) fail('Source changed during run; discard output')
  const files = Object.fromEntries(fs.readdirSync(folder,{withFileTypes:true}).filter(e=>e.isFile())
    .map(e=>[e.name,fingerprint(path.join(folder,e.name))]))
  const receipt = {task,node:process.version,sourceSHA256:digest,configSHA256:config==='-'?null:fingerprint(config),files}
  exclusive(path.join(folder,'receipt.json'),json(receipt))
  console.log(json(receipt))
}

run(process.argv.slice(2)).catch(e=>{ console.error(e.message); process.exitCode=1 })
