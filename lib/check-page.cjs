'use strict'
const fs=require('node:fs')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const {PNG}=require('pngjs')
const {sha}=require('./glb.cjs')

function compare(a,b) {
  let changed=0, max=0
  for(let p=0;p<a.length;p+=4){
    const d=Math.max(Math.abs(a[p]-b[p]),Math.abs(a[p+1]-b[p+1]),Math.abs(a[p+2]-b[p+2]))
    if(d>8) changed++
    max=Math.max(max,d)
  }
  return {changed,max}
}
module.exports=async function check(file,folder){
  const html=fs.readFileSync(file)
  const marker='id="payload" type="application/octet-stream">'
  const pos=html.indexOf(marker)
  assert(pos>=0,'Expected the generated single-file viewer')
  const start=pos+marker.length, end=html.indexOf('</script>',start)
  assert(end>start,'Missing embedded model')
  const embeddedSHA256=sha(Buffer.from(html.subarray(start,end).toString('ascii'),'base64'))
  const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,
    channel:process.env.CHROME?undefined:'chrome',headless:true,
    args:['--disable-background-networking','--disable-sync','--disable-extensions','--enable-unsafe-swiftshader']})
  const results={embeddedSHA256,chrome:browser.version(),views:[]}
  try{
    for(const [width,height,mobile] of [[1280,800,false],[390,844,true],[500,320,true],[320,568,true]]){
      const ctx=await browser.newContext({viewport:{width,height},offline:true,deviceScaleFactor:1,
        isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'})
      const p=await ctx.newPage()
      const row={width,height,errors:[],network:0,delta:{},actions:[]}
      results.views.push(row)
      p.on('pageerror',e=>row.errors.push(e.message.slice(0,300)))
      p.on('console',m=>{if(m.type()==='error')row.errors.push(m.text().slice(0,300))})
      p.on('request',q=>{if(/^https?:/.test(q.url()))row.network++})
      const click=s=>mobile?p.locator(s).tap():p.locator(s).click()
      const settle=async()=>{
        await p.mouse.move(1,1)
        await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))))
      }
      const snap=async(id)=>{
        await settle()
        const bytes=await p.screenshot({type:'png'})
        if(id)fs.writeFileSync(path.join(folder,width+'-'+id+'.png'),bytes)
        const img=PNG.sync.read(bytes)
        const {x,y,w,h}=row.sample
        const crop=new PNG({width:w,height:h})
        PNG.bitblt(img,crop,x,y,w,h,0,0)
        return crop.data
      }
      try {
        await p.goto(pathToFileURL(file).href+'#qa',{timeout:90000,waitUntil:'load'})
        await p.waitForFunction(()=>document.documentElement.dataset.ready,null,{timeout:90000})
        assert.equal(await p.locator('html').getAttribute('data-ready'),'true',row.errors.join('; '))
        row.sample=await p.evaluate(()=>{
          const rect=s=>document.querySelector(s).getBoundingClientRect()
          const rail=rect('main'),top=rect('header').bottom, bottom=rect('#motion').top||innerHeight
          const vertical=rail.height>rail.width
          const x=vertical?Math.ceil(rail.right)+4:3, y=Math.ceil(top)+4
          return {x,y,w:innerWidth-x-3,h:Math.floor(vertical?bottom:rail.top)-y-4}
        })
        const layout=await p.evaluate(()=>{
          const all=['header','main','#motion'].map(s=>document.querySelector(s).getBoundingClientRect()).filter(r=>r.width)
          const boxes=all.map(r=>[r.left,r.top,r.right,r.bottom])
          const controls=[...document.querySelectorAll('button,select,input')].filter(el=>el.offsetWidth)
          const covered=controls.filter(el=>{
            const b=el.getBoundingClientRect()
            const hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)
            return !el.contains(hit)||b.left<0||b.top<0||b.right>innerWidth||b.bottom>innerHeight
          }).map(el=>el.id||el.dataset.finish)
          const overlap=boxes.some(([l,t,r,b],i)=>boxes.slice(i+1).some(([x,y,z,w])=>r>x&&b>y&&l<z&&t<w))
          return {covered,overlap}
        })
        const first=await snap('original')
        assert.deepEqual(layout,{covered:[],overlap:false},'Controls overlap or are out of view: '+JSON.stringify(layout))
        const bg=Buffer.alloc(first.length)
        for(let i=0;i<bg.length;i+=4) bg.set(first.subarray(0,4),i)
        row.foreground=compare(first,bg).changed
        assert(row.foreground>first.length/4*.005,'Canvas appears empty')
        for(const id of ['gold','silver','diamond','mirror','prism','original']){
          await click('[data-finish="'+id+'"]')
          const pixels=await snap(id==='gold'?'gold':null)
          row.delta[id]=compare(first,pixels)
        }
        assert(row.delta.original.max<=1,'Reset changed original pixels by more than 1/255')
        assert(row.delta.gold.changed>30,'No measurable finish change')
        const count=await p.locator('#clip option').count()
        for(let i=0;i<count;i++){
          await p.locator('#clip').selectOption({index:i})
          const start=await snap()
          await p.locator('#time').press('Home')
          for(let j=0;j<3;j++)await p.locator('#time').press('PageUp')
          const pose=await snap()
          const poseValues=await p.evaluate(()=>window.reviewPose())
          const t=await p.locator('#time').inputValue()
          await click('[data-finish="gold"]')
          await click('[data-finish="original"]')
          assert.equal(await p.locator('#time').inputValue(),t,'Playhead moved during a paused switch')
          const restore=compare(pose,await snap())
          const restored=await p.evaluate(()=>window.reviewPose())
          assert.equal(restored.length,poseValues.length)
          const drift=restored.reduce((peak,v,j)=>Math.max(peak,Math.abs(v-poseValues[j])),0)
          row.actions.push({index:i,at:+t,pose:compare(start,pose),restore,drift})
          assert(drift<1e-9,'Camera, pose or time changed during finish switch')
          assert(restore.max<=1,'Pixel difference on finish reset exceeds 1/255: '+JSON.stringify(restore))
        }
        if(count){
          await click('#rewind')
          await click('#play')
          await p.waitForFunction(()=>+document.getElementById('time').value>.025)
          await click('#play')
          row.pause=+await p.locator('#time').inputValue()
          await settle()
          assert.equal(+await p.locator('#time').inputValue(),row.pause)
          await click('#rewind')
        }
        const before=await snap()
        const {x,y,w,h}=row.sample
        if(mobile){
          const cdp=await ctx.newCDPSession(p)
          async function touch(type,k) {
            const point={x:x+w*(.35+.2*k),y:y+h*(.4+.08*k),id:1}
            await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[point]})
          }
          await touch('touchStart',0)
          for(let i=1;i<=6;i++)await touch('touchMove',i/6)
          await touch('touchEnd',1)
          await cdp.detach()
        } else {
          await p.mouse.move(x+w*.35,y+h*.4)
          await p.mouse.down()
          await p.mouse.move(x+w*.55,y+h*.48,{steps:5})
          await p.mouse.up()
        }
        row.orbit=compare(before,await snap('orbit'))
        assert(row.orbit.changed>30,'Orbit did not affect the image')
        await click('#reset')
        row.reset=compare(before,await snap())
        assert(row.reset.max<=1,'View did not reset')
        await click('#spin')
        await p.waitForTimeout(350)
        await click('#spin')
        row.spin=compare(before,await snap())
        assert(row.spin.changed>30,'Spin did not change the view')
        await click('#reset')
        if(!mobile){
          await p.mouse.move(x+w/2,y+h/2)
          await p.mouse.wheel(0,-160)
          row.zoom=compare(before,await snap())
          assert(row.zoom.changed>30,'Zoom did not affect the view')
          await click('#reset')
          const wait=p.waitForEvent('download',{timeout:12000})
          await click('#capture')
          const capture=await wait
          const image=PNG.sync.read(fs.readFileSync(await capture.path()))
          row.png=[image.width,image.height]
          assert.deepEqual(row.png,[width,height])
          await capture.delete()
          if(await p.locator('#full').isVisible()){
            await click('#full')
            await p.waitForFunction(()=>!!document.fullscreenElement,null,{timeout:5000})
            await click('#full')
            await p.waitForFunction(()=>!document.fullscreenElement,null,{timeout:5000})
            row.fullscreen=true
          }
        }
        assert.equal(row.network,0,'Unexpected network request')
        assert.deepEqual(row.errors,[])
        row.pass=true
      } finally {
        await ctx.close()
      }
    }
  } finally {
    await browser.close()
    fs.writeFileSync(path.join(folder,'browser.json'),JSON.stringify(results,null,2))
  }
}
