'use strict'
const fs = require('node:fs')
const {zstdDecompressSync}=require('node:zlib')
const {sha}=require('./glb.cjs')

// Scan decoded bytes without printing path fragments. Not a privacy certificate.
module.exports = function paths(file) {
  const bytes=fs.readFileSync(file)
  const magic=Buffer.from('28b52ffd','hex')
  let tail='', frames=0, scanned=0
  const counts={windowsHome:0,macHome:0,linuxHome:0}
  function scan(part) {
    const text=tail+part.toString('latin1').toLowerCase().replaceAll('\\','/')
    const count=key=>text.split(key).length-tail.split(key).length
    counts.windowsHome+=count(':/users/')
    counts.macHome+=count('/users/')-count(':/users/')
    counts.linuxHome+=count('/home/')
    tail=text.slice(-24)
    scanned+=part.length
  }
  const compressed=bytes.subarray(0,4).equals(magic)
  if (compressed) {
    if(!zstdDecompressSync)throw Error('Use Node 24 for Zstandard frame scanning')
    let p=0
    while(p<bytes.length) {
      if(!bytes.subarray(p,p+4).equals(magic)) throw Error('Unrecognized trailing bytes')
      let q=bytes.indexOf(magic,p+4)
      if(q<0)q=bytes.length
      let decoded
      for(;;){
        try{
          decoded=zstdDecompressSync(bytes.subarray(p,q),{maxOutputLength:128*1024*1024})
          break
        }catch(e){
          if(q===bytes.length)throw e
          q=bytes.indexOf(magic,q+1)
          if(q<0)q=bytes.length
        }
      }
      if(!frames && decoded.toString('ascii',0,7)!=='BLENDER')throw Error('Not a Blender file')
      scan(decoded)
      frames++
      p=q
    }
  } else {
    if(bytes.toString('ascii',0,7)!=='BLENDER')throw Error('Expected plain or Zstandard Blender file')
    for(let p=0;p<bytes.length;p+=2**20)scan(bytes.subarray(p,p+2**20))
  }
  return {sourceSHA256:sha(bytes),compressed,frames,scanned,counts,
    review:Object.values(counts).some(n=>n>0)}
}
