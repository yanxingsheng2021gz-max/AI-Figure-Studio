'use strict'
// Scope: self-contained triangle GLBs. Decoding compressed geometry requires a separate pass.
const fs = require('node:fs')
const { createHash } = require('node:crypto')
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const requireThat = (ok, why) => { if (!ok) throw new Error(why) }
const positive = n => Number.isSafeInteger(n) && n > 0

function decode(bytes) {
  requireThat(bytes.length >= 28 && bytes.toString('ascii', 0, 4) === 'glTF' &&
    bytes.readUInt32LE(4) === 2 && bytes.readUInt32LE(8) === bytes.length, 'Invalid GLB header or length')
  const chunks = []
  for (let at = 12; at < bytes.length;) {
    const size = bytes.readUInt32LE(at)
    const end = at + 8 + size
    requireThat(size % 4 === 0 && end <= bytes.length, 'Truncated or unaligned chunk')
    chunks.push([bytes.readUInt32LE(at + 4), bytes.subarray(at + 8, end)])
    at = end
  }
  requireThat(chunks.length === 2 && chunks[0][0] === 0x4e4f534a && chunks[1][0] === 0x004e4942,
    'Expected JSON and BIN chunks only')
  const g = JSON.parse(chunks[0][1].toString('utf8'))
  const data = chunks[1][1]
  const length = g.buffers?.[0]?.byteLength
  requireThat(g.asset?.version === '2.0' && g.buffers.length === 1 && !('uri' in g.buffers[0]) &&
    positive(length) && length <= data.length && data.length - length <= 3, 'Expected one internal binary buffer')
  requireThat(!(g.images || []).some(i => 'uri' in i), 'External or data-URI image not supported; embed as bufferView')
  requireThat(!(g.extensionsUsed || []).some(x => /draco|meshopt/i.test(x)), 'Decode compressed geometry first')
  const views = g.bufferViews.map(v => {
    const start = v.byteOffset ?? 0
    requireThat(v.buffer === 0 && Number.isSafeInteger(start) && start >= 0 &&
      positive(v.byteLength) && start + v.byteLength <= length, 'Invalid bufferView')
    return data.subarray(start, start + v.byteLength)
  })
  const types = {5120:Int8Array, 5121:Uint8Array, 5122:Int16Array, 5123:Uint16Array, 5125:Uint32Array, 5126:Float32Array}
  function read(view, offset, component, width, count, dense = false) {
    const buf = views[view], ArrayType = types[component]
    requireThat(buf && ArrayType && positive(width) && positive(count) &&
      Number.isSafeInteger(offset) && offset >= 0, 'Invalid accessor')
    const size = width * ArrayType.BYTES_PER_ELEMENT
    const stride = (dense ? 0 : g.bufferViews[view].byteStride) || size
    requireThat(Number.isSafeInteger(stride) && stride >= size &&
      offset + stride * (count - 1) + size <= buf.length, 'Accessor exceeds bufferView')
    if (stride === size && (buf.byteOffset + offset) % ArrayType.BYTES_PER_ELEMENT === 0)
      return new ArrayType(buf.buffer, buf.byteOffset + offset, width * count)
    const out = new ArrayType(width * count)
    const packed = Buffer.from(out.buffer)
    for (let i = 0; i < count; i++)
      buf.copy(packed, i * size, offset + i * stride, offset + i * stride + size)
    return out
  }
  const cache = new Map()
  function access(id) {
    if (cache.has(id)) return cache.get(id)
    const a = g.accessors[id]
    const width = {SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type]
    requireThat(types[a.componentType] && positive(width) && positive(a.count) &&
      a.count * width <= 64000000, 'Unsupported accessor type or size')
    const result = a.bufferView === undefined ? new types[a.componentType](a.count * width) :
      read(a.bufferView, a.byteOffset ?? 0, a.componentType, width, a.count)
    const values = a.sparse ? result.slice() : result
    if (a.sparse) {
      const {indices:i, values:v, count} = a.sparse
      requireThat([5121,5123,5125].includes(i.componentType) && count <= a.count, 'Invalid sparse type/count')
      const ids = read(i.bufferView, i.byteOffset ?? 0, i.componentType, 1, count, true)
      const patch = read(v.bufferView, v.byteOffset ?? 0, a.componentType, width, count, true)
      for (let k = 0; k < count; k++) {
        requireThat(ids[k] < a.count && (!k || ids[k] > ids[k-1]), 'Invalid sparse indices')
        values.set(patch.subarray(k*width, k*width+width), ids[k] * width)
      }
    }
    if (values instanceof Float32Array) {
      for (let i = 0; i < values.length; i++) requireThat(Number.isFinite(values[i]), 'Nonfinite float in accessor '+id)
    }
    cache.set(id, values)
    return values
  }
  return {g, views, access}
}

