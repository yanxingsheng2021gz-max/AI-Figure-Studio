'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {decode} = require('./glb.cjs')
const {build} = require('esbuild')

function license(pkg) {
  let dir=path.dirname(require.resolve(pkg))
  for(;;) {
    if (fs.existsSync(path.join(dir,'LICENSE'))) return fs.readFileSync(path.join(dir,'LICENSE'),'utf8')
    if (path.dirname(dir)===dir) throw Error('Missing license for '+pkg)
    dir=path.dirname(dir)
  }
}
module.exports=async function page(input,folder,spec) {
  const bytes=fs.readFileSync(input)
  const {g}=decode(bytes)
  for (const k of Object.keys(spec)) if(!['title','keep','sourceSHA256','language'].includes(k)) throw Error('Unknown option '+k)
  if(spec.title !== undefined && (typeof spec.title !== 'string' || !spec.title.trim() || spec.title.length>60)) throw Error('Expected short title')
  if(spec.language && !['en','zh'].includes(spec.language)) throw Error('Use en or zh')
  if(spec.keep && (!Array.isArray(spec.keep) || !spec.keep.every(k=>(g.materials||[]).some(m=>m.name===k))))
    throw Error('Each keep entry must name an existing GLB material')
  const dir=path.join(__dirname,'../web')
  const compiled=await build({entryPoints:[path.join(dir,'stage.js')],bundle:true,minify:true,write:false,
    legalComments:'inline',target:'es2022',charset:'utf8',nodePaths:(process.env.NODE_PATH||'').split(path.delimiter).filter(Boolean)})
  const template=fs.readFileSync(path.join(dir,'stage.html'),'utf8')
  const html=template.replace('/*css*/',()=>fs.readFileSync(path.join(dir,'stage.css'),'utf8'))
    .replace('/*vendors*/',()=>['three','lucide'].map(license).join('\n').replaceAll('--','- -'))
    .replace('/*options*/',()=>JSON.stringify(spec).replaceAll('<','\\u003c'))
    .replace('/*app*/',()=>compiled.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))
  const [head,tail]=html.split('/*model*/')
  const fd=fs.openSync(path.join(folder,'index.html'),'wx')
  try {
    fs.writeFileSync(fd,head)
    const chunk=3*1024*1024
    for (let p=0;p<bytes.length;p+=chunk) fs.writeFileSync(fd,bytes.subarray(p,p+chunk).toString('base64'))
    fs.writeFileSync(fd,tail)
  } finally {fs.closeSync(fd)}
}
