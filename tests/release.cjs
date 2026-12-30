'use strict'
// This list, not a recursive copy and not .gitignore, defines the source package.
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const {sha}=require('../lib/glb.cjs')
const files=[
  'RELEASE.md','LICENSES/GPL-3.0-or-later.txt',
  '.gitignore','LICENSE','LICENSE-DOCS.md','package.json','README.md','README.zh-CN.md','studio.cjs',
  'blender/coupon.py','blender/run.py','blender/transitions.py',
  'docs/cases.md','docs/commands.md','docs/prompts.md','docs/qa.md','docs/release.md','docs/workflow.md',
  'examples/audit.json','examples/viewer.json',
  'lib/check-page.cjs','lib/glb.cjs','lib/paths.cjs','lib/sweep.cjs','lib/validate.cjs','lib/viewer.cjs',
  'tests/glb.test.cjs','tests/rehearse.cjs','tests/release.cjs','tests/switch-fixture.py',
  'web/stage.css','web/stage.html','web/stage.js'
].sort()

function verify(root, strict=true) {
  const hashes={}
  if(strict){
    const walk=(dir='')=>fs.readdirSync(path.join(root,dir),{withFileTypes:true}).flatMap(ent=>{
      const name=dir?dir+'/'+ent.name:ent.name
      if (!dir && ent.name==='.git' && (ent.isDirectory() || ent.isFile())) return []
      assert(!ent.isSymbolicLink(),'Link in release: '+name)
      return ent.isDirectory()?walk(name):[name]
    })
    assert.deepEqual(walk().sort(),files,'Unexpected or missing release entry; run on a clean source copy')
  }
  for (const name of files){
    const p=path.join(root,name)
    const st=fs.lstatSync(p)
    assert(st.isFile() && !st.isSymbolicLink() && st.size<128*1024 && st.size>0,name)
    assert.equal(fs.realpathSync(p),path.join(fs.realpathSync(root),name))
    const bytes=fs.readFileSync(p)
    const s=new TextDecoder('utf-8',{fatal:true}).decode(bytes)
    assert(!s.includes('\0'),'Binary in '+name)
    assert(!/(?:[a-z]:[\\/]users[\\/]|[\\/]home[\\/][\w.-]+[\\/]|[\\/]users[\\/][\w.-]+[\\/]|codex:\/\/|[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12})/i.test(s),'Private pointer: '+name)
    assert(!/(?:data:[^;\s]{1,60};base64,|[a-z0-9+/]{300,}|BEGIN [A-Z ]*PRIVATE KEY|gh[pousr]_[a-z0-9]{30,})/i.test(s),'Payload or possible secret: '+name)
    if(name.endsWith('.json')) JSON.parse(s)
    if(name.endsWith('.md')){
      for(const m of s.matchAll(/\]\(([^)]+)\)/g)){
        const link=m[1].split('#')[0]
        if(!link||link.startsWith('https://'))continue
        const target=path.posix.normalize(path.posix.join(path.posix.dirname(name),link))
        assert(files.includes(target),'Unlisted local link: '+link)
      }
    }
    hashes[name]=sha(bytes)
  }
  const template=fs.readFileSync(path.join(root,'web/stage.html'),'utf8')
  for(const marker of ['model','css','app','options','vendors'])
    assert.equal(template.split('/*'+marker+'*/').length,2,'Bad template marker: '+marker)
  return hashes
}

if(require.main===module){
  const root=path.resolve(__dirname,'..')
  const hashes=verify(root,!process.argv.includes('--listed-only'))
  process.stdout.write(JSON.stringify(hashes,null,2)+'\n')
}
module.exports={verify,files}
