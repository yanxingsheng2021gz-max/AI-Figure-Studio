'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {spawnSync}=require('node:child_process')
const {sha}=require('../lib/glb.cjs')
const cli=path.resolve(__dirname,'../studio.cjs')
const example=name=>path.resolve(__dirname,'../examples',name+'.json')
if(!process.argv[2])throw Error('Provide a NEW working directory outside the source tree')
const root=path.resolve(process.argv[2])
fs.mkdirSync(path.dirname(root),{recursive:true})
fs.mkdirSync(root)
const dir=file=>path.join(root,file)
const read=file=>JSON.parse(fs.readFileSync(dir(file),'utf8'))
const save=(file,info)=>fs.writeFileSync(dir(file),JSON.stringify(info,null,2)+'\n',{flag:'wx'})
const cases=[]
function call(expected, ...args) {
  const result=spawnSync(process.execPath,[cli,...args],{cwd:root,encoding:'utf8',windowsHide:true,timeout:360000})
  if(result.error)throw result.error
  const log=result.stdout+'\n'+result.stderr
  if(expected instanceof RegExp){
    assert.notEqual(result.status,0,'Expected a refusal')
    assert.match(log,expected)
  } else if(result.status!==expected)throw Error(args[0]+' failed:\n'+log.slice(-1400))
  cases.push({task:args[0],expected:String(expected),status:result.status})
  console.log(args[0], expected instanceof RegExp?'blocked as expected':'OK')
}
const run=(...args)=>call(0,...args)
const author=spawnSync(process.env.BLENDER||'blender',
  ['--background','--factory-startup','--disable-autoexec','--threads','2','--python-exit-code','1',
    '--python',path.join(__dirname,'switch-fixture.py'),'--',dir('switch.blend')],
  {windowsHide:true,encoding:'utf8',timeout:90000})
assert.equal(author.status,0,author.error?.message || (author.stdout+author.stderr).slice(-1000))
const matrix={rig:'Probe',clips:['Move','Partial'],failOnLeak:true}
save('sparse.json',{matrixTest:matrix})
call(/Pose transition failed/,'audit','switch.blend','sparse','--config','sparse.json')
const sparse=read('sparse/scene.json').matrixTest
assert.equal(sparse.failedPairs,1)
assert.equal(sparse.rows.find(r=>r.source==='Move' && r.fromFrame===4).peak.changedBones1e5,1)
assert.equal(sparse.rows.find(r=>r.source==='Move' && r.fromFrame===9).peak.changedBones1e5,0)
save('complete.json',{matrixTest:{...matrix,clips:['Move','Complete'],master:'Reference',starts:[1,11]}})
run('audit','switch.blend','complete','--config','complete.json')
assert.equal(read('complete/scene.json').matrixTest.failedPairs,0)
run('fixture','generated')
const glb='generated/model.glb', blend='generated/studio.blend'
run('fixture','repeat')
run('diff',glb,'repeat/model.glb','--out','repeat.json')
const repeat=read('repeat.json')
assert.deepEqual(repeat.changed,[],'Unexpected changes across independent swatch exports')
assert.equal(repeat.before.sha256,repeat.after.sha256,'GLB bytes vary in this environment')
run('paths',blend,'--out','paths.json')
assert.equal(read('paths.json').review,false)
run('inspect',glb,'--validate','--out','glb.json')
const first=read('glb.json')
assert.deepEqual(first.summary.skins,[3])
assert(first.summary.triangles>10000 && first.summary.images===1 && first.summary.badWeightRows===0)
assert(first.clips.some(c=>c.channels.weights) && first.clips.some(c=>c.channels.rotation))
run('sweep',glb,'--out','sweep.json')
assert(read('sweep.json').rows.some(x=>x.intervals>0 && x.maxDeg>.01 && !x.over45))
run('audit',blend,'native','--config',example('audit'))
const audit=read('native/scene.json')
assert(!audit.contactReview && !audit.before.unpacked.length)
assert.equal(audit.samplesBefore[1].morphs.Cloth.Gather,1)
assert.notDeepEqual(audit.samplesBefore[0].points,audit.samplesBefore[1].points)
run('audit',glb,'imported')
const back=read('imported/scene.json').before
assert.equal(back.triangles,first.summary.triangles)
assert.equal(back.rigs[0].bones,3)
assert(back.meshes.some(m=>m.morphs.includes('Gather')))
const digest=read('native/receipt.json').sourceSHA256
const guard=name=>{
  const {vertices,xyz}=audit.before.meshes.find(x=>x.name===name)
  return {object:name,vertices,xyz}
}
const patch={sourceSHA256:digest,export:'SCENE',removeArmatureObject:true,edits:[
  {...guard('Cloth'),kind:'renderUV',layer:'WeaveUV'},
  {...guard('Cloth'),kind:'roughness',slot:0,value:.55},
  {...guard('Cloth'),kind:'weights',indices:[20],values:{Left:.96,Anchor:.04}},
  {...guard('Cloth'),kind:'morph',name:'Dimple',indices:[1988],delta:[0,.003,0]},
  {...guard('Upper'),kind:'relax',indices:[161],factor:.2},
  {...guard('Lower'),kind:'offset',indices:[162],delta:[0,.0005,0]}
]}
save('patch.json',patch)
run('revise',blend,'revised','--config','patch.json')
run('inspect','revised/model.glb','--validate','--out','after.json')
const after=read('after.json')
assert.equal(first.summary.triangles,after.summary.triangles)
assert.equal(after.summary.badWeightRows,0)
assert.equal(sha(fs.readFileSync(dir(blend))),digest)
run('diff',glb,'revised/model.glb','--out','diff.json')
const changes=read('diff.json').changed
assert(changes.some(k=>k.endsWith('WEIGHTS_0')) && changes.some(k=>k.endsWith('POSITION')))
assert(changes.some(k=>k.includes('/morph/1/')))
assert(changes.includes('json/materials'))
assert(!changes.some(k=>k.startsWith('clip/0/') || k.startsWith('image/')))
save('contact.json',{frames:[1,13],pairs:[['Cloth','Pin']],failOnContact:true})
call(/Selected mesh surfaces overlap/,'audit',blend,'overlap','--config','contact.json')
assert(read('overlap/scene.json').contactReview)
assert(!fs.existsSync(dir('overlap/receipt.json')))
save('stale.json',{...patch,sourceSHA256:'0'.repeat(64)})
call(/Source hash mismatch/,'revise',blend,'stale','--config','stale.json')
call(/EEXIST/,'fixture','generated')
call(/EEXIST/,'inspect',glb,'--out','glb.json')
run('viewer',glb,'page','--config',example('viewer'))
run('check-page','page/index.html','browser')
const browser=read('browser/browser.json')
assert.equal(browser.embeddedSHA256,first.summary.sha256)
const views=browser.views
assert.equal(views.length,4)
for(const v of views){
  assert(v.pass && v.actions.length>=1 && v.actions.every(a=>a.pose.changed>30))
  for(const [k,c] of Object.entries(v.delta))if(k!=='original')assert(c.changed>30)
}
save('results.json',{cases,pass:true,input:first.summary,repeatSHA256:repeat.after.sha256,
  after:after.summary,views:views.map(v=>[v.width,v.height])})
console.log('Rehearsal passed:',dir('results.json'))
