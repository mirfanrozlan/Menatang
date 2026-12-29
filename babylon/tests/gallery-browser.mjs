import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
export async function checkGallery({page,browser,summary,url,measure,shot,out}){
 const enter=async p=>{
 await p.goto(url+'gallery.html?capture')
 await p.waitForSelector('body[data-ready]')
 }
 const select=async (i,p=page)=>p.locator('nav button').nth(i).click()
 await page.setViewportSize({width:1560,height:790})
 await enter(page)
 const variants=['normal','golden','albino','shadow','blossom','moonlight']
 const ids=await page.evaluate(()=>preview.list.map(v=>v.identity.appearance))
 assert.equal(ids.length,6)
 assert.deepEqual(new Set(ids),new Set(variants))
 await shot('after')
 await page.click('#night')
 await shot('after-night')
 await page.click('#fx')
 await shot('plain-night')
 await page.click('#night')
 await shot('plain')
 await page.click('#fx')
 await page.click('#hop')
 for(const size of ['0.75','0.9','1','1.12','1.3']){
 await page.selectOption('#size',size)
 await page.evaluate(()=>testFrames(6))
 const actors=await page.evaluate(()=>preview.list.map(({actor})=>[actor.root.scaling.x,actor.root.getChildMeshes().length]))
 for(const pair of actors)assert.deepEqual(pair,[+size,10])
 }
 await page.selectOption('#size','1')
 await page.click('#tame')
 await shot('celebration')
 for(const q of ['High','Low']){
 await page.selectOption('#quality',q)
 const {allocations,...result}=await measure(page,false)
 console.log(q,result);summary[q]=result
 }
 await page.selectOption('#quality','Medium')
 await page.click('#hop')
 await page.click('#fx')
 await mkdir('portraits',{recursive:true})
 const css=await page.addStyleTag({content:'header,footer{display:none}canvas{position:fixed;top:0;left:0;width:256px;height:256px} nav{position:fixed;bottom:0}'})
 for(const [i,name] of ids.entries()){
 await select(i+1)
 await page.evaluate(()=>{preview.seek(.35);return testFrames(5)})
 await page.locator('canvas').screenshot({path:'portraits/'+name+'.png'})
 }
 for(const [id,...view] of [['C002',.72,.45,.35,-.74],['C003',1.85,.6,-.1,.42]]){
  await page.evaluate(([id,view])=>{preview.guest(id,...view);return testFrames(5)},[id,view])
  await page.locator('canvas').screenshot({path:'portraits/'+id+'.png'})
 }
 await page.evaluate(()=>{preview.dismiss();return testFrames(2)})
 await css.evaluate(e=>e.remove())
 await page.click('#fx')
 await page.selectOption('#quality','High')
 await select(0)
 await page.mouse.move(580,380);await page.mouse.down()
 await page.mouse.move(894,380,{steps:12});await page.mouse.up()
 await shot('tails')
 await select(3)
 await page.mouse.move(770,380);await page.mouse.wheel(0,-120)
 await page.mouse.down();await page.mouse.move(725,385,{steps:5});await page.mouse.up()
 await shot('detail')
 assert.equal(await page.evaluate(()=>localStorage.length),0)
 await forest({page,url,summary,measure,shot})
 const clip=await browser.newPage({viewport:{width:1280,height:720}})
 await enter(clip)
 // The browser's own encoder records the canvas, over the page's backdrop.
 await clip.evaluate(()=>{
  const from=document.querySelector('canvas'),to=document.createElement('canvas'),c=to.getContext('2d')
  to.width=from.width;to.height=from.height
  const copy=()=>{
   c.fillStyle=document.body.classList.contains('night')?'#2b3963':'#376b60'
   c.fillRect(0,0,to.width,to.height);c.drawImage(from,0,0)
  }
  greenleaf.engine.onEndFrameObservable.add(copy)
  const chunks=[],rec=new MediaRecorder(to.captureStream(30),{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:5e6})
  rec.ondataavailable=e=>chunks.push(e.data)
  window.finish=()=>new Promise(done=>{
   rec.onstop=async()=>{
    const reader=new FileReader()
    reader.onload=()=>done(reader.result.split(',')[1]);reader.readAsDataURL(new Blob(chunks))
   }
   rec.stop()
  })
  rec.start()
 })
 await clip.waitForTimeout(900)
 await clip.click('#hop');await clip.waitForTimeout(1500)
 await clip.click('#hop')
 await clip.click('#pet');await clip.waitForTimeout(1200)
 await select(2,clip)
 await clip.mouse.move(530,325);await clip.mouse.down()
 await clip.mouse.move(890,325,{steps:95});await clip.mouse.up()
 await clip.click('#reset')
 await clip.waitForTimeout(1200)
 await clip.click('#night')
 await select(6,clip)
 await clip.waitForTimeout(1150);await clip.click('#tame');await clip.waitForTimeout(1100)
 await select(0,clip)
 await clip.waitForTimeout(1400)
 const movie=Buffer.from(await clip.evaluate(()=>finish()),'base64')
 assert.ok(movie.length>100000,'Recording is empty')
 await writeFile(out+'/leafbun.webm',movie)
 await clip.close()
 console.log('Gallery, lighting, sizes, portraits and video passed')
}
// All six coats at once in the real forest, by day and simulated night.
async function forest({page,url,summary,measure,shot}){
 await page.setViewportSize({width:1280,height:720})
 await page.goto(url+'dist/lab.html?compare')
 await page.locator('#loading').waitFor({state:'detached'})
 const row=async night=>page.evaluate(async night=>{
  const {game:g,height}=greenleaf
  g.wildlife.simulate({time:night?'night':'day'})
  const names=['normal','golden','albino','shadow','blossom','moonlight']
  // Dress six real Leafbuns, each with its own mind, for this capture only.
  const cast=g.wild.filter(w=>w.id==='C001').slice(0,6)
  if(cast.length<6)throw Error('Needs six Leafbuns')
  g.wild=g.wild.filter(w=>!cast.includes(w)&&Math.hypot(w.x,w.z-10)>9)
  names.forEach((appearance,i)=>{
   const x=(i<3?-1.35-i*1.3:1.35+(i-3)*1.3),z=8.6
   const source=cast[i]
   g.wild.push({...source,staged:true,x,z,y:height(x,z),home:{x,z},heading:Math.PI,timer:300,target:null,
    identity:{...source.identity,appearance,scale:1,instanceId:'review-'+appearance}})
  })
  Object.assign(g.p,{x:0,z:3.2,y:height(0,3.2),vx:0,vz:0,heading:0})
  Object.assign(g.cam,{yaw:Math.PI,pitch:.1,dist:4,arm:4})
  await testFrames(40)
  return [g.conditions.time,g.wild.filter(w=>w.staged).length]
 },night)
 for(const night of [false,true]){
  assert.deepEqual(await row(night),[night?'night':'day',6])
  await shot(night?'forest-night':'forest')
  const {allocations,...result}=await measure(page,false)
  const key='Forest '+(night?'night':'day')+', six coats'
  console.log(key,result);summary[key]=result
 }
}
