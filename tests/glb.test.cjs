'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {inspect,decode,diff}=require('../lib/glb.cjs')

function sample(edit=()=>{}) {
  const data=Buffer.alloc(192)
  const g={
    asset:{version:'2.0'}, scenes:[{nodes:[0]}],nodes:[{mesh:0}],
    meshes:[{primitives:[{attributes:{POSITION:0},indices:1}]}],
    buffers:[{byteLength:data.length}],bufferViews:[{buffer:0,byteStride:16,byteLength:48},{buffer:0,byteOffset:48,byteLength:6}],
    accessors:[{bufferView:0,componentType:5126,type:'VEC3',count:3},{bufferView:1,componentType:5123,type:'SCALAR',count:3}]
  }
  data.writeFloatLE(1,16)
  data.writeFloatLE(1,36)
  data.writeUInt16LE(1,50)
  data.writeUInt16LE(2,52)
  edit(g,data)
  const str=JSON.stringify(g)
  const bytes=Buffer.from(str.padEnd(4*Math.ceil(str.length/4)))
  const head=Buffer.alloc(20)
  head.write('glTF')
  head.writeUInt32LE(2,4)
  head.writeUInt32LE(28+bytes.length+data.length,8)
  head.writeUInt32LE(bytes.length,12)
  head.write('JSON',16)
  const chunk=Buffer.alloc(8)
  chunk.writeUInt32LE(data.length)
  chunk.write('BIN',4)
  return Buffer.concat([head,bytes,chunk,data])
}

test('strided mesh, triangle count, no accidental edit',()=>{
  const bytes=sample(),before=bytes.slice().toString('hex')
  assert.deepEqual([...decode(bytes).access(0)],[0,0,0,1,0,0,0,1,0])
  assert.equal(inspect(bytes).summary.triangles,1)
  assert.equal(before,bytes.toString('hex'))
})
test('sparse values without a base view',()=>{
  const glb=sample((g,b)=>{
    const a=g.accessors[0]
    delete a.bufferView
    a.sparse={count:1,indices:{bufferView:1,componentType:5123,byteOffset:2},values:{bufferView:2}}
    g.bufferViews.push({buffer:0,byteLength:12,byteOffset:56})
    b.writeFloatLE(7,60)
  })
  assert.deepEqual([...decode(glb).access(0)],[0,0,0,0,7,0,0,0,0])
})
test('component-level diff ignores unused alignment bytes',()=>{
  const before=inspect(sample())
  assert.deepEqual(diff(before,inspect(sample((g,b)=>b.writeFloatLE(3,12)))).changed,[])
  assert.deepEqual(diff(before,inspect(sample((g,b)=>b.writeFloatLE(3,16)))).changed,['0/0/POSITION'])
})
test('bad binary and malformed geometry fail closed',()=>{
  assert.throws(()=>inspect(sample().subarray(0,200)),/header/)
  assert.throws(()=>inspect(sample(g=>g.bufferViews[0].byteLength=34)),/exceeds/)
  assert.throws(()=>inspect(sample((g,b)=>b.writeUInt16LE(3,52))),/Index/)
  assert.throws(()=>inspect(sample((g,b)=>b.writeFloatLE(NaN,36))),/Nonfinite/)
  assert.throws(()=>inspect(sample(g=>g.images=[{uri:'sidecar.png'}])),/image/)
  assert.throws(()=>inspect(sample(g=>g.extensionsUsed=['KHR_draco_mesh_compression'])),/compressed/)
})
test('missing texture coordinate is an issue',()=>{
  const report=inspect(sample(g=>{
    g.meshes[0].primitives[0].material=0
    g.materials=[{pbrMetallicRoughness:{baseColorTexture:{index:0,texCoord:1}}}]
  }))
  assert.equal(report.issues.length,1)
  assert.equal(report.textures[0].present,false)
})
test('normalized weights and bad joint index',()=>{
  function skin(bad=false,loss=0){
    return sample((g,b)=>{
      g.skins=[{joints:[0]}]
      g.nodes[0].skin=0
      g.bufferViews.push({buffer:0,byteOffset:56,byteLength:24,byteStride:8})
      g.accessors.push({bufferView:2,type:'VEC4',count:3,componentType:5121},
        {bufferView:2,type:'VEC4',count:3,componentType:5121,normalized:true,byteOffset:4})
      Object.assign(g.meshes[0].primitives[0].attributes,{JOINTS_0:2,WEIGHTS_0:3})
      for(let i=60;i<=76;i+=8)b[i]=255
      if(bad)b[56]=2
      b[60]-=loss
    })
  }
  assert.equal(inspect(skin()).summary.badWeightRows,0)
  assert.equal(inspect(skin(false,1)).summary.badWeightRows,1)
  assert.throws(()=>inspect(skin(true)),/joint/)
})
test('opposite quaternion signs: review cubic interpolation, not linear',()=>{
  function anim(interpolation){
    const cubic=interpolation==='CUBICSPLINE'
    return sample((g,b)=>{
      g.animations=[{channels:[{sampler:0,target:{node:0,path:'rotation'}}],samplers:[{input:2,output:3,interpolation}]}]
      g.bufferViews.push({buffer:0,byteOffset:56,byteLength:8},{buffer:0,byteOffset:64,byteLength:96})
      g.accessors.push({bufferView:2,type:'SCALAR',count:2,componentType:5126},
        {bufferView:3,type:'VEC4',count:cubic?6:2,componentType:5126})
      b.writeFloatLE(1,60)
      b.writeFloatLE(1,cubic?92:76)
      b.writeFloatLE(-1,cubic?140:92)
    })
  }
  const c=inspect(anim('CUBICSPLINE')).clips[0]
  assert.equal(c.cubicOppositePairs,1)
  assert.equal(c.minCubicNormCappedAtOne,0)
  assert.equal(inspect(anim('LINEAR')).clips[0].flags.length,0)
})
