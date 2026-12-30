'use strict'
const fs = require('node:fs')
const {pathToFileURL} = require('node:url')
const {decode,sha} = require('./glb.cjs')

// Parse only rotation tracks with Three's actual glTF interpolants. No geometry or image loads.
module.exports = async function sweep(file) {
  const {GLTFLoader}=await import(pathToFileURL(require.resolve('three/addons/loaders/GLTFLoader.js')).href)
  const bytes=fs.readFileSync(file), sourceSHA256=sha(bytes)
  const {g}=decode(bytes)
  const clips=(g.animations||[]).map((a,i)=>({i, name:a.name || 'Clip '+i, samplers:a.samplers,
    channels:a.channels.filter(c=>c.target.path==='rotation')})).filter(c=>c.channels.length)
  const minimal={asset:{version:'2.0'},scenes:g.scenes.map(s=>({nodes:s.nodes})),scene:g.scene,
    nodes:g.nodes.map(n=>({name:n.name,children:n.children})), animations:clips,
    accessors:g.accessors,bufferViews:g.bufferViews,buffers:g.buffers}
  const payload=Buffer.from(JSON.stringify(minimal)), limit=bytes.readUInt32LE(12)
  if(payload.length>limit) throw Error('Not enough header space for rotation pass')
  bytes.fill(32,20,20+limit)
  bytes.set(payload,20)
  const result=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')
  const rows=result.animations.map((animation,i)=>{
    let intervals=0, maxDeg=0, over45=0
    const worst=[]
    for(const track of animation.tracks) {
      const sampler=track.createInterpolant()
      const times=new Set(track.times)
      for(let j=1;j<track.times.length;j++){
        const left=track.times[j-1], gap=track.times[j]-left
        const parts=Math.max(4,4*Math.ceil(gap*24))
        if(parts>1000000) throw Error('Track exceeds sampling limit')
        for(let k=1;k<parts;k++) times.add(left+gap*k/parts)
      }
      let prev, start, peak={degrees:0,track:track.name}
      for(const t of [...times].sort((a,b)=>a-b)){
        const q=Array.from(sampler.evaluate(t))
        const norm=Math.hypot(...q)
        if(q.length!==4 || !Number.isFinite(norm) || norm<1e-8) throw Error('Invalid interpolated quaternion')
        for(let j=0;j<4;j++)q[j]/=norm
        if(prev) {
          const dot=Math.abs(prev.reduce((s,v,j)=>s+v*q[j],0))
          const degrees=360/Math.PI*Math.acos(Math.min(1,dot))
          if(degrees>peak.degrees)peak={track:track.name,start,end:t,degrees}
          if(degrees>45)over45++
          maxDeg=Math.max(maxDeg,degrees)
          intervals++
        }
        prev=q; start=t
      }
      worst.push(peak)
    }
    return {clip:clips[i].i,name:animation.name,tracks:animation.tracks.length,intervals,maxDeg,over45,
      peaks:worst.sort((a,b)=>b.degrees-a.degrees).slice(0,5)}
  })
  return {sourceSHA256,sampling:'rotation only, local angle; each key gap split into 4 * ceil(24 * seconds); review steps >45 degrees',rows}
}
