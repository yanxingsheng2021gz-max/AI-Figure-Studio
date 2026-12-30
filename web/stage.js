import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { createElement, Layers, Rotate3D, Scan, Camera, Maximize, Play, Pause, RotateCcw } from 'lucide'

const $ = id => document.getElementById(id)
const spec = JSON.parse($('options').textContent)
const zh = spec.language ? spec.language === 'zh' : navigator.language.startsWith('zh')
const tr = (en, cn) => zh ? cn : en
document.documentElement.lang = zh ? 'zh' : 'en'
document.title = $('asset').textContent = spec.title || tr('Material study','材质样片')
const icons = {Layers, Rotate3D, Scan, Camera, Maximize, Play, RotateCcw}
for (const node of document.querySelectorAll('[data-icon]')) node.replaceWith(createElement(icons[node.dataset.icon]))
function label(id, text) {
  $(id).title = text
  $(id).setAttribute('aria-label',text)
}
label('spin',tr('Auto rotate','自动旋转'))
label('reset',tr('Fit to view','恢复视角'))
label('capture',tr('Save PNG','保存图片'))
label('full',tr('Full screen','全屏'))
label('rewind',tr('Rewind','回到开头'))
label('clip',tr('Animation','动作'))
label('time',tr('Time','进度'))
label('stage',tr('3D preview','模型预览'))
const variants = [
  ['original','Original','原色','linear-gradient(130deg,#28645b 0 46%,#f6e1af 46% 56%,#d8876c 56%)'],
  ['gold','Gold','黄金','linear-gradient(130deg,#9d6324,#ffed9b,#e3ac42,#885118)',0xf0b454,.93,.25],
  ['silver','Silver','亮银','linear-gradient(130deg,#91989e,#fff,#abb0ba,#e4e9ed)',0xededf5,.96,.22],
  ['diamond','Diamond','钻石','conic-gradient(#6dc6dc,#fff,#8fa7ce,#dffffe,#6dc6dc)',0xaaddf9,.2,.13],
  ['mirror','Mirror','镜面','conic-gradient(#263537,#d5ebfa,#684571,#fff,#263537)',0x9ba9c6,1,.085],
  ['prism','Prism','炫彩','linear-gradient(130deg,#63c4cb,#ffdda4,#f796b2,#b899fb)',0xffdded,.44,.22]
]