function motion(g, access) {
  return (g.animations || []).map((a, i) => {
    let duration = 0, smallest = 1, opposite = 0, maximumStep = 0
    const channels = {}, modes = {}, flags = []
    for (const ch of a.channels) {
      const s = a.samplers[ch.sampler], mode = s.interpolation || 'LINEAR'
      const times = access(s.input), values = access(s.output)
      const target = ch.target.path, cubic = mode === 'CUBICSPLINE'
      channels[target] = (channels[target] || 0) + 1
      modes[mode] = (modes[mode] || 0) + 1
      requireThat(times[0] >= 0 && ['LINEAR','CUBICSPLINE','STEP'].includes(mode), 'Unsupported sampler')
      for (let k = 1; k < times.length; k++) requireThat(times[k] > times[k-1], 'Non-increasing key times')
      duration = Math.max(duration, times[times.length-1])
      if (target !== 'rotation') continue
      const stride = cubic ? 12 : 4, bias = cubic ? 4 : 0
      requireThat(values.length === times.length * stride, 'Unexpected rotation width')
      for (let k = 0; k < times.length; k++) {
        const b = k * stride + bias
        let norm = 0, dot = 0
        for (let j = b; j < b+4; j++) {
          norm += values[j] ** 2
          if (k) dot += values[j] * values[j-stride]
        }
        requireThat(Math.abs(norm - 1) < 0.002, 'Non-unit quaternion')
        if (!k) continue
        maximumStep = Math.max(maximumStep, Math.acos(Math.min(1, Math.abs(dot))) * 360 / Math.PI)
        if (!cubic) continue
        // Cubic tangent pairs carry signs too. A sign jump is a review flag, not proof of a flip.
        if (dot < 0) opposite++
        let localMin = 1
        for (const t of [0.25, 0.5, 0.75]) {
          const dt = times[k] - times[k-1], u = 1-t
          let n = 0
          for (let j = b; j < b+4; j++) {
            const q = u*u*(1+2*t)*values[j-stride] + u*u*t*dt*values[j-stride+4] +
              t*t*(3-2*t)*values[j] - t*t*u*dt*values[j-4]
            n += q*q
          }
          localMin = Math.min(localMin, Math.sqrt(n))
        }
        smallest = Math.min(smallest, localMin)
        if ((dot < 0 || localMin < 0.9) && flags.length < 12)
          flags.push({node:ch.target.node, key:k, seconds:times[k], dot, localMin})
      }
    }
    return {index:i, name:a.name || String(i), seconds:duration, channels, modes,
      maxKeyAngleDeg:maximumStep, cubicOppositePairs:opposite, minCubicNormCappedAtOne:smallest, flags}
  })
}