async function main() {
  const renderer = new THREE.WebGLRenderer({canvas:$('stage'),antialias:true,alpha:false})
  renderer.toneMapping=THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.08
  const scene = new THREE.Scene()
  scene.background=new THREE.Color(0xe5ebe8)
  const camera = new THREE.PerspectiveCamera(31,1,.01,100)
  const controls = new OrbitControls(camera,$('stage'))
  controls.enableDamping=true
  controls.autoRotateSpeed=1.4
  const pmrem=new THREE.PMREMGenerator(renderer)
  const room=new RoomEnvironment()
  scene.environment=pmrem.fromScene(room,.045).texture
  room.dispose()
  pmrem.dispose()
  const key=new THREE.DirectionalLight(0xffedd9,1.8)
  key.position.set(2,4,3)
  const rim=new THREE.DirectionalLight(0xc1e5ff,2.1)
  rim.position.set(-2,1,-3)
  scene.add(key,rim,new THREE.HemisphereLight(0xffffff,0xb2bbbf,.67))
  const raw=$('payload').textContent
  $('payload').remove()
  const binary=Uint8Array.fromBase64 ? Uint8Array.fromBase64(raw) : Uint8Array.from(atob(raw), c=>c.charCodeAt(0))
  const {scene:asset,animations}=await new GLTFLoader().parseAsync(binary.buffer,'')
  scene.add(asset)
  asset.updateMatrixWorld(true)
  const bounds=new THREE.Box3().setFromObject(asset,true)
  const center=bounds.getCenter(new THREE.Vector3())
  const size=bounds.getSize(new THREE.Vector3())
  const scale=Math.max(...size.toArray())
  if (!Number.isFinite(scale) || scale<1e-9) throw Error('Invalid model bounds')
  camera.near=scale/1000
  camera.far=scale*100
  controls.minDistance=scale*.08
  controls.maxDistance=scale*16
  const materials=[]
  asset.traverse(obj=>{
    if(obj.isMesh) materials.push([obj,obj.material])
  })
  let created=[]
  function finish([id,,,,color,metalness,roughness]) {
    for(const mat of created)mat.dispose()
    created=[]
    const bySource=new Map()
    function convert(source) {
      if (id==='original'||!source.isMeshStandardMaterial||source.transparent||spec.keep?.includes(source.name)) return source
      if (bySource.has(source)) return bySource.get(source)
      const mat=new THREE.MeshPhysicalMaterial()
      // Standard.copy resets shader defines; retain the physical transmission path.
      const physicalDefines=mat.defines
      THREE.MeshStandardMaterial.prototype.copy.call(mat,source)
      mat.defines=physicalDefines
      mat.color.setHex(color)
      mat.metalness=metalness
      mat.roughness=roughness
      mat.metalnessMap=mat.roughnessMap=null
      if (!source.alphaTest) mat.map=null
      mat.vertexColors=source.vertexColors && !!source.alphaTest
      mat.clearcoat=.42
      mat.clearcoatRoughness=.16
      if(id==='diamond') {mat.transmission=.33;mat.thickness=scale*.08;mat.ior=1.72}
      if(id==='prism') {mat.iridescence=1;mat.iridescenceIOR=1.6;mat.iridescenceThicknessRange=[210,520]}
      bySource.set(source,mat)
      created.push(mat)
      return mat
    }
    for (const [obj,orig] of materials) obj.material=Array.isArray(orig)?orig.map(convert):convert(orig)
    for (const btn of $('finishes').children) btn.setAttribute('aria-pressed', String(btn.dataset.finish===id))
    document.documentElement.dataset.finish=id
    draw()
  }
  for(const v of variants) {
    const button=document.createElement('button')
    button.dataset.finish=v[0]
    button.textContent=button.title=tr(v[1],v[2])
    button.style.setProperty('--swatch',v[3])
    button.onclick=()=>finish(v)
    $('finishes').append(button)
  }
  const mixer=new THREE.AnimationMixer(asset)
  let action, playing=false, duration=0
  if (location.hash==='#qa') {
    // Read-only numerical snapshot; pixels alone cannot distinguish dithering from a pose change.
    window.reviewPose=()=>{
      const values=[...camera.matrixWorld.elements,...controls.target.toArray(),action?.time||0]
      asset.traverse(o=>{
        if(o.isBone || o.isMesh)values.push(...o.matrixWorld.elements)
        if(o.morphTargetInfluences)values.push(...o.morphTargetInfluences)
      })
      return values
    }
  }
  function setTime(seconds) {
    if(!action)return
    action.time=seconds
    mixer.update(0)
    $('time').value=seconds/duration
    $('clock').textContent=seconds.toFixed(1)+' s'
    draw()
  }
  function play(next) {
    playing=next
    $('play').replaceChildren(createElement(next?Pause:Play))
    label('play',next?tr('Pause','暂停'):tr('Play','播放'))
    draw()
  }
  function choose(index) {
    mixer.stopAllAction()
    play(false)
    action=mixer.clipAction(animations[index])
    action.setLoop(THREE.LoopOnce,1)
    action.clampWhenFinished=true
    action.reset().play()
    duration=Math.max(animations[index].duration,.001)
    setTime(0)
  }
  if(animations.length) {
    $('motion').hidden=false
    animations.forEach((a,i)=>$('clip').add(new Option(a.name||'Clip '+(i+1),String(i))))
    $('clip').onchange=()=>choose($('clip').selectedIndex)
    $('time').oninput=()=>{play(false);setTime(+$('time').value*duration)}
    $('play').onclick=()=>play(!playing)
    $('rewind').onclick=()=>{play(false);setTime(0)}
  } else document.body.classList.add('static')
  function fit() {
    const w=innerWidth,h=innerHeight
    const rail=$('finishes').getBoundingClientRect()
    const vertical=rail.height>rail.width
    const top=document.querySelector('header').getBoundingClientRect().bottom+12
    const bottom=vertical?($('motion').hidden?h-15:$('motion').getBoundingClientRect().top-12):rail.top-14
    const left=vertical?rail.right+12:16
    const right=w-16
    const span=Math.max(.01,Math.min((right-left)/Math.max(size.x,size.z,1e-9),(bottom-top)/Math.max(size.y,scale*.2)))
    const d=h/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov*.5))*span*.9)+size.z*.5
    renderer.setPixelRatio(Math.min(2,devicePixelRatio))
    renderer.setSize(w,h,false)
    camera.aspect=w/h
    camera.setViewOffset(w,h,(w-right-left)/2,(h-top-bottom)/2,w,h)
    camera.updateProjectionMatrix()
    controls.target.copy(center)
    camera.position.copy(center).add(new THREE.Vector3(0,0,d))
    controls.update()
    draw()
  }
  $('spin').onclick=()=>{
    controls.autoRotate=!controls.autoRotate
    $('spin').setAttribute('aria-pressed',String(controls.autoRotate))
    draw()
  }
  $('reset').onclick=()=>{
    controls.autoRotate=false
    $('spin').setAttribute('aria-pressed','false')
    controls.enableDamping=false
    controls.update()
    controls.enableDamping=true
    fit()
  }
  $('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
  $('full').hidden=!document.fullscreenEnabled
  $('capture').onclick=()=>{
    renderer.render(scene,camera)
    $('stage').toBlob(blob=>{
      if(!blob)return
      const a=document.createElement('a')
      a.href=URL.createObjectURL(blob)
      a.download='preview.png'
      a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),1000)
    })
  }
  // A touch fling on the canvas can swallow the next synthesized click on mobile.
  for(const button of document.querySelectorAll('button')){
    let start
    button.addEventListener('touchstart',event=>{
      start=event.touches.length===1?event.touches[0]:null
    },{passive:true})
    button.addEventListener('touchend',event=>{
      const end=event.changedTouches[0]
      if(!start || !event.cancelable || event.touches.length ||
         Math.hypot(end.clientX-start.clientX,end.clientY-start.clientY)>10)return
      event.preventDefault()
      start=null
      button.click()
    },{passive:false})
  }
  let pending=false, last=performance.now()
  function draw(){
    if(pending)return
    pending=true
    requestAnimationFrame(now=>{
      pending=false
      const dt=Math.max(0,Math.min(.1,(now-last)/1000))
      last=now
      if(playing)setTime((action.time+dt)%duration)
      controls.update(dt)
      renderer.render(scene,camera)
      if(controls.autoRotate)draw()
    })
  }
  controls.addEventListener('change',draw)
  window.addEventListener('resize',fit)
  if (animations.length) choose(0)
  finish(variants[0])
  fit()
  $('notice').hidden=true
  document.documentElement.dataset.ready='true'
}
main().catch(error=>{
  $('notice').textContent=tr('Preview unavailable: ','无法预览：')+error.message
  document.documentElement.dataset.ready='error'
  console.error(error)
})