function inspect(bytes) {
  const {g, access, views} = decode(bytes)
  const streams = {}, textures = [], issues = []
  const summary = {bytes:bytes.length, sha256:sha(bytes), meshes:g.meshes.length, primitives:0, triangles:0,
    vertexRows:0, skinnedRows:0, maxWeightError:0, badWeightRows:0, maxInfluences:0,
    materials:g.materials?.length || 0, images:g.images?.length || 0,
    skins:(g.skins || []).map(s=>s.joints.length), morphPrimitives:0, multiUV:0}
  const joints = new Map()
  for (const node of g.nodes || []) if (node.skin !== undefined) {
    const limit = g.skins[node.skin].joints.length
    joints.set(node.mesh, Math.min(limit, joints.get(node.mesh) ?? Infinity))
  }
  function record(key,id) {
    const a = g.accessors[id], v = access(id)
    streams[key] = [a.type,a.componentType,!!a.normalized,sha(v)].join(':')
    return v
  }
  for (const [m,mesh] of g.meshes.entries()) for (const [p,prim] of mesh.primitives.entries()) {
    const key = m+'/'+p+'/', at = prim.attributes
    const count = g.accessors[at.POSITION].count
    requireThat((prim.mode ?? 4) === 4 && g.accessors[at.POSITION].type === 'VEC3', 'Expected triangle mesh')
    summary.primitives++
    summary.vertexRows += count
    for (const [name,id] of Object.entries(at)) {
      requireThat(g.accessors[id].count === count, 'Mismatched attribute count')
      record(key+name,id)
    }
    let n = count
    if (prim.indices !== undefined) {
      const indices = record(key+'indices', prim.indices)
      n = indices.length
      for (let j=0;j<n;j++) requireThat(indices[j] < count && indices[j] >= 0, 'Index out of range')
    }
    requireThat(n % 3 === 0, 'Incomplete triangle')
    summary.triangles += n/3
    if (prim.targets?.length) summary.morphPrimitives++
    for (const [i,target] of (prim.targets || []).entries()) for (const [name,id] of Object.entries(target))
      record(key+'morph/'+i+'/'+name,id)
    if (at.TEXCOORD_1 !== undefined) summary.multiUV++
    const mat = g.materials?.[prim.material], base = mat?.pbrMetallicRoughness?.baseColorTexture
    if (base) {
      const uv = base.extensions?.KHR_texture_transform?.texCoord ?? base.texCoord ?? 0
      const present = at['TEXCOORD_'+uv] !== undefined
      textures.push({mesh:m, primitive:p, material:prim.material, texture:base.index, uv, present})
      if (!present) issues.push(key+'missing base color UV '+uv)
    }
    if (!joints.has(m)) continue
    const sets = Object.keys(at).filter(k=>k.startsWith('WEIGHTS_')).map(k=>{
      const a = g.accessors[at[k]], w = access(at[k]), j = access(at[k.replace('WEIGHTS','JOINTS')])
      const scale = a.normalized ? {5121:255,5123:65535}[a.componentType] : 1
      requireThat(scale && w.length === 4*count && j.length === w.length, 'Unexpected skin format')
      return {j,w,scale}
    })
    requireThat(sets.length, 'Skin without weights')
    summary.skinnedRows += count
    for (let v=0;v<count;v++) {
      let sum=0, active=0
      for (const {w,j,scale} of sets) for (let k=4*v;k<4*v+4;k++) {
        requireThat(j[k] >= 0 && j[k] < joints.get(m) && w[k] >= 0, 'Invalid joint or negative weight')
        sum += w[k]/scale
        if (w[k]>0) active++
      }
      summary.maxInfluences = Math.max(summary.maxInfluences,active)
      summary.maxWeightError = Math.max(summary.maxWeightError,Math.abs(1-sum))
      if (Math.abs(1-sum)>1e-4) summary.badWeightRows++
    }
  }
  if (summary.badWeightRows) issues.push('Weights outside tolerance')
  const clips = motion(g,access)
  for (const [i,a] of (g.animations || []).entries()) for (const [j,s] of a.samplers.entries()) {
    record('clip/'+i+'/'+j+'/time',s.input)
    record('clip/'+i+'/'+j+'/data',s.output)
  }
  for (const [i,s] of (g.skins || []).entries()) if (s.inverseBindMatrices !== undefined)
    record('bind/'+i,s.inverseBindMatrices)
  for (const [i,img] of (g.images || []).entries()) streams['image/'+i]=sha(views[img.bufferView])
  for (const k of ['materials','textures','animations','skins','nodes','samplers','scenes'])
    streams['json/'+k]=sha(JSON.stringify(g[k] || []))
  streams['json/assignments']=sha(JSON.stringify(g.meshes.map(m=>m.primitives.map(p=>p.material))))
  return {summary, issues, clips, textures, streams}
}

function diff(a,b) {
  const keys = new Set([...Object.keys(a.streams),...Object.keys(b.streams)])
  return {before:a.summary, after:b.summary, changed:[...keys].filter(k=>a.streams[k] !== b.streams[k])}
}
function read(file) { return inspect(fs.readFileSync(file)) }
module.exports={decode,inspect,read,diff,sha}
